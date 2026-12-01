import { inspectProject, ProjectCheckError } from './inspect.js'
import { formatReport } from './report.js'

export const name = 'dsh-project-check'
export const inject = ['commands']

export function apply(ctx) {
  // Cordis disposes registrations made through this context when the bundle unloads.
  ctx.commands.register({
    definitionId: 'dsh-project-check/project-check',
    name: 'project-check',
    description: '检查当前 Node.js 项目的包管理器、锁文件和验证脚本',
    input: { hint: '[--json]' },
    handler: runProjectCheck,
  })
}

async function runProjectCheck({ agent, rawInput, signal }) {
  const arg = rawInput.trim()
  if (arg !== '' && arg !== '--json') {
    return { kind: 'error', text: '用法：/project-check [--json]（使用当前会话目录）' }
  }

  try {
    const report = await inspectProject(agent.session.header.cwd, signal)
    const text = arg === '--json' ? JSON.stringify(report, null, 2) : formatReport(report)
    return { kind: 'success', text }
  } catch (error) {
    if (signal?.aborted) throw error
    if (!(error instanceof ProjectCheckError)) throw error
    const text = arg === '--json'
      ? JSON.stringify({ schemaVersion: 1, error: { code: error.code, message: error.message } }, null, 2)
      : error.message
    return { kind: 'error', text }
  }
}
