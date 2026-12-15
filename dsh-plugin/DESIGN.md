# 设计说明

## 使用场景

开发者把组员的 Node.js 仓库交给 dsh 协助维护时，需要先确认包管理器和验证入口。任务说明、脚本字段和锁文件可能给出不同信息。插件把核对过程固化成一个随会话目录变化的命令。

## 与 dsh 的接口

| 层 | 职责 |
| --- | --- |
| package.json 与 cordis.patch.yml | 声明宿主 bundle、浏览器入口和版本要求 |
| src/index.js | 注入 commands，通过 ctx.commands.register 注册 project-check。取接收命令的 agent.session.header.cwd，处理参数和取消信号 |
| src/client.js | 通过 dsh 的命令界面扩展点让不带参数的指令直接执行。将 command/run 显示为一条指令，让空白会话打开聊天视图，由 dsh 自带的命令组件显示报告 |
| src/inspect.js | 检查根目录和清单，采集锁文件证据并作出判断 |
| src/report.js | 把同一份结果转换成中文报告。--json 直接输出结构化对象 |

运行路径为 Web 命令提交、dsh 命令服务、插件处理器、项目检查、界面结果。宿主拥有会话和命令生命周期，安装包通过 bundle 扩展点贡献命令。当前 dsh 版本使用 dsh.bundle 声明加载入口。Cordis 上下文管理注册和卸载。命令服务负责记录 command/run 和 command/done，插件没有持久化状态或额外日志文件。

## 包管理器判断

| 证据 | 判断 | 命令建议 |
| --- | --- | --- |
| 声明与唯一锁文件类型一致 | confirmed | 用该包管理器 |
| 只有有效声明 | declared-only | 用声明的包管理器，并提示缺锁文件 |
| 只有一种普通锁文件 | lockfile-only | 推断包管理器，提示固定版本 |
| 声明与锁文件不一致 | declaration-mismatch | 暂停建议 |
| 强制的 devEngines.packageManager 排除了声明或锁文件指向的管理器，或其版本范围排除了固定版本 | dev-engines-mismatch | 暂停建议 |
| DevEngines 对象的精确版本决定了所用管理器，但锁文件来自另一种工具 | dev-engines-mismatch | 暂停建议 |
| devEngines.packageManager 格式无效 | invalid-dev-engines | 暂停建议 |
| 有多种包管理器锁文件 | conflicting-lockfiles | 暂停建议 |
| 声明不可识别或无证据 | invalid-declaration / undetermined | 暂停建议 |

npm-shrinkwrap.json 和 package-lock.json 属于同一种包管理器。bun.lock 与 bun.lockb 同理。若某个已知锁文件名指向目录或符号链接，报告提示人工确认，并暂缓给出命令。

Corepack 校验值与版本分开解析。校验值按算法和十六进制摘要长度核对，报告显示版本字段。对于 `devEngines.packageManager`，对象和备选数组均参与强制的管理器名称和版本范围判断，范围比较使用 `semver`。 `warn` 和 `ignore` 只影响约束是否阻止推荐。当顶层声明缺失时，对象中的精确版本仍能决定 Corepack 所选的工具。报告根据清单做静态比较，实际安装版本由运行环境决定。

报告标出已配置、未配置和 npm 占位测试三种脚本状态。即使包管理器冲突，仍能看到脚本名称。所有命令由固定的包管理器名称和脚本名组成，输出中不包含脚本正文。

## 读取范围与失败处理

- 读取范围由当前会话目录决定，拒绝路径参数和 UNC 路径。只读取同级普通 package.json，其他文件只检查是否存在。
- 清单读入上限为 256 KiB。拒绝符号链接、无效 UTF-8、无效 JSON 和非对象内容。检测读取时文件是否被替换。
- 插件无需启动子进程或访问外部 API。命令直接返回结果，正常诊断只依赖几次本地文件检查。
- 无法检查时返回固定错误代码，例如 MISSING_MANIFEST。配置矛盾是成功完成检查后得出的结论，和读取失败区分。
- --json 成功时包含 schemaVersion、packageManager、lockfiles、skippedLockfiles 和 checks。失败时包含 schemaVersion 和 error。用于比对或留存时可以根据稳定代码判断结果，无需解析中文提示。
- 不向父目录搜索或遍历 monorepo 子包。项目脚本是否执行成功需要另行验证。

## 取舍

仅列脚本与包管理器自带的命令列表重复。将锁文件、声明和可用验证入口放在同一份报告里，可以解释为什么推荐或暂缓给命令。用原生命令服务调用时不要求模型理解项目文件，因此一份配置能得到可复现的结果。

参考 [dsh 命令注册接口](https://github.com/deepseek-ai/deepseek-harness/tree/master/packages/interaction/commands) 和 [bundle 安装说明](https://github.com/deepseek-ai/deepseek-harness/blob/master/docs/user/develop/basic/publish.md)。
