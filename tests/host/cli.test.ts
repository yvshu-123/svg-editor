import { spawnSync } from 'node:child_process';
import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';

const entry = fileURLToPath(new URL('../../src/index.ts', import.meta.url));
const tsx = createRequire(import.meta.url).resolve('tsx/cli');
let workspace: string;

beforeEach(() => {
  workspace = mkdtempSync(join(tmpdir(), 'svg-host-'));
  mkdirSync(join(workspace, 'config'));
});

afterEach(() => {
  vi.unstubAllEnvs();
  rmSync(workspace, { recursive: true, force: true });
});

function fixture(path: string, content: string): void {
  const target = join(workspace, 'config', path);
  mkdirSync(dirname(target), { recursive: true });
  writeFileSync(target, content);
}

function run(config: string, ...commands: string[]) {
  return runWithNodeArgs([], config, ...commands);
}

function runWithNodeArgs(nodeArgs: string[], config: string, ...commands: string[]) {
  fixture('plugins.json', config);
  const env = { ...process.env };
  delete env.SVGFRAME_PLUGINS;
  const result = spawnSync(process.execPath, [tsx, ...nodeArgs, entry, '--config', 'config/plugins.json'], {
    cwd: workspace,
    env,
    encoding: 'utf8',
    input: [...commands, 'quit', ''].join('\n'),
    timeout: 10_000,
  });
  if (result.error) throw result.error;
  expect(result.status, result.stderr).toBe(0);
  return { stdout: result.stdout, stderr: result.stderr };
}

const rect = 'create rect r 0 0 10 10 red';

it('按配置位置解析 ESM 包和相对路径、透传 options 并按顺序等待激活', () => {
  fixture('disabled.mjs', `
    import { writeFileSync } from 'node:fs';
    writeFileSync('disabled-loaded', '');
    export default { activate() {} };
  `);
  fixture('node_modules/@test/configured/package.json', JSON.stringify({
    name: '@test/configured', type: 'module',
    exports: { import: './plugin.mjs', require: './wrong.cjs' },
    contributes: { commands: ['configured'] },
  }));
  fixture('node_modules/@test/configured/plugin.mjs', `
    export default {
      async activate(ctx, options) {
        await new Promise(done => setTimeout(done, 30));
        ctx.commands.register('configured', {
          name: 'configured', usage: 'configured', help: 'package fixture', requiresDocument: false,
          build: () => ({ kind: 'display', execute: () => ({ lines: [JSON.stringify(options)] }) })
        });
      }
    };
  `);
  fixture('after.mjs', `
    export default {
      name: 'after',
      activate(ctx) { ctx.commands.register('configured', {}); }
    };
  `);
  const options = { text: '保留空格 and spaces', flags: [false, null, 17] };
  const result = run(JSON.stringify({ plugins: [
    { module: './disabled.mjs', enabled: false },
    { module: '@test/configured', options },
    { module: './after.mjs' },
  ] }), 'configured', 'init', rect, 'help');
  expect(result.stderr).toBe('error: duplicate registration: commands/configured\n');
  expect(result.stdout).toContain(`svg> ${JSON.stringify(options)}\n`);
  expect(result.stdout).toContain('rect#r created');
  expect(result.stdout).toContain('package fixture');
  expect(existsSync(join(workspace, 'disabled-loaded'))).toBe(false);
});

function checkConditionalExport(exports: Record<string, string>, expected: string, nodeArgs: string[] = []) {
  const name = '@test/conditional';
  fixture(`node_modules/${name}/package.json`, JSON.stringify({ name, type: 'module', exports }));
  for (const [condition, path] of Object.entries(exports)) {
    fixture(`node_modules/${name}/${path}`, `
      export default { activate() { console.log('selected:${condition}'); } };
    `);
  }
  // 由配置目录中的原生 ESM 入口给出同一进程环境下的解析结果。
  fixture('probe.mjs', `import plugin from '${name}'; plugin.activate();`);
  const probe = spawnSync(process.execPath, [...nodeArgs, 'config/probe.mjs'], { cwd: workspace, encoding: 'utf8' });
  expect(probe.status, probe.stderr).toBe(0);
  expect(probe.stdout).toBe(`selected:${expected}\n`);
  const result = runWithNodeArgs(nodeArgs, JSON.stringify({ plugins: [{ module: name }] }), 'init');
  expect(result.stderr).toBe('');
  expect(result.stdout).toContain(probe.stdout);
}

it.skipIf(!process.features.require_module)('按 Node ESM 规则加载仅提供 module-sync 的包', () => {
  checkConditionalExport({ 'module-sync': './sync.mjs' }, 'module-sync');
});

it('NODE_OPTIONS 中的 development 条件可优先于 import', () => {
  vi.stubEnv('NODE_OPTIONS', '--conditions=development');
  checkConditionalExport({ development: './dev.mjs', import: './fallback.mjs' }, 'development');
});

it('支持重复指定的条件、短参数和带空格的条件名', () => {
  vi.stubEnv('NODE_OPTIONS', '--conditions=other -C "team preview"');
  checkConditionalExport({ 'team preview': './preview.mjs', import: './fallback.mjs' }, 'team preview');
});

