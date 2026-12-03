import type { PluginContext } from '../../../src/kernel/PluginContext.js';
import type { TreeDecorator, TreeNodeSummary } from '../../../src/kernel/TreeDecorator.js';

export class BoxTypeLabel implements TreeDecorator {
  decorate(node: TreeNodeSummary): string | undefined {
    return node.kind === 'box' ? '(box)' : undefined;
  }
}

export default {
  name: '@svgframe/plugin-tree-box',
  contributes: { decorators: ['box-type-label'] },
  activate(context: PluginContext): void {
    context.decorators.register('box-type-label', new BoxTypeLabel());
  },
};
