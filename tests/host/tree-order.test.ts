import { existsSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { expect, it } from 'vitest';
import { loadPlugins } from '../../src/host/PluginLoader.js';
import { createCliSession } from '../support/cli.js';

const teamPlugins = existsSync('plugins/commands-decorators.config.json');

it.runIf(teamPlugins)('启用根配置中的 box 和树标签后，类型标签排在修改星号之前', async () => {
  const sample: { plugins: { module: string }[] } = JSON.parse(readFileSync('plugins.config.json', 'utf8'));
  const plugins = sample.plugins
    .filter(entry => /\/(shape-box|tree-box|tree-star)\//.test(entry.module))
    .map(entry => ({ ...entry, module: resolve(entry.module), enabled: true }));
  const directory = mkdtempSync(join(tmpdir(), 'svg-tree-order-'));
  try {
    const config = join(directory, 'plugins.json');
    writeFileSync(config, JSON.stringify({ plugins }));
    const { context, repl } = createCliSession();
    const errors: string[] = [];
    await loadPlugins(config, context, message => errors.push(message));
    expect(errors).toEqual([]);

    repl.handleLine('init');
    repl.handleLine('create box n1 120 100 160 60 "start"');
    expect(repl.handleLine('tree')).toContain('└── box#n1 (box) *');
    repl.handleLine('save saved.svg');
    expect(repl.handleLine('tree')).toContain('└── box#n1 (box)');
    repl.handleLine('set n1 label edited');
    expect(repl.handleLine('tree')).toContain('└── box#n1 (box) *');
    repl.handleLine('undo');
    expect(repl.handleLine('tree')).toContain('└── box#n1 (box)');
  } finally {
    rmSync(directory, { recursive: true, force: true });
  }
});
