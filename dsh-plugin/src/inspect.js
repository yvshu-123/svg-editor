import { constants } from 'node:fs'
import { lstat, open, stat } from 'node:fs/promises'
import { isAbsolute, join } from 'node:path'
import semver from 'semver'

const MAX_MANIFEST_BYTES = 256 * 1024
const LOCKFILES = {
  npm: ['package-lock.json', 'npm-shrinkwrap.json'],
  pnpm: ['pnpm-lock.yaml'],
  yarn: ['yarn.lock'],
  bun: ['bun.lock', 'bun.lockb'],
}
const CHECK_SCRIPTS = ['lint', 'typecheck', 'test', 'test:unit', 'test:integration', 'build']
const MAX_VERSION_LENGTH = 96
const HEX_DIGEST_LENGTHS = { sha1: 40, sha224: 56, sha256: 64, sha384: 96, sha512: 128 }
const PLACEHOLDER_TEST = /^echo\s+(['"])Error: no test specified\1\s*&&\s*exit\s+1$/u

export class ProjectCheckError extends Error {
  constructor(code, message) {
    super(message)
    this.name = 'ProjectCheckError'
    this.code = code
  }
}

function isRecord(value) {
  return value !== null && typeof value === 'object' && !Array.isArray(value)
}

// The command accepts no filesystem path from the user. Use the absolute local
// working directory stored in the receiving session, never process.cwd().
async function requireDirectory(cwd) {
  if (typeof cwd !== 'string' || !isAbsolute(cwd) || /^[\\/]{2}/u.test(cwd)
      || (process.platform === 'win32' && !/^[a-z]:[\\/]/iu.test(cwd))) {
    throw new ProjectCheckError('NO_LOCAL_WORKSPACE', '当前会话没有可检查的本地项目目录。')
  }
  try {
    if ((await stat(cwd)).isDirectory()) return
  } catch (error) {
    if (!['ENOENT', 'ENOTDIR', 'EACCES', 'EPERM'].includes(error.code)) throw error
  }
  throw new ProjectCheckError('WORKSPACE_UNAVAILABLE', '当前会话目录不可用，请检查项目是否移动或确认读取权限。')
}

async function readManifest(cwd) {
  const filename = join(cwd, 'package.json')
  let file
  try {
    const before = await lstat(filename)
    if (!before.isFile()) {
      throw new ProjectCheckError('UNSUPPORTED_MANIFEST', 'package.json 必须是当前目录内的普通文件。')
    }
    file = await open(filename, constants.O_RDONLY | (constants.O_NOFOLLOW ?? 0) | (constants.O_NONBLOCK ?? 0))
    const info = await file.stat()
    if (!info.isFile() || info.dev !== before.dev || info.ino !== before.ino) {
      throw new ProjectCheckError('UNSUPPORTED_MANIFEST', '读取时 package.json 发生变化，请重试。')
    }
    if (info.size > MAX_MANIFEST_BYTES) {
      throw new ProjectCheckError('MANIFEST_TOO_LARGE', 'package.json 超过 256 KiB，已停止读取。')
    }
    // Read at most the configured limit plus one byte even if the file grows.
    const buffer = Buffer.alloc(MAX_MANIFEST_BYTES + 1)
    let total = 0
    while (total < buffer.length) {
      const { bytesRead } = await file.read(buffer, total, buffer.length - total, total)
      if (bytesRead === 0) break
      total += bytesRead
    }
    if (total > MAX_MANIFEST_BYTES) {
      throw new ProjectCheckError('MANIFEST_TOO_LARGE', 'package.json 超过 256 KiB，已停止读取。')
    }

    let config
    try {
      const json = new TextDecoder('utf-8', { fatal: true }).decode(buffer.subarray(0, total))
      config = JSON.parse(json)
    } catch {
      throw new ProjectCheckError('INVALID_MANIFEST', 'package.json 不是有效的 UTF-8 JSON，请先修正文件。')
    }
    if (!isRecord(config)) {
      throw new ProjectCheckError('INVALID_MANIFEST_SHAPE', 'package.json 的顶层必须是一个对象。')
    }
    return config
  } catch (error) {
    if (error.code === 'ENOENT') {
      throw new ProjectCheckError('MISSING_MANIFEST', '当前目录没有 package.json。请在 Node.js 项目根目录打开会话后重试。')
    }
    if (['EACCES', 'EPERM', 'EBUSY', 'ELOOP'].includes(error.code)) {
      throw new ProjectCheckError('UNREADABLE_MANIFEST', '无法读取 package.json，请检查文件权限和类型。')
    }
    throw error
  } finally {
    await file?.close()
  }
}

async function findLockfiles(cwd) {
  const found = []
  const skipped = []
  for (const [manager, filenames] of Object.entries(LOCKFILES)) {
    for (const file of filenames) {
      const entry = await lstat(join(cwd, file)).catch(error => {
        if (error.code === 'ENOENT') return undefined
        throw error
      })
      if (entry?.isFile()) found.push({ manager, file })
      else if (entry) skipped.push(file)
    }
  }
  return { found, skipped }
}

function parsePackageVersion(value) {
  if (typeof value !== 'string') return null
  const buildStart = value.indexOf('+')
  const hash = buildStart < 0 ? null : /^(sha\d+)\.(.*)$/u.exec(value.slice(buildStart + 1))
  const version = hash ? value.slice(0, buildStart) : value
  if (version.length > MAX_VERSION_LENGTH || semver.valid(version) === null) return null
  if (hash) {
    const [, algorithm, digest] = hash
    if (digest.length !== HEX_DIGEST_LENGTHS[algorithm] || !/^[a-f0-9]+$/u.test(digest)) return null
  }
  return version
}

function parsePackageManager(value) {
  if (typeof value !== 'string') return null
  const separator = value.indexOf('@')
  if (separator < 1) return null
  const manager = value.slice(0, separator)
  if (!Object.hasOwn(LOCKFILES, manager)) return null
  const version = parsePackageVersion(value.slice(separator + 1))
  return version === null ? null : { manager, version }
}

function readDevManagers(manifest) {
  const spec = manifest.devEngines?.packageManager
  const entries = spec === undefined ? [] : Array.isArray(spec) ? spec : [spec]
  for (const entry of entries) {
    if (!isRecord(entry) || typeof entry.name !== 'string' || !entry.name.trim()
        || Object.keys(entry).some(key => !['name', 'version', 'onFail'].includes(key))
        || (Object.hasOwn(entry, 'version') && typeof entry.version !== 'string')
        || (Object.hasOwn(entry, 'onFail') && !['error', 'warn', 'ignore', 'download'].includes(entry.onFail))) {
      return null
    }
  }

  // npm treats entries as alternatives and uses the last entry's policy if none matches.
  const enforced = !['warn', 'ignore'].includes(entries.at(-1)?.onFail)
  if (enforced && entries.some(({ version }) => version !== undefined && semver.validRange(version) === null)) {
    return null
  }

  // Corepack uses an exact object declaration when the top-level pin is absent, even for warn/ignore.
  const version = Array.isArray(spec) ? null : parsePackageVersion(spec?.version)
  const pin = version === null ? null : { manager: spec.name, version }
  return { entries, enforced, pin }
}

function managerDecision(manifest, lockfiles) {
  const declared = parsePackageManager(manifest.packageManager)
  if (Object.hasOwn(manifest, 'packageManager') && declared === null) {
    return { manager: null, version: null, status: 'invalid-declaration' }
  }

  const devManagers = readDevManagers(manifest)
  if (devManagers === null) {
    return { manager: null, version: null, status: 'invalid-dev-engines' }
  }
  const { entries, enforced, pin } = devManagers
  const allowed = new Set(enforced ? entries.map(({ name }) => name) : [])
  const [required] = allowed
  const configured = declared ?? pin
  const candidate = configured?.manager ?? (allowed.size === 1 ? required : null)
  const manager = Object.hasOwn(LOCKFILES, candidate) ? candidate : null
  const version = manager ? configured?.version ?? null : null

  const distinct = new Set(lockfiles.map(({ manager }) => manager))
  const [locked] = distinct
  const declarationConflict = allowed.size > 0 && declared !== null && !entries.some(entry =>
    entry.name === declared.manager
      && (entry.version === undefined || semver.satisfies(declared.version, entry.version)))
  const lockConflict = distinct.size === 1 && ((allowed.size > 0 && !allowed.has(locked))
      || (declared === null && pin !== null && pin.manager !== locked))
  if (declarationConflict || lockConflict) {
    return { manager, version, status: 'dev-engines-mismatch' }
  }
  if (distinct.size > 1) {
    return { manager, version, status: 'conflicting-lockfiles' }
  }
  if (manager) {
    const status = distinct.size === 0 ? 'declared-only'
      : distinct.has(manager) ? 'confirmed' : 'declaration-mismatch'
    return { manager, version, status }
  }
  return { manager: locked ?? null, version: null,
    status: distinct.size === 1 ? 'lockfile-only' : 'undetermined' }
}

function scriptChecks(manifest, decision, skippedLockfiles) {
  const scripts = isRecord(manifest.scripts) ? manifest.scripts : {}
  const commandManager = skippedLockfiles.length === 0
      && ['confirmed', 'declared-only', 'lockfile-only'].includes(decision.status)
    ? decision.manager : null
  return CHECK_SCRIPTS.map(script => {
    const body = scripts[script]
    if (typeof body !== 'string' || !body.trim()) return { script, status: 'missing', command: null }
    if (script === 'test' && PLACEHOLDER_TEST.test(body.trim())) {
      return { script, status: 'placeholder', command: null }
    }
    return { script, status: 'available', command: commandManager ? `${commandManager} run ${script}` : null }
  })
}

export async function inspectProject(cwd, signal) {
  signal?.throwIfAborted()
  await requireDirectory(cwd)
  const manifest = await readManifest(cwd)
  signal?.throwIfAborted()
  let evidence
  try {
    evidence = await findLockfiles(cwd)
  } catch (error) {
    if (['EACCES', 'EPERM', 'EBUSY'].includes(error.code)) {
      throw new ProjectCheckError('UNREADABLE_LOCKFILES', '无法检查项目锁文件，请确认目录读取权限。')
    }
    throw error
  }
  signal?.throwIfAborted()

  const decision = managerDecision(manifest, evidence.found)
  return {
    schemaVersion: 1,
    packageManager: decision,
    lockfiles: evidence.found,
    skippedLockfiles: evidence.skipped,
    checks: scriptChecks(manifest, decision, evidence.skipped),
  }
}
