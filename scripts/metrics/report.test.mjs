import assert from 'node:assert/strict';
import { execFileSync, spawnSync } from 'node:child_process';
import { mkdtempSync, mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import test from 'node:test';
import { fileURLToPath } from 'node:url';

const script = fileURLToPath(new URL('./report.mjs', import.meta.url));

test('历史指标区分源码、配置与排除路径，且与工作树无关', (t) => {
  const repo = mkdtempSync(join(tmpdir(), 'svg-host-metrics-'));
  t.after(() => rmSync(repo, { recursive: true, force: true }));
  const git = (...args) => execFileSync('git', args, { cwd: repo, stdio: 'pipe' });
  const write = (path, data) => {
    mkdirSync(dirname(join(repo, path)), { recursive: true });
    writeFileSync(join(repo, path), data);
  };
  const run = (...args) => execFileSync(process.execPath, [script, ...args], { cwd: repo });

  git('init');
  git('config', 'user.name', 'Metrics test');
  git('config', 'user.email', 'test@example.invalid');
  git('config', 'commit.gpgsign', 'false');
  write('src/runtime.ts', 'export const f = () => "if && ?";\n');
  write('src/old.ts', '// Removed in the target\n');
  git('add', '.');
  git('commit', '-m', 'baseline');
  git('tag', 'final');
  const missing = spawnSync(process.execPath, [script], { cwd: repo, encoding: 'utf8' });
  assert.equal(missing.status, 1);
  assert.match(missing.stderr, /p2/);

  rmSync(join(repo, 'src/old.ts'));
  write('src/runtime.ts', [
    'type Choice<T> = T extends true ? 1 : 2;',
    'export function f(x: number) {',
    '  if (x && x > 2) return x ? "while" : "for";',
    '  switch (x) { case 1: return "catch"; default: return 0; }',
    '}',
  ].join('\n'));
  write('plugins/alpha/src/index.ts', 'export const plugin = { activate() {} };\n');
  write('plugins/alpha/package.json', '{\n  "name": "alpha"\n}\n');
  write('plugins.config.json', '{}\n');
  write('src/host/empty.ts', '');
  for (const path of ['plugins/dsh-demo/src/index.ts', 'plugins/alpha/dist/index.js',
    'plugins/alpha/node_modules/x/index.js', 'src/runtime.test.ts', 'src/model.d.ts',
    'vscode-extension/src/extension.ts']) write(path, 'ignored');
  git('add', '-A');
  git('commit', '-m', 'target');
  git('tag', 'p2');
  write('src/runtime.ts', 'unparsable worktree text {');
  run();
  const report = readFileSync(join(repo, 'docs/metrics/report.md'), 'utf8');

  assert.match(report, /\| 内核 \| 2 \| 5 \| 3 \| 0 \| 0 \| 1 \| 5 \| 4 \|/);
  assert.match(report, /\| 合计 \| 2 \| 6 \| 4 \| 0 \| 4 \| 1 \| 6 \| 5 \|/);
  assert.match(report, /src\/old\.ts[^\n]+\| 1 \| — \|/);
  assert.doesNotMatch(report, /index\.js|runtime\.test|model\.d\.ts|dsh-demo|extension\.ts/);
  run('HEAD^', 'HEAD', 'second');
  assert.equal(readFileSync(join(repo, 'second/report.md'), 'utf8'), report);
});
