import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { hpFor, makeChallenge, MAX_WORD, MIN_PART_WORD } from '../src/core/daily';
import { COLS, Game, MAX_LETTERS, parseDict, ROWS, START_LETTERS, type Letter } from '../src/core/game';
import { hashSeed, Rng } from '../src/core/rng';

const dict = parseDict(readFileSync(new URL('../public/dict.txt', import.meta.url), 'utf8'));

let id = 10_000;
// Consecutive letters get different papers, so test words aren't one-paper unless a test says so.
const L = (ch: string, mag = id % 4): Letter => ({ id: id++, ch, mag });

/** Replaces the board with a pattern; '.' is empty. Rows top to bottom. */
function setBoard(g: Game, rows: string[]) {
  g.tapes = [];
  for (let c = 0; c < COLS; c++) for (let r = 0; r < ROWS; r++) {
    const ch = rows[r]?.[c] ?? '.';
    g.grid[c]![r] = ch === '.' ? null : L(ch);
  }
}

function fresh(date = '2026-12-09', difficulty: 'easy' | 'medium' | 'hard' = 'easy') {
  return new Game(makeChallenge(date, { difficulty, themeId: 'sea' }), dict);
}

describe('rng and challenge', () => {
  it('same date gives the same challenge and board', () => {
    const a = fresh();
    const b = fresh();
    expect(a.challenge.name).toBe(b.challenge.name);
    expect(a.challenge.parts).toEqual(b.challenge.parts);
    expect(a.grid.map((c) => c.map((l) => l?.ch).join(''))).toEqual(b.grid.map((c) => c.map((l) => l?.ch).join('')));
  });

  it('different dates differ', () => {
    expect(hashSeed('2026-12-09')).not.toBe(hashSeed('2026-12-10'));
    expect(new Rng(1).next()).not.toBe(new Rng(2).next());
  });

  it('creature has 5 parts', () => {
    expect(fresh().parts).toHaveLength(5);
  });

  it('opening board has no ready-made words', () => {
    for (const date of ['2026-12-01', '2026-12-02', '2026-12-03']) {
      const g = fresh(date);
      const before = g.stats.words;
      expect(before).toBe(0);
    }
  });
});

describe('no word is left sitting on the board', () => {
  /** Every word readable top to bottom on free letters, blocked ones included. */
  const readable = (g: Game) => {
    const out: string[] = [];
    for (let c = 0; c < COLS; c++)
      for (let a = 0; a < ROWS; a++)
        for (let b = a + 2; b <= ROWS; b++) {
          const cells = Array.from({ length: b - a }, (_, i) => a + i);
          if (cells.some((r) => !g.letterAt(c, r) || g.isTaped(c, r))) continue;
          const w = cells.map((r) => g.letterAt(c, r)!.ch).join('');
          if (w.length >= 3 && (dict.has(w) || dict.has(`!${w}`))) out.push(w);
        }
    return out;
  };

  it('after any refill, on every difficulty', () => {
    for (const d of ['easy', 'medium', 'hard'] as const)
      for (let day = 1; day <= 30; day++) {
        const g = fresh(`2027-01-${String(day).padStart(2, '0')}`, d);
        while (g.status === 'playing') {
          expect(readable(g)).toEqual([]);
          g.endRound();
        }
      }
  }, 60_000);

  it('three-letter words count', () => {
    const g = fresh();
    setBoard(g, ['Q......', 'Z......', 'E......', 'N......']);
    expect(g.cut(0, 0).find((e) => e.t === 'word')).toMatchObject({ word: 'ZEN' });
  });
});

