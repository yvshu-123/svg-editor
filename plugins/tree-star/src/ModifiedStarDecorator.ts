import type { Document } from '../../../src/domain/Document.js';
import type { Group } from '../../../src/domain/Group.js';
import type { Shape } from '../../../src/domain/Shape.js';
import type { DocumentChangedEvent } from '../../../src/kernel/PluginContext.js';
import type { TreeDecorator, TreeNodeSummary } from '../../../src/kernel/TreeDecorator.js';

/** Content-based save point. Every mutable value belongs to this instance. */
export class ModifiedStarDecorator implements TreeDecorator {
  private saved = new Map<string, string>();
  private readonly modified = new Set<string>();

  constructor(document: Document) {
    this.capture(document);
  }

  handleDocumentChanged({ document, reason }: DocumentChangedEvent): void {
    if (reason === 'init' || reason === 'read' || reason === 'save') {
      this.capture(document);
      return;
    }
    this.modified.clear();
    const visit = (shape: Shape, siblingIndex: number): boolean => {
      const children = childrenOf(shape);
      let dirty = this.saved.get(shape.id) !== fingerprint(shape, children, siblingIndex);
      for (const [index, child] of children.entries()) {
        if (visit(child, index)) dirty = true;
      }
      if (dirty) this.modified.add(shape.id);
      return dirty;
    };
    for (const [index, child] of document.children.entries()) visit(child, index);
  }

  decorate(node: TreeNodeSummary): string | undefined {
    return this.modified.has(node.id) ? '*' : undefined;
  }

  private capture(document: Document): void {
    const saved = new Map<string, string>();
    const visit = (shape: Shape, siblingIndex: number): void => {
      const children = childrenOf(shape);
      saved.set(shape.id, fingerprint(shape, children, siblingIndex));
      for (const [index, child] of children.entries()) visit(child, index);
    };
    for (const [index, child] of document.children.entries()) visit(child, index);
    this.saved = saved;
    this.modified.clear();
  }
}

function childrenOf(shape: Shape): readonly Shape[] {
  return shape.acceptsChildren() ? (shape as Group).children : [];
}

function fingerprint(shape: Shape, children: readonly Shape[], siblingIndex: number): string {
  return JSON.stringify([
    shape.kind, shape.describe(), shape.svgAttributes(), shape.textContent(),
    shape.parent?.id, siblingIndex, children.map((child) => child.id),
  ]);
}
