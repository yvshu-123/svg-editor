import { execFileSync } from 'node:child_process';
import { mkdirSync, writeFileSync } from 'node:fs';
import { basename, join } from 'node:path';
import { parse } from '@babel/parser';

const categories = ['内核', '装配处', '插件'];
const ignoredDirectories = new Set([
  'node_modules', 'vendor', 'dist', 'build', 'out', 'coverage', 'generated',
  'test', 'tests', '__tests__', 'fixtures', '__fixtures__',
]);
const moduleRoles = {
  builtins: '内置命令的插件声明与激活',
  cli: '终端输入、命令分发与结果呈现',
  command: '命令执行与撤销',
  domain: 'SVG 图形及文档状态',
  host: '运行时插件装配',
  io: '文件访问与 SVG 读写',
  kernel: '扩展点、注册事务与插件上下文',
  ports: '读写与渲染接口',
  shapes: '按图形类型创建实例',
  shared: '错误与数字格式公用逻辑',
};

const fileRoles = {
  AttributeService: '选择属性处理器并修改图形属性',
  Command: '命令执行与撤销接口', CommandHistory: '维护撤销栈和重做栈',
  CommandRegistry: '按名称查找命令并校验调用', Document: '维护画布、图形树与 ID 索引',
  FileSystemPort: '抽象文件读写', HelpComposer: '汇总已注册命令的帮助',
  HelpText: '内置命令帮助文本', IdAllocator: '分配唯一图形 ID',
  LineTokenizer: '解析命令行参数', NodeFileSystem: '对接 Node 文件系统',
  PluginContext: '提供注册表、文档、事件与激活事务', PluginLoader: '按配置加载插件并处理失败',
  ManifestCheck: '校验清单声明与实际注册', Registry: '暂存与提交注册项并检测重名',
  Repl: '执行交互命令并输出结果', ShowFormatter: '格式化图形详情',
  SnapshotCommand: '用文档快照支持可撤销的编辑', SvgReader: '解析 SVG 并构建文档',
  SvgWriter: '把文档序列化为 SVG', TreeFormatter: '格式化图形树并追加标签',
};

function describe(path) {
  const [root, module] = path.split('/');
  const name = basename(path);
  if (path.split('/').some((part) => ignoredDirectories.has(part))) return;
  if (root === 'plugins' && /^dsh(?:-|$)/.test(module)) return;
  if (path === 'plugins.config.json') return ['装配处', '配置装配的插件顺序与参数'];
  if (root === 'plugins' && name === 'package.json') return ['插件', module + ' 包清单'];
  if (!/\.[cm]?[jt]sx?$/.test(name) || /\.(?:test|spec|d)\.[cm]?[jt]sx?$/.test(name)) return;
  if (root === 'plugins') return ['插件', module + (name === module ? ' 公用实现' : ' 插件实现')];
  if (root !== 'src') return;
  if (path === 'src/index.ts') return ['装配处', 'CLI 入口与组合根'];
  const category = module === 'builtins' ? '插件' : module === 'host' ? '装配处' : '内核';
  const stem = name.split('.')[0];
  const role = fileRoles[stem] ?? (moduleRoles[module] ?? 'CLI 运行时实现') + '（' + stem + '）';
  return [category, role];
}

// McCabe-style sum over implemented routines; top-level decisions also count.
const routines = new Set(['FunctionDeclaration', 'FunctionExpression', 'ArrowFunctionExpression',
  'ObjectMethod', 'ClassMethod', 'ClassPrivateMethod']);
const decisions = new Set(['IfStatement', 'ForStatement', 'ForInStatement', 'ForOfStatement',
  'WhileStatement', 'DoWhileStatement', 'CatchClause', 'ConditionalExpression', 'LogicalExpression']);

function complexity(node) {
  let count = Number((routines.has(node.type) && !!node.body) || decisions.has(node.type)
    || (node.type === 'SwitchCase' && node.test !== null)
    || (node.type === 'AssignmentExpression' && ['&&=', '||=', '??='].includes(node.operator)));
  for (const child of Object.values(node)) {
    if (Array.isArray(child)) {
      for (const item of child) if (item?.type) count += complexity(item);
    } else if (child?.type) {
      count += complexity(child);
    }
  }
  return count;
}