it('命令行条件与 NODE_OPTIONS 一起生效，并尊重禁用的原生条件', () => {
  vi.stubEnv('NODE_OPTIONS', '--conditions=other');
  checkConditionalExport({
    'node-addons': './addons.mjs', preview: './preview.mjs', import: './fallback.mjs',
  }, 'preview', ['--no-addons', '--conditions=preview']);
});

it('逐条报告加载与激活错误，失败插件的命令不出现在同一会话的 help 中', () => {
  fixture('no-default.mjs', 'export const ignored = true;');
  fixture('mismatch.mjs', `
    export default { name: 'mismatch', contributes: { shapes: ['box'] }, activate(ctx) {
      ctx.commands.register('leak-mismatch', {});
    }};
  `);
  fixture('throws.mjs', `
    export default { name: 'throws', activate(ctx) {
      ctx.commands.register('leak-throw', {});
      throw new Error('boom');
    }};
  `);
  fixture('duplicate.mjs', `
    export default { activate(ctx) {
      ctx.commands.register('leak-duplicate', {});
      ctx.commands.register('help', {});
    }};
  `);
  fixture('valid.mjs', `
    export default { contributes: { commands: ['ready'] }, activate(ctx) {
      ctx.commands.register('ready', {
        name: 'ready', usage: 'ready', help: 'reached last plugin', requiresDocument: false,
        build: () => ({ kind: 'display', execute: () => ({ lines: ['ready-ok'] }) })
      });
    }};
  `);
  const plugins = ['missing', 'no-default', 'mismatch', 'throws', 'duplicate', 'valid']
    .map(name => ({ module: `./${name}.mjs` }));
  const leaked = ['leak-mismatch', 'leak-throw', 'leak-duplicate'];
  const result = run(JSON.stringify({ plugins }), 'help', ...leaked, 'ready');
  expect(result.stderr).toBe([
    'error: plugin not found: ./missing.mjs',
    'error: plugin has no default export: ./no-default.mjs',
    'error: plugin manifest mismatch: mismatch (declared: box, registered: )',
    'error: plugin failed to activate: throws (boom)',
    'error: duplicate registration: commands/help',
    '',
  ].join('\n'));
  const help = result.stdout.split(/^svg> /m)[1];
  expect(help).toContain('reached last plugin');
  for (const name of leaked) {
    expect(help).not.toContain(name);
    expect(result.stdout).toContain(`svg> error: unknown command: ${name}\n`);
  }
  expect(result.stdout).toContain('svg> ready-ok\n');
});

it('对四类贡献分别识别多注册和少注册', () => {
  const plugins: { module: string }[] = [];
  const errors: string[] = [];
  for (const category of ['shapes', 'commands', 'decorators', 'attributes']) {
    for (const declaredOnly of [true, false]) {
      const name = `${category}-${declaredOnly ? 'declared' : 'registered'}`;
      const declared = declaredOnly ? ['item'] : [];
      const register = declaredOnly ? '' : `ctx.${category}.register('item', {});`;
      fixture(`${name}.mjs`, `export default {
        name: '${name}', contributes: { ${category}: ${JSON.stringify(declared)} },
        activate(ctx) { ${register} }
      };`);
      plugins.push({ module: `./${name}.mjs` });
      errors.push(`error: plugin manifest mismatch: ${name} (declared: ${declared.join()}, registered: ${declaredOnly ? '' : 'item'})`);
    }
  }
  expect(run(JSON.stringify({ plugins }), 'help').stderr).toBe(errors.join('\n') + '\n');
});

it('模块存在但其依赖缺失时报告加载失败', () => {
  fixture('broken.mjs', "import './missing-dependency.mjs';");
  const result = run(JSON.stringify({ plugins: [{ module: './broken.mjs' }] }), 'init');
  expect(result.stderr).toMatch(/^error: plugin failed to activate: \.\/broken\.mjs \(/);
  expect(result.stdout).toContain('canvas 800x600 created');
});

it('显式关闭内置图形后仅有配置中的图形可用', () => {
  const rectModule = fileURLToPath(new URL('../../plugins/shape-rect/src/index.ts', import.meta.url));
  const config = { includeBuiltinShapes: false, plugins: [{ module: rectModule }] };
  const result = run(JSON.stringify(config), 'init', rect, 'create circle c 5 5 4');
  expect(result.stderr).toBe('');
  expect(result.stdout).toContain('rect#r created');
  expect(result.stdout).toContain('error: unknown shape type: circle (is the plugin loaded?)');
});

it.each([
  ['坏 JSON', '{invalid'],
  ['plugins 不是数组', '{"plugins":{}}'],
  ['模块项缺 module', '{"includeBuiltinShapes":false,"plugins":[{"module":"./never-import.mjs"},{}]}'],
])('%s 时只报一次配置错误，默认图形仍可创建并保存', (_label, config) => {
  const result = run(config, 'init 40 30', rect, 'save saved.svg');
  expect(result.stderr).toBe('error: invalid plugin config\n');
  expect(result.stdout).toContain('rect#r created');
  expect(result.stdout).toContain('saved to saved.svg (1 elements)');
  expect(readFileSync(join(workspace, 'saved.svg'), 'utf8')).toContain('<rect id="r"');
});
