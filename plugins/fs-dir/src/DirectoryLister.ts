/** Directory access port. Implementations list immediate entries without following links. */
export interface DirEntry {
  readonly name: string;
  readonly kind: 'dir' | 'file' | 'other';
}

export interface DirectoryLister {
  list(path: string): DirEntry[];
}
