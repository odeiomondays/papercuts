// The daily challenge: date -> seed -> theme, difficulty and creature.
import { ART, type ArtKind, type ArtLabel } from './art';
import { hashSeed, Rng } from './rng';
import { LANGS, type LangId } from './lang';
import type { Slot, Theme } from './themes';

export type DifficultyId = 'easy' | 'medium' | 'hard';

/**
 * Difficulty is one table, and everything in a fight follows from it:
 *
 *  - wordLen: how long the boss's part words (the targets) are. Longer targets take more cuts to
 *    line up, and they hit harder (a part word deals 3 per letter). Never under MIN_PART_WORD (4).
 *  - hp: not set by hand. It is the damage of ripping every part (3 x letters, summed) times
 *    `hpShare`: under 1, ripping the parts alone wins; over 1, the player also needs theme and
 *    plain words. So a day with longer targets has more HP, in proportion.
 *  - cuts: actions per turn. turns: how many turns the fight lasts. Both were tuned with the bot
 *    (npm run bot): turns are about 2.3x (easy), 1.9x (medium) and 1.6x (hard) the turns the
 *    greedy bot needs, so turns matter on every level instead of only on hard. Rerun the bot after
 *    changing anything here and keep those ratios.
 *  - plainMinLen: the shortest word outside the theme that counts. 4 on every level since words
 *    only read down (hard at 5 left the depth-2 bot winning under 20%); hard keeps its edge in
 *    longer target words, a smaller box and fewer turns (12: ~79% wins for the depth-2 bot).
 *  - letters: every piece in the game, board plus cuttings box. A smaller box on hard means fewer
 *    fresh letters to fish for the target.
 *  - spellable: fairness. After every refill at least this many of the boss's remaining part words
 *    can be spelled from the letters on the board (game.ts makes sure of it). Easy keeps three
 *    within reach, hard one.
 *  - The creature's tape is the same on every level: one strip across the top row (game.ts).
 */
export interface Difficulty {
  id: DifficultyId;
  label: string;
  /** Turns the player has to bring the creature's HP to 0. */
  rounds: number;
  /** Cuts (actions) per turn. */
  cuts: number;
  /** Length range of the part words, letters. */
  wordLen: [number, number];
  /** HP = ripping every part's damage x this. */
  hpShare: number;
  /** Shortest word outside the theme that counts. */
  plainMinLen: number;
  /** Letters in the game: the board plus the cuttings box. Cut letters and spent words go back
   * to the box, and each round's refill comes out of it, so the board never holds more. */
  letters: number;
  /** Part words that can always be spelled from the board after a refill. */
  spellable: number;
  /** Chance a drawn difficulty is this one. */
  weight: number;
}

/** Damage per letter of a part word (game.ts uses the same number). */
export const PART_DAMAGE = 3;

export const DIFFICULTIES: Record<DifficultyId, Difficulty> = {
  easy: { id: 'easy', label: 'Easy', rounds: 16, cuts: 4, wordLen: [4, 4], hpShare: 1.9, plainMinLen: 3, letters: 40, spellable: 3, weight: 0.4 },
  medium: { id: 'medium', label: 'Medium', rounds: 14, cuts: 3, wordLen: [4, 5], hpShare: 1.65, plainMinLen: 3, letters: 36, spellable: 2, weight: 0.4 },
  hard: { id: 'hard', label: 'Hard', rounds: 12, cuts: 3, wordLen: [5, 6], hpShare: 1.65, plainMinLen: 3, letters: 32, spellable: 1, weight: 0.2 },
};

/** HP for a boss: every part's rip damage, times the difficulty's share, rounded to 5. */
export function hpFor(d: Difficulty, words: string[]) {
  const rip = words.reduce((n, w) => n + PART_DAMAGE * w.length, 0);
  return Math.max(20, Math.round((rip * d.hpShare) / 5) * 5);
}

/** Longest word a column can hold (the board's height). */
export const MAX_WORD = 6;
/** A part's word is never shorter than this, on any difficulty: longer words are the point. */
export const MIN_PART_WORD = 4;

/** Arms come in pairs; the feet are one piece (a pair of shoes, a tangle of legs). */
export type PartSlot = 'head' | 'body' | 'arm1' | 'arm2' | 'feet';
export const PART_SLOTS: readonly PartSlot[] = ['head', 'body', 'arm1', 'arm2', 'feet'];

