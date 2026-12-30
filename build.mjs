// Writes the installable scripts: each src/ file, with its "// build: <file>" lines replaced by that file from shared/, or from the script's own folder in src/
import { readdirSync, readFileSync, writeFileSync } from 'node:fs';

const at = path => new URL(path, import.meta.url);
const fill = path => readFileSync(at(path), 'utf8').replace(/^( *)\/\/ build: (.+)$/gm, (_, indent, name) =>
  fill(name.includes('/') ? `src/${name}` : `shared/${name}`).trimEnd().replace(/^(?=.)/gm, indent));

for (const name of readdirSync(at('src/'))) if (name.endsWith('.user.js')) writeFileSync(at(name), fill(`src/${name}`));
