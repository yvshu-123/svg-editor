import { expect, it } from 'vitest';
import { createCliSession } from '../../tests/support/cli.js';
import star from './src/index.js';
import box from '../tree-box/src/index.js';
import { boxProvider } from '../../tests/support/box.js';

it('tracks content against the last save through edit, save, edit and undo-to-save', () => {
  const { context, repl } = createCliSession();
  const activation = context.beginActivation();
  star.activate(activation.context);
  activation.commit();
  repl.handleLine('init');
  repl.handleLine('create rect r 0 0 1 1');
  expect(repl.handleLine('tree')).toEqual(['svg (800x600)', '└── rect#r  x=0 y=0 w=1 h=1 *']);
  repl.handleLine('save saved.svg');
  expect(repl.handleLine('tree')).toEqual(['svg (800x600)', '└── rect#r  x=0 y=0 w=1 h=1']);
  repl.handleLine('move r 1 0');
  expect(repl.handleLine('tree')).toEqual(['svg (800x600)', '└── rect#r  x=1 y=0 w=1 h=1 *']);
  repl.handleLine('undo');
  expect(repl.handleLine('tree')).toEqual(['svg (800x600)', '└── rect#r  x=0 y=0 w=1 h=1']);
  repl.handleLine('redo');
  expect(repl.handleLine('tree')).toContain('└── rect#r  x=1 y=0 w=1 h=1 *');
});

it('propagates dirtiness to ancestor containers and composes independent labels in registration order', () => {
  const { context, repl } = createCliSession();
  const activation = context.beginActivation();
  box.activate(activation.context);
  activation.context.shapes.register('box', boxProvider);
  star.activate(activation.context);
  activation.commit();
  repl.handleLine('init');
  repl.handleLine('create box b 0 0 10 10 hello');
  expect(repl.handleLine('tree')).toContain('└── box#b (box) *');
  repl.handleLine('save saved.svg');
  expect(repl.handleLine('tree')).toContain('└── box#b (box)');
  repl.handleLine('set b-rect fill red');
  const changedTree = repl.handleLine('tree');
  expect(changedTree.find((line) => line.includes('box#b'))).toBe('└── box#b (box) *');
  expect(changedTree.find((line) => line.includes('rect#b-rect'))).toContain('*');
});

it('starts each instance independently and a cleanly loaded document has no markers', () => {
  const session = createCliSession();
  session.repl.handleLine('init');
  session.repl.handleLine('create rect r 0 0 1 1');
  const activation = session.context.beginActivation();
  star.activate(activation.context);
  activation.commit();
  expect(session.repl.handleLine('tree')).not.toContain('└── rect#r  x=0 y=0 w=1 h=1 *');
});

it('renders only the box label when the star decorator is not installed', () => {
  const { context, repl } = createCliSession();
  const activation = context.beginActivation();
  box.activate(activation.context);
  activation.context.shapes.register('box', boxProvider);
  activation.commit();
  repl.handleLine('init');
  repl.handleLine('create rect plain 0 0 1 1');
  repl.handleLine('create box b 0 0 10 10 hello');
  const tree = repl.handleLine('tree');
  expect(tree.find((line) => line.includes('rect#plain'))).toContain('rect#plain');
  expect(tree).toContain('└── box#b (box)');
  expect(tree.some((line) => line.endsWith('*'))).toBe(false);
});
it.each(['front a', 'back b'])('marks reordered top-level shapes and follows undo/redo: %s', (command) => {
  const { context, repl, document } = createCliSession();
  star.activate(context);
  expect(repl.handleLine('init')).toEqual(['canvas 800x600 created']);
  expect(repl.handleLine('create rect a 0 0 20 20 red')).toEqual(['rect#a created']);
  expect(repl.handleLine('create rect b 0 0 20 20 blue')).toEqual(['rect#b created']);
  expect(repl.handleLine('save saved.svg')).toEqual(['saved to saved.svg (2 elements)']);
  const savedTree = repl.handleLine('tree');
  expect(savedTree).toEqual([
    'svg (800x600)',
    '├── rect#a  x=0 y=0 w=20 h=20 fill=red',
    '└── rect#b  x=0 y=0 w=20 h=20 fill=blue',
  ]);

  repl.handleLine(command);
  expect(document.children.map((shape) => shape.id)).toEqual(['b', 'a']);
  const reorderedTree = [
    'svg (800x600)',
    '├── rect#b  x=0 y=0 w=20 h=20 fill=blue *',
    '└── rect#a  x=0 y=0 w=20 h=20 fill=red *',
  ];
  expect(repl.handleLine('tree')).toEqual(reorderedTree);
  expect(repl.handleLine('tree a')).toEqual(['rect#a x=0 y=0 w=20 h=20 fill=red *']);
  repl.handleLine('undo');
  expect(repl.handleLine('tree')).toEqual(savedTree);
  repl.handleLine('redo');
  expect(repl.handleLine('tree')).toEqual(reorderedTree);

  repl.handleLine('save saved.svg');
  expect(repl.handleLine('tree')).toEqual(reorderedTree.map((line) => line.replace(/ \*$/, '')));
  repl.handleLine('front b');
  expect(repl.handleLine('tree').slice(1).every((line) => line.endsWith(' *'))).toBe(true);
  repl.handleLine('undo');
  expect(repl.handleLine('tree').some((line) => line.endsWith(' *'))).toBe(false);
});

it('does not mark an unchanged top-level sibling or a reorder that leaves the order unchanged', () => {
  const { context, repl } = createCliSession();
  star.activate(context);
  repl.handleLine('init');
  for (const id of ['a', 'b', 'c']) repl.handleLine(`create rect ${id} 0 0 1 1`);
  repl.handleLine('save saved.svg');
  const savedTree = repl.handleLine('tree');
  repl.handleLine('front c');
  expect(repl.handleLine('tree')).toEqual(savedTree);
  repl.handleLine('front b');
  expect(repl.handleLine('tree')).toEqual([
    'svg (800x600)',
    '├── rect#a  x=0 y=0 w=1 h=1',
    '├── rect#c  x=0 y=0 w=1 h=1 *',
    '└── rect#b  x=0 y=0 w=1 h=1 *',
  ]);
});
