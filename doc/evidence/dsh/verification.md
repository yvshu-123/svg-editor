# DSH 项目体检验收记录

验证日期为 2026-12-01。环境为 Windows、Node.js 24.22.3、pnpm 11.25.0、dsh 0.2.2-rc.5。

| 检查 | 实际结果 |
| --- | --- |
| Node 自动测试 | 8 项通过。Windows 未授予创建文件符号链接的权限，该子断言跳过，同一测试中的锁文件目录断言通过 |
| 处理器演示 | 正常项目给出验证命令。声明与锁文件冲突时列出证据，暂缓命令建议。缺少清单和不支持的参数各有错误提示 |
| 安装与 profile 装配 | 用 pnpm pack 生成包，再用 dsh plugin 安装到独立的 Web profile。dsh --dump-config 包含 project-check |
| Web 进程启动 | 安装插件后的隔离 profile 在本机回环地址成功启动，Web 页面返回 HTTP 200 |
| 调用 | 使用刚安装的插件入口和真实 dsh 命令服务。SVG 小组仓库返回 npm run test。切换到空目录后的 session 返回 MISSING_MANIFEST |
| 命令生命周期 | 真实会话记录 command/run 和 command/done。卸载后在命令注册表找不到 project-check，profile 配置也已移除插件 |

## 复现

从小组仓库根目录执行：

~~~powershell
pnpm --dir dsh-plugin install --frozen-lockfile
node --test dsh-plugin/test/*.test.js
node dsh-plugin/demo/replay.js
~~~

如果已经有包含官方 @deepseek-ai/dsh 的 npm 项目，把该项目根目录传给脚本。脚本用临时 DSH_HOME 测试安装、装配、命令分发和卸载，无需模型 API 密钥。

~~~powershell
.\dsh-plugin\demo\verify-dsh.ps1 -DshHost '<dsh npm 项目目录>'
~~~

若需要准备验证用宿主，在新的空目录中执行以下两条命令，然后返回小组仓库目录运行验证脚本。显式安装 Cordis，并使用 hoisted 布局，使此版本的宿主包能解析其运行依赖。

~~~powershell
Set-Content -LiteralPath package.json -Value '{"name":"dsh-check-host","private":true}'
pnpm add --config.node-linker=hoisted --config.ignore-scripts=true --save-exact @deepseek-ai/dsh@0.2.2-rc.5 @deepseek-ai/cordis@4.1.0
~~~

真实命令服务测试输出：

~~~text
安装包注册成功
真实命令服务返回：npm run test
参数错误按预期返回
切换到空工作区后报告缺少清单
会话记录 command/run 和 command/done
卸载后命令消失
配置已移除插件。
~~~

四种场景的完整回放见 [demo.txt](demo.txt)。命令分发使用真实宿主服务直接调用，未手动操作浏览器界面。

## 0.1.1 空白会话复验

2026-12-13 在 Windows 上安装并运行 DeepSeek Harness 0.2.2-rc.5 的独立 Web profile。以 SVG 小组仓库为工作区，打开无历史消息的会话，输入 `/project-check` 并按一次回车，界面立即显示 npm、`package-lock.json`、`npm run typecheck` 和 `npm run test`。

同一会话随后验证了 `--json` 的结构化输出与 `--fix` 的用法提示。会话日志恰好记录三次项目体检指令，期间没有模型轮次。桌面版安装并热加载 0.1.1 后，也验证了按一次回车显示新报告。

## PR 审核问题复验

- 使用 npm 注册表提供的 pnpm 10.8.1 的 SHA-512 摘要和 `pnpm-lock.yaml` 验证，报告返回 `confirmed`，并列出 `pnpm run test`。摘要长度错误时报告返回 `invalid-declaration`。
- 使用 npm 11.9.0 复现 `devEngines.packageManager` 要求 pnpm 而目录里只有 npm 锁文件的场景。npm 在测试脚本启动前返回 `EBADDEVENGINES`。插件报告 `dev-engines-mismatch`，暂缓推荐命令。
- 12 项 Node 自动测试通过，并复验了真实 dsh 的打包安装、指令执行与卸载。

2026-12-15 用 Corepack 0.37.0 复验了版本和选择策略。固定 `pnpm@10.8.1` 与强制 `^9.0.0` 冲突时，Corepack 在脚本启动前拒绝 pnpm。只有 `devEngines.packageManager` 固定 pnpm、目录里只有 `yarn.lock` 时，`warn` 和 `ignore` 两种策略下 Corepack 都拒绝 Yarn。插件在三个场景中均报告 `dev-engines-mismatch`，暂停推荐。当前 14 项自动测试通过。
