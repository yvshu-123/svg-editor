# 命令与标签插件验收记录

日期：2026-12-03

## 范围

实现 `stats`、`dir`、目录访问端口与 Node/内存适配器、`modified-star` 和 `(box)` 两个树标签。插件实现仅通过 `CommandPlugin`、`TreeDecorator`、`PluginContext` 与 `DirectoryLister` 工作；`src/` 未改动。使用 `plugins/commands-decorators.config.json` 可由现有加载器装配四个插件。

## 验证

- 插件专用 Vitest 覆盖 stats 混合树/空文档/历史不变；dir 空目录、错误后继续使用、无文档运行、历史不变、确定排序、真实临时目录及符号链接；标签独立状态、标签组合、保存/再编辑/撤销回保存点。
- 插件专用配置运行 `node_modules/vitest/vitest.mjs run --config plugins/vitest.config.ts`：213 个测试通过。
- 独立插件类型检查 `tsc --noEmit -p plugins/tsconfig.json`、项目类型检查 `tsc --noEmit -p tsconfig.json` 均通过。
- 完整项目回归 `vitest.mjs run`：25 个测试文件、201 个测试通过。
- 使用真实 CLI `tsx src/index.ts --config plugins/commands-decorators.config.json` 验证插件加载、帮助追加、免文档 `dir`、统计、编辑星号及保存清除星号。
- 真实临时目录包含两个目录、两个普通文件（含隐藏文件）和指向目录的符号链接；另测真实路径读取失败后继续执行 `help`。
- 单独启用 box 标签、单独启用 modified-star、同时启用两者及不启用装饰器的树输出均有覆盖；基础无装饰树由原有 acceptance/formatter 测试固定断言。
- `git diff --check` 通过，`git diff --quiet HEAD -- src` 通过，标签源码未发现模块级 Set。尚未创建本任务提交，因此任务文档中以 `C^` 为基准的提交范围判据需提交后复核。

## 一致性自查

- stats 遍历 `document.children`，仅把 `acceptsChildren()` 节点统计为容器，不统计 SVG root。
- dir 按目录优先及名字码点顺序输出；命令不读取或改变画布，也不进入 undo/redo。
- 标签状态存在实例字段，订阅成功变更事件；快照/层级/拼接契约记录在 [tree ADR](../parts/tree-adr.md)。
- 目录端口角色映射记录在 [dir 适配器说明](../parts/dir-adapter.md)。
