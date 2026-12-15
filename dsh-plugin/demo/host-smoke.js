import assert from 'node:assert/strict'
import { createRequire } from 'node:module'
import { resolve, join } from 'node:path'
import { pathToFileURL } from 'node:url'

const [hostRoot, installedEntry, projectRoot, emptyDirectory] = process.argv.slice(2)
if (!hostRoot || !installedEntry || !projectRoot || !emptyDirectory) {
  console.error('node demo/host-smoke.js <dsh-host-dir> <installed-entry> <project-root> <empty-dir>')
  process.exit(2)
}

const hostRequire = createRequire(join(resolve(hostRoot), 'package.json'))
const fromHost = name => import(pathToFileURL(hostRequire.resolve(name)).href)
const { Context } = await fromHost('@deepseek-ai/cordis')
const { default: SessionStore } = await fromHost('@deepseek-ai/dsh-session')
const { default: CommandRuntime } = await fromHost('@deepseek-ai/dsh-commands')
const plugin = await import(pathToFileURL(resolve(installedEntry)).href)

const ctx = new Context()
const store = await ctx.plugin(SessionStore)
const commands = await ctx.plugin(CommandRuntime)
const mounted = await ctx.plugin(plugin)
const agentFor = cwd => {
  const session = ctx.sessions.create(undefined, { meta: { cwd: resolve(cwd) } })
  return { id: session.id, session }
}
const run = (agent, line) => ctx.commands.execute(agent, line, [], new AbortController().signal)

try {
  const agent = agentFor(projectRoot)
  const emptyAgent = agentFor(emptyDirectory)
  assert.equal(ctx.commands.find(agent, 'project-check')?.name, 'project-check')
  const result = await run(agent, '/project-check --json')
  assert.equal(result?.result.kind, 'success')
  const report = JSON.parse(result.result.text)
  assert.ok(report.checks.find(check => check.script === 'test')?.command)
  console.log('安装包注册成功')
  console.log('真实命令服务返回：' + report.checks.find(check => check.script === 'test').command)
  const badArg = await run(agent, '/project-check --fix')
  assert.equal(badArg?.result.kind, 'error')
  assert.match(badArg.result.text, /用法/)
  console.log('参数错误按预期返回')
  const noFile = await run(emptyAgent, '/project-check --json')
  assert.equal(noFile?.result.kind, 'error')
  assert.equal(JSON.parse(noFile.result.text).error.code, 'MISSING_MANIFEST')
  console.log('切换到空工作区后报告缺少清单')
  assert.deepEqual(agent.session.snapshotEvents()
    .filter(event => event.type.startsWith('command/')).map(event => event.type),
    ['command/run', 'command/done', 'command/run', 'command/done'])
  console.log('会话记录 command/run 和 command/done')
  await mounted.dispose()
  assert.equal(ctx.commands.find(agent, 'project-check'), undefined)
  console.log('卸载后命令消失')
} finally {
  await mounted.dispose()
  await commands.dispose()
  await store.dispose()
}
