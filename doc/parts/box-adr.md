# 图形插件与 box ADR

## 包清单

| 包名 | 目录 | `contributes` |
| --- | --- | --- |
| `@svgframe/plugin-shape-rect` | `plugins/shape-rect/` | `shapes: [rect]` |
| `@svgframe/plugin-shape-circle` | `plugins/shape-circle/` | `shapes: [circle]` |
| `@svgframe/plugin-shape-ellipse` | `plugins/shape-ellipse/` | `shapes: [ellipse]` |
| `@svgframe/plugin-shape-line` | `plugins/shape-line/` | `shapes: [line]` |
| `@svgframe/plugin-shape-text` | `plugins/shape-text/` | `shapes: [text]` |
| `@svgframe/plugin-shape-group` | `plugins/shape-group/` | `shapes: [g]` |
| `@svgframe/plugin-shape-box` | `plugins/shape-box/` | `shapes: [box]`、`attributes: [box-attributes]` |

六种基础图形由组合根直接激活，属于内置插件。`box` 是新增插件，只能通过配置加载，例如 `npm run cli -- --config doc/evidence/shapes/box.plugins.json`。每个包都在自己的 `test/` 下用替身 context 测试，测试不依赖其它插件。

`create box <id> <x> <y> <w> <h> "label"` 创建一个容器。容器下有矩形 `<id>-rect` 和文本 `<id>-label`。`box` 复用 `Group` 的子节点、整体 `move` 和 `scale`，可以用 `in` 放进其它容器，也可以作为 `in` 的目标，因此能嵌套。 [BoxShape](../../plugins/shape-box/src/BoxShape.ts)、[provider 与属性处理器](../../plugins/shape-box/src/index.ts)

## ADR-1：子部件 id 由容器 id 派生

**决定**：子部件 id 固定为 `<id>-rect` 和 `<id>-label`，不走 `IdAllocator` 自动编号。

**理由**：派生 id 可预测，用户可以直接 `set n1-rect stroke red`、`tree n1-label`，读回时也能凭 id 认出部件。自动编号（如 `rect3`）不能稳定指向某个 box 的部件。

**代价**：派生出的 id 可能和已有图形冲突。处理方式：`create` 先在内存里搭好整棵子树，再由 `CreateShapeCommand` 一次 `document.add(box)`。`Document.add()` 先收集整棵子树的 id 再插入，所以冲突时报 `id already exists: n1-rect`，文档和 undo 栈都不变，不留残骸。

**文本位置**：任务书示例中，`120 100 160 60` 的文本位于 `(140,135)`。由此反推，文本相对矩形左上角偏移 `(20,35)`（左内边距 20，基线距顶 35），不放在矩形中心。常量见 `LABEL_OFFSET_X/Y`。

## ADR-2：读回时坏 box 整体拒绝，不降级

| 情况 | 结果 |
| --- | --- |
| 未装 box 插件，读到 `data-kind="box"` | 内核按 SVG 标签读回为普通 `g`，子节点保留，不报错 |
| 已装插件，部件完整 | 恢复为 `box`，部件保护重新生效 |
| 已装插件，缺 `<id>-rect` 或 `<id>-label`、部件类型不对、部件 id 重复 | 报 `invalid box components: <id>`，整次 `read` 失败，当前文档不变 |
| 文件中任意 id 重复 | 内核报 `id already exists: <id>`，整次 `read` 失败 |

**决定**：已装插件时，坏 box 拒绝整个读入，不警告降级成 `g`。

**理由**：降级会让文件在装插件和不装插件时都变成 `g`，用户无从发现文件已损坏，而且可能留下名为 `n1-rect` 却不受保护的孤儿部件。拒绝的结果是确定的，`provider.read()` 抛错后 `SvgReader` 不提交任何节点，不会出现半个 box。部件以外的额外子节点（如嵌套的 box）允许存在，因为它们本来就可以通过 `in` 合法加入。

**代价**：手工改坏的文件在装插件时打不开。需要时可以禁用插件，以普通 `g` 读入后修复。

## ADR-3：子部件保护放在部件自身的 onDetach

**决定**：`BoxShape` 构造时给两个必要部件挂上 `onDetach`，调用时抛出 `cannot detach <kind>#<id>: component of box#<boxId>`。`canUngroup()` 返回 `false`，`ungroup` 由内核报 `cannot ungroup: <id>`。

**覆盖范围**：内核在 `delete`（`Document.remove`）、换父容器（`addto`、`group` 经 `Document.moveTo`）和 `move` 前调用目标节点的 `onDetach`。因此删除、移出、单独平移部件都会被拒，命令失败后由快照回滚。整体 `move n1` 和 `delete n1` 调用的是 box 自己的钩子，允许执行。部件的 `scale`、`set` 和同容器内的 `front`/`back` 不破坏结构，所以不拦截。部件按 id 查找，不依赖子节点顺序。

**快照**：`Group.clone()` 返回的是 `Group`。`BoxShape` 覆盖 `clone()`，用克隆后的子节点重新构造 box，钩子随之重新挂上。否则 undo 走快照恢复后，box 会变成没有保护的 `g`。

**被否决的方案**：由父容器在 `Document` 中统一检查需要修改内核，违反判据 `git diff C^ C -- src/` 为空。为每种部件另写子类（如 `BoxRect`）会改变 `kind`，从而影响 `tree`、`show` 和读写。

## 属性处理器

`box-attributes` 只在目标是 `BoxShape` 且属性为 `fill` 或 `label` 时接管：`fill` 转给 `<id>-rect` 的 `fill`，`label` 转给 `<id>-label` 的 `text`。其他属性（如 `stroke`）走 `Group` 默认白名单，写在 `<g>` 上。一条 `set` 是一个 `SnapshotCommand`，undo 和 redo 都整体执行一次。`BoxShape.getAttribute()` 为回显返回内部矩形的 `fill` 和内部文本的内容。
