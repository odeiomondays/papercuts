// How "given" are the boards? For each fresh board and each refill (no play in between), counts:
//   oneCut    cuts that finish a vertical word right away (any word that deals damage)
//   oneCutT   ...of which part/theme words
//   oneAct    cuts or moves that finish a part/theme word (a word one action from complete)
// usage: npx tsx scripts/near-stats.ts [days=30] [lang=pt] ['{"nearChance":0.85}']
import { readFileSync } from 'node:fs';
import { makeChallenge } from '../src/core/daily';
import { COLS, Game, parseDict, ROWS, type GameEvent, type GameOptions } from '../src/core/game';

const days = Number(process.argv[2] ?? 30);
const lang = process.argv[3] === 'en' ? 'en' : 'pt';
const opts: GameOptions = JSON.parse(process.argv[4] ?? '{}');
const dict = parseDict(readFileSync(new URL(`../public/${lang === 'pt' ? 'dict-pt.txt' : 'dict.txt'}`, import.meta.url), 'utf8'));

const vWords = (ev: GameEvent[]) => ev.filter((e): e is Extract<GameEvent, { t: 'word' }> => e.t === 'word' && e.source === 'player' && e.chain === 1);

function measure(g: Game) {
  let oneCut = 0, oneCutT = 0, oneAct = 0;
  const words = new Set<string>();
  for (let c = 0; c < COLS; c++) for (let r = 0; r < ROWS; r++) {
    if (!g.canCut(c, r)) continue;
    const k = g.clone();
    k.actionsLeft = 9;
    const w = vWords(k.cut(c, r));
    if (w.length) oneCut++;
    if (w.some((x) => x.kind !== 'plain')) { oneCutT++; oneAct++; w.forEach((x) => x.kind !== 'plain' && words.add(x.word)); }
  }
  for (let f = 0; f < COLS; f++) for (let t = 0; t < COLS; t++) {
    if (!g.canMove(f, t)) continue;
    const k = g.clone();
    k.actionsLeft = 9;
    const w = vWords(k.move(f, t));
    if (w.some((x) => x.kind !== 'plain')) { oneAct++; w.forEach((x) => x.kind !== 'plain' && words.add(x.word)); }
  }
  return { oneCut, oneCutT, oneAct, words: words.size };
}

const tot = { boards: 0, oneCut: 0, oneCutT: 0, oneAct: 0, words: 0, withGift: 0 };
for (let d = 0; d < days; d++) {
  const date = new Date(Date.UTC(2026, 11, 1 + d)).toISOString().slice(0, 10);
  const g = new Game(makeChallenge(date, { lang, difficulty: 'hard' }), dict, opts);
  for (let round = 0; round < 8 && g.status === 'playing'; round++) {
    const m = measure(g);
    tot.boards++;
    tot.oneCut += m.oneCut;
    tot.oneCutT += m.oneCutT;
    tot.oneAct += m.oneAct;
    tot.words += m.words;
    if (m.words) tot.withGift++;
    g.endRound();
  }
}
const avg = (n: number) => (n / tot.boards).toFixed(2);
console.log(JSON.stringify(opts), `boards ${tot.boards}`, `| cuts that finish a word ${avg(tot.oneCut)}`, `| ...target word ${avg(tot.oneCutT)}`, `| actions that finish a target ${avg(tot.oneAct)}`, `| distinct target words 1 action away ${avg(tot.words)}`, `| boards with one ${((tot.withGift / tot.boards) * 100).toFixed(0)}%`);
