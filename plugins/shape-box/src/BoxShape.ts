import { Group } from '../../../src/domain/Group.js';
import type { Shape } from '../../../src/domain/Shape.js';
import { AppError } from '../../../src/shared/AppError.js';

/** 内边距：文本基线相对矩形左上角的偏移，见 doc/parts/box-adr.md。 */
export const LABEL_OFFSET_X = 20;
export const LABEL_OFFSET_Y = 35;

export const rectIdOf = (id: string): string => `${id}-rect`;
export const labelIdOf = (id: string): string => `${id}-label`;

/**
 * 复合图形 box：矩形 `<id>-rect` + 文本 `<id>-label`，其余子节点可自由增删。
 * 复用 Group 的 children / move / scale；两个必要部件不能被单独删除、移出或平移。
 */
export class BoxShape extends Group {
  /** children 必须包含 `<id>-rect`（rect）和 `<id>-label`（text），否则整体拒绝。 */
  constructor(id: string, children: readonly Shape[]) {
    super(id);
    requireComponent(id, children, rectIdOf(id), 'rect');
    requireComponent(id, children, labelIdOf(id), 'text');
    for (const child of children) {
      if (child.id === rectIdOf(id) || child.id === labelIdOf(id)) {
        child.onDetach = () => {
          throw new AppError(`cannot detach ${child.kind}#${child.id}: component of box#${id}`);
        };
      }
      this.append(child);
    }
  }

  override get kind(): string {
    return 'box';
  }

  get rect(): Shape {
    return this.component(rectIdOf(this.id));
  }

  get label(): Shape {
    return this.component(labelIdOf(this.id));
  }

  override canUngroup(): boolean {
    return false;
  }

  /** Group.clone() 返回 Group；不覆盖的话，undo 快照恢复后 box 会悄悄变成 g。 */
  override clone(): BoxShape {
    const copy = new BoxShape(this.id, this.children.map((child) => child.clone()));
    this.copyStyleTo(copy);
    return copy;
  }

  /** set 回显用：fill 取内部矩形，label 取内部文本。 */
  override getAttribute(name: string): string | undefined {
    if (name === 'fill') {
      return this.rect.getAttribute('fill');
    }
    if (name === 'label') {
      return this.label.textContent() ?? undefined;
    }
    return super.getAttribute(name);
  }

  private component(id: string): Shape {
    const child = this.children.find((candidate) => candidate.id === id);
    if (child === undefined) {
      throw new AppError(`invalid box components: ${this.id}`);
    }
    return child;
  }
}

function requireComponent(id: string, children: readonly Shape[], childId: string, kind: string): void {
  const matches = children.filter((child) => child.id === childId);
  if (matches.length !== 1 || matches[0]!.kind !== kind) {
    throw new AppError(`invalid box components: ${id}`);
  }
}
