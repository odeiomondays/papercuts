// Rules of a Cutcutcut fight. Pure TypeScript, no DOM: the client, the server (to replay and
// verify a result) and the balance bot all run this same file.
//
// Board: COLS x ROWS, row 0 is the top edge next to the creature. Letters are pulled toward the
// creature (upward), like units in Clash of Heroes. Tape cells are glued in place: free letters
// slide past them, words can't use them, and they can't be moved or cut.
import { Rng } from './rng';
import { baseSlot, PART_DAMAGE, type Challenge, type CreaturePart, type PartSlot } from './daily';
import { LANGS, type LangPack } from './lang';

export const COLS = 7;
export const ROWS = 6;
/** Cuts per turn when no difficulty says otherwise (each difficulty sets its own: daily.ts). */
export const ACTIONS_PER_ROUND = 3;
/**
 * Words read top to bottom only, and every word attacks. While the creature's tape is on, it is
 * a shield: the next word goes into the tape instead and tears it (no damage, no rip). See TAPE_ROW.
 */
export const MIN_WORD = 3;
/**
 * 4-round tape cycle. The first round of each cycle is free (the next strips are shown as dashes);
 * tape is on for the 3 rounds after it. So the fight opens on a free round: rounds 1, 5, 9... free.
 */
export const TAPE_CYCLE = 4;
export const TAPE_ON_ROUNDS = 3;
/** The tape always goes across this row, the full width of the board: the one nearest the
 * creature. Letters under it are glued and out of words until it comes off. */
export const TAPE_ROW = 0;
/** Letters on the opening board (of COLS * ROWS = 42). */
export const START_LETTERS = 22;
/** At the end of every round the whole cuttings box empties onto the board, up to a full board. */
export const MAX_LETTERS = 42;

export type Pos = readonly [col: number, row: number];

export interface Letter {
  id: number;
  /** One letter, or a syllable piece of 2-3 letters (TH, ING...) that moves and reads as one. */
  ch: string;
  /**
   * Paper (0-3): color, texture and typeface. A clipping's pieces share one, but papers repeat
   * across clippings, so same paper suggests a group without proving it. A word on one paper
   * deals bonus damage.
   */
  mag: number;
  /** Theme or part word this piece was cut from, if any. */
  from?: string;
  /** Pieces dropped together as one clipping share an id (same paper, same typeface). */
  clip?: number;
  /**
   * Letters sharing a piece id are one strip of paper spanning 2-3 consecutive rows of a column:
   * they fall and move together. Cutting a letter out of a strip splits it. Single-cell pieces
   * have no id.
   */
  piece?: number;
}

export interface Tape {
  id: number;
  cells: Pos[];
}

export interface Part extends CreaturePart {
  attached: boolean;
}

export type WordKind = 'part' | 'theme' | 'plain';

export type GameEvent =
  /**
   * A word hits the creature, or, while the tape is on, goes into the tape and tears it (`tore`,
   * the tape's id; then damage is 0 and no part is ripped).
   */
  | { t: 'word'; word: string; kind: WordKind; cells: Pos[]; ids: number[]; damage: number; chain: number; source: 'player' | 'refill'; mono: boolean; tore?: number }
  | { t: 'rip'; slot: PartSlot; word: string }
  /**
   * The board as it stands after a step: the action's own cut/move and fall ('action'), each
   * chain's fall ('chain'), new pieces at the end of a round ('refill'). Lets a client replay a
   * turn step by step instead of jumping to the end state.
   */
  | { t: 'board'; grid: (Letter | null)[][]; why: 'action' | 'chain' | 'refill' }
  | { t: 'tape'; tapes: Tape[] }
  | { t: 'tapeOff' }
  | { t: 'tear'; tapeId: number }
  | { t: 'plan'; cells: Pos[][] }
  | { t: 'round'; round: number }
  | { t: 'won' }
  | { t: 'lost' };

export interface GameStats {
  words: number;
  damage: number;
  refillWords: number;
  tears: number;
  longestChain: number;
  nearDrops: number;
  /** Words spent on the tape. */
  tapeWords: number;
  /** Vertical words on a single paper. */
  monoWords: number;
}

export interface GameOptions {
  /** Chance that a refill drop is a 2-3 letter clipping from a theme/part word. */
  clipChance?: number;
  /** Minimum length for words outside the theme (theme and part words count from MIN_WORD).
   * Defaults to the difficulty's. */
  plainMinLen?: number;
  /** If true, words that new letters form on their own are rerolled instead of firing. */
  scrubRefill?: boolean;
  /** Chance per refill of dropping a part/theme word with intruder letters in it. */
  nearChance?: number;
  /** How many intruder letters break that word up: each one is a cut the player has to spot. */
  nearIntruders?: number;
  /** Chance that a common syllable inside a clipping (TH, ING...) is cut as one piece. */
  syllableChance?: number;
  /** Chance that a 2-3 piece clipping arrives glued as one multi-cell strip. */
  bondChance?: number;
}

