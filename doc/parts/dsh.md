# 第三部分：DSH 项目体检插件

负责人：钟杭延

## 选题与提案

组员在接手陌生仓库时，经常先要判断用 npm 还是 pnpm，再找测试和构建命令。只看 README 容易错过实际的锁文件或脚本。目标用户是用 dsh 接手 Node.js 项目的同学。插件增加 /project-check，一次检查当前项目的包管理器声明、锁文件和验证入口。

与已有插件的区别有两点：

1. [dsh-plugin-preflight](https://github.com/AphyTOT/dsh-plugin-preflight) 面向 dsh 插件作者，检查 bundle 清单、加载补丁和宿主兼容性。本项目面向普通 Node.js 工作区，检查 packageManager 与锁文件能否互相印证。
2. [Workbench 的自定义命令](https://github.com/loadingvx/deepseek-harness-workbench-plugin) 可以复用常用提示语。本项目用 dsh 原生命令服务读取当前会话目录并执行确定的诊断规则，因此相同输入能复现结果，不依赖模型的回复。

## 设计与实现

插件通过 bundle 进入 dsh Web profile。它经 ctx.commands.register 注册命令，由当前会话选定工作目录。处理器不执行项目脚本，读取 package.json 后按锁文件证据判断是否建议验证命令。报告既可以在界面直接阅读，也支持 JSON。没有项目清单、参数错误和有冲突的项目各有独立处理路径。

小组 SVG 仓库里只有 npm 锁文件，插件会列出 npm run test 和 npm run typecheck。声明 pnpm 却只有 npm 锁文件时，报告指出矛盾并暂缓给出命令。

## 交付与验收

- [安装与演示](../../dsh-plugin/README.md)
- [接口设计与读取范围](../../dsh-plugin/DESIGN.md)
- [复现与实际验证结果](../evidence/dsh/verification.md)

插件代码保存在 dsh-plugin 目录，通过小组仓库分支交付。采用本地打包安装，未发布到插件市场。
