import { readdirSync } from 'node:fs';
import type { DirectoryLister, DirEntry } from './DirectoryLister.js';

/** Adapts Node Dirent values without stat/realpath or recursion. */
export class NodeDirectoryLister implements DirectoryLister {
  list(path: string): DirEntry[] {
    return readdirSync(path, { withFileTypes: true }).map((entry) => ({
      name: entry.name,
      kind: entry.isSymbolicLink() ? 'file' : entry.isDirectory() ? 'dir' : entry.isFile() ? 'file' : 'other',
    }));
  }
}
