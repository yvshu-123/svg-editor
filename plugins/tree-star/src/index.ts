import type { PluginContext } from '../../../src/kernel/PluginContext.js';
import { ModifiedStarDecorator } from './ModifiedStarDecorator.js';

export { ModifiedStarDecorator } from './ModifiedStarDecorator.js';

export default {
  name: '@svgframe/plugin-tree-star',
  contributes: { decorators: ['modified-star'] },
  activate(context: PluginContext): void {
    const decorator = new ModifiedStarDecorator(context.document);
    context.decorators.register('modified-star', decorator);
    context.on('document:changed', (event) => decorator.handleDocumentChanged(event));
  },
};
