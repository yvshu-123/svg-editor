import assert from 'node:assert/strict'
import { mkdtemp, writeFile, mkdir, rm, symlink } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { test } from 'node:test'
import { apply, inject } from '../src/index.js'

function captureCommand() {
  let registered
  apply({ commands: { register(command) { registered = command } } })
  assert.deepEqual(inject, ['commands'])
  assert.equal(registered.name, 'project-check')
  return registered.handler
}

const handler = captureCommand()

async function project(t, config, ...entries) {
  const cwd = await mkdtemp(join(tmpdir(), 'project-check-test-'))
  t.after(() => rm(cwd, { recursive: true, force: true }))
  if (config !== undefined) {
    const contents = typeof config === 'string' || Buffer.isBuffer(config)
      ? config : JSON.stringify(config)
    await writeFile(join(cwd, 'package.json'), contents)
  }
  for (const name of entries) await writeFile(join(cwd, name), '')
  return cwd
}

function invoke(cwd, rawInput = '--json', signal) {
  return handler({ agent: { session: { header: { cwd } } }, rawInput, signal })
}

test('uses the receiving session directory and only displays runnable command names', async t => {
  const a = await project(t, {
    packageManager: 'pnpm@10.8.1',
    scripts: { test: 'node --test', typecheck: 'tsc --noEmit', build: ' ', lint: 9 },
  }, 'pnpm-lock.yaml')
  const b = await project(t, { scripts: { build: 'echo PRIVATE-SCRIPT-TEXT' } }, 'package-lock.json')

  const left = JSON.parse((await invoke(a)).text)
  const right = await invoke(b, '')
  assert.equal(left.packageManager.status, 'confirmed')
  assert.deepEqual(left.checks.filter(item => item.command).map(item => item.command),
    ['pnpm run typecheck', 'pnpm run test'])
  assert.equal(right.kind, 'success')
  assert.match(right.text, /npm run build/)
  assert.doesNotMatch(right.text, /PRIVATE-SCRIPT-TEXT|project-check-test-/)
})

test('diagnoses contradictory configurations and withholds command suggestions', async t => {
  const cases = [
    ['pnpm@10.8.1', ['package-lock.json'], 'declaration-mismatch'],
    ['npm@11.1.0', ['package-lock.json', 'yarn.lock'], 'conflicting-lockfiles'],
    [null, ['package-lock.json', 'bun.lock'], 'conflicting-lockfiles'],
    ['unknown@1.0.0', ['pnpm-lock.yaml'], 'invalid-declaration'],
    ['pnpm@1.0.0-' + 'a'.repeat(500), ['pnpm-lock.yaml'], 'invalid-declaration'],
    [null, [], 'undetermined'],
  ]
  for (const [manager, locks, status] of cases) {
    const config = { scripts: { test: 'vitest run' } }
    if (manager !== null) config.packageManager = manager
    const cwd = await project(t, config, ...locks)
    const { kind, text } = await invoke(cwd)
    const report = JSON.parse(text)
    assert.equal(kind, 'success')
    assert.equal(report.packageManager.status, status)
    assert.deepEqual(report.checks.find(item => item.script === 'test'),
      { script: 'test', status: 'available', command: null })
  }
})

test('treats two npm lock formats as the same package manager', async t => {
  const cwd = await project(t, {}, 'npm-shrinkwrap.json', 'package-lock.json')
  const report = JSON.parse((await invoke(cwd)).text)
  assert.deepEqual(report.packageManager, { manager: 'npm', version: null, status: 'lockfile-only' })
  assert.equal(report.lockfiles.length, 2)
})

