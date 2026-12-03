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
  return shapes.get('circle')!;
}

it('只登记 circle，读回属性顺序与文本标记和 Phase 1 一致', () => {
  const { shapes, context } = stubContext();
  plugin.activate(context);
  expect([...shapes.keys()]).toEqual(['circle']);
  expect(provider().svgAttributes).toEqual(['cx', 'cy', 'r']);
  expect(provider().hasTextContent === true).toBe(false);
});

it('按位置参数构建图形', () => {
  const shape = provider().create('s1', ['10', '20', '5', 'red']);
  expect(shape.kind).toBe('circle');
  expect(shape.id).toBe('s1');
  expect(shape.describe()).toBe('cx=10 cy=20 r=5 fill=red');
});

it('参数个数不对时报 usage', () => {
  expect(() => provider().create('s1', ['1', '2'])).toThrow('usage: create circle <id> <cx> <cy> <r> [fill]');
});

it('非数字参数沿用 Phase 1 的报错', () => {
  expect(() => provider().create('s1', ['1', '2', 'r'])).toThrow('r');
});
