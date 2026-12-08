// Builds public/dict-pt.txt for the pt-BR debug build (?lang=pt).
// Source: pythonprobr/palavras (MPL-2.0), a Brazilian Portuguese word list with inflections.
// Accents are stripped (Ç→C, Ã→A...), letters A-Z only, 3 to 8 letters, no proper nouns.
//   npx tsx scripts/build-dict-pt.ts
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';

const SRC = 'https://raw.githubusercontent.com/pythonprobr/palavras/master/palavras.txt';
const CACHE = join('art', 'cache', 'palavras.txt');

if (!existsSync(CACHE)) {
  mkdirSync(join('art', 'cache'), { recursive: true });
  writeFileSync(CACHE, Buffer.from(await (await fetch(SRC)).arrayBuffer()));
}
const words = new Set<string>();
for (const raw of readFileSync(CACHE, 'utf8').split(/\r?\n/)) {
  const w = raw.trim();
  if (!w || w[0] !== w[0]!.toLowerCase()) continue; // proper nouns start uppercase
  const plain = w.normalize('NFD').replace(/[̀-ͯ]/g, '').toUpperCase();
  if (/^[A-Z]{3,8}$/.test(plain)) words.add(plain);
}
const sorted = [...words].sort();
writeFileSync(join('public', 'dict-pt.txt'), sorted.join('\n') + '\n');
console.log(`dict-pt.txt: ${sorted.length} words`);
