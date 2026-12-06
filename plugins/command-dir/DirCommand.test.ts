import { mkdtempSync, mkdirSync, rmSync, symlinkSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { createCliSession } from '../../tests/support/cli.js';
import { MemoryDirectoryLister } from '../fs-dir/src/MemoryDirectoryLister.js';
import { NodeDirectoryLister } from '../fs-dir/src/NodeDirectoryLister.js';
import type { DirectoryLister } from '../fs-dir/src/DirectoryLister.js';
import { createDirCommandPlugin } from './src/index.js';

function sessionFor(lister: DirectoryLister, cwd = '/work') {
  const session = createCliSession();
  const plugin = createDirCommandPlugin(lister, () => cwd);
  session.context.commands.register(plugin.name, plugin);
  return session;
}

describe('dir', () => {
  it('sorts directories and files by code point, includes hidden entries and stays stable', () => {
    const session = sessionFor(new MemoryDirectoryLister().set('/work', [
      { name: 'b.txt', kind: 'file' }, { name: 'z', kind: 'other' },
      { name: 'a', kind: 'dir' }, { name: '.hidden', kind: 'file' },
      { name: 'B', kind: 'dir' }, { name: '.', kind: 'dir' }, { name: '..', kind: 'dir' },
    ]));
    const expected = ['[DIR]  B', '[DIR]  a', '[FILE]  .hidden', '[FILE]  b.txt', '[FILE]  z'];
    expect(session.repl.handleLine('dir')).toEqual(expected);
    expect(session.repl.handleLine('dir')).toEqual(expected);
    expect(session.repl.handleLine('dir extra')).toEqual(['error: usage: dir']);
  });

  it('runs without a document and leaves edit undo/redo history intact', () => {
    const fs = new MemoryDirectoryLister().set('/work', [{ name: 'item', kind: 'file' }]);
    const session = sessionFor(fs);
    expect(session.repl.handleLine('dir')).toEqual(['[FILE]  item']);
    session.repl.handleLine('init');
    session.repl.handleLine('create rect r 0 0 1 1');
    session.repl.handleLine('create circle c 2 2 1');
    session.repl.handleLine('undo');
    const canvas = session.repl.handleLine('canvas');
    const tree = session.repl.handleLine('tree');
    expect(tree).toEqual(['svg (800x600)', '└── rect#r  x=0 y=0 w=1 h=1']);
    expect(session.repl.handleLine('dir')).toEqual(['[FILE]  item']);
    expect(session.repl.handleLine('canvas')).toEqual(canvas);
    expect(session.repl.handleLine('tree')).toEqual(tree);
    expect(session.repl.handleLine('redo')).toEqual(['circle#c created']);
  });

  it('returns the cwd in a stable failure and the REPL accepts a following command', () => {
    const session = sessionFor(new MemoryDirectoryLister(), 'missing');
    expect(session.repl.handleLine('dir')).toEqual(['error: cannot read directory: missing']);
    expect(session.repl.handleLine('help')[0]).toBe('document');
  });

  it('handles empty directories and real temporary directories, including symlinks', () => {
    expect(sessionFor(new MemoryDirectoryLister().set('/work', [])).repl.handleLine('dir')).toEqual(['(empty directory)']);
    const path = mkdtempSync(join(tmpdir(), 'svg-editor-dir-'));
    try {
      mkdirSync(join(path, 'alpha-dir'));
      mkdirSync(join(path, 'beta-dir'));
      writeFileSync(join(path, '.hidden'), '');
      writeFileSync(join(path, 'z.txt'), '');
      symlinkSync(join(path, 'alpha-dir'), join(path, 'link'), 'junction');
      const result = new NodeDirectoryLister().list(path);
      expect(result.filter((entry) => entry.kind === 'dir').map((entry) => entry.name)).toEqual(['alpha-dir', 'beta-dir']);
      expect(result.find((entry) => entry.name === 'link')?.kind).toBe('file');
      expect(sessionFor({ list: (p) => new NodeDirectoryLister().list(p) }, path).repl.handleLine('dir'))
        .toEqual(['[DIR]  alpha-dir', '[DIR]  beta-dir', '[FILE]  .hidden', '[FILE]  link', '[FILE]  z.txt']);
    } finally {
      rmSync(path, { recursive: true, force: true });
    }
  });
});

it('reports a real Node directory read failure with its path and remains usable', () => {
  const path = join(tmpdir(), `svg-editor-missing-${Date.now()}`);
  const session = sessionFor(new NodeDirectoryLister(), path);
  expect(session.repl.handleLine('dir')).toEqual([`error: cannot read directory: ${path}`]);
  expect(session.repl.handleLine('help')[0]).toBe('document');
});