/**
 * The planted word (see dropNearWord): how often a refill brings one, and how many intruders it
 * hides. With 0.85 and one intruder, 85% of boards arrived with a target one cut from complete,
 * which reads as handed over; two intruders make it something to spot and plan (two of a turn's
 * cuts), and fewer drops leave more boards to build from scratch.
 */
export const NEAR = { chance: 0.5, intruders: 2 };

/** Longest multi-cell strip, in cells. */
export const MAX_STRIP = 3;


interface Candidate {
  word: string;
  cells: Pos[];
  kind: WordKind;
  rank: number;
}

const MAGAZINES = 4;

export class Game {
  readonly challenge: Challenge;
  readonly maxHp: number;
  readonly maxRounds: number;
  hp: number;
  round = 1;
  /** Cuts per turn (the difficulty's). */
  readonly cutsPerRound: number;
  actionsLeft: number;
  status: 'playing' | 'won' | 'lost' = 'playing';
  grid: (Letter | null)[][];
  tapes: Tape[] = [];
  planned: Pos[][] | null = null;
  parts: Part[];
  log: GameEvent[] = [];
  stats: GameStats = { words: 0, damage: 0, refillWords: 0, tears: 0, longestChain: 0, nearDrops: 0, tapeWords: 0, monoWords: 0 };

  private dict: Set<string>;
  private themeWords: Set<string>;
  private rng: Rng;
  private nextId = 1;
  /** Letters of planted words, intruders included (dropNearWord): the fairness rule never swaps
   * them for a letter a target needs, which could quietly mend or break the planted word. */
  private planted = new Set<number>();
  private opts: Required<GameOptions>;
  /** Letter frequency and syllable pieces for the challenge's language. */
  private lang: LangPack;

  constructor(challenge: Challenge, dict: Set<string>, opts: GameOptions = {}, _clone?: true) {
    this.challenge = challenge;
    this.lang = LANGS[challenge.lang ?? 'en'];
    this.opts = { clipChance: 0.6, plainMinLen: challenge.difficulty.plainMinLen, scrubRefill: true, nearChance: NEAR.chance, nearIntruders: NEAR.intruders, syllableChance: 0.85, bondChance: 0.45, ...opts };
    this.maxHp = this.hp = challenge.hp;
    this.actionsLeft = this.cutsPerRound = challenge.difficulty.cuts;
    this.maxRounds = challenge.difficulty.rounds;
    this.parts = challenge.parts.map((p) => ({ ...p, attached: true }));
    this.themeWords = new Set([...challenge.theme.words, ...challenge.parts.filter((p) => p.themeId === challenge.theme.id).map((p) => p.word)]);
    this.dict = new Set(dict);
    for (const w of [...this.themeWords, ...challenge.parts.map((p) => p.word)]) this.dict.add(w);
    this.rng = new Rng(challenge.seed).fork('board');
    this.grid = Array.from({ length: COLS }, () => Array<Letter | null>(ROWS).fill(null));
    if (_clone) return;

    this.refill(Math.min(START_LETTERS, this.letterTotal));
    this.settleRefill();
    this.planTapes();
  }

  // ---------- queries ----------

  letterAt(c: number, r: number): Letter | null {
    return this.grid[c]?.[r] ?? null;
  }

  tapeAt(c: number, r: number): Tape | undefined {
    return this.tapes.find((t) => t.cells.some(([tc, tr]) => tc === c && tr === r));
  }

  isTaped(c: number, r: number): boolean {
    return this.tapeAt(c, r) !== undefined;
  }

  /** Every cell of the piece at (c, r), top to bottom: one cell for a single letter. */
  pieceCells(c: number, r: number): Pos[] {
    const col = this.grid[c];
    const l = col?.[r];
    if (!col || !l) return [];
    if (l.piece == null) return [[c, r]];
    let top = r, bottom = r;
    while (top > 0 && col[top - 1]?.piece === l.piece) top--;
    while (bottom < ROWS - 1 && col[bottom + 1]?.piece === l.piece) bottom++;
    return Array.from({ length: bottom - top + 1 }, (_, i) => [c, top + i] as const);
  }

  /** A piece is glued if tape covers any of its cells. */
  isGlued(c: number, r: number): boolean {
    return this.pieceCells(c, r).some(([x, y]) => this.isTaped(x, y));
  }

  /**
   * The movable piece of a column: the free piece farthest from the creature (glued pieces never
   * move, and pieces above them may still leave), or null.
   */
  movablePiece(c: number): Pos[] | null {
    for (let r = ROWS - 1; r >= 0; r--) {
      if (!this.grid[c]![r]) continue;
      const cells = this.pieceCells(c, r);
      if (cells.some(([x, y]) => this.isTaped(x, y))) {
        r = cells[0]![1];
        continue;
      }
      return cells;
    }
    return null;
  }

  /** Bottom row of the column's movable piece, or -1. */
  lastRow(c: number): number {
    return this.movablePiece(c)?.at(-1)?.[1] ?? -1;
  }

  /** True if (c, r) is a cell of its column's movable piece. */
  isMovable(c: number, r: number): boolean {
    return !!this.movablePiece(c)?.some(([, y]) => y === r);
  }

