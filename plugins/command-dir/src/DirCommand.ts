import type { Command, CommandResult } from '../../../src/command/Command.js';
import { AppError } from '../../../src/shared/AppError.js';
import type { DirectoryLister } from '../../fs-dir/src/DirectoryLister.js';

export class DirCommand implements Command {
  readonly kind = 'display' as const;

  constructor(
    private readonly lister: DirectoryLister,
    private readonly currentDirectory: () => string = () => process.cwd(),
  ) {}

  execute(): CommandResult {
    const path = this.currentDirectory();
    try {
      const entries = this.lister.list(path)
        .filter(({ name }) => name !== '.' && name !== '..')
        .sort((a, b) => {
          const group = Number(b.kind === 'dir') - Number(a.kind === 'dir');
          return group || (a.name < b.name ? -1 : a.name > b.name ? 1 : 0);
        });
      return {
        lines: entries.length === 0 ? ['(empty directory)'] : entries.map((entry) =>
          `${entry.kind === 'dir' ? '[DIR]' : '[FILE]'}  ${entry.name}`),
      };
    } catch {
      throw new AppError(`cannot read directory: ${path}`);
    }
  }

  undo(): CommandResult {
    throw new AppError('display command cannot be undone');
  }
}
