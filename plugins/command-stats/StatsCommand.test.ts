import { describe, expect, it } from 'vitest';
import { createCliSession } from '../../tests/support/cli.js';
import { BoxShape } from '../../tests/support/box.js';
import { Circle } from '../../src/domain/Circle.js';
import { Group } from '../../src/domain/Group.js';
import { Line } from '../../src/domain/Line.js';
import { Rect } from '../../src/domain/Rect.js';
import { TextShape } from '../../src/domain/TextShape.js';
import { statsCommand } from './src/index.js';

function install() {
  const session = createCliSession();
  const activation = session.context.beginActivation();
  activation.context.commands.register('stats', statsCommand);
  activation.commit();
  return session;
}

describe('stats', () => {
  it('preserves first-seen leaf-kind order, counts nested containers, and does not enter history', () => {
    const { document, history, repl } = install();
    repl.handleLine('init');
    document.add(new Rect('r1', { x: 0, y: 0, width: 1, height: 1 }));
    const box = new BoxShape('box', [new Rect('box-rect', { x: 0, y: 0, width: 1, height: 1 }), new TextShape('box-label', { x: 0, y: 0, content: 'x' })]);
    document.add(box);
    const group = new Group('group');
    document.add(group);
    document.add(new Line('edge', { x1: 0, y1: 0, x2: 1, y2: 1 }), group);
    document.add(new Circle('c1', { cx: 1, cy: 1, r: 1 }));
    document.add(new TextShape('t1', { x: 0, y: 0, content: 'y' }));
    const before = { undo: history.canUndo(), redo: history.canRedo() };
    expect(repl.handleLine('stats')).toEqual(['rect: 2  text: 2  line: 1  circle: 1  (total 6, containers 2)']);
    expect({ undo: history.canUndo(), redo: history.canRedo() }).toEqual(before);
  });

  it('reports the empty document shape', () => {
    const session = install();
    session.repl.handleLine('init');
    expect(session.repl.handleLine('stats')).toEqual(['(total 0, containers 0)']);
  });
});

it('is absent until activated and can be unregistered by omitting its plugin', () => {
  const session = createCliSession();
  expect(session.repl.handleLine('stats')).toEqual(['error: unknown command: stats']);
  expect(session.repl.handleLine('help')).not.toContain('  stats                          统计叶子图形数量与容器数量');
  const activation = session.context.beginActivation();
  activation.context.commands.register('stats', statsCommand);
  activation.commit();
  expect(session.repl.handleLine('help')).toContain('  stats                          统计叶子图形数量与容器数量');
  expect(session.repl.handleLine('stats')).toEqual(["error: no document. use 'init' or 'read' first"]);
  const withoutPlugin = createCliSession();
  expect(withoutPlugin.repl.handleLine('stats')).toEqual(['error: unknown command: stats']);
  expect(withoutPlugin.repl.handleLine('help')).not.toContain('  stats                          统计叶子图形数量与容器数量');
});