  /** Empty, untaped rows of a column, top to bottom. After gravity they sit at the far end. */
  emptyRows(c: number): number[] {
    const out: number[] = [];
    for (let r = 0; r < ROWS; r++) if (!this.grid[c]![r] && !this.isTaped(c, r)) out.push(r);
    return out;
  }

  /** The lowest run of `n` consecutive empty, untaped rows in a column (top to bottom), or null. */
  private bottomRun(c: number, n: number): number[] | null {
    let run = 0;
    for (let r = ROWS - 1; r >= 0; r--) {
      run = !this.grid[c]![r] && !this.isTaped(c, r) ? run + 1 : 0;
      if (run === n) return Array.from({ length: n }, (_, i) => r + i);
    }
    return null;
  }

  /** A letter under the tape can't be cut: it waits for the glue to give out, or for a word to
   * tear the tape. */
  canCut(c: number, r: number): boolean {
    return this.status === 'playing' && this.actionsLeft >= 1 && !!this.letterAt(c, r) && !this.isTaped(c, r);
  }

  /** A column's movable piece can go to another column with a run of empty rows its height. */
  canMove(from: number, to: number): boolean {
    if (this.status !== 'playing' || this.actionsLeft < 1 || from === to) return false;
    const piece = this.movablePiece(from);
    return !!piece && this.bottomRun(to, piece.length) !== null;
  }

  attachedArms(): number {
    return this.parts.filter((p) => p.attached && baseSlot(p.slot) === 'arm').length;
  }

  hasHead(): boolean {
    return this.parts.some((p) => p.attached && p.slot === 'head');
  }

  /** How many letters of a part's word the hint shows: the first, plus one more every 3 rounds. */
  hintLetters(word: string): number {
    return Math.min(word.length - 1, 1 + Math.floor((this.round - 1) / 3));
  }

  /** Round in the 4-round tape cycle: 0 free, 1-3 tape on. */
  tapePhase(round = this.round): number {
    return (round - 1) % TAPE_CYCLE;
  }

  /** Tape rounds left including this one, or 0 on a free round. */
  tapeRoundsLeft(round = this.round): number {
    const phase = this.tapePhase(round);
    return phase === 0 ? 0 : TAPE_CYCLE - phase;
  }

  /** Pieces on the board (a syllable piece counts once). */
  letterCount(): number {
    return this.grid.reduce((n, col) => n + col.filter(Boolean).length, 0);
  }

  /** Letters in the game (board + box): the challenge's difficulty sets it. */
  get letterTotal(): number {
    return this.challenge.difficulty.letters;
  }

  /** The cuttings box: letters off the board, waiting to drop in at the next refill. Cut letters
   * and spent words return here. A syllable piece counts as one. */
  boxCount(grid = this.grid): number {
    return Math.max(0, this.letterTotal - grid.reduce((n, col) => n + col.filter(Boolean).length, 0));
  }

  /**
   * Where every piece would sit after cutting (c, r), without reading any words: the "ghost" the
   * player sees before confirming.
   */
  previewCut(c: number, r: number): Map<number, Pos> {
    const g = this.clone();
    g.removeCells([[c, r]]);
    g.gravity();
    const out = new Map<number, Pos>();
    for (let x = 0; x < COLS; x++) for (let y = 0; y < ROWS; y++) {
      const l = g.grid[x]![y];
      if (l) out.set(l.id, [x, y]);
    }
    return out;
  }

  // ---------- actions (each returns the events it caused) ----------

  cut(c: number, r: number): GameEvent[] {
    if (!this.canCut(c, r)) throw new Error(`illegal cut ${c},${r}`);
    const start = this.log.length;
    this.actionsLeft -= 1;
    this.removeCells([[c, r]]);
    this.gravity();
    this.snap('action');
    this.resolve('player');
    this.afterAction();
    return this.log.slice(start);
  }

  /**
   * Where a move puts the travelling piece (top row in `to`), before any word it forms is read:
   * a preview must show the landing even when the move scores.
   */
  previewMove(from: number, to: number): number {
    if (!this.canMove(from, to)) return -1;
    const k = this.clone();
    const cells = k.movablePiece(from)!;
    const letters = cells.map(([c, r]) => k.grid[c]![r]!);
    for (const [c, r] of cells) k.grid[c]![r] = null;
    k.bottomRun(to, letters.length)!.forEach((r, i) => (k.grid[to]![r] = letters[i]!));
    k.gravity();
    for (let r = 0; r < ROWS; r++) if (k.grid[to]![r]?.id === letters[0]!.id) return r;
    return -1;
  }

  move(from: number, to: number): GameEvent[] {
    if (!this.canMove(from, to)) throw new Error(`illegal move ${from}->${to}`);
    const start = this.log.length;
    // the whole piece travels: it lands in the lowest run of empty rows its height, then falls
    const cells = this.movablePiece(from)!;
    const letters = cells.map(([c, r]) => this.grid[c]![r]!);
    for (const [c, r] of cells) this.grid[c]![r] = null;
    this.bottomRun(to, letters.length)!.forEach((r, i) => (this.grid[to]![r] = letters[i]!));
    this.actionsLeft -= 1;
    this.gravity();
    this.snap('action');
    this.resolve('player');
    this.afterAction();
    return this.log.slice(start);
  }

