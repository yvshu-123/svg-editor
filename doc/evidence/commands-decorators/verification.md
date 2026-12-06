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
- `git diff --check` 通过，`git diff --quiet HEAD -- src` 通过，标签源码未发现模块级 Set。首笔实现提交 `65217de` 已通过 `git diff 65217de^ 65217de -- src/` 空差异核对。

## 一致性自查

- stats 遍历 `document.children`，仅把 `acceptsChildren()` 节点统计为容器，不统计 SVG root。
- dir 按目录优先及名字码点顺序输出；命令不读取或改变画布，也不进入 undo/redo。
- 标签状态存在实例字段，订阅成功变更事件；快照/层级/拼接契约记录在 [tree ADR](../../parts/tree-adr.md)。
- 目录端口角色映射记录在 [dir 适配器说明](../../parts/dir-adapter.md)。
## 2026-12-06 · PR #3 审查修复

- 问题：保存两枚重叠顶层矩形后执行 `front a`，绘制顺序改变但节点摘要没有根层顺序信息，未显示 `*`。
- 修复：保存点与当前摘要统一记录从根层开始的同级绘制序号；序号变化的节点标记，内容和序号均未变化的同级节点保持不标记。状态继续保存在装饰器实例中，未改动 `src/`。
- 先增加三个回归用例，旧实现均因缺少星号失败；修复后通过。覆盖 `front`、`back`、撤销、重做、重新保存后清除标记、保存点更新，以及无序号变化时不误标。
- 分支全套测试（含插件）：28 个文件、216 项通过；树标签专测 7 项通过；项目及插件类型检查通过。
- 与最新 `origin/main`（`18b8d8b`）的隔离预合并版本：36 个文件、252 项通过，两项类型检查通过；Git 预合并无冲突。
- Phase 1 固定会话通过 CLI 输出逐字节对照（4576 字节）：直接启动编辑器，去掉基线中的 npm 启动横幅，并取 Git blob 避免 Windows 检出时的 CRLF 转换；实际编辑器输出与基线相同。
