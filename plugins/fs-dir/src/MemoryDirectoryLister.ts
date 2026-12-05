import type { DirectoryLister, DirEntry } from './DirectoryLister.js';

/** Test adapter: an absent directory behaves like a failed read. */
export class MemoryDirectoryLister implements DirectoryLister {
  private readonly directories = new Map<string, readonly DirEntry[]>();

  set(path: string, entries: readonly DirEntry[]): this {
    this.directories.set(path, entries.map((entry) => ({ ...entry })));
    return this;
  }

  list(path: string): DirEntry[] {
    const entries = this.directories.get(path);
    if (entries === undefined) throw new Error(`directory not found: ${path}`);
    return entries.map((entry) => ({ ...entry }));
  }
}