  /** Ends the round early (the ">>>" button). Also called when actions run out. */
  endRound(): GameEvent[] {
    const start = this.log.length;
    if (this.status !== 'playing') return [];
    const phase = this.tapePhase();
    // The glue gives out after 3 rounds, before the new letters land: whatever was held under the
    // tape settles, and a word it was keeping apart fires.
    if (phase === TAPE_ON_ROUNDS && this.tapes.length) {
      this.emit({ t: 'tapeOff' });
      this.tapes = [];
      this.gravity();
      this.snap('chain');
      this.resolve('player');
      if (this.status !== 'playing') return this.log.slice(start);
    }
    // the whole box drops in, until the board is full
    this.refill(Math.min(MAX_LETTERS, this.letterTotal));
    if (this.opts.scrubRefill) {
      this.settleRefill();
      this.snap('refill');
    } else {
      this.snap('refill');
      this.resolve('refill');
    }
    if (this.status !== 'playing') return this.log.slice(start);

    // End of the free round: the telegraphed strips land. End of the third taped round: the next
    // ones are shown, as dashes, for the free round.
    if (phase === 0) this.applyPlannedTapes();
    else if (phase === TAPE_ON_ROUNDS) this.planTapes();

    this.round++;
    this.actionsLeft = this.cutsPerRound;
    if (this.round > this.maxRounds) {
      this.status = 'lost';
      this.emit({ t: 'lost' });
    } else {
      this.emit({ t: 'round', round: this.round });
    }
    return this.log.slice(start);
  }

  clone(): Game {
    const g = new Game(this.challenge, new Set(), this.opts, true);
    g.dict = this.dict;
    g.themeWords = this.themeWords;
    g.hp = this.hp;
    g.round = this.round;
    g.actionsLeft = this.actionsLeft;
    g.status = this.status;
    g.grid = this.grid.map((col) => col.slice());
    g.tapes = this.tapes.map((t) => ({ id: t.id, cells: [...t.cells] }));
    g.planned = this.planned ? this.planned.map((p) => [...p]) : null;
    g.parts = this.parts.map((p) => ({ ...p }));
    g.stats = { ...this.stats };
    g.rng = this.rng.clone();
    g.nextId = this.nextId;
    g.planted = new Set(this.planted);
    return g;
  }

  // ---------- internals ----------

  private afterAction() {
    if (this.status === 'playing' && this.actionsLeft <= 0) this.endRound();
  }

  private emit(e: GameEvent) {
    this.log.push(e);
  }

  /**
   * Takes letters off the board and mends the strips they belonged to: a strip cut in the middle
   * becomes two pieces, a strip cut down to one letter becomes a single piece. Letters are never
   * mutated (snapshots share them), so a mended letter is a copy with the same id.
   */
  private removeCells(cells: Pos[]) {
    const touched = new Set<number>();
    for (const [c, r] of cells) {
      if (this.grid[c]![r]?.piece != null) touched.add(c);
      this.grid[c]![r] = null;
    }
    for (const c of touched) this.mendPieces(c);
  }

  /** Gives every contiguous run of a column's strip its own id; a run of one is a single piece. */
  private mendPieces(c: number) {
    const col = this.grid[c]!;
    const seen = new Set<number>();
    for (let r = 0; r < ROWS; ) {
      const l = col[r];
      if (l?.piece == null) {
        r++;
        continue;
      }
      let end = r;
      while (end + 1 < ROWS && col[end + 1]?.piece === l.piece) end++;
      const id = end === r ? undefined : seen.has(l.piece) ? this.nextId++ : l.piece;
      if (id !== undefined) seen.add(id);
      for (let k = r; k <= end; k++) {
        const x = col[k]!;
        if (x.piece !== id) {
          const copy: Letter = { ...x };
          if (id === undefined) delete copy.piece;
          else copy.piece = id;
          col[k] = copy;
        }
      }
      r = end + 1;
    }
  }

  /** Records the board after a step (letters are never mutated, so a shallow copy is enough). */
  private snap(why: 'action' | 'chain' | 'refill') {
    this.emit({ t: 'board', grid: this.grid.map((col) => col.slice()), why });
  }

