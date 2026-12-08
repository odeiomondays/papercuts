// Balance bot: plays many daily challenges and reports win rates per difficulty.
// usage: npm run bot -- [days=40] [depth=1|2]
import { readFileSync } from 'node:fs';
import { DIFFICULTIES, makeChallenge, type DifficultyId } from '../src/core/daily';
import { COLS, Game, parseDict, ROWS, type GameEvent } from '../src/core/game';

const days = Number(process.argv[2] ?? 40);
const depth = Number(process.argv[3] ?? 1);
// optional 4th arg: language (en | pt), for the pt-BR debug build
const lang = process.argv[4] === 'pt' ? 'pt' : 'en';
const dict = parseDict(readFileSync(new URL(`../public/${lang === 'pt' ? 'dict-pt.txt' : 'dict.txt'}`, import.meta.url), 'utf8'));

type Action = { k: 'cut'; c: number; r: number } | { k: 'move'; from: number; to: number };

function legal(g: Game): Action[] {
  const out: Action[] = [];
  for (let c = 0; c < COLS; c++) for (let r = 0; r < ROWS; r++) if (g.canCut(c, r)) out.push({ k: 'cut', c, r });
  for (let f = 0; f < COLS; f++) for (let t = 0; t < COLS; t++) if (g.canMove(f, t)) out.push({ k: 'move', from: f, to: t });
  return out;
}

function apply(g: Game, a: Action): GameEvent[] {
  return a.k === 'cut' ? g.cut(a.c, a.r) : g.move(a.from, a.to);
}

/** Value of what an action did right now (only events before the round ends count). */
function value(g: Game, events: GameEvent[]): number {
  let v = 0;
  for (const e of events) {
    if (e.t === 'round' || e.t === 'lost') break;
    if (e.t === 'word' && e.source === 'player') v += e.tore != null ? 6 : e.damage;
    if (e.t === 'rip') v += 25;
    if (e.t === 'won') v += 1000;
  }
  return v - (g.status === 'lost' ? 1000 : 0);
}

const RARE = new Set([...'QXJZVKWY']);

function chooseAction(g: Game): Action {
  const acts = legal(g);
  let best: Action | null = null;
  let bestV = 0;
  for (const a of acts) {
    const sim = g.clone();
    let v = value(sim, apply(sim, a));
    if (depth >= 2 && v === 0 && sim.status === 'playing' && sim.round === g.round) {
      for (const b of legal(sim)) {
        const sim2 = sim.clone();
        v = Math.max(v, value(sim2, apply(sim2, b)) * 0.9);
      }
    }
    if (v > bestV) {
      bestV = v;
      best = a;
    }
  }
  if (best) return best;
  // Nothing scores: cut an awkward letter that isn't taped, to make room for new ones.
  const cuts = acts.filter((a): a is Extract<Action, { k: 'cut' }> => a.k === 'cut' && !g.isTaped(a.c, a.r));
  const rare = cuts.filter((a) => RARE.has(g.letterAt(a.c, a.r)!.ch));
  return rare[0] ?? cuts[cuts.length - 1] ?? acts[0]!;
}

interface Row {
  win: number;
  rounds: number[];
  hpLeft: number[];
  ripped: number;
  words: number;
  plain: number;
  theme: number;
  part: number;
  refill: number;
  tears: number;
  roundsPlayed: number;
  near: number;
  tapeWords: number;
  mono: number;
  syl: number;
  hp: number;
  len: number;
  cutWords: number;
  spell: number;
  checks: number;
}

