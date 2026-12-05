import { Rect } from '../../../src/domain/Rect.js';
import { TextShape } from '../../../src/domain/TextShape.js';
import type { AttributeHandler } from '../../../src/kernel/AttributeHandler.js';
import type { PluginContext } from '../../../src/kernel/PluginContext.js';
import type { ShapeProvider } from '../../../src/kernel/ShapeProvider.js';
import { AppError } from '../../../src/shared/AppError.js';
import { parseNumber } from '../../../src/shared/NumberFormat.js';
import { BoxShape, LABEL_OFFSET_X, LABEL_OFFSET_Y, labelIdOf, rectIdOf } from './BoxShape.js';

export { BoxShape } from './BoxShape.js';

const USAGE = 'create box <id> <x> <y> <w> <h> "label"';

export const boxProvider: ShapeProvider = {
  kind: 'box',
  svgAttributes: [],
  /** 先在内存里搭好整棵子树，由 CreateShapeCommand 一次 document.add()：子部件 id 冲突时整条失败。 */
  create(id, params) {
    if (params.length !== 5) {
      throw new AppError(`usage: ${USAGE}`);
    }
    const [x, y, width, height] = ['x', 'y', 'width', 'height'].map((name, index) => parseNumber(params[index]!, name)) as [
      number, number, number, number,
    ];
    return new BoxShape(id, [
      new Rect(rectIdOf(id), { x, y, width, height }),
      new TextShape(labelIdOf(id), { x: x + LABEL_OFFSET_X, y: y + LABEL_OFFSET_Y, content: params[4]! }),
    ]);
  },
  /** data-kind="box" 读回：子部件缺失、重复或类型不对时抛错，整次 read 失败。 */
  read({ id, children }) {
    return new BoxShape(id, children);
  },
};

/** set <box> fill / label：转给内部矩形 / 文本，整条 set 仍是一个快照命令。 */
export const boxAttributes: AttributeHandler = {
  handles: (shape, attribute) => shape instanceof BoxShape && (attribute === 'fill' || attribute === 'label'),
  apply(shape, attribute, value) {
    const box = shape as BoxShape;
    if (attribute === 'fill') {
      box.rect.setAttribute('fill', value);
    } else {
      box.label.setAttribute('text', value);
    }
  },
};

export default {
  activate(context: Pick<PluginContext, 'shapes' | 'attributes'>): void {
    context.shapes.register('box', boxProvider);
    context.attributes.register('box-attributes', boxAttributes);
  },
};