  /**
   * Pulls free pieces toward row 0, in order, each as one unit. Tape glues the pieces under it
   * (a strip with any taped cell is glued whole). Free pieces slide past glued cells, so tape
   * never leaves holes new letters can't reach; a strip needs a gap its full height to get by.
   */
  private gravity() {
    for (let c = 0; c < COLS; c++) {
      const col = this.grid[c]!;
      const blocked = new Set<number>();
      for (let r = 0; r < ROWS; r++) {
        if (!this.isTaped(c, r)) continue;
        blocked.add(r);
        for (const [, y] of this.pieceCells(c, r)) blocked.add(y);
      }
      // the free pieces, top to bottom
      const pieces: Letter[][] = [];
      for (let r = 0; r < ROWS; ) {
        if (!col[r] || blocked.has(r)) {
          r++;
          continue;
        }
        const cells = this.pieceCells(c, r);
        pieces.push(cells.map(([, y]) => col[y]!));
        r = cells.at(-1)![1] + 1;
      }
      for (let r = 0; r < ROWS; r++) if (!blocked.has(r)) col[r] = null;
      // each lands in the first gap its height, below the one before it
      let cursor = 0;
      for (const p of pieces) {
        let at = cursor;
        while (at + p.length <= ROWS && [...Array(p.length).keys()].some((i) => blocked.has(at + i))) at++;
        p.forEach((l, i) => (col[at + i] = l));
        cursor = at + p.length;
      }
    }
  }

  private poolWord(minLen: number): string {
    const partWords = this.parts.filter((p) => p.attached).map((p) => p.word);
    const pool = (this.rng.chance(0.5) && partWords.length ? partWords : [...this.themeWords]).filter((w) => w.length >= minLen);
    return pool.length ? this.rng.pick(pool) : this.rng.pick([...this.themeWords].filter((w) => w.length >= minLen));
  }

  private singleLetter(mag: number): Letter {
    if (this.rng.chance(0.12)) return this.newLetter(this.rng.pick(this.lang.loose), mag);
    if (this.rng.chance(0.5)) {
      const w = this.poolWord(1);
      return this.newLetter(w[this.rng.int(w.length)]!, mag, w);
    }
    return this.newLetter(this.randomLetter(), mag);
  }

  /** A loose letter by the language's frequency; Q comes as the QU piece. */
  private randomLetter(): string {
    const ch = this.lang.freq[this.rng.int(this.lang.freq.length)]!;
    return ch === 'Q' ? 'QU' : ch;
  }

  /** Splits a clipping into pieces, sometimes keeping a common syllable as one piece. */
  private piecesOf(s: string): string[] {
    const out: string[] = [];
    for (let i = 0; i < s.length; ) {
      const syl = [3, 2].map((n) => s.slice(i, i + n)).find((p) => p.length > 1 && this.lang.syllables.has(p));
      if (syl && this.rng.chance(this.opts.syllableChance)) {
        out.push(syl);
        i += syl.length;
      } else {
        out.push(s[i]!);
        i++;
      }
    }
    return out;
  }

  private newLetter(ch: string, mag: number, from?: string, clip?: number, piece?: number): Letter {
    const l: Letter = { id: this.nextId++, ch, mag };
    if (from) l.from = from;
    if (clip) l.clip = clip;
    if (piece) l.piece = piece;
    return l;
  }

  /**
   * A new strip id for `n` pieces about to be laid in `rows`, if they arrive glued: only 2-3
   * pieces in consecutive rows, and only some of the time.
   */
  private bondFor(rows: number[]): number | undefined {
    const n = rows.length;
    if (n < 2 || n > MAX_STRIP || rows[n - 1]! - rows[0]! !== n - 1) return undefined;
    return this.rng.chance(this.opts.bondChance) ? this.nextId++ : undefined;
  }

  /**
   * Adds letters until the board holds `target` of them, mostly as vertical clippings of
   * theme/part words. The board is never topped up to full, so there's room to move letters.
   */
  private refill(target: number) {
    if (this.rng.chance(this.opts.nearChance)) this.dropNearWord(target - this.letterCount());
    for (;;) {
      const budget = target - this.letterCount();
      if (budget <= 0) return;
      const open = [...Array(COLS).keys()].filter((c) => this.emptyRows(c).length > 0);
      if (!open.length) return;
      // Of two random columns, fill the emptier one, so heights stay uneven but not ragged.
      const a = this.rng.pick(open);
      const b = this.rng.pick(open);
      const c = this.emptyRows(a).length >= this.emptyRows(b).length ? a : b;
      const rows = this.emptyRows(c);
      if (rows.length >= 2 && budget >= 2 && this.rng.chance(this.opts.clipChance)) {
        // Clippings are 2-4 letters; a syllable piece packs some of them into one cell.
        const len = this.rng.range(2, 4);
        const word = this.poolWord(len);
        const s = this.rng.int(word.length - len + 1);
        const pieces = this.piecesOf(word.slice(s, s + len)).slice(0, Math.min(rows.length, budget));
        const mag = this.rng.int(MAGAZINES);
        const piece = this.bondFor(rows.slice(0, pieces.length));
        const clip = this.nextId;
        pieces.forEach((p, i) => (this.grid[c]![rows[i]!] = this.newLetter(p, mag, word, clip, piece)));
      } else {
        this.grid[c]![rows[0]!] = this.singleLetter(this.rng.int(MAGAZINES));
      }
    }
  }

