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
  return shapes.get('ellipse')!;
}

it('只登记 ellipse，读回属性顺序与文本标记和 Phase 1 一致', () => {
  const { shapes, context } = stubContext();
  plugin.activate(context);
  expect([...shapes.keys()]).toEqual(['ellipse']);
  expect(provider().svgAttributes).toEqual(['cx', 'cy', 'rx', 'ry']);
  expect(provider().hasTextContent === true).toBe(false);
});

it('按位置参数构建图形', () => {
  const shape = provider().create('s1', ['10', '20', '5', '6']);
  expect(shape.kind).toBe('ellipse');
  expect(shape.id).toBe('s1');
  expect(shape.describe()).toBe('cx=10 cy=20 rx=5 ry=6');
});

it('参数个数不对时报 usage', () => {
  expect(() => provider().create('s1', ['1', '2', '3'])).toThrow('usage: create ellipse <id> <cx> <cy> <rx> <ry> [fill]');
});

it('非数字参数沿用 Phase 1 的报错', () => {
  expect(() => provider().create('s1', ['1', '2', '3', 'ry'])).toThrow('ry');
});
