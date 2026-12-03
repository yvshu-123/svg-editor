import { expect, it } from 'vitest';
import { createCliSession } from '../../../tests/support/cli.js';
import { MemoryFileSystem } from '../../../tests/support/memoryFs.js';
import plugin from '../src/index.js';

/** 在真实内核 + 内置命令上回放 box 会话；六种基础图形属于内置能力，不是新增插件。 */
function session(fs = new MemoryFileSystem()) {
  const cli = createCliSession(fs);
  const activation = cli.context.beginActivation();
  plugin.activate(activation.context);
  activation.commit();
  return { ...cli, run: (line: string) => cli.repl.handleLine(line) };
}

it('box 会话：创建、tree、in 嵌套、整体 move、set fill / label 与 undo / redo', () => {
  const { run } = session();
  run('init 400 300');
  expect(run('create box n1 120 100 160 60 "开始"')).toEqual(['box#n1 created']);
  expect(run('tree')).toEqual([
    'svg (400x300)',
    '└── box#n1',
    '    ├── rect#n1-rect   x=120 y=100 w=160 h=60',
    '    └── text#n1-label  (140,135) "开始"',
  ]);

  expect(run('create g scene')).toEqual(['g#scene created']);
  expect(run('create box n2 0 0 80 40 "子" in scene')).toEqual(['box#n2 created in g#scene']);
  expect(run('create box n3 10 10 40 20 "内" in n1')).toEqual(['box#n3 created in g#n1']);
  expect(run('tree n1')).toEqual([
    'box#n1',
    '├── rect#n1-rect       x=120 y=100 w=160 h=60',
    '├── text#n1-label      (140,135) "开始"',
    '└── box#n3',
    '    ├── rect#n3-rect   x=10 y=10 w=40 h=20',
    '    └── text#n3-label  (30,45) "内"',
  ]);

  expect(run('move n1 10 20')).toEqual(['box#n1 moved by (10,20)']);
  expect(run('tree n1-rect')).toEqual(['rect#n1-rect x=130 y=120 w=160 h=60']);
  expect(run('tree n3-label')).toEqual(['text#n3-label (40,65) "内"']);

  const beforeFill = run('tree');
  expect(run('set n1 fill #f5a623')).toEqual(['box#n1 updated: fill=#f5a623']);
  const afterFill = run('tree');
  expect(run('tree n1-rect')).toEqual(['rect#n1-rect x=130 y=120 w=160 h=60 fill=#f5a623']);
  expect(run('set n1 label "处理数据 v2"')).toEqual(['box#n1 updated: label=处理数据 v2']);
  const afterLabel = run('tree');
  expect(run('tree n1-label')).toEqual(['text#n1-label (150,155) "处理数据 v2"']);

  expect(run('undo')).toEqual(['box#n1 updated: label=开始']);
  expect(run('tree')).toEqual(afterFill);
  expect(run('undo')).toEqual(['box#n1 updated: fill=']);
  expect(run('tree')).toEqual(beforeFill);
  run('redo');
  expect(run('tree')).toEqual(afterFill);
  run('redo');
  expect(run('tree')).toEqual(afterLabel);
  expect(run('delete n1-rect')).toEqual(['error: cannot detach rect#n1-rect: component of box#n1']);
});

it('子部件 id 被占用时 create box 整条失败，tree 与 undo 栈不变', () => {
  const { run } = session();
  run('init');
  run('create rect n1-rect 0 0 10 10');
  const before = run('tree');
  expect(run('create box n1 120 100 160 60 "开始"')).toEqual(['error: id already exists: n1-rect']);
  expect(run('tree')).toEqual(before);
  expect(run('undo')).toEqual(['rect#n1-rect creation undone']);
});

it('ungroup、delete、move、addto、group 都不能拆开 box', () => {
  const { run } = session();
  run('init');
  run('create box n1 120 100 160 60 "开始"');
  run('create g other');
  const before = run('tree');

  expect(run('ungroup n1')).toEqual(['error: cannot ungroup: n1']);
  expect(run('delete n1-rect')).toEqual(['error: cannot detach rect#n1-rect: component of box#n1']);
  expect(run('delete n1-label')).toEqual(['error: cannot detach text#n1-label: component of box#n1']);
  expect(run('move n1-rect 10 10')).toEqual(['error: cannot detach rect#n1-rect: component of box#n1']);
  expect(run('addto other n1-label')).toEqual(['error: cannot detach text#n1-label: component of box#n1']);
  expect(run('group pair n1-rect n1-label')).toEqual(['error: cannot detach rect#n1-rect: component of box#n1']);
  expect(run('tree')).toEqual(before);

  expect(run('delete n1')).toEqual(['box#n1 deleted']);
  run('undo');
  expect(run('tree')).toEqual(before);
  expect(run('delete n1-rect')).toEqual(['error: cannot detach rect#n1-rect: component of box#n1']);
});

it('写出 data-kind="box"；装插件读回 box，不装读回普通 g；坏 box 整体拒绝', () => {
  const fs = new MemoryFileSystem();
  const { run, document } = session(fs);
  run('init 400 300');
  run('create box n1 120 100 160 60 "开始"');
  run('set n1 fill #f5a623');
  run('save box.svg');
  expect(fs.contentOf('box.svg')).toContain('<g id="n1" data-kind="box">');

  expect(run('read box.svg')).toEqual(['read box.svg (3 elements)']);
  expect(document.find('n1').kind).toBe('box');
  expect(run('set n1 label 再读')).toEqual(['box#n1 updated: label=再读']);

  const plain = createCliSession(fs);
  expect(plain.repl.handleLine('read box.svg')).toEqual(['read box.svg (3 elements)']);
  expect(plain.document.find('n1').kind).toBe('g');
  expect(plain.repl.handleLine('tree')[1]).toBe('└── g#n1');
  expect(plain.repl.handleLine('set n1 label x')).toEqual(['error: unknown attribute: label']);

  const before = run('tree');
  const rect = (id: string) => `<rect id="${id}" x="0" y="0" width="1" height="1"/>`;
  fs.seed('missing.svg', `<svg><g id="b" data-kind="box">${rect('b-rect')}</g></svg>`);
  fs.seed('wrong.svg', `<svg><g id="b" data-kind="box">${rect('b-rect')}${rect('b-label')}</g></svg>`);
  fs.seed('dup.svg', `<svg><g id="b" data-kind="box">${rect('b-rect')}<text id="b-label" x="0" y="0">a</text></g>${rect('b-rect')}</svg>`);
  expect(run('read missing.svg')).toEqual(['error: invalid box components: b']);
  expect(run('read wrong.svg')).toEqual(['error: invalid box components: b']);
  expect(run('read dup.svg')).toEqual(['error: id already exists: b-rect']);
  expect(run('tree')).toEqual(before);
});