  /**
   * Drops a part (or theme) word with intruder letters inside it (NEAR.intruders), in the column
   * with the most room: cutting the intruders closes the gaps and finishes the word. Gives the
   * player something to spot instead of hoping for luck, and it's the game's verb: cut it out.
   */
  private dropNearWord(budget: number) {
    const cols = this.rng.shuffle([...Array(COLS).keys()]).map((c) => ({ c, rows: this.emptyRows(c) })).sort((a, b) => b.rows.length - a.rows.length);
    const best = cols[0]!;
    const want = Math.max(1, this.opts.nearIntruders);
    const room = Math.min(best.rows.length, budget) - want; // letters of the word that fit beside the intruders
    if (room < MIN_WORD) return;
    const partWords = this.parts.filter((p) => p.attached && p.word.length <= room && p.word.length > want).map((p) => p.word);
    const themeWords = [...this.themeWords].filter((w) => w.length >= MIN_WORD && w.length <= room && w.length > want);
    const pool = partWords.length && this.rng.chance(0.65) ? partWords : themeWords;
    if (!pool.length) return;
    const word = this.rng.pick(pool);
    // An intruder must break the word: not a syllable piece, not a copy of a neighbour (T·T·I·T
    // still reads TIT), and not a word with the rest.
    const bad = (x: string, at: number) => x.length > 1 || x === word[at - 1] || x === word[at] || this.dict.has(word.slice(0, at) + x + word.slice(at));
    // The column, top to bottom: word letters (wi = index in the word) and intruders (wi = -1).
    // With short words counting, a stretch of it can spell something by chance (the refill check
    // would break it), or the first cut can finish a piece of the word before the whole (BOA
    // before BOAT): try a few layouts and keep one that reads as nothing until the last cut.
    const layout = () => {
      // each intruder sits in its own gap between two letters of the word
      const gaps = this.rng.shuffle([...Array(word.length - 1).keys()].map((i) => i + 1)).slice(0, want).sort((x, y) => x - y);
      const intruders = gaps.map((at) => {
        let x = this.randomLetter();
        for (let i = 0; i < 8 && bad(x, at); i++) x = this.randomLetter();
        return bad(x, at) ? ([...'XZJV'].find((y) => !bad(y, at)) ?? 'X') : x;
      });
      const out: { ch: string; wi: number }[] = [];
      for (let i = 0; i < word.length; i++) {
        const k = gaps.indexOf(i);
        if (k >= 0) out.push({ ch: intruders[k]!, wi: -1 });
        out.push({ ch: word[i]!, wi: i });
      }
      return out;
    };
    const reads = (col: { ch: string }[]) => {
      const s = col.map((x) => x.ch).join('');
      for (let i = 0; i < s.length; i++) for (let j = i + MIN_WORD; j <= s.length; j++) if (this.dict.has(s.slice(i, j))) return true;
      return false;
    };
    // some order of cutting the intruders finishes the word without a shorter one firing first
    const solvable = (col: { ch: string; wi: number }[], left: number): boolean =>
      left <= 1 || col.some((x, i) => {
        if (x.wi >= 0) return false;
        const next = col.filter((_, j) => j !== i);
        return !reads(next) && solvable(next, left - 1);
      });
    let cells = layout();
    for (let i = 0; i < 30 && (reads(cells) || !solvable(cells, want)); i++) cells = layout();
    const mag = this.rng.int(MAGAZINES);
    const other = (m: number) => (m + 1 + this.rng.int(MAGAZINES - 1)) % MAGAZINES;
    // Usually the word sits on one paper and the intruders on another, so the run reads as broken
    // right where the cuts go, and closing it earns the one-paper bonus. Sometimes the word comes
    // as two clippings on two papers: still findable, no bonus.
    const split = this.rng.chance(0.5) ? 1 + this.rng.int(word.length - 1) : -1;
    const mag2 = split > 0 ? other(mag) : mag;
    const intruderMag = other(mag);
    const clip = this.nextId;
    const rows = best.rows.slice(0, cells.length);
    const clipOf = (i: number) => (cells[i]!.wi < 0 ? 0 : split > 0 && cells[i]!.wi >= split ? clip + 1 : clip);
    // Runs of the word between intruders may come glued as strips (one clipping each).
    const pieceOf = new Map<number, number | undefined>();
    for (let i = 0; i < rows.length; ) {
      let j = i;
      while (j + 1 < rows.length && clipOf(j + 1) === clipOf(i) && clipOf(i) !== 0) j++;
      const id = clipOf(i) === 0 ? undefined : this.bondFor(rows.slice(i, j + 1));
      for (let k = i; k <= j; k++) pieceOf.set(k, id);
      i = j + 1;
    }
    rows.forEach((r, i) => {
      const { ch, wi } = cells[i]!;
      const l = wi < 0 ? this.newLetter(ch, intruderMag) : this.newLetter(ch, split > 0 && wi >= split ? mag2 : mag, word, clipOf(i), pieceOf.get(i));
      this.planted.add(l.id);
      this.grid[best.c]![r] = l;
    });
    this.stats.nearDrops++;
  }

  /**
   * After new letters land: no free words (scrubStartingWords), and the fairness rule (the
   * difficulty's `spellable`: that many remaining part words can be spelled from the board).
   */
  private settleRefill() {
    this.scrubStartingWords();
    for (let i = 0; i < 4 && this.ensureSpellable(); i++) this.scrubStartingWords();
  }