export function baseSlot(s: PartSlot): Slot {
  if (s === 'arm1' || s === 'arm2') return 'arm';
  if (s === 'feet') return 'leg';
  return s;
}

export interface CreaturePart {
  slot: PartSlot;
  word: string;
  themeId: string;
  /** 0..1 from the daily seed: the part's pose and size. */
  look: number;
  /** The art piece it shows (file number in the kit, art.ts); its label is `word`. */
  art?: number;
}

export interface Challenge {
  date: string;
  seed: number;
  theme: Theme;
  contrast: Theme;
  difficulty: Difficulty;
  /** The creature's HP (hpFor: from its part words and the difficulty). */
  hp: number;
  name: string;
  parts: CreaturePart[];
  lang: LangId;
}

export interface ChallengeOptions {
  difficulty?: DifficultyId;
  themeId?: string;
  lang?: LangId;
}

export function makeChallenge(date: string, opts: ChallengeOptions = {}): Challenge {
  const seed = hashSeed(`cutcutcut:${date}`);
  const rng = new Rng(seed).fork('challenge');
  const lang = LANGS[opts.lang ?? 'en'];
  const THEMES = lang.themes;

  const theme = opts.themeId ? THEMES.find((t) => t.id === opts.themeId) ?? THEMES[0]! : rng.pick(THEMES);
  const contrast = rng.pick(THEMES.filter((t) => t.id !== theme.id));
  const difficulty = DIFFICULTIES[opts.difficulty ?? drawDifficulty(rng)];

  // The head is art from the day's theme (the boss is named after it, so a sea day gets a sea
  // head); the other parts are any art. Every part's word is a clue to its picture (art.ts).
  // (`contrast` stays drawn so the day's other draws don't shift.)
  const parts: CreaturePart[] = [];
  const used = new Set<string>();
  const words = new Set<string>();
  const looks = new Rng(seed).fork('look');
  const kindOf = (s: PartSlot): ArtKind => (s === 'arm1' || s === 'arm2' ? 'arm' : s);
  for (const slot of PART_SLOTS) {
    const look = looks.next();
    const all = ART[kindOf(slot)];
    const free = (l: ArtLabel) => !used.has(`${kindOf(slot)}:${l.n}`);
    const themed = slot === 'head' ? all.filter((l) => l.themes.includes(theme.id) && free(l)) : [];
    const pool = [themed, all.filter(free), all].find((p) => p.length)!;
    // Prefer art with a clue in the difficulty's length range (and never longer than a column).
    const lo = Math.max(difficulty.wordLen[0], MIN_PART_WORD), hi = difficulty.wordLen[1];
    const fits = (w: string) => w.length >= lo && w.length <= Math.min(hi, MAX_WORD) && !words.has(w);
    const cluesOf = (l: ArtLabel) => (lang.id === 'pt' ? l.pt : l.en);
    const fitting = pool.filter((l) => cluesOf(l).some(fits));
    const a = rng.pick(fitting.length ? fitting : pool);
    used.add(`${kindOf(slot)}:${a.n}`);
    // the word is one of the picture's clues (never its plain name), and no two parts share one
    // Otherwise the clue closest to the range that still fits a column.
    const clues = cluesOf(a);
    const inRange = clues.filter(fits);
    const off = (w: string) => (w.length < lo ? lo - w.length : w.length > hi ? w.length - hi : 0) + (words.has(w) ? 10 : 0) + (w.length > MAX_WORD || w.length < MIN_PART_WORD ? 100 : 0);
    const word = inRange.length ? rng.pick(inRange) : [...clues].sort((x, y) => off(x) - off(y))[0]!;
    words.add(word);
    parts.push({ slot, word, themeId: a.themes.includes(theme.id) ? theme.id : 'other', look, art: a.n });
  }

  // the boss's name: its head's word plus a suffix (SEED -> SEEDINGTON), no title
  const stem = parts.find((p) => p.slot === 'head')!.word;
  const suffix = rng.pick(lang.suffixes);
  const name = `${stem}${suffix}`;

  const hp = hpFor(difficulty, parts.map((p) => p.word));
  return { date, seed, theme, contrast, difficulty, hp, name, parts, lang: lang.id };
}

function drawDifficulty(rng: Rng): DifficultyId {
  let r = rng.next();
  for (const d of Object.values(DIFFICULTIES)) {
    if ((r -= d.weight) < 0) return d.id;
  }
  return 'medium';
}

export function todayUTC(now = new Date()): string {
  return now.toISOString().slice(0, 10);
}