test('accepts a Corepack SHA-512 pin and rejects malformed hashes', async t => {
  // npm registry dist.integrity for pnpm@10.8.1, decoded to Corepack's hex format.
  const digest = 'c50088ba998c67b8ca8c99df8a5e02fd2ae2e2b29aaf238feaa9e124248d3f48f9fb6db2424949ff901cffbb5e0f0cc1ad6aedb602cd29450751d11c35023677'
  const config = { packageManager: `pnpm@10.8.1+sha512.${digest}`, scripts: { test: 'vitest run' } }
  const good = await project(t, config, 'pnpm-lock.yaml')
  const report = JSON.parse((await invoke(good)).text)
  assert.deepEqual(report.packageManager, { manager: 'pnpm', version: '10.8.1', status: 'confirmed' })
  assert.equal(report.checks.find(item => item.script === 'test').command, 'pnpm run test')

  for (const packageManager of [config.packageManager.slice(0, -1), `pnpm@10.8.1+build+sha512.${digest}`]) {
    const bad = await project(t, { ...config, packageManager }, 'pnpm-lock.yaml')
    const invalid = JSON.parse((await invoke(bad)).text)
    assert.equal(invalid.packageManager.status, 'invalid-declaration')
    assert.equal(invalid.checks.find(item => item.script === 'test').command, null)
  }

  const prerelease = await project(t, { packageManager: 'pnpm@10.9.0-rc.1+build.5' }, 'pnpm-lock.yaml')
  const previousFormat = JSON.parse((await invoke(prerelease)).text)
  assert.equal(previousFormat.packageManager.version, '10.9.0-rc.1+build.5')
})

test('withholds commands when devEngines.packageManager excludes the configured manager', async t => {
  const config = {
    devEngines: { packageManager: { name: 'pnpm', version: '^10', onFail: 'error' } },
    scripts: { test: 'vitest run' },
  }
  const defaultPolicy = { ...config, devEngines: { packageManager: { name: 'pnpm' } } }
  for (const manifest of [config, defaultPolicy, { ...config, packageManager: 'npm@11.9.0' }]) {
    const cwd = await project(t, manifest, 'package-lock.json')
    const report = JSON.parse((await invoke(cwd)).text)
    assert.equal(report.packageManager.status, 'dev-engines-mismatch')
    assert.equal(report.checks.find(item => item.script === 'test').command, null)
    assert.match((await invoke(cwd, '')).text, /devEngines\.packageManager/u)
  }

  const consistent = await project(t, config, 'pnpm-lock.yaml')
  const report = JSON.parse((await invoke(consistent)).text)
  assert.deepEqual(report.packageManager, { manager: 'pnpm', version: null, status: 'confirmed' })
  assert.equal(report.checks.find(item => item.script === 'test').command, 'pnpm run test')
})

test('compares a pinned version with enforced devEngines ranges', async t => {
  for (const [version, status, command] of [
    ['^9.0.0', 'dev-engines-mismatch', null],
    ['^9.0.0 || >=10.8.0 <11.0.0', 'confirmed', 'pnpm run test'],
    ['~10.7.0', 'dev-engines-mismatch', null],
  ]) {
    const cwd = await project(t, {
      packageManager: 'pnpm@10.8.1',
      devEngines: { packageManager: { name: 'pnpm', version, onFail: 'error' } },
      scripts: { test: 'vitest run' },
    }, 'pnpm-lock.yaml')
    const report = JSON.parse((await invoke(cwd)).text)
    assert.equal(report.packageManager.status, status, version)
    assert.equal(report.checks.find(item => item.script === 'test').command, command, version)
  }
})

test('uses an exact devEngines pin with warn or ignore even without packageManager', async t => {
  for (const onFail of ['warn', 'ignore']) {
    const config = {
      devEngines: { packageManager: { name: 'pnpm', version: '10.8.1', onFail } },
      scripts: { test: 'vitest run' },
    }
    for (const [lockfile, status, command] of [
      ['yarn.lock', 'dev-engines-mismatch', null],
      ['pnpm-lock.yaml', 'confirmed', 'pnpm run test'],
    ]) {
      const cwd = await project(t, config, lockfile)
      const report = JSON.parse((await invoke(cwd)).text)
      assert.deepEqual(report.packageManager, { manager: 'pnpm', version: '10.8.1', status }, onFail)
      assert.equal(report.checks.find(item => item.script === 'test').command, command, onFail)
    }

    const explicit = await project(t, { ...config, packageManager: 'pnpm@9.0.0' }, 'pnpm-lock.yaml')
    const report = JSON.parse((await invoke(explicit)).text)
    assert.deepEqual(report.packageManager, { manager: 'pnpm', version: '9.0.0', status: 'confirmed' })
    assert.equal(report.checks.find(item => item.script === 'test').command, 'pnpm run test')
  }
})

