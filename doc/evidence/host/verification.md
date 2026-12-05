# 陈智凯 · 装配与判据验收记录

2026-12-02 从 GitHub 重新克隆 `feat/host`，在空依赖目录下用 Node.js 24.22.3、npm 11.19.1 和 Git Bash 执行验收。完整运行结束时工作树干净。另从 `final` 独立安装依赖并通过其原有 188 项测试。

```bash
git clone --branch feat/host https://github.com/yvshu-123/svg-editor.git
cd svg-editor
bash scripts/verify/all.sh
```

| 验收项 | 实测结果 |
| --- | --- |
| H1 按序装配 | 配置位于工作目录的子目录。插件从该目录旁的 `node_modules` 命中 ESM 的 `import` 导出，接收到含中文、空格和嵌套数组的参数。后一插件在前一插件异步完成后才触发重名错误。禁用的缺失模块无报错。 |
| H2 声明校验 | 四类贡献各测一次多注册、一次少注册，逐条核对错误文案。 |
| H3 失败回滚 | 逐字核对缺模块、缺默认导出、清单不一致、激活抛错、重复注册。失败项的暂存命令在同一会话的 `help` 中消失，后续插件的命令仍可执行。存在的模块缺少依赖时进入求值失败路径。 |
| H4 配置回退 | 坏 JSON、非数组的 `plugins` 和缺 `module` 的条目均只报告一次配置错误。三次都成功执行 `init`、`create rect`、`save`，并核实保存文件含有该矩形。 |
| H5 字节比较 | 禁用新增插件后，旧会话的 stdout、stderr、`demo.svg`、`flowchart.svg` 与实际执行 `final` 的结果逐字节相同。代码与配置两种装配也通过同一比较。另分别创建、显示和保存六种基础图形，输出及 `six.svg` 完全相同。 |
| H6 一键判据 | 类型检查通过，26 个测试文件共 209 项通过。临时提交增加命令插件，`src/` 差异为空，启用时命令输出 `probe activated`，禁用时报未知命令。对加载器的静态导入和动态导入调用做了源码复核。 |
| H7 指标复现 | 独立指标测试 1 项通过。两次从空输出目录重算得到相同字节。另从归档报告所记的两个完整 SHA 重建，与 Git 已提交的报告逐字节相同。 |

覆盖率单独运行 `npm run coverage`。行覆盖率为 91.92%，函数覆盖率为 92.28%，均通过仓库门槛。

## 插件提交判据的正反例

在临时仓库分别提交插件源码和包清单，检查补齐清单的提交，判据通过。对仓库历史运行下列命令，检查器列出 `src/host/PluginLoader.ts` 和 `src/index.ts` 的变更并以 1 退出。拼错包路径也会失败。 [判据脚本](../../../scripts/verify/plugin-diff.sh)

```bash
bash scripts/verify/plugin-diff.sh 8509c88 plugins/shape-rect
```

团队的 `p2` 标签和 `box`、命令、树标签包尚待集成。本次保存的指标以装配实现提交 `6b8b95f` 为目标。 [指标报告](../../../docs/metrics/report.md) · [复跑方法](../../parts/host.md)
