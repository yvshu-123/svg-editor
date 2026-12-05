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