function git(args, cwd) {
  return execFileSync('git', args, { cwd, encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'] });
}

function resolveCommit(ref, root) {
  try {
    return git(['rev-parse', '--verify', '--end-of-options', ref + '^{commit}'], root).trim();
  } catch {
    throw new Error('找不到 Git 提交 ' + ref + '。可显式传入两个已存在的 ref。');
  }
}

function readSnapshot(commit, root, cache) {
  const files = new Map();
  const entries = git(['ls-tree', '-rz', '--full-tree', commit, '--', 'src', 'plugins', 'plugins.config.json'], root);
  for (const entry of entries.split('\0').filter(Boolean)) {
    const tab = entry.indexOf('\t');
    const [mode, , oid] = entry.slice(0, tab).split(' ');
    const path = entry.slice(tab + 1);
    const description = describe(path);
    if (!description || !mode.startsWith('100')) continue;

    const isConfig = path.endsWith('.json');
    const kind = isConfig ? 'json' : path.split('.').pop();
    const key = oid + ':' + kind;
    if (!cache.has(key)) {
      const source = git(['cat-file', 'blob', oid], root);
      const lines = source ? source.replace(/\n$/, '').split('\n').length : 0;
      let cc = 0;
      if (!isConfig) {
        const plugins = ['typescript'];
        if (kind.endsWith('x')) plugins.push('jsx');
        try {
          cc = complexity(parse(source, { sourceType: 'unambiguous', plugins, attachComment: false }).program);
        } catch (error) {
          throw new Error(commit + ':' + path + ' — ' + error.message);
        }
      }
      cache.set(key, { lines: isConfig ? 0 : lines, config: isConfig ? lines : 0, cc });
    }
    const [category, role] = description;
    files.set(path, { category, role, ...cache.get(key) });
  }
  return files;
}

function total(snapshot, category) {
  const sum = { lines: 0, config: 0, cc: 0 };
  for (const file of snapshot.values()) {
    if (category && file.category !== category) continue;
    sum.lines += file.lines;
    sum.config += file.config;
    sum.cc += file.cc;
  }
  return sum;
}

function tableRow(cells) {
  return '| ' + cells.map((cell) => String(cell).replaceAll('|', '\\|')).join(' | ') + ' |';
}

function summaryRow(label, base, target) {
  return tableRow([label, base.lines, target.lines, target.lines - base.lines, base.config, target.config,
    base.cc, target.cc, target.cc - base.cc]);
}

function report(baseCommit, targetCommit, base, target) {
  const rows = [
    '# CLI 重构指标', '',
    '基线提交 `' + baseCommit + '`，目标提交 `' + targetCommit + '`。两个快照均直接读取 Git blob。',
    '',
    '## 分类与增量', '',
    '| 类别 | 基线 LOC | 目标 LOC | LOC 增量 | 基线配置行 | 目标配置行 | 基线 CC | 目标 CC | CC 增量 |',
    '| --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: |',
  ];
  for (const category of categories) rows.push(summaryRow(category, total(base, category), total(target, category)));
  rows.push(summaryRow('合计', total(base), total(target)), '',
    '## 统计口径', '',
    '- LOC 统计 CLI 运行时 JS/TS 源文件的物理行数，含空行与注释。JSON 配置与插件清单的物理行数单列。',
    '- 装配处包括 `src/index.ts`、`src/host/` 和根插件配置。插件包括 `plugins/` 和 `src/builtins/` 的内置命令声明。其余 `src/` 运行时代码归入内核。',
    '- 第一部分 VS Code 扩展、第三部分 dsh、测试、类型声明文件、依赖和构建产物均排除在 CLI 指标外。',
    '- CC 以 Babel 解析的 AST 为准。每个有实现的函数或方法计 1。每个 if、循环、非 default 的 case、catch、三元表达式、短路逻辑表达式和短路赋值各加 1。模块顶层按相同规则统计分支，类型声明、注释和字符串不产生分支。增量为目标减基线。',
    '',
    '## 文件与职责', '',
    '列出两次快照路径的并集。缺失以「—」标记。行数列对 JS/TS 显示 LOC，对 JSON 显示配置行。',
    '', '| 路径 | 类别 | 职责 | 基线行数 | 目标行数 | 基线 CC | 目标 CC | CC 增量 |',
    '| --- | --- | --- | ---: | ---: | ---: | ---: | ---: |');
  const paths = new Set([...base.keys(), ...target.keys()]);
  for (const path of [...paths].sort()) {
    const before = base.get(path);
    const after = target.get(path);
    const { category, role } = after ?? before;
    rows.push(tableRow(['`' + path + '`', category, role,
      before ? before.lines + before.config : '—', after ? after.lines + after.config : '—',
      before?.cc ?? '—', after?.cc ?? '—', (after?.cc ?? 0) - (before?.cc ?? 0)]));
  }
  return rows.join('\n') + '\n';
}

try {
  if (process.argv.length > 5) throw new Error('用法：node scripts/metrics/report.mjs [基线ref] [目标ref] [输出目录]');
  const [baseRef = 'final', targetRef = 'p2', outDir] = process.argv.slice(2);
  const root = git(['rev-parse', '--show-toplevel']).trim();
  const base = resolveCommit(baseRef, root);
  const target = resolveCommit(targetRef, root);
  const cache = new Map();
  const result = report(base, target, readSnapshot(base, root, cache), readSnapshot(target, root, cache));
  const directory = outDir ?? join(root, 'docs', 'metrics');
  mkdirSync(directory, { recursive: true });
  writeFileSync(join(directory, 'report.md'), result);
} catch (error) {
  console.error(error.message);
  process.exitCode = 1;
}
