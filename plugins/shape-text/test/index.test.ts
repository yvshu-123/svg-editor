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
  return shapes.get('text')!;
}

it('只登记 text，读回属性顺序与文本标记和 Phase 1 一致', () => {
  const { shapes, context } = stubContext();
  plugin.activate(context);
  expect([...shapes.keys()]).toEqual(['text']);
  expect(provider().svgAttributes).toEqual(['x', 'y']);
  expect(provider().hasTextContent === true).toBe(true);
});

it('按位置参数构建图形', () => {
  const shape = provider().create('s1', ['10', '20', '你好 world']);
  expect(shape.kind).toBe('text');
  expect(shape.id).toBe('s1');
  expect(shape.describe()).toBe('(10,20) "你好 world"');
});

it('参数个数不对时报 usage', () => {
  expect(() => provider().create('s1', ['1', '2'])).toThrow('usage: create text <id> <x> <y> "content"');
});

it('非数字参数沿用 Phase 1 的报错', () => {
  expect(() => provider().create('s1', ['1', 'y', 't'])).toThrow('y');
});
