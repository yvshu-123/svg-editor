import { expect, it } from 'vitest';
import type { ShapeProvider } from '../../../src/kernel/ShapeProvider.js';
import plugin from '../src/index.js';

function stubContext() {
  const shapes = new Map<string, ShapeProvider>();
  return { shapes, context: { shapes: { register: (name: string, provider: ShapeProvider) => { shapes.set(name, provider); } } } };
}

function provider(): ShapeProvider {
  const { shapes, context } = stubContext();
  plugin.activate(context);
  return shapes.get('line')!;
}

it('只登记 line，读回属性顺序与文本标记和 Phase 1 一致', () => {
  const { shapes, context } = stubContext();
  plugin.activate(context);
  expect([...shapes.keys()]).toEqual(['line']);
  expect(provider().svgAttributes).toEqual(['x1', 'y1', 'x2', 'y2']);
  expect(provider().hasTextContent === true).toBe(false);
});

it('按位置参数构建图形', () => {
  const shape = provider().create('s1', ['0', '0', '10', '10', 'black']);
  expect(shape.kind).toBe('line');
  expect(shape.id).toBe('s1');
  expect(shape.describe()).toBe('(0,0) -> (10,10) stroke=black');
});

it('参数个数不对时报 usage', () => {
  expect(() => provider().create('s1', ['1', '2', '3'])).toThrow('usage: create line <id> <x1> <y1> <x2> <y2> [stroke]');
});

it('非数字参数沿用 Phase 1 的报错', () => {
  expect(() => provider().create('s1', ['a', '2', '3', '4'])).toThrow('x1');
});
