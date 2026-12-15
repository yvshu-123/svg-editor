import { mkdtemp, mkdir, writeFile, rm } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { apply } from '../src/index.js'

// Replay the exact command callback used in dsh without starting a model.
let run
apply({ commands: { register(command) { run = command.handler } } })

const projects = [
  ['正常项目', { packageManager: 'npm@11.1.0', scripts: { test: 'node --test', typecheck: 'tsc --noEmit' } }, 'package-lock.json', ''],
  ['包管理器冲突', { packageManager: 'pnpm@10.8.1', scripts: { test: 'vitest run' } }, 'package-lock.json', ''],
  ['缺少项目清单', null, null, ''],
  ['参数错误', null, null, '--fix'],
]

const staging = await mkdtemp(join(tmpdir(), 'dsh-project-check-demo-'))
try {
  for (const [index, [label, manifest, lockfile, input]] of projects.entries()) {
    const cwd = join(staging, String(index))
    await mkdir(cwd)
    if (manifest) await writeFile(join(cwd, 'package.json'), JSON.stringify(manifest))
    if (lockfile) await writeFile(join(cwd, lockfile), '{}')
    const result = await run({ agent: { session: { header: { cwd } } }, rawInput: input })
    if (index) console.log('')
    console.log('【' + label + '】 /project-check' + (input ? ' ' + input : ''))
    console.log(result.text)
  }
} finally {
  await rm(staging, { recursive: true, force: true })
}
