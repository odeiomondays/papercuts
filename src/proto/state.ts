// Shared app state. `game` is the truth; `view` is what the screen shows right now. While a turn
// is being replayed (director.ts) the view walks through the turn step by step; at rest it is a
// copy of the game. Everything on screen renders from the view.
import { todayUTC, type DifficultyId, type PartSlot } from '../core/daily';
import type { Game, Letter, Pos, Tape } from '../core/game';
import type { LangId } from '../core/lang';
import { TEXT } from './i18n';

export interface View {
  grid: (Letter | null)[][];
  tapes: Tape[];
  planned: Pos[][] | null;
  hp: number;
  attached: Map<PartSlot, boolean>;
  round: number;
  actionsLeft: number;
  status: 'playing' | 'won' | 'lost';
  /** The creature's arms are up: it's about to tape. */
  aiming: boolean;
}

export interface LogLine {
  text: string;
  kind: string;
}

const params = new URLSearchParams(location.search);
// ?lang=pt: the pt-BR debug build (Portuguese words, dictionary and UI)
const lang: LangId = params.get('lang') === 'pt' ? 'pt' : 'en';

export const S = {
  params,
  lang,
  T: TEXT[lang],
  date: params.get('date') ?? todayUTC(),
  diff: (params.get('difficulty') as DifficultyId | null) ?? null,
  showWords: params.get('words') === '1',
  game: undefined as unknown as Game,
  view: undefined as unknown as View,
  selected: null as [number, number] | null,
  /** A turn is playing out: input waits (a tap only speeds it up). */
  busy: false,
  log: [] as LogLine[],
  /** The end screen's numbers: pieces cut, the biggest hit and its word. */
  tally: { cuts: 0, best: 0, bestWord: '' },
};

export function syncView() {
  const g = S.game;
  S.view = {
    grid: g.grid.map((col) => col.slice()),
    tapes: g.tapes.map((t) => ({ id: t.id, cells: [...t.cells] })),
    planned: g.planned ? g.planned.map((p) => [...p]) : null,
    hp: g.hp,
    // won: the creature is cut to pieces, every part is a paper ball now
    attached: new Map(g.parts.map((p) => [p.slot, g.status !== 'won' && p.attached])),
    round: g.round,
    actionsLeft: g.actionsLeft,
    status: g.status,
    aiming: false,
  };
}

export const viewLetterAt = (c: number, r: number) => S.view.grid[c]?.[r] ?? null;