  /** Can `word` be spelled from these pieces? Single letters count; a syllable piece counts only
   * if the word holds it as is. */
  private spellable(word: string, pieces: Letter[]) {
    const have = new Map<string, number>();
    for (const l of pieces) {
      if (l.ch.length > 1 && !word.includes(l.ch)) continue;
      for (const ch of l.ch) have.set(ch, (have.get(ch) ?? 0) + 1);
    }
    const missing: string[] = [];
    for (const ch of word) {
      const n = have.get(ch) ?? 0;
      if (n > 0) have.set(ch, n - 1);
      else missing.push(ch);
    }
    return missing;
  }

  /** Part words spellable from the board right now. */
  spellableParts(): string[] {
    const pieces = this.grid.flat().filter((l): l is Letter => !!l);
    return this.parts.filter((p) => p.attached && !this.spellable(p.word, pieces).length).map((p) => p.word);
  }

  /**
   * The fairness rule: if fewer than `spellable` remaining part words can be spelled from the
   * board, the words closest to it get their missing letters, swapped in for loose letters that no
   * target needs (never taped, never part of a strip, never cut from a part word). Returns true if it changed
   * anything.
   */
  private ensureSpellable(): boolean {
    const targets = new Set(this.parts.filter((p) => p.attached).map((p) => p.word));
    const want = Math.min(this.challenge.difficulty.spellable, this.parts.filter((p) => p.attached).length);
    const all = () => this.grid.flat().filter((l): l is Letter => !!l);
    const ok = new Set(this.spellableParts());
    let changed = false;
    const todo = this.parts
      .filter((p) => p.attached && !ok.has(p.word))
      .map((p) => ({ word: p.word, missing: this.spellable(p.word, all()) }))
      .sort((a, b) => a.missing.length - b.missing.length);
    for (const t of todo) {
      if (ok.size >= want) break;
      const missing = this.spellable(t.word, all());
      for (const ch of missing) {
        // a spot is a loose letter whose loss keeps every word already in reach (and what this
        // word already has) spellable
        const pieces = all();
        const before = this.spellable(t.word, pieces).length;
        const spots: Pos[] = [];
        for (let c = 0; c < COLS; c++)
          for (let r = 0; r < ROWS; r++) {
            const l = this.grid[c]![r];
            if (!l || l.ch.length !== 1 || l.piece != null || this.isTaped(c, r) || targets.has(l.from ?? '') || this.planted.has(l.id)) continue;
            const rest = pieces.filter((x) => x !== l);
            if ([...ok].some((w) => this.spellable(w, rest).length) || this.spellable(t.word, rest).length > before) continue;
            spots.push([c, r]);
          }
        if (!spots.length) break;
        const [c, r] = this.rng.pick(spots);
        const old = this.grid[c]![r]!;
        this.grid[c]![r] = this.newLetter(ch, old.mag);
        changed = true;
      }
      if (!this.spellable(t.word, all()).length) ok.add(t.word);
    }
    return changed;
  }

  /**
   * New letters shouldn't hand out free damage: in each word they formed on their own, reroll one
   * letter. The rest stays, so the board keeps near-words that one cut or move can finish.
   */
  private scrubStartingWords() {
    for (let i = 0; i < 200; i++) {
      // blocked words go too: nothing readable should sit on the board doing nothing
      const found = [...this.selectWords(this.findWords()), ...this.selectWords(this.findWords(true))];
      if (!found.length) return;
      // reroll a letter the spellable part words can spare, if the word has one
      const pieces = this.grid.flat().filter((l): l is Letter => !!l);
      const held = this.spellableParts();
      const spare = ([c, r]: Pos) => {
        const rest = pieces.filter((l) => l !== this.grid[c]![r]);
        return held.every((w) => !this.spellable(w, rest).length);
      };
      for (const w of found) {
        const free = w.cells.filter(spare);
        // spare the planted near-word if the found word has other letters to give
        const loose = free.filter(([c, r]) => !this.planted.has(this.grid[c]![r]!.id));
        const from = loose.length && i < 20 ? loose : free.length && i < 60 ? free : w.cells;
        const [c, r] = from[this.rng.int(from.length)]!;
        // The replacement is a loose letter (no source word, its own typeface, like a patch); a
        // glued strip stays one piece.
        const old = this.grid[c]![r]!;
        this.grid[c]![r] = this.newLetter(this.randomLetter(), old.mag, undefined, undefined, old.piece);
      }
    }
  }

  private classify(word: string): { kind: WordKind; rank: number } {
    if (this.parts.some((p) => p.attached && p.word === word)) return { kind: 'part', rank: 2 };
    if (this.themeWords.has(word)) return { kind: 'theme', rank: 1 };
    return { kind: 'plain', rank: 0 };
  }