describe('cuttings box', () => {
  it('board and box always add up to the game letters, and refills never exceed them', () => {
    for (const d of ['easy', 'medium', 'hard'] as const) {
      const g = fresh('2026-12-09', d);
      const total = g.challenge.difficulty.letters;
      expect(g.letterCount() + g.boxCount()).toBe(total);
      for (let i = 0; i < 6 && g.status === 'playing'; i++) {
        // cut the first letter that can be cut: it goes back to the box
        const before = g.boxCount();
        const at = g.grid.flatMap((col, c) => col.map((l, r) => [c, r, l] as const)).find(([c, r, l]) => l && g.canCut(c, r));
        if (at) {
          g.cut(at[0], at[1]);
          expect(g.boxCount()).toBeGreaterThanOrEqual(before);
        }
        g.endRound();
        expect(g.letterCount()).toBeLessThanOrEqual(total);
        expect(g.letterCount() + g.boxCount()).toBe(total);
      }
    }
  });
});

describe('board rules', () => {
  it('letters move toward the creature after a cut', () => {
    const g = fresh();
    setBoard(g, ['Q......', 'X......', 'Z......']);
    g.cut(0, 0);
    expect(g.letterAt(0, 0)?.ch).toBe('X');
    expect(g.letterAt(0, 1)?.ch).toBe('Z');
  });

  it('a vertical word deals damage and disappears', () => {
    const g = fresh();
    setBoard(g, ['Q......', 'L......', 'A......', 'M......', 'P......']);
    const hp = g.hp;
    const events = g.cut(0, 0);
    const word = events.find((e) => e.t === 'word');
    expect(word).toMatchObject({ word: 'LAMP', damage: 4 });
    expect(g.hp).toBe(hp - 4);
  });

  describe('multi-cell strips', () => {
    /** Glues the letters at rows `rows` of column `c` into one strip. */
    function glue(g: Game, c: number, rows: number[]) {
      const piece = 77_000 + id++;
      for (const r of rows) g.grid[c]![r] = { ...g.grid[c]![r]!, piece };
    }

    it('a strip falls as one piece', () => {
      const g = fresh();
      setBoard(g, ['Q......', 'X......', 'J......']);
      glue(g, 0, [1, 2]);
      g.cut(0, 0);
      expect(g.grid[0]!.map((l) => l?.ch ?? '.').join('')).toBe('XJ....');
      expect(g.letterAt(0, 0)?.piece).toBe(g.letterAt(0, 1)?.piece);
      expect(g.pieceCells(0, 1)).toEqual([[0, 0], [0, 1]]);
    });

    it('moving a strip moves every cell of it', () => {
      const g = fresh();
      setBoard(g, ['Q......', 'X......', 'J......']);
      glue(g, 0, [1, 2]);
      expect(g.movablePiece(0)).toEqual([[0, 1], [0, 2]]);
      expect(g.isMovable(0, 1)).toBe(true);
      g.move(0, 4);
      expect(g.grid[0]!.map((l) => l?.ch ?? '.').join('')).toBe('Q.....');
      expect(g.grid[4]!.map((l) => l?.ch ?? '.').join('')).toBe('XJ....');
      expect(g.letterAt(4, 0)?.piece).toBe(g.letterAt(4, 1)?.piece);
    });

    it('a strip only moves into a column with a gap its height', () => {
      const g = fresh();
      setBoard(g, ['QZ.....', 'XZ.....', 'JZ.....', '.Z.....', '.Z.....']);
      glue(g, 0, [1, 2]);
      expect(g.canMove(0, 1)).toBe(false); // one empty cell left in column 1
      expect(g.canMove(0, 2)).toBe(true);
    });

    it('cutting a letter out of a strip splits it', () => {
      const g = fresh();
      setBoard(g, ['X......', 'Q......', 'J......', '.......']);
      glue(g, 0, [0, 1, 2]);
      g.cut(0, 1);
      // X and J are separate pieces now: J falls under X without bonding to it
      expect(g.grid[0]!.map((l) => l?.ch ?? '.').join('')).toBe('XJ....');
      expect(g.letterAt(0, 0)?.piece).toBeUndefined();
      expect(g.letterAt(0, 1)?.piece).toBeUndefined();
    });

    it('a taped cell glues the whole strip', () => {
      const g = fresh();
      setBoard(g, ['Q......', 'X......', 'J......']);
      glue(g, 0, [1, 2]);
      g.tapes = [{ id: 1, cells: [[0, 2]] }];
      expect(g.movablePiece(0)).toEqual([[0, 0]]); // the strip is glued, Q above it can still go
      g.cut(0, 0);
      expect(g.grid[0]!.map((l) => l?.ch ?? '.').join('')).toBe('.XJ...'); // glued strip stays put
    });

    it('refills bring some glued strips', () => {
      let strips = 0;
      for (const date of ['2026-12-01', '2026-12-02', '2026-12-03', '2026-12-04']) {
        const g = fresh(date);
        for (let i = 0; i < 4; i++) g.endRound();
        const ids = new Set(g.grid.flat().filter((l) => l?.piece != null).map((l) => l!.piece));
        strips += ids.size;
        // every strip is contiguous and 2-3 cells tall
        for (const pid of ids) {
          const cells = g.grid.flatMap((col, c) => col.map((l, r) => (l?.piece === pid ? [c, r] : null)).filter(Boolean)) as [number, number][];
          expect(new Set(cells.map(([c]) => c)).size).toBe(1);
          expect(cells.length).toBeGreaterThanOrEqual(2);
          expect(cells.length).toBeLessThanOrEqual(3);
          const rows = cells.map(([, r]) => r).sort((a, b) => a - b);
          expect(rows.at(-1)! - rows[0]!).toBe(rows.length - 1);
        }
      }
      expect(strips).toBeGreaterThan(0);
    });
  });

  it('a turn records the board after each step, so it can be replayed in order', () => {
    const g = fresh();
    setBoard(g, ['Q......', 'L......', 'A......', 'M......', 'P......', 'X......']);
    const events = g.cut(0, 0);
    const steps = events.filter((e) => e.t === 'board' || e.t === 'word').map((e) => (e.t === 'board' ? `board:${e.why}` : `word:${e.word}`));
    // cut -> fall (LAMP now stands at the top) -> the word fires -> the X falls into the gap
    expect(steps).toEqual(['board:action', 'word:LAMP', 'board:chain']);
    const action = events.find((e) => e.t === 'board' && e.why === 'action');
    expect(action?.t === 'board' && action.grid[0]!.map((l) => l?.ch ?? '.').join('')).toBe('LAMPX.');
    const chain = events.find((e) => e.t === 'board' && e.why === 'chain');
    expect(chain?.t === 'board' && chain.grid[0]!.map((l) => l?.ch ?? '.').join('')).toBe('X.....');
  });

  it('a round ends with a refill snapshot holding the new pieces', () => {
    const g = fresh();
    const before = g.letterCount();
    const events = g.endRound();
    const refill = events.find((e) => e.t === 'board' && e.why === 'refill');
    expect(refill).toBeDefined();
    const pieces = refill?.t === 'board' ? refill.grid.flat().filter(Boolean).length : 0;
    expect(pieces).toBe(g.letterCount());
    expect(pieces).toBeGreaterThan(before);
  });

  it('plain and theme 3-letter words both count', () => {
    const g = fresh();
    setBoard(g, ['Q......', 'D......', 'O......', 'G......']);
    expect(g.cut(0, 0).find((e) => e.t === 'word')).toMatchObject({ word: 'DOG', kind: 'plain' });
    setBoard(g, ['Q......', 'E......', 'E......', 'L......']);
    expect(g.cut(0, 0).find((e) => e.t === 'word')).toMatchObject({ word: 'EEL', kind: 'theme', damage: 6 });
  });

  it('words across are not read', () => {
    const g = fresh();
    setBoard(g, ['QQQQQQQ', 'XEELX..', 'XXXXXXX']);
    expect(g.cut(0, 0).some((e) => e.t === 'word')).toBe(false);
  });

  it('every difficulty sets cuts, turns, word length and a fair board', () => {
    for (const id of ['easy', 'medium', 'hard'] as const) {
      for (let d = 1; d <= 20; d++) {
        const ch = makeChallenge(`2027-02-${String(d).padStart(2, '0')}`, { difficulty: id });
        const g = new Game(ch, dict);
        const diff = ch.difficulty;
        expect(g.actionsLeft).toBe(diff.cuts);
        expect(g.maxRounds).toBe(diff.rounds);
        expect(g.maxHp).toBe(hpFor(diff, ch.parts.map((p) => p.word)));
        for (const p of ch.parts) {
          expect(p.word.length).toBeLessThanOrEqual(MAX_WORD);
          expect(p.word.length).toBeGreaterThanOrEqual(MIN_PART_WORD);
        }
        for (let r = 0; r < 4; r++) {
          expect(g.spellableParts().length).toBeGreaterThanOrEqual(Math.min(diff.spellable, g.parts.filter((p) => p.attached).length));
          g.endRound();
        }
      }
    }
  });

  it('the tape takes the next word: it tears and deals no damage', () => {
    const g = fresh();
    setBoard(g, ['ZZZZZZZ', 'Q......', 'E......', 'E......', 'L......']);
    g.tapes = [{ id: 1, cells: Array.from({ length: COLS }, (_, c) => [c, 0] as const) }];
    const hp = g.hp;
    const events = g.cut(0, 1);
    expect(events.find((e) => e.t === 'word')).toMatchObject({ word: 'EEL', damage: 0, tore: 1 });
    expect(events.some((e) => e.t === 'tear')).toBe(true);
    expect(g.tapes).toHaveLength(0);
    expect(g.hp).toBe(hp);
  });

  it('a part word into the tape does not rip the part; the next word hits', () => {
    const g = fresh();
    const w = g.parts[0]!.word;
    setBoard(g, ['ZZZZZZZ', 'Q......', ...[...w]]);
    g.tapes = [{ id: 1, cells: Array.from({ length: COLS }, (_, c) => [c, 0] as const) }];
    g.cut(0, 1);
    expect(g.parts[0]!.attached).toBe(true);
    setBoard(g, ['Q......', ...[...w]]);
    g.cut(0, 0);
    expect(g.parts[0]!.attached).toBe(false);
  });

  it('when two words fire together, the tape takes the weaker one', () => {
    const g = fresh();
    const w = g.parts[0]!.word; // 4 letters on easy
    setBoard(g, ['ZZZZZZZ', 'QZ.....', 'E' + w[0], 'E' + w[1], 'L' + w[2], '.' + w[3]]);
    g.tapes = [{ id: 1, cells: Array.from({ length: COLS }, (_, c) => [c, 0] as const) }];
    const events = g.cut(0, 1);
    const words = events.filter((e) => e.t === 'word');
    expect(words.find((e) => e.word === 'EEL')).toMatchObject({ tore: 1, damage: 0 });
    expect(words.find((e) => e.word === w)).toMatchObject({ kind: 'part' });
    expect(g.parts[0]!.attached).toBe(false);
  });

  it('the tape is always the whole top row', () => {
    for (const id of ['easy', 'medium', 'hard'] as const) {
      const g = new Game(makeChallenge('2027-03-01', { difficulty: id }), dict);
      expect(g.planned).toEqual([Array.from({ length: COLS }, (_, c) => [c, 0])]);
    }
  });

  it('a word on one paper deals +1 per letter', () => {
    const g = fresh();
    setBoard(g, ['Q......']);
    [...'LAMP'].forEach((ch, i) => (g.grid[0]![i + 1] = L(ch, 2)));
    expect(g.cut(0, 0).find((e) => e.t === 'word')).toMatchObject({ word: 'LAMP', mono: true, damage: 8 });
  });

  it('syllable pieces spell all their letters', () => {
    const g = fresh();
    setBoard(g, ['Q......', 'TH.....', 'E......', 'N......']);
    g.grid[0]![1] = L('TH');
    const events = g.cut(0, 0);
    expect(events.find((e) => e.t === 'word')).toMatchObject({ word: 'THEN', damage: 4 });
  });

  it('the cut preview shows where pieces land without reading words', () => {
    const g = fresh();
    setBoard(g, ['Q......', 'L......', 'A......', 'M......', 'P......']);
    const lamp = [1, 2, 3, 4].map((r) => g.letterAt(0, r)!.id);
    const ghost = g.previewCut(0, 0);
    expect(lamp.map((i) => ghost.get(i)?.[1])).toEqual([0, 1, 2, 3]);
    expect(g.letterAt(0, 0)?.ch).toBe('Q'); // the real board is untouched
  });

  it('a part word rips the part', () => {
    const g = fresh();
    const part = g.parts[0]!;
    const w = part.word;
    setBoard(g, ['Q......', ...[...w].map((ch) => ch + '......')]);
    const events = g.cut(0, 0);
    expect(events.some((e) => e.t === 'rip' && e.word === w)).toBe(true);
    expect(g.parts.find((p) => p.slot === part.slot)!.attached).toBe(false);
  });

  it('taped letters stay put and are not read as words', () => {
    const g = fresh();
    setBoard(g, ['Q......', 'D......', 'O......', 'G......']);
    g.tapes = [{ id: 1, cells: [[0, 1]] }];
    const events = g.cut(0, 0);
    expect(events.some((e) => e.t === 'word')).toBe(false);
    expect(g.letterAt(0, 1)?.ch).toBe('D');
  });

  it('free letters slide past tape, so no holes are left behind it', () => {
    const g = fresh();
    setBoard(g, ['Q..Z...', 'D......', '.......', 'X......']);
    g.tapes = [{ id: 1, cells: [[0, 1]] }];
    g.cut(3, 0);
    expect(g.letterAt(0, 1)?.ch).toBe('D');
    expect(g.letterAt(0, 2)?.ch).toBe('X');
    expect(g.letterAt(0, 3)).toBeNull();
  });

  it('the movable letter is the last free one; taped letters never move', () => {
    const g = fresh();
    setBoard(g, ['Q......', 'X......', 'Z......']);
    g.tapes = [{ id: 1, cells: [[0, 2]] }];
    expect(g.lastRow(0)).toBe(1);
    g.move(0, 3);
    expect(g.letterAt(3, 0)?.ch).toBe('X');
    expect(g.letterAt(0, 2)?.ch).toBe('Z');
  });

  it('hints reveal one more letter every 3 rounds', () => {
    const g = fresh();
    expect(g.hintLetters('PARROT')).toBe(1);
    g.round = 4;
    expect(g.hintLetters('PARROT')).toBe(2);
    g.round = 40;
    expect(g.hintLetters('PARROT')).toBe(5);
  });

  it('a letter under the tape cannot be cut', () => {
    const g = fresh();
    setBoard(g, ['QXZ....', 'XZQ....']);
    g.tapes = [{ id: 1, cells: [[0, 0], [1, 0], [2, 0]] }];
    expect(g.canCut(1, 0)).toBe(false);
    expect(() => g.cut(1, 0)).toThrow();
    expect(g.canCut(1, 1)).toBe(true);
    expect(g.letterAt(1, 0)?.ch).toBe('X');
  });

  it('when the glue gives out, a word the tape was keeping apart fires', () => {
    const g = fresh();
    setBoard(g, ['E......', 'E......', 'L......']);
    g.tapes = [{ id: 1, cells: [[0, 0]] }];
    g.round = 4; // third taped round
    const events = g.endRound();
    expect(events.map((e) => e.t).slice(0, 3)).toEqual(['tapeOff', 'board', 'word']);
    expect(events.find((e) => e.t === 'word')).toMatchObject({ word: 'EEL' });
  });

  it('a move takes the last letter of a column to the end of another', () => {
    const g = fresh();
    setBoard(g, ['Q.Z....', 'X......']);
    g.move(0, 2);
    expect(g.letterAt(0, 1)).toBeNull();
    expect(g.letterAt(2, 1)?.ch).toBe('X');
  });
});

