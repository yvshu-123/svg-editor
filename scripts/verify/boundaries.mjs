import { existsSync, readFileSync, readdirSync } from 'node:fs';
import { join } from 'node:path';
import { parse } from '@babel/parser';

const packages = [];
const names = new Set();
for (const entry of readdirSync('plugins', { withFileTypes: true })) {
  const manifestPath = join('plugins', entry.name, 'package.json');
  if (!entry.isDirectory() || !existsSync(manifestPath)) continue;
  const manifest = JSON.parse(readFileSync(manifestPath, 'utf8'));
  packages.push(entry.name);
  if (typeof manifest.name === 'string') packages.push(manifest.name);
  for (const category of ['shapes', 'commands', 'decorators', 'attributes']) {
    for (const name of manifest.contributes?.[category] ?? []) names.add(name);
  }
}

const files = readdirSync('src/host', { recursive: true })
  .filter(path => /\.[cm]?[jt]sx?$/.test(path));
if (!packages.length || !files.length) throw new Error('Expected plugin manifests and host sources');

// Match concrete package paths, bare imports and exact contributed names in
// string/template literals. Computed dispatch and aliases also need code review.
for (const file of files) {
  const path = join('src/host', file);
  const source = readFileSync(path, 'utf8');
  const syntax = path.endsWith('x') ? ['typescript', 'jsx'] : ['typescript'];
  const tokens = parse(source, { sourceType: 'unambiguous', plugins: syntax, tokens: true }).tokens;
  for (const token of tokens) {
    if (token.type.label !== 'string' && token.type.label !== 'template') continue;
    const value = token.value.replaceAll('\\', '/');
    const concretePackage = packages.some(name => value === name || value.startsWith(name + '/')
      || ('/' + value + '/').includes('/plugins/' + name + '/'));
    if (concretePackage || names.has(value)) {
      throw new Error(path + ':' + token.loc.start.line + ' names a concrete plugin or contribution: ' + value);
    }
  }
}
console.log('Host sources contain no literal references to the known plugin packages or contribution names.');
