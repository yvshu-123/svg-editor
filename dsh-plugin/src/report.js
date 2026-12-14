const ADVICE = {
  confirmed: '声明与锁文件一致。',
  'declared-only': '项目有明确声明，但缺少对应锁文件，依赖安装结果可能因环境而异。',
  'lockfile-only': '根据唯一一种锁文件推断包管理器。建议用 packageManager 固定版本。',
  'conflicting-lockfiles': '检测到多种包管理器的锁文件。请参照团队约定确认应保留哪种。',
  'declaration-mismatch': 'packageManager 声明与锁文件不一致。请先核对两者，暂不建议执行命令。',
  'dev-engines-mismatch': 'devEngines.packageManager 的要求与 packageManager 声明或锁文件不一致。请先核对配置，暂不建议执行命令。',
  'invalid-declaration': 'packageManager 声明无法识别。请检查名称、版本和可选校验值。',
  'invalid-dev-engines': 'devEngines.packageManager 的配置格式无法识别。请先核对配置，暂不建议执行命令。',
  undetermined: '无法从项目配置和锁文件确定唯一的包管理器，请先确认团队约定。',
}

export function formatReport(report) {
  const { packageManager, lockfiles, skippedLockfiles, checks } = report
  const name = packageManager.manager ?? '待确认'
  const displayName = packageManager.version ? `${name}@${packageManager.version}` : name
  const lines = [
    'Node.js 项目体检',
    `包管理器：${displayName}`,
    `锁文件：${lockfiles.map(entry => entry.file).join('、') || '无'}`,
    ADVICE[packageManager.status],
  ]
  if (skippedLockfiles.length > 0) {
    lines.push(`这些锁文件名对应的路径不是普通文件：${skippedLockfiles.join('、')}。请人工确认。`)
  }

  const available = checks.filter(check => check.status === 'available')
  if (available.length > 0) {
    lines.push('', '可用的验证脚本')
    for (const { script, command } of available) lines.push(`  ${command ?? script}`)
  } else {
    lines.push('', '未发现可用的常见验证脚本。')
  }
  if (checks.some(check => check.status === 'placeholder')) {
    lines.push('test 仍是 npm 初始化生成的占位脚本。')
  }
  const missing = checks.filter(check => check.status === 'missing').map(check => check.script)
  if (missing.length) lines.push(`未配置：${missing.join('、')}`)
  lines.push('', '以上结果来自配置检查，未运行项目脚本。')
  return lines.join('\n')
}
