# 插件装配与验收

## 启动 CLI

在仓库根目录用 Node.js 24 LTS 安装依赖，两种启动方式共用同一套内置命令。

```sh
npm ci
npm run cli
npm run cli -- --config plugins.config.json
```

第一条 CLI 命令按代码顺序激活六种基础图形。第二条使用示例配置，按相同顺序动态装配这六种图形。示例默认关闭 `box`、`stats`、`dir` 和两个树标签。启用标签时，`tree-box` 排在 `tree-star` 前面，修改后的节点显示为 `box#b (box) *`，保存后显示为 `box#b (box)`。 [示例配置](../../plugins.config.json)

## 配置字段

| 位置 | 字段 | 行为 |
| --- | --- | --- |
| 根对象 | `plugins` | 必填数组。从第一项到最后一项依次等待激活完成。 |
| 根对象 | `includeBuiltinShapes` | 可选布尔值。默认为 `true`，保留原有六种图形并追加插件。设为 `false` 时，图形完全由数组声明。 |
| 每项 | `module` | 必填的非空模块名或文件路径。相对路径和包名都以配置文件所在目录为起点。按 Node.js 启动条件解析包导出，包括运行时启用的 `module-sync` 以及通过命令行或 `NODE_OPTIONS` 指定的 `--conditions`、`-C`。 |
| 每项 | `enabled` | 可选布尔值。为 `false` 时跳过整项，包括模块解析与求值。 |
| 每项 | `options` | 可选 JSON 值，原样作为 `activate(ctx, options)` 的第二个参数。 |

设置 `SVGFRAME_PLUGINS=none` 可直接以 Phase 1 的内置能力启动。这个开关优先于 `--config`。

## 加载与失败处理

配置文件先整体校验，再激活任何配置项。插件使用默认导出对象的 `activate` 方法。加载器读取入口文件向上最近一级 `package.json` 的 `contributes`。缺少该声明时，读取默认导出对象的同名字段。

每个插件获得独立的注册事务。激活完成后，加载器将该事务实际注册的 `shapes`、`commands`、`decorators`、`attributes` 与声明逐类比较。每类按名称集合比较，缺省视为空集。全部匹配才提交。失败时丢弃本次暂存的注册和事件订阅，保留先前成功的插件，继续处理下一项。插件自行进行的文件写入等外部操作由插件负责。 [加载器](../../src/host/PluginLoader.ts) · [注册事务](../../src/kernel/PluginContext.ts)

| 情况 | CLI 标准错误 |
| --- | --- |
| 找不到配置指定的模块入口 | `error: plugin not found: <module>` |
| 模块缺少默认导出 | `error: plugin has no default export: <module>` |
| 声明与注册集合不同 | `error: plugin manifest mismatch: <name> (declared: …, registered: …)` |
| 入口存在但求值失败，或激活抛错 | `error: plugin failed to activate: <name> (<reason>)` |
| 同类别重复注册 | `error: duplicate registration: <category>/<name>` |
| 配置文件缺失、语法或结构错误 | `error: invalid plugin config`，随后使用默认内置能力启动 |

## 复验

在完整克隆中使用 Bash。Windows 可用 Git Bash。脚本需要 Node.js 24 LTS、npm 和 Git。

```sh
bash scripts/verify/all.sh
```

脚本运行类型检查、测试和 CLI 会话，对比 `final` 的标准输出、标准错误及保存的 SVG，并使用同一输入和工作目录比较两种装配方式。逐字节比较直接读取 CLI 输出，避开 npm 在执行脚本前打印的命令行。 [会话输入](../transcript/cli-1.txt)

默认的新增插件判据在临时克隆中添加一个可以执行的命令插件。团队插件合入后，可以指定同时具备清单和实现的首个提交，例如 `bash scripts/verify/plugin-diff.sh <提交> plugins/shape-box`。脚本检查包路径和文件，并比较该提交与父提交的 `src/`。分多次开发时，这项判据覆盖所指定的那一次提交。

## 重算指标

当前归档报告比较 `final` 与本分支的装配实现提交。安装依赖后在仓库根目录运行以下命令即可重建该报告。

```sh
node scripts/metrics/report.mjs final 6b8b95f docs/metrics
```

团队发布 `p2` 标签后，运行 `node scripts/metrics/report.mjs` 生成正式的 `final` 至 `p2` 指标。也可显式传入基线、目标和输出目录。统计范围、三类行数、圈复杂度定义及逐文件职责见[指标报告](../../docs/metrics/report.md)。
