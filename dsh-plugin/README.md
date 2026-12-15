# DSH 项目体检

打开一个陌生的 Node.js 项目后，在 DeepSeek Harness 中输入 /project-check。插件根据项目清单和锁文件给出包管理器判断，再列出项目已配置的验证命令。发现互相矛盾的配置时，先提示核对，不给出可能用错包管理器的命令。

## 安装和试用

已验证的版本为 DeepSeek Harness 0.2.2-rc.5、Node.js 24.22.3。安装插件时会一并安装用于版本比较的 `semver` 依赖。

以下 PowerShell 命令从小组仓库根目录执行。安装前先退出正在使用该 Web profile 的 dsh 进程。

~~~powershell
Set-Location dsh-plugin
New-Item -ItemType Directory -Force -Path .artifacts | Out-Null
pnpm pack --pack-destination .artifacts
$package = (Resolve-Path -LiteralPath '.artifacts/dsh-project-check-0.1.1.tgz').Path
dsh plugin --profile web add ('file:' + ($package -replace '\\','/'))
dsh --profile web
~~~

在 Web 界面选择项目根目录作为工作区，新建会话，输入 `/project-check` 并发送。空白会话会直接显示指令和报告。在小组 SVG 仓库中，报告会根据 `package-lock.json` 推断 npm，列出 `npm run test`、`npm run typecheck`，并提示未配置 build。

- /project-check 显示中文报告。
- /project-check --json 返回带 schemaVersion 的结构化结果。
- /project-check --fix 会返回用法提示。当前会话目录决定检查范围。

卸载时先退出该 profile，执行 dsh plugin --profile web remove dsh-project-check，再重启 dsh。

## 测试与演示

在 dsh-plugin 目录先安装锁定的依赖，再运行测试和演示。测试和演示都可以在本地运行。

~~~powershell
pnpm install --frozen-lockfile
node --test test/*.test.js
node demo/replay.js
~~~

回放使用与插件相同的处理器，展示正常项目、包管理器冲突、缺少清单和参数错误。真实宿主测试见 [demo/verify-dsh.ps1](demo/verify-dsh.ps1)，结果见 [验收记录](../doc/evidence/dsh/verification.md)。

## 检查范围

插件读取当前项目根目录内的 package.json，按文件名检查同级的 npm、pnpm、Yarn、Bun 锁文件。它列出 lint、typecheck、test、test:unit、test:integration、build，能识别 npm 初始化生成的占位测试。

`packageManager` 支持 Corepack 的版本和校验值格式。插件会比较固定版本与 `devEngines.packageManager` 的强制版本范围。未声明顶层 `packageManager` 时，对象形式的 `devEngines.packageManager` 精确版本也能确定所选工具。发生冲突时，报告会提示核对并暂缓给出命令。

脚本存在只说明项目配置了入口。是否能跑通，仍取决于运行环境和依赖。插件当前仅检查单个根目录。对于 monorepo，在需要检查的包根目录另开会话。技术细节见 [设计文档](DESIGN.md)。
