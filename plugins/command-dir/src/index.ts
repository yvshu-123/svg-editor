import type { CommandPlugin } from '../../../src/kernel/CommandPlugin.js';
import type { PluginContext } from '../../../src/kernel/PluginContext.js';
import { AppError } from '../../../src/shared/AppError.js';
import type { DirectoryLister } from '../../fs-dir/src/DirectoryLister.js';
import { NodeDirectoryLister } from '../../fs-dir/src/NodeDirectoryLister.js';
import { DirCommand } from './DirCommand.js';

export { DirCommand } from './DirCommand.js';

/** Dependencies can be replaced without changing command logic or global process state. */
export function createDirCommandPlugin(
  lister: DirectoryLister = new NodeDirectoryLister(),
  currentDirectory: () => string = () => process.cwd(),
): CommandPlugin {
  return {
    name: 'dir',
    usage: 'dir',
    help: '列出当前工作目录（目录在前，不递归）',
    requiresDocument: false,
    build(args) {
      if (args.length !== 0) throw new AppError('usage: dir');
      return new DirCommand(lister, currentDirectory);
    },
  };
}

export default {
  name: '@svgframe/plugin-command-dir',
  contributes: { commands: ['dir'] },
  activate(context: PluginContext): void {
    const command = createDirCommandPlugin();
    context.commands.register(command.name, command);
  },
};
