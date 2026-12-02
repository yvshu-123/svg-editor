# CLI 重构指标

基线提交 `4ec5c9e3a51bb201a5204f9a346b554b9d3ea05c`，目标提交 `6b8b95f947607ebb44e37c8c96cf7870583e607d`。两个快照均直接读取 Git blob。

## 分类与增量

| 类别 | 基线 LOC | 目标 LOC | LOC 增量 | 基线配置行 | 目标配置行 | 基线 CC | 目标 CC | CC 增量 |
| --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| 内核 | 2349 | 2514 | 165 | 0 | 0 | 487 | 527 | 40 |
| 装配处 | 39 | 221 | 182 | 0 | 16 | 2 | 68 | 66 |
| 插件 | 0 | 274 | 274 | 0 | 66 | 0 | 50 | 50 |
| 合计 | 2388 | 3009 | 621 | 0 | 82 | 489 | 645 | 156 |

## 统计口径

- LOC 统计 CLI 运行时 JS/TS 源文件的物理行数，含空行与注释。JSON 配置与插件清单的物理行数单列。
- 装配处包括 `src/index.ts`、`src/host/` 和根插件配置。插件包括 `plugins/` 和 `src/builtins/` 的内置命令声明。其余 `src/` 运行时代码归入内核。
- 第一部分 VS Code 扩展、第三部分 dsh、测试、类型声明文件、依赖和构建产物均排除在 CLI 指标外。
- CC 以 Babel 解析的 AST 为准。每个有实现的函数或方法计 1。每个 if、循环、非 default 的 case、catch、三元表达式、短路逻辑表达式和短路赋值各加 1。模块顶层按相同规则统计分支，类型声明、注释和字符串不产生分支。增量为目标减基线。

## 文件与职责

列出两次快照路径的并集。缺失以「—」标记。行数列对 JS/TS 显示 LOC，对 JSON 显示配置行。