  /** Every word readable on the board; with `blocked`, the ones that never score instead. */
  private findWords(blocked = false): Candidate[] {
    const out: Candidate[] = [];
    // A word joins at least 2 pieces and spells at least MIN_WORD letters (syllable pieces count
    // all their letters).
    const scanRun = (cells: Pos[]) => {
      for (let i = 0; i < cells.length; i++) {
        for (let j = i + 2; j <= cells.length; j++) {
          const slice = cells.slice(i, j);
          const word = slice.map(([c, r]) => this.grid[c]![r]!.ch).join('');
          if (word.length < MIN_WORD || !this.dict.has(blocked ? `!${word}` : word)) continue;
          const cls = this.classify(word);
          if (!blocked && cls.kind === 'plain' && word.length < this.opts.plainMinLen) continue;
          out.push({ word, cells: slice, ...cls });
        }
      }
    };
    const usable = (c: number, r: number) => !!this.grid[c]![r] && !this.isTaped(c, r);
    for (let c = 0; c < COLS; c++) {
      let run: Pos[] = [];
      for (let r = 0; r <= ROWS; r++) {
        if (r < ROWS && usable(c, r)) run.push([c, r]);
        else {
          if (run.length >= 2) scanRun(run);
          run = [];
        }
      }
    }
    return out;
  }

  /** Best non-overlapping set: part words first, then theme words, then longer words. */
  private selectWords(cands: Candidate[]): Candidate[] {
    const sorted = [...cands].sort((a, b) => b.rank - a.rank || b.word.length - a.word.length || a.cells[0]![1] - b.cells[0]![1] || a.cells[0]![0] - b.cells[0]![0]);
    const taken = new Set<string>();
    const chosen: Candidate[] = [];
    for (const cand of sorted) {
      if (cand.cells.some(([c, r]) => taken.has(`${c},${r}`))) continue;
      cand.cells.forEach(([c, r]) => taken.add(`${c},${r}`));
      chosen.push(cand);
    }
    return chosen;
  }

  private resolve(source: 'player' | 'refill') {
    for (let chain = 1; this.status === 'playing'; chain++) {
      const words = this.selectWords(this.findWords());
      let fired = false;
      // The tape takes one word: the weakest of this pass, so a part word isn't spent on it when
      // a lesser word fires alongside.
      const worth = (w: Candidate) => w.word.length * (w.kind === 'part' ? PART_DAMAGE : w.kind === 'theme' ? 2 : 1);
      const shield = this.tapes[0] ? words.reduce<Candidate | undefined>((a, w) => (!a || worth(w) < worth(a) ? w : a), undefined) : undefined;
      for (const w of words) {
        // A ripped part's word still counts as a theme word.
        const { kind } = this.classify(w.word);
        const len = w.word.length;
        const pieces = w.cells.map(([c, r]) => this.grid[c]![r]!);
        const ids = pieces.map((l) => l.id);
        const mono = pieces.every((l) => l.mag === pieces[0]!.mag);
        this.removeCells(w.cells);
        fired = true;
        this.stats.words++;
        if (source === 'refill') this.stats.refillWords++;
        if (w === shield) {
          const tape = this.tapes[0]!;
          this.tapes = this.tapes.filter((t) => t !== tape);
          this.stats.tapeWords++;
          this.stats.tears++;
          this.emit({ t: 'word', word: w.word, kind, cells: w.cells, ids, damage: 0, chain, source, mono, tore: tape.id });
          this.emit({ t: 'tear', tapeId: tape.id });
          continue;
        }
        // Base: letters ×1, theme ×2, part ×PART_DAMAGE. One paper adds +1 per letter.
        const damage = len * (kind === 'part' ? PART_DAMAGE : kind === 'theme' ? 2 : 1) + (mono ? len : 0);
        this.hp = Math.max(0, this.hp - damage);
        this.stats.damage += damage;
        if (mono) this.stats.monoWords++;
        this.emit({ t: 'word', word: w.word, kind, cells: w.cells, ids, damage, chain, source, mono });
        if (kind === 'part') {
          const part = this.parts.find((p) => p.attached && p.word === w.word)!;
          part.attached = false;
          this.emit({ t: 'rip', slot: part.slot, word: part.word });
        }
      }
      if (!fired) return;
      this.stats.longestChain = Math.max(this.stats.longestChain, chain);
      this.gravity();
      this.snap('chain');
      if (this.hp <= 0) {
        this.status = 'won';
        this.emit({ t: 'won' });
      }
    }
  }

  // ---------- tape ----------

  /**
   * Telegraphs the next tape: always the whole of TAPE_ROW. The creature throws it, so with no
   * arms left there is none.
   */
  private planTapes() {
    this.planned = this.attachedArms() ? [Array.from({ length: COLS }, (_, c) => [c, TAPE_ROW] as const)] : [];
    this.emit({ t: 'plan', cells: this.planned });
  }

  private applyPlannedTapes() {
    // Arms ripped during the free round take the tape with them.
    const plan = this.attachedArms() ? (this.planned ?? []) : [];
    this.tapes = plan.map((cells) => ({ id: this.nextId++, cells }));
    this.planned = null;
    if (this.tapes.length) this.emit({ t: 'tape', tapes: this.tapes });
  }
}

export function parseDict(text: string): Set<string> {
  return new Set(text.split(/\r?\n/).filter(Boolean));
}
