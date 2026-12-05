# 图形插件验收记录

2026-12-03 在 `feat/shapes` 上复验，基线为 `main`（`12fdff8`）。

## 类型检查与测试

```bash
npm run typecheck && npm test
npx vitest run plugins/shape-box
```

`npm test`：33 个测试文件、237 项全部通过（基线 25 个文件、201 项，只增不改）。`npx vitest run plugins/shape-box`：2 个文件、13 项通过。`plugins/shape-box` 的两个测试文件分别是替身 context 单元测试和在真实内核上回放的会话测试。

## Phase 1 回归

```bash
SVGFRAME_PLUGINS=none npm run cli < doc/transcript/cli-1.txt | diff - doc/transcript/cli-1.expected
```

`diff` 为空。

## box 会话

```bash
npm run cli -- --config doc/evidence/shapes/box.plugins.json < doc/evidence/shapes/box-session.txt
```

输出见 [box-session.out](box-session.out)：

- 先占用 `n1-rect` 再 `create box n1`，报 `id already exists: n1-rect`，`tree` 无残骸。
- `tree` 显示 `box#n1` → `rect#n1-rect` / `text#n1-label`，文本位于 `(140,135)`。
- `in scene` 放入 `g`，`in n1` 在 box 内嵌套 box，`move n1` 带动全部子孙。
- `set n1 fill`、`set n1 label` 各用一次 `undo` 整体回退，各用一次 `redo` 整体恢复。
- `ungroup n1`、`delete n1-rect`、`move n1-rect 10 10`、`delete n1-label` 都被拒。

会话保存的文件见 [box-demo.svg](box-demo.svg)，其中容器写为 `<g id="n1" data-kind="box">`。

## 装与不装插件读回

以下命令都在仓库根目录执行，干净检出即可复现。box 会话会把 `box-demo.svg` 写回本目录，读回输入也按仓库根目录引用这份样例：

```bash
npm run cli -- --config doc/evidence/shapes/box.plugins.json < doc/evidence/shapes/box-read.txt
SVGFRAME_PLUGINS=none npm run cli < doc/evidence/shapes/box-read.txt
```

装插件时读回 `box#n1`（[输出](box-read-installed.out)），不装时读回 `g#n1`（[输出](box-read-plain.out)），都不崩。读回输入见 [box-read.txt](box-read.txt)。

## 内核零改动

```bash
git diff C^ C -- src/ ':(exclude)plugins/shape-box'
```

`C` 是接入 box 的提交 `5297926`（`feat(shape-box): 新增 box 复合图形与属性处理器`），输出为空。该提交只新增 `plugins/shape-box/` 下的 5 个文件。
