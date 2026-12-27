// Writes the installable scripts: each src/ file, with its "// build: <file>" lines replaced by that file from shared/
import { readdirSync, readFileSync, writeFileSync } from 'node:fs';

const at = path => new URL(path, import.meta.url);
const fill = path => readFileSync(at(path), 'utf8').replace(/^( *)\/\/ build: (.+)$/gm, (_, indent, name) =>
  fill(`shared/${name}`).trimEnd().replace(/^(?=.)/gm, indent));

for (const name of readdirSync(at('src/'))) writeFileSync(at(name), fill(`src/${name}`));