// BOT_ONLY=hard runs one difficulty; BOT_TUNE='{"hpShare":1}' patches it, to try a balance change
const ids: DifficultyId[] = process.env.BOT_ONLY ? [process.env.BOT_ONLY as DifficultyId] : ['easy', 'medium', 'hard'];
if (process.env.BOT_TUNE) for (const id of ids) Object.assign(DIFFICULTIES[id], JSON.parse(process.env.BOT_TUNE));
const t0 = Date.now();
for (const id of ids) {
  const row: Row = { win: 0, rounds: [], hpLeft: [], ripped: 0, words: 0, plain: 0, theme: 0, part: 0, refill: 0, tears: 0, roundsPlayed: 0, near: 0, tapeWords: 0, mono: 0, syl: 0, hp: 0, len: 0, cutWords: 0, spell: 0, checks: 0 };
  for (let d = 0; d < days; d++) {
    const date = new Date(Date.UTC(2027, 0, 1 + d)).toISOString().slice(0, 10);
    const g = new Game(makeChallenge(date, { difficulty: id, lang }), dict);
    const ch = g.challenge; row.hp += ch.hp; row.len += ch.parts.reduce((n, p) => n + p.word.length, 0) / ch.parts.length;
    row.syl += g.grid.flat().filter((l) => l && l.ch.length > 1).length / g.letterCount();
    let guard = 0;
    while (g.status === 'playing' && guard++ < 500) {
      const before = g.round;
      if (g.actionsLeft <= 0 || !legal(g).length) g.endRound();
      else apply(g, chooseAction(g));
      // fairness: right after each refill, are enough part words spellable from the board?
      if (g.round !== before && g.status === 'playing') {
        row.checks++;
        if (g.spellableParts().length >= Math.min(g.challenge.difficulty.spellable, g.parts.filter((p) => p.attached).length)) row.spell++;
      }
    }
    if (g.status === 'won') {
      row.win++;
      row.rounds.push(g.round);
    } else row.hpLeft.push(g.hp / g.maxHp);
    row.ripped += g.parts.filter((p) => !p.attached).length;
    row.roundsPlayed += Math.min(g.round, g.maxRounds);
    row.tears += g.stats.tears;
    row.near += g.stats.nearDrops;
    row.refill += g.stats.refillWords;
    row.tapeWords += g.stats.tapeWords;
    row.mono += g.stats.monoWords;
    for (const e of g.log) if (e.t === 'word') {
      row.words++;
      row[e.kind]++;
    }
  }
  const med = (xs: number[]) => (xs.length ? [...xs].sort((a, b) => a - b)[Math.floor(xs.length / 2)] : NaN);
  const avg = (xs: number[]) => (xs.length ? xs.reduce((a, b) => a + b, 0) / xs.length : NaN);
  const d = DIFFICULTIES[id];
  console.log(
    `${id.padEnd(6)} hp~${(row.hp / days).toFixed(0)} word len ${(row.len / days).toFixed(1)} cuts ${d.cuts} turns ${d.rounds} | fair ${((row.spell / Math.max(1, row.checks)) * 100).toFixed(0)}% | median turns to win ${med(row.rounds)} | win ${((row.win / days) * 100).toFixed(0)}% ` +
      `| rounds to win ${avg(row.rounds).toFixed(1)} | hp left on loss ${(avg(row.hpLeft) * 100).toFixed(0)}% ` +
      `| parts ripped ${(row.ripped / days).toFixed(1)}/5 | words/round ${(row.words / row.roundsPlayed).toFixed(2)} ` +
      `(plain ${((row.plain / row.words) * 100).toFixed(0)}%, theme ${((row.theme / row.words) * 100).toFixed(0)}%, part ${((row.part / row.words) * 100).toFixed(0)}%, from refill ${((row.refill / row.words) * 100).toFixed(0)}%) ` +
      `| tears/game ${(row.tears / days).toFixed(1)} (by word ${(row.tapeWords / days).toFixed(1)}) | one-paper words ${((row.mono / row.words) * 100).toFixed(0)}% ` +
      `| syllable pieces ${((row.syl / days) * 100).toFixed(0)}% | near-words/game ${(row.near / days).toFixed(1)}`,
  );
}
console.log(`${days} days x 3 difficulties, depth ${depth}, ${((Date.now() - t0) / 1000).toFixed(1)}s`);