test('accepts alternate package managers and honors non-blocking devEngines policies', async t => {
  for (const requirement of [
    [{ name: 'pnpm' }, { name: 'npm', version: '^11' }],
    { name: 'pnpm', onFail: 'warn' },
    { name: 'pnpm', onFail: 'ignore' },
  ]) {
    const cwd = await project(t, {
      devEngines: { packageManager: requirement },
      scripts: { test: 'vitest run' },
    }, 'package-lock.json')
    const report = JSON.parse((await invoke(cwd)).text)
    assert.equal(report.checks.find(item => item.script === 'test').command, 'npm run test')
  }

  const malformed = await project(t, {
    devEngines: { packageManager: { name: 'pnpm', onFail: false } },
    scripts: { test: 'vitest run' },
  }, 'package-lock.json')
  const report = JSON.parse((await invoke(malformed)).text)
  assert.equal(report.packageManager.status, 'invalid-dev-engines')
  assert.equal(report.checks.find(item => item.script === 'test').command, null)
})

test('reports a declaration without a lockfile and detects npm placeholder tests', async t => {
  const cwd = await project(t, { packageManager: 'npm@11.1.0', scripts: {
    test: 'echo "Error: no test specified" && exit 1',
    build: 'tsc',
  } })
  const result = JSON.parse((await invoke(cwd)).text)
  assert.equal(result.packageManager.status, 'declared-only')
  assert.deepEqual(result.checks.find(item => item.script === 'test'),
    { script: 'test', status: 'placeholder', command: null })
  assert.equal(result.checks.find(item => item.script === 'build').command, 'npm run build')
})

test('handles missing, malformed, oversized and non-object manifests', async t => {
  for (const [contents, code] of [
    [undefined, 'MISSING_MANIFEST'], ['{', 'INVALID_MANIFEST'],
    ['null', 'INVALID_MANIFEST_SHAPE'], ['[]', 'INVALID_MANIFEST_SHAPE'],
    [' '.repeat(256 * 1024 + 1), 'MANIFEST_TOO_LARGE'],
    [Buffer.from([0xC3, 0x28]), 'INVALID_MANIFEST'],
  ]) {
    const cwd = await project(t, contents)
    const result = await invoke(cwd)
    assert.equal(result.kind, 'error')
    assert.equal(JSON.parse(result.text).error.code, code)
  }
})

test('does not traverse linked files or treat directories as lockfiles', async t => {
  const root = await project(t, { packageManager: 'npm@11.1.0', scripts: { build: 'tsc' } })
  await mkdir(join(root, 'package-lock.json'))
  const result = JSON.parse((await invoke(root)).text)
  assert.deepEqual(result.lockfiles, [])
  assert.deepEqual(result.skippedLockfiles, ['package-lock.json'])
  assert.equal(result.checks.find(item => item.script === 'build').command, null)
  const linked = await project(t, undefined)
  try {
    await symlink(join(root, 'package.json'), join(linked, 'package.json'), 'file')
  } catch (error) {
    if (['EPERM', 'EACCES', 'ENOTSUP'].includes(error.code)) {
      t.diagnostic('此系统权限不允许创建文件符号链接，已完成锁文件目录测试。')
      return
    }
    throw error
  }
  assert.equal(JSON.parse((await invoke(linked)).text).error.code, 'UNSUPPORTED_MANIFEST')
})

test('rejects path arguments and missing or relative workspace declarations', async () => {
  assert.match((await invoke(undefined, '../other-project')).text, /用法/)
  for (const cwd of [undefined, './relative', '\\\\server\\share']) {
    assert.equal(JSON.parse((await invoke(cwd)).text).error.code, 'NO_LOCAL_WORKSPACE')
  }
})

test('honors cancellation from the command adapter', async () => {
  const signal = AbortSignal.abort(new Error('cancelled by adapter'))
  await assert.rejects(invoke(undefined, '', signal), /cancelled by adapter/)
})
