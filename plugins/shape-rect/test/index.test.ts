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
  return shapes.get('rect')!;
}

it('只登记 rect，读回属性顺序与文本标记和 Phase 1 一致', () => {
  const { shapes, context } = stubContext();
  plugin.activate(context);
  expect([...shapes.keys()]).toEqual(['rect']);
  expect(provider().svgAttributes).toEqual(['x', 'y', 'width', 'height']);
  expect(provider().hasTextContent === true).toBe(false);
});

it('按位置参数构建图形', () => {
  const shape = provider().create('s1', ['10', '20', '30', '40', '#f00']);
  expect(shape.kind).toBe('rect');
  expect(shape.id).toBe('s1');
  expect(shape.describe()).toBe('x=10 y=20 w=30 h=40 fill=#f00');
});

it('参数个数不对时报 usage', () => {
  expect(() => provider().create('s1', ['1', '2', '3'])).toThrow('usage: create rect <id> <x> <y> <w> <h> [fill]');
});

it('非数字参数沿用 Phase 1 的报错', () => {
  expect(() => provider().create('s1', ['1', '2', 'w', '4'])).toThrow('width');
});
