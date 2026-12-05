import type { Command, CommandResult } from '../../../src/command/Command.js';
import type { Document } from '../../../src/domain/Document.js';
import type { Group } from '../../../src/domain/Group.js';
import type { Shape } from '../../../src/domain/Shape.js';
import { AppError } from '../../../src/shared/AppError.js';

/** Read-only preorder traversal; Map preserves the first occurrence of each leaf kind. */
export class StatsCommand implements Command {
  readonly kind = 'display' as const;

  execute(document: Document): CommandResult {
    const counts = new Map<string, number>();
    let containers = 0;
    let total = 0;
    const visit = (shape: Shape): void => {
      if (shape.acceptsChildren()) {
        containers += 1;
        for (const child of (shape as Group).children) visit(child);
      } else {
        counts.set(shape.kind, (counts.get(shape.kind) ?? 0) + 1);
        total += 1;
      }
    };
    for (const child of document.children) visit(child);
    const entries = [...counts].map(([kind, count]) => `${kind}: ${count}`);
    entries.push(`(total ${total}, containers ${containers})`);
    return { lines: [entries.join('  ')] };
  }

  undo(): CommandResult {
    throw new AppError('display command cannot be undone');
  }
}