| 路径 | 类别 | 职责 | 基线行数 | 目标行数 | 基线 CC | 目标 CC | CC 增量 |
| --- | --- | --- | ---: | ---: | ---: | ---: | ---: |
| `plugins.config.json` | 装配处 | 配置装配的插件顺序与参数 | — | 16 | — | 0 | 0 |
| `plugins/shape-circle/package.json` | 插件 | shape-circle 包清单 | — | 11 | — | 0 | 0 |
| `plugins/shape-circle/src/index.ts` | 插件 | shape-circle 插件实现 | — | 16 | — | 1 | 1 |
| `plugins/shape-ellipse/package.json` | 插件 | shape-ellipse 包清单 | — | 11 | — | 0 | 0 |
| `plugins/shape-ellipse/src/index.ts` | 插件 | shape-ellipse 插件实现 | — | 17 | — | 1 | 1 |
| `plugins/shape-group/package.json` | 插件 | shape-group 包清单 | — | 11 | — | 0 | 0 |
| `plugins/shape-group/src/index.ts` | 插件 | shape-group 插件实现 | — | 11 | — | 1 | 1 |
| `plugins/shape-line/package.json` | 插件 | shape-line 包清单 | — | 11 | — | 0 | 0 |
| `plugins/shape-line/src/index.ts` | 插件 | shape-line 插件实现 | — | 17 | — | 1 | 1 |
| `plugins/shape-rect/package.json` | 插件 | shape-rect 包清单 | — | 11 | — | 0 | 0 |
| `plugins/shape-rect/src/index.ts` | 插件 | shape-rect 插件实现 | — | 17 | — | 1 | 1 |
| `plugins/shape-support.ts` | 插件 | shape-support.ts 公用实现 | — | 22 | — | 7 | 7 |
| `plugins/shape-text/package.json` | 插件 | shape-text 包清单 | — | 11 | — | 0 | 0 |
| `plugins/shape-text/src/index.ts` | 插件 | shape-text 插件实现 | — | 16 | — | 2 | 2 |
| `src/builtins/BuiltinCommands.ts` | 插件 | 内置命令的插件声明与激活（BuiltinCommands） | — | 158 | — | 36 | 36 |
| `src/cli/CommandRegistry.ts` | 内核 | 按名称查找命令并校验调用 | 178 | 29 | 38 | 5 | -33 |
| `src/cli/HelpComposer.ts` | 内核 | 汇总已注册命令的帮助 | — | 55 | — | 13 | 13 |
| `src/cli/HelpText.ts` | 内核 | 内置命令帮助文本 | 38 | — | 0 | — | 0 |
| `src/cli/LineTokenizer.ts` | 内核 | 解析命令行参数 | 67 | 67 | 17 | 17 | 0 |
| `src/cli/Repl.ts` | 内核 | 执行交互命令并输出结果 | 101 | 100 | 26 | 22 | -4 |
| `src/cli/ShowFormatter.ts` | 内核 | 格式化图形详情 | 27 | 27 | 8 | 8 | 0 |
| `src/cli/TreeFormatter.ts` | 内核 | 格式化图形树并追加标签 | 60 | 81 | 13 | 19 | 6 |
| `src/command/Command.ts` | 内核 | 命令执行与撤销接口 | 18 | 20 | 0 | 0 | 0 |
| `src/command/CommandHistory.ts` | 内核 | 维护撤销栈和重做栈 | 69 | 78 | 14 | 16 | 2 |
| `src/command/SnapshotCommand.ts` | 内核 | 用文档快照支持可撤销的编辑 | 51 | 59 | 6 | 7 | 1 |
| `src/command/commands/AddToCommand.ts` | 内核 | 命令执行与撤销（AddToCommand） | 37 | 37 | 7 | 7 | 0 |
| `src/command/commands/CanvasCommand.ts` | 内核 | 命令执行与撤销（CanvasCommand） | 31 | 31 | 7 | 7 | 0 |
| `src/command/commands/CreateShapeCommand.ts` | 内核 | 命令执行与撤销（CreateShapeCommand） | 54 | 54 | 9 | 9 | 0 |
| `src/command/commands/DeleteShapeCommand.ts` | 内核 | 命令执行与撤销（DeleteShapeCommand） | 31 | 31 | 6 | 6 | 0 |
| `src/command/commands/GroupCommand.ts` | 内核 | 命令执行与撤销（GroupCommand） | 57 | 57 | 12 | 12 | 0 |
| `src/command/commands/HelpCommand.ts` | 内核 | 命令执行与撤销（HelpCommand） | 18 | 18 | 3 | 3 | 0 |
| `src/command/commands/InitCommand.ts` | 内核 | 命令执行与撤销（InitCommand） | 25 | 26 | 3 | 3 | 0 |
| `src/command/commands/MoveCommand.ts` | 内核 | 命令执行与撤销（MoveCommand） | 49 | 50 | 9 | 9 | 0 |
| `src/command/commands/ReadCommand.ts` | 内核 | 命令执行与撤销（ReadCommand） | 27 | 28 | 3 | 3 | 0 |
| `src/command/commands/ReorderCommand.ts` | 内核 | 命令执行与撤销（ReorderCommand） | 36 | 36 | 7 | 7 | 0 |
| `src/command/commands/SaveCommand.ts` | 内核 | 命令执行与撤销（SaveCommand） | 28 | 29 | 5 | 5 | 0 |
| `src/command/commands/ScaleCommand.ts` | 内核 | 命令执行与撤销（ScaleCommand） | 29 | 29 | 4 | 4 | 0 |
| `src/command/commands/SetAttributeCommand.ts` | 内核 | 命令执行与撤销（SetAttributeCommand） | 27 | 33 | 5 | 6 | 1 |
| `src/command/commands/ShowCommand.ts` | 内核 | 命令执行与撤销（ShowCommand） | 22 | 22 | 3 | 3 | 0 |
| `src/command/commands/TreeCommand.ts` | 内核 | 命令执行与撤销（TreeCommand） | 22 | 22 | 3 | 3 | 0 |
| `src/command/commands/UngroupCommand.ts` | 内核 | 命令执行与撤销（UngroupCommand） | 49 | 48 | 9 | 9 | 0 |
| `src/domain/Circle.ts` | 内核 | SVG 图形及文档状态（Circle） | 47 | 47 | 12 | 12 | 0 |
| `src/domain/Document.ts` | 内核 | 维护画布、图形树与 ID 索引 | 147 | 158 | 35 | 39 | 4 |
| `src/domain/Ellipse.ts` | 内核 | SVG 图形及文档状态（Ellipse） | 51 | 51 | 14 | 14 | 0 |
| `src/domain/Group.ts` | 内核 | SVG 图形及文档状态（Group） | 83 | 87 | 18 | 19 | 1 |
| `src/domain/IdAllocator.ts` | 内核 | 分配唯一图形 ID | 20 | 20 | 4 | 4 | 0 |
| `src/domain/Line.ts` | 内核 | SVG 图形及文档状态（Line） | 60 | 60 | 15 | 15 | 0 |
| `src/domain/Rect.ts` | 内核 | SVG 图形及文档状态（Rect） | 51 | 51 | 14 | 14 | 0 |
| `src/domain/Shape.ts` | 内核 | SVG 图形及文档状态（Shape） | 154 | 165 | 42 | 45 | 3 |
| `src/domain/SvgRoot.ts` | 内核 | SVG 图形及文档状态（SvgRoot） | 23 | 23 | 4 | 4 | 0 |
| `src/domain/TextShape.ts` | 内核 | SVG 图形及文档状态（TextShape） | 67 | 67 | 16 | 16 | 0 |
| `src/host/PluginLoader.ts` | 装配处 | 按配置加载插件并处理失败 | — | 149 | — | 56 | 56 |
| `src/index.ts` | 装配处 | CLI 入口与组合根 | 39 | 72 | 2 | 12 | 10 |
| `src/io/FileSystemPort.ts` | 内核 | 抽象文件读写 | 8 | 8 | 0 | 0 | 0 |
| `src/io/NodeFileSystem.ts` | 内核 | 对接 Node 文件系统 | 13 | 13 | 2 | 2 | 0 |
| `src/io/SvgReader.ts` | 内核 | 解析 SVG 并构建文档 | 152 | 210 | 43 | 59 | 16 |
| `src/io/SvgWriter.ts` | 内核 | 把文档序列化为 SVG | 78 | 79 | 14 | 15 | 1 |
| `src/kernel/AttributeHandler.ts` | 内核 | 扩展点、注册事务与插件上下文（AttributeHandler） | — | 6 | — | 0 | 0 |
| `src/kernel/AttributeService.ts` | 内核 | 选择属性处理器并修改图形属性 | — | 17 | — | 4 | 4 |
| `src/kernel/CommandPlugin.ts` | 内核 | 扩展点、注册事务与插件上下文（CommandPlugin） | — | 11 | — | 0 | 0 |
| `src/kernel/PluginContext.ts` | 内核 | 提供注册表、文档、事件与激活事务 | — | 129 | — | 22 | 22 |
| `src/kernel/Registry.ts` | 内核 | 暂存与提交注册项并检测重名 | — | 70 | — | 17 | 17 |
| `src/kernel/ShapeProvider.ts` | 内核 | 扩展点、注册事务与插件上下文（ShapeProvider） | — | 18 | — | 0 | 0 |
| `src/kernel/TreeDecorator.ts` | 内核 | 扩展点、注册事务与插件上下文（TreeDecorator） | — | 10 | — | 0 | 0 |
| `src/ports/Ports.ts` | 内核 | 读写与渲染接口（Ports） | 25 | 39 | 0 | 0 | 0 |
| `src/shapes/ShapeFactory.ts` | 内核 | 按图形类型创建实例（ShapeFactory） | 147 | 36 | 22 | 8 | -14 |
| `src/shared/AppError.ts` | 内核 | 错误与数字格式公用逻辑（AppError） | 10 | 10 | 1 | 1 | 0 |
| `src/shared/NumberFormat.ts` | 内核 | 错误与数字格式公用逻辑（NumberFormat） | 62 | 62 | 14 | 14 | 0 |