describe('intruder drops', () => {
  it('a column with room gets a part/theme word with NEAR.intruders intruders that that many cuts fix', () => {
    // The drop happens on most refills (not all): take the first day where it does.
    let g = fresh('2026-12-01', 'easy');
    for (let day = 1; day <= 20; day++) {
      g = fresh(`2026-12-${String(day).padStart(2, '0')}`, 'easy');
      // Empty the board so the only theme/part word one cut away is the intruder drop.
      setBoard(g, []);
      const before = g.stats.nearDrops;
      g.endRound();
      if (g.stats.nearDrops > before) break;
    }
    g.tapes = []; // the first strips land after this refill; keep them out of the check
    g.actionsLeft = 9;
    const cuts = (k: Game) => [...Array(COLS * ROWS).keys()].map((i) => [i % COLS, Math.floor(i / COLS)] as const).filter(([c, r]) => k.canCut(c, r));
    const target = (ev: ReturnType<Game['cut']>) => ev.some((e) => e.t === 'word' && e.kind !== 'plain');
    let fixes = 0;
    for (const [c, r] of cuts(g)) {
      const a = g.clone();
      if (target(a.cut(c, r))) continue; // a word that one cut already finishes isn't the drop
      for (const [c2, r2] of cuts(a)) if (target(a.clone().cut(c2, r2))) fixes++;
    }
    expect(fixes).toBeGreaterThan(0);
  });
});

