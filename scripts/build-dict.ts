// Builds public/dict.txt: English words (SCOWL sizes 10-70, every spelling variant, via
// wordlist-english) plus extra-words.txt, letters A-Z only, 3 to 15 letters, uppercase, one per
// line. Words in blocklist.txt never score; they go in as "!WORD" so a refill can break them up
// instead of leaving them on the board.
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const require = createRequire(import.meta.url);
const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const pkgDir = dirname(require.resolve('wordlist-english/package.json'));

const sizes = ['10', '20', '35', '40', '50', '55', '60', '70'];
const variants = ['english', 'american', 'british', 'canadian', 'australian'];

/** A word list file: whitespace separated, # starts a comment. */
const list = (name: string) =>
  readFileSync(join(root, 'scripts', name), 'utf8')
    .replace(/#.*$/gm, '')
    .split(/\s+/)
    .filter(Boolean)
    .map((w) => w.toUpperCase());

// Words that should never score, even if the list has them.
const BLOCK = new Set(list('blocklist.txt'));

const out = new Set<string>();
const add = (w: string) => {
  if (/^[A-Z]{3,15}$/.test(w) && !BLOCK.has(w)) out.add(w);
};
for (const v of variants) {
  for (const s of sizes) {
    const words: string[] = JSON.parse(readFileSync(join(pkgDir, `${v}-words-${s}.json`), 'utf8'));
    // lower case only: drops proper nouns, apostrophes, accents
    for (const w of words) if (/^[a-z]+$/.test(w)) add(w.toUpperCase());
  }
}
for (const w of list('extra-words.txt')) add(w);

mkdirSync(join(root, 'public'), { recursive: true });
const sorted = [...out].sort();
const blocked = [...BLOCK].filter((w) => w.length >= 3).sort().map((w) => `!${w}`);
writeFileSync(join(root, 'public', 'dict.txt'), [...blocked, ...sorted].join('\n') + '\n');
console.log(`dict.txt: ${sorted.length} words, ${blocked.length} blocked`);
