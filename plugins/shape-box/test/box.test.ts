import { expect, it } from 'vitest';
import { Document } from '../../../src/domain/Document.js';
import { Group } from '../../../src/domain/Group.js';
import { Rect } from '../../../src/domain/Rect.js';
import type { Shape } from '../../../src/domain/Shape.js';
import { TextShape } from '../../../src/domain/TextShape.js';
import type { AttributeHandler } from '../../../src/kernel/AttributeHandler.js';
import type { ShapeProvider } from '../../../src/kernel/ShapeProvider.js';
import plugin, { BoxShape } from '../src/index.js';

/** 替身 context：只收集登记，不依赖内核注册表和其它插件。 */
function activate() {
  const shapes = new Map<string, ShapeProvider>();
  const attributes = new Map<string, AttributeHandler>();
  plugin.activate({
    shapes: { register: (name, provider) => { shapes.set(name, provider); } },
    attributes: { register: (name, handler) => { attributes.set(name, handler); } },
  });
  return { provider: shapes.get('box')!, handler: attributes.get('box-attributes')!, shapes, attributes };
}

const createBox = (id = 'n1') => activate().provider.create(id, ['120', '100', '160', '60', '开始']) as BoxShape;

it('登记的名字与 package.json 的 contributes 一致', () => {
  const { shapes, attributes } = activate();
  expect([...shapes.keys()]).toEqual(['box']);
  expect([...attributes.keys()]).toEqual(['box-attributes']);
});

it('create 派生 <id>-rect 与 <id>-label，文本相对矩形偏移 (20,35)', () => {
  const box = createBox();
  expect(box.kind).toBe('box');
  expect(box.svgTag()).toBe('g');
  expect(box.describe()).toBe('');
  expect(box.children.map((child) => `${child.kind}#${child.id} ${child.describe()}`)).toEqual([
    'rect#n1-rect x=120 y=100 w=160 h=60',
    'text#n1-label (140,135) "开始"',
  ]);
});

it('参数校验沿用 usage 与数字报错', () => {
  const { provider } = activate();
  expect(() => provider.create('n1', ['1', '2', '3', '4'])).toThrow('usage: create box <id> <x> <y> <w> <h> "label"');
  expect(() => provider.create('n1', ['1', 'y', '3', '4', 'a'])).toThrow('y');
});

it('子部件 id 冲突时整棵子树都不进文档', () => {
  const document = new Document();
  document.add(new Rect('n1-rect', { x: 0, y: 0, width: 1, height: 1 }));

  expect(() => document.add(createBox())).toThrow('id already exists: n1-rect');
  expect(document.count()).toBe(1);
  expect(document.has('n1')).toBe(false);
  expect(document.has('n1-label')).toBe(false);
});

it('必要部件不能删除、移出或单独平移；box 整体可以平移、缩放和删除', () => {
  const document = new Document();
  const other = new Group('other');
  document.add(other);
  document.add(createBox());
  const rect = document.find('n1-rect');
  const message = 'cannot detach rect#n1-rect: component of box#n1';

  expect(() => document.remove('n1-rect')).toThrow(message);
  expect(() => document.moveTo(rect, other)).toThrow(message);
  expect(() => rect.onDetach()).toThrow(message);
  expect(() => document.remove('n1-label')).toThrow('cannot detach text#n1-label: component of box#n1');
  expect(document.find('n1').canUngroup()).toBe(false);

  const box = document.find('n1');
  box.onDetach();
  box.move(10, -10);
  box.scale(2);
  expect(rect.describe()).toBe('x=260 y=180 w=320 h=120');
  expect(document.find('n1-label').describe()).toBe('(300,250) "开始"');
  document.remove('n1');
  expect(document.count()).toBe(1);
});

it('clone 保留 box 类型、样式与部件保护（undo 快照依赖它）', () => {
  const box = createBox();
  box.setAttribute('stroke', 'red');
  const copy = box.clone();

  expect(copy).toBeInstanceOf(BoxShape);
  expect(copy.kind).toBe('box');
  expect(copy.getAttribute('stroke')).toBe('red');
  expect(copy.rect).not.toBe(box.rect);
  expect(() => copy.rect.onDetach()).toThrow('component of box#n1');
  const document = new Document();
  document.add(box);
  expect(document.clone().find('n1').kind).toBe('box');
});

it('可以嵌套：box 内放入其它 box 或图形，clone 后结构与保护不变', () => {
  const outer = createBox('outer');
  outer.append(createBox('inner'));
  outer.append(new Rect('extra', { x: 0, y: 0, width: 1, height: 1 }));
  const copy = outer.clone();

  expect(copy.children.map((child) => `${child.kind}#${child.id}`)).toEqual([
    'rect#outer-rect', 'text#outer-label', 'box#inner', 'rect#extra',
  ]);
  expect(() => copy.children[3]!.onDetach()).not.toThrow();
  expect(() => (copy.children[2] as BoxShape).label.onDetach()).toThrow('component of box#inner');
});

it('属性处理器只接管 box 的 fill 与 label，分别写入内部矩形与文本', () => {
  const { handler } = activate();
  const box = createBox();
  const rect = new Rect('r', { x: 0, y: 0, width: 1, height: 1 });

  expect(handler.handles(box, 'fill')).toBe(true);
  expect(handler.handles(box, 'label')).toBe(true);
  expect(handler.handles(box, 'stroke')).toBe(false);
  expect(handler.handles(rect, 'fill')).toBe(false);
  expect(handler.handles(new Group('g'), 'label')).toBe(false);

  handler.apply(box, 'fill', '#f5a623');
  handler.apply(box, 'label', '处理数据 v2');
  expect(box.rect.getAttribute('fill')).toBe('#f5a623');
  expect(box.label.textContent()).toBe('处理数据 v2');
  expect(box.getAttribute('fill')).toBe('#f5a623');
  expect(box.getAttribute('label')).toBe('处理数据 v2');
  expect(box.stylePairs()).toEqual([]);
});

it('read 用解析好的子节点重建 box；缺部件、类型错或重复时拒绝', () => {
  const { provider } = activate();
  const rect = () => new Rect('n1-rect', { x: 0, y: 0, width: 1, height: 1 });
  const label = () => new TextShape('n1-label', { x: 0, y: 0, content: 'a' });
  const read = (children: Shape[]) => provider.read!({ id: 'n1', attributes: {}, textContent: '', children });

  expect(read([rect(), label()]).kind).toBe('box');
  expect(read([rect(), label(), new Group('extra')]).kind).toBe('box');
  for (const children of [
    [rect()],
    [label()],
    [new Group('n1-rect'), label()],
    [rect(), new Rect('n1-label', { x: 0, y: 0, width: 1, height: 1 })],
    [rect(), rect(), label()],
  ]) {
    expect(() => read(children)).toThrow('invalid box components: n1');
  }
});