describe('letter sources', () => {
  it('clipping letters remember their source word and share a strip id', () => {
    const g = fresh();
    const letters = g.grid.flat().filter((l): l is Letter => !!l);
    const strips = letters.filter((l) => l.clip);
    expect(strips.length).toBeGreaterThan(0);
    for (const l of strips) expect(l.from && l.from.includes(l.ch)).toBeTruthy();
    // Pieces of one clipping share a paper.
    const paper = new Map<number, Set<number>>();
    for (const l of strips) paper.set(l.clip!, (paper.get(l.clip!) ?? new Set()).add(l.mag));
    for (const p of paper.values()) expect(p.size).toBe(1);
    // Letters of one strip all come from the same word.
    const byClip = new Map<number, Set<string>>();
    for (const l of strips) byClip.set(l.clip!, (byClip.get(l.clip!) ?? new Set()).add(l.from!));
    for (const words of byClip.values()) expect(words.size).toBe(1);
  });
});

describe('tape cycle and round limit', () => {
  it('the fight opens on a free round, then tape is on for 3 rounds and off for 1', () => {
    const g = fresh('2026-12-09', 'medium');
    expect(g.planned?.length).toBeGreaterThan(0); // next strips are shown from the start
    const on: boolean[] = [];
    for (let i = 0; i < 9 && g.status === 'playing'; i++) {
      on.push(g.tapes.length > 0);
      g.endRound();
    }
    expect(on.slice(0, 8)).toEqual([false, true, true, true, false, true, true, true]);
  });

  it('the opening board is about half full and each round end empties the whole box onto it', () => {
    const g = fresh('2026-12-09', 'medium');
    expect(g.letterCount()).toBeLessThanOrEqual(START_LETTERS);
    expect(g.letterCount()).toBeGreaterThan(START_LETTERS - 4);
    for (let i = 0; i < 8 && g.status === 'playing'; i++) {
      const before = g.stats.refillWords;
      g.endRound();
      expect(g.letterCount()).toBeLessThanOrEqual(MAX_LETTERS);
      // unless the refill spelled a word (its letters go back to the box), nothing is left in the box
      if (g.stats.refillWords === before) expect(g.boxCount()).toBe(0);
    }
  });

  it('player loses after the round limit', () => {
    const g = fresh('2026-12-09', 'hard');
    g.hp = 10_000;
    while (g.status === 'playing') g.endRound();
    expect(g.status).toBe('lost');
    expect(g.round).toBe(g.maxRounds + 1);
  });
});

describe('move preview', () => {
  it('shows a landing for every legal move, even one that forms a word', () => {
    for (const date of ['2026-12-01', '2026-12-05', '2026-12-08', '2027-01-03']) {
      const g = new Game(makeChallenge(date, { themeId: 'sea' }), dict);
      for (let from = 0; from < COLS; from++) for (let to = 0; to < COLS; to++) {
        if (!g.canMove(from, to)) continue;
        expect(g.previewMove(from, to)).toBeGreaterThanOrEqual(0);
      }
    }
  });
});
