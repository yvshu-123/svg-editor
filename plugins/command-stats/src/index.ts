import type { CommandPlugin } from '../../../src/kernel/CommandPlugin.js';
import type { PluginContext } from '../../../src/kernel/PluginContext.js';
import { AppError } from '../../../src/shared/AppError.js';
import { StatsCommand } from './StatsCommand.js';

export { StatsCommand } from './StatsCommand.js';

export const statsCommand: CommandPlugin = {
  name: 'stats',
  usage: 'stats',
  help: '统计叶子图形数量与容器数量',
  requiresDocument: true,
  build(args) {
    if (args.length !== 0) throw new AppError('usage: stats');
    return new StatsCommand();
  },
};

export default {
  name: '@svgframe/plugin-command-stats',
  contributes: { commands: ['stats'] },
  activate(context: PluginContext): void {
    context.commands.register(statsCommand.name, statsCommand);
  },
};
