# dir 命令与目录适配器

`plugins/command-dir/src/DirCommand.ts` 只依赖 `DirectoryLister` 端口。该端口以 `DirEntry` 统一暴露名称和目录、文件、其他三类，不泄漏 Node 的 `Dirent`。

`NodeDirectoryLister` 使用 `readdirSync(path, { withFileTypes: true })` 映射即时子项；符号链接通过 `isSymbolicLink()` 归为文件，不调用 `stat`、不跟随链接。`MemoryDirectoryLister` 提供可控的测试替身，未配置的路径会模拟读取失败。

调用端 `command-dir` 插件在构建命令时接收目录适配器和当前目录函数，默认实现来自 `process.cwd()`。命令是 `display` 且 `requiresDocument=false`，只读当前目录，不参与文档撤销历史。输出将目录、文件分组，组内以 JavaScript `<` 码点比较升序；名字前缀严格是 `[DIR]  ` 或 `[FILE]  `，包含隐藏项、不递归。
