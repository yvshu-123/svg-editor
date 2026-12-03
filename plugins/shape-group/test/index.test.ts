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
  return shapes.get('g')!;
}

it('只登记 g，读回属性顺序与文本标记和 Phase 1 一致', () => {
  const { shapes, context } = stubContext();
  plugin.activate(context);
  expect([...shapes.keys()]).toEqual(['g']);
  expect(provider().svgAttributes).toEqual([]);
  expect(provider().hasTextContent === true).toBe(false);
});

it('按位置参数构建图形', () => {
  const shape = provider().create('s1', []);
  expect(shape.kind).toBe('g');
  expect(shape.id).toBe('s1');
  expect(shape.describe()).toBe('');
});

it('参数个数不对时报 usage', () => {
  expect(() => provider().create('s1', ['extra'])).toThrow('usage: create g <id>');
});
