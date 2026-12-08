// The board: tap targets (cells), letter pieces (tiles), clipping strips, the cut/move previews
// and the tape overlay. Everything renders from S.view, so the director can walk the board
// through a turn step by step. Previews only show while nothing is playing.
import { COLS, ROWS, type Letter, type Pos } from '../core/game';
import { $ } from './dom';
import { cutPath, isInverse, letterSvg } from './letters';
import { addIcon, icons3dReady, type Icon3D } from './icons3d';
import { EASE, getSpeed, MS, play, reduced, wait } from './motion';
import * as sfx from './sfx';
import { S } from './state';
import { planSvg, tapeSvg } from './tape';

const tiles = new Map<number, HTMLElement>();
const tapeEls = new Map<number, SVGGElement>();
let cells: HTMLButtonElement[] = [];
let planKey = '';

// ---------- setup ----------

export function initBoard(onCell: (c: number, r: number) => void) {
  let html = '';
  for (let r = 0; r < ROWS; r++) for (let c = 0; c < COLS; c++) html += `<button class="cell" data-c="${c}" data-r="${r}"></button>`;
  const board = $('.board');
  board.innerHTML = html;
  cells = [...board.querySelectorAll<HTMLButtonElement>('.cell')];
  // one listener for the whole grid
  board.addEventListener('click', (e) => {
    const b = (e.target as HTMLElement).closest<HTMLButtonElement>('.cell');
    if (b) onCell(Number(b.dataset.c), Number(b.dataset.r));
  });
  $('.guides').innerHTML = '<g class="pv"></g><g class="mk"></g>';
}

export function resetBoard() {
  $('.tiles').innerHTML = '';
  tiles.clear();
  $('.tapes .on').innerHTML = '';
  $('.tapes .plan').innerHTML = '';
  tapeEls.clear();
  planKey = '';
  $('.guides .pv').innerHTML = '';
  $('.guides .mk').innerHTML = '';
}

// ---------- Safari repaint ----------
// iOS Safari sometimes leaves clip-pathed pieces half-painted (or blank) when the board is first
// laid out, until something else on the board changes. So once the board settles, every piece is
// repainted: its clip-path is cleared and set again (no transition runs on clip-path, so nothing
// visible moves) and the layer is nudged. REPAINT.settle: how long after a change, ms.
export const REPAINT = { settle: 120 };
let repaintTimer = 0;
export function repaintTiles() {
  const box = document.querySelector<HTMLElement>('.tiles');
  if (!box) return;
  for (const el of tiles.values()) {
    const cp = el.style.clipPath;
    el.style.clipPath = 'none';
    void el.offsetWidth;
    el.style.clipPath = cp;
  }
  box.classList.add('repaint');
  requestAnimationFrame(() => requestAnimationFrame(() => box.classList.remove('repaint')));
}
/** Repaints once the board has been still for a moment (after its pieces finish falling). */
export function repaintSoon(after: number = MS.fall) {
  clearTimeout(repaintTimer);
  repaintTimer = window.setTimeout(repaintTiles, after / getSpeed() + REPAINT.settle);
}
for (const ev of ['pageshow', 'resize', 'orientationchange'] as const) window.addEventListener(ev, () => repaintSoon(0));
document.addEventListener('visibilitychange', () => { if (!document.hidden) repaintSoon(0); });

export function renderBoard(opts: { first?: boolean; enter?: boolean } = {}) {
  renderCells();
  const preview = renderTiles(opts);
  renderGuides(preview);
  renderTapes();
}

// ---------- cells ----------

/** Selection and preview only while the player can act. */
const idle = () => !S.busy && S.game.status === 'playing';

function renderCells() {
  const g = S.game;
  const sel = idle() ? S.selected : null;
  const movable = !!sel && g.isMovable(...sel);
  for (const b of cells) {
    const c = Number(b.dataset.c), r = Number(b.dataset.r);
    b.classList.toggle('colsel', !!sel && sel[0] === c);
    b.classList.toggle('target', movable && sel![0] !== c && g.canMove(sel![0], c));
    b.setAttribute('aria-label', S.view.grid[c]?.[r]?.ch ?? '');
  }
}

// ---------- tiles ----------

function hash(n: number) {
  let x = Math.imul(n ^ 0x9e3779b9, 0x85ebca6b);
  x ^= x >>> 13;
  return ((Math.imul(x, 0xc2b2ae35) >>> 0) % 1000) / 1000;
}

function makeTile(l: Letter) {
  const el = document.createElement('span');
  // Paper (colour, texture); the letter is a vector ransom-note glyph whose typeface and print
  // come from its clipping, so a strip reads as one cut word.
  el.className = `tile m${l.mag}${isInverse(l.mag, l.clip ?? l.id) ? ' inv' : ''}`;
  el.innerHTML = letterSvg(l.ch, l.mag, l.clip ?? l.id, l.id);
  // Pieces of one strip or clipping share a tilt, so they read as one cut of paper.
  const group = l.piece ?? l.clip;
  el.style.setProperty('--rot', `${((hash(group ?? l.id) - 0.5) * (group ? 5 : 10)).toFixed(1)}deg`);
  $('.tiles').appendChild(el);
  tiles.set(l.id, el);
  return el;
}

interface StripPiece {
  up: boolean;
  down: boolean;
  /** Top inset and height, in cells. */
  t0: number;
  h: number;
  /** Rotation origin from the piece's top, in % of its height: the strip's middle. */
  oy: number;
}

/** Multi-cell strips (letters glued into one piece), on the board as it will be drawn. */
function stripLayout(grid: (Letter | null)[][], ghost: Map<number, Pos> | null, lifted: [number, number] | null) {
  const at: (Letter | null)[][] = Array.from({ length: COLS }, () => Array(ROWS).fill(null));
  for (let c = 0; c < COLS; c++) for (let r = 0; r < ROWS; r++) {
    const l = grid[c]![r];
    if (!l || (ghost && lifted && lifted[0] === c && lifted[1] === r)) continue;
    const [gc, gr] = ghost?.get(l.id) ?? [c, r];
    at[gc]![gr] = l;
  }
  const out = new Map<number, StripPiece>();
  const PAD = 0.04; // a tile's inset in its cell (matches .tile in style.css: 0.92 of a cell)
  for (let c = 0; c < COLS; c++) {
    let r = 0;
    while (r < ROWS) {
      const l = at[c]![r];
      let e = r;
      while (l?.piece != null && e + 1 < ROWS && at[c]![e + 1]?.piece === l.piece) e++;
      if (l && e > r) {
        const mid = (r + e + 1) / 2;
        for (let k = r; k <= e; k++) {
          const top = k + (k === r ? PAD : 0);
          const bottom = k + 1 - (k === e ? PAD : 0);
          out.set(at[c]![k]!.id, { up: k > r, down: k < e, t0: top - k, h: bottom - top, oy: ((mid - top) / (bottom - top)) * 100 });
        }
      }
      r = e + 1;
    }
  }
  return out;
}

/**
 * Places every piece of S.view.grid. New pieces either appear in place (first render) or rise in
 * from below the board one after another (`enter`, a refill). Pieces no longer on the board that
 * no animation has claimed simply fade.
 */
function renderTiles(opts: { first?: boolean; enter?: boolean }) {
  const grid = S.view.grid;
  const sel = idle() ? S.selected : null;
  // Ghost preview: with a piece selected, the board shows where everything lands after the cut
  // (no words are read, so it shows the shape, not the answer). Tapping again confirms.
  const ghost = sel && S.game.canCut(...sel) ? S.game.previewCut(...sel) : null;
  const strips = stripLayout(grid, ghost, sel);
  // the picked letter floats aside with the rest of its piece (letters glued together lift as one)
  const lifted = snipPiece(sel, ghost);
  const seen = new Set<number>();
  let entering = 0;
  const incoming: { el: HTMLElement; delay: number }[] = [];
  for (let c = 0; c < COLS; c++) {
    for (let r = 0; r < ROWS; r++) {
      const l = grid[c]![r];
      if (!l) continue;
      seen.add(l.id);
      let el = tiles.get(l.id);
      if (!el) {
        el = makeTile(l);
        if (opts.enter && !opts.first) {
          // hidden in place until its copy, thrown out of the box, lands there (flyFromBox)
          el.classList.add('incoming');
          incoming.push({ el, delay: entering++ * MS.enterStagger });
        }
      }
      const isSel = !!sel && sel[0] === c && sel[1] === r;
      const isSnip = lifted.cells.some(([x, y]) => x === c && y === r);
      const [gc, gr] = (!isSel && !isSnip && ghost?.get(l.id)) || [c, r];
      el.style.setProperty('--c', String(gc));
      el.style.setProperty('--r', String(gr));
      el.style.opacity = '';
      // Strips: stacked pieces of one clipping read as one strip of paper, so an intruder shows as
      // a break in it. Every piece of a strip turns around the strip's middle, so seams meet.
      const s = (!isSel && !isSnip && strips.get(l.id)) || null;
      el.style.setProperty('--t0', s ? String(s.t0) : '');
      el.style.setProperty('--hh', s ? String(s.h) : '');
      el.style.setProperty('--oy', s ? `${s.oy.toFixed(1)}%` : isSnip ? lifted.oy(r) : '');
      el.style.clipPath = cutPath(l.id, !!s?.up, !!s?.down);
      const moved = !!ghost && !isSel && !isSnip && (gc !== c || gr !== r);
      // the picked piece lifts off the page; if it can be cut, it floats aside (see .guides)
      el.classList.toggle('snip', isSnip);
      el.classList.toggle('lift', isSel && !ghost && !S.game.isTaped(c, r));
      el.classList.toggle('ghost', moved);
      el.classList.toggle('glued', S.view.tapes.some((t) => t.cells.some(([tc, tr]) => tc === c && tr === r)) && !moved);
    }
  }
  for (const [id, el] of tiles) {
    if (seen.has(id)) continue;
    tiles.delete(id);
    el.classList.add('gone');
    setTimeout(() => el.remove(), 320);
  }
  // one after another, column by column, each thrown out of the box (under the board)
  for (const { el, delay } of incoming) flyFromBox(el, delay);
  repaintSoon(opts.enter ? MS.enter + entering * MS.enterStagger : MS.fall);
  // The lifted piece's shadow lives outside it: the piece's own clip-path would cut it off.
  let shadow = $('.tiles').querySelector<HTMLElement>('.liftshadow');
  if (!shadow) {
    shadow = document.createElement('span');
    shadow.className = 'liftshadow';
    $('.tiles').appendChild(shadow);
  }
  // the piece about to be cut gets a white sticker edge: a white copy of its shape, a little
  // bigger, floating with it just behind (a filter would be clipped by the piece's clip-path)
  // (one per letter of the floating piece)
  const pops = [...$('.tiles').querySelectorAll<HTMLElement>('.snippop')];
  while (pops.length < Math.max(1, lifted.cells.length)) {
    const pop = document.createElement('span');
    pop.className = 'snippop';
    $('.tiles').appendChild(pop);
    pops.push(pop);
  }
  pops.forEach((pop, i) => {
    const cell = lifted.cells[i];
    const el = cell && tiles.get(grid[cell[0]]?.[cell[1]]?.id ?? -1);
    pop.classList.toggle('on', !!el);
    if (!cell || !el) return;
    pop.style.setProperty('--c', String(cell[0]));
    pop.style.setProperty('--r', String(cell[1]));
    pop.style.setProperty('--oy', lifted.oy(cell[1]));
    pop.style.clipPath = el.style.clipPath;
  });
  const liftedPiece = !!sel && !!grid[sel[0]]?.[sel[1]] && !ghost && !S.game.isTaped(...sel);
  shadow.classList.toggle('on', liftedPiece);
  if (sel) {
    shadow.style.setProperty('--c', String(sel[0]));
    shadow.style.setProperty('--r', String(sel[1]));
  }
  return ghost;
}

/** Tile and its pop scale/turn (.tile.snip): the floating piece pivots round its own middle. */
const SNIP = { scale: 0.78, turn: -12, tileH: 0.92 };

/**
 * The piece that floats aside while a letter is picked for cutting: every cell of the picked
 * letter's piece, and each cell's pivot (transform-origin y) so they turn as one.
 */
function snipPiece(sel: [number, number] | null, ghost: Map<number, Pos> | null) {
  const cells: Pos[] = sel && ghost ? S.game.pieceCells(...sel) : [];
  const mid = cells.length ? (cells[0]![1] + cells.at(-1)![1] + 1) / 2 : 0;
  return { cells, oy: (r: number) => `${(50 + ((mid - r - 0.5) / SNIP.tileH) * 100).toFixed(1)}%` };
}

/** Where the picked letter's middle ends up, off its cell's middle, in board units (cell = 100). */
function snipShift(sel: [number, number]) {
  const cells = S.game.pieceCells(...sel);
  if (cells.length < 2) return [0, 0] as const;
  const dy = (sel[1] + 0.5 - (cells[0]![1] + cells.at(-1)![1] + 1) / 2) * 100;
  const t = (SNIP.turn * Math.PI) / 180;
  return [-SNIP.scale * dy * Math.sin(t), (SNIP.scale * Math.cos(t) - 1) * dy] as const;
}

export const tileOf = (id: number) => tiles.get(id);

/** Hands a piece's element over to an animation: the board forgets it. */
export function takeTile(id: number) {
  const el = tiles.get(id);
  tiles.delete(id);
  return el;
}

/** A free-floating copy of a piece over everything (the effects layer), where it is now. */
export function floatCopy(el: HTMLElement, cls = 'fxtile') {
  const r = el.getBoundingClientRect();
  const clone = document.createElement('span');
  clone.className = `${cls} ${[...el.classList].filter((c) => /^m\d$|^inv$/.test(c)).join(' ')}`;
  clone.innerHTML = el.innerHTML;
  // the board piece is rotated; its box on screen is a little bigger than the piece
  const w = el.offsetWidth, h = el.offsetHeight;
  clone.style.cssText = `left:${r.left + (r.width - w) / 2}px;top:${r.top + (r.height - h) / 2}px;width:${w}px;height:${h}px;clip-path:${el.style.clipPath}`;
  $('.fx').appendChild(clone);
  return { clone, r, w, h };
}

/**
 * The cut: scissors run across the piece (a slit opens behind them), the piece pops free with a
 * few paper bits, and falls away swaying like a leaf. Resolves when the piece is free, so the
 * column can close up while it is still falling.
 */
export async function cutAway(id: number) {
  const el = takeTile(id);
  if (!el) return;
  const rot = parseFloat(getComputedStyle(el).getPropertyValue('--rot')) || 0;
  const tr = getComputedStyle(el).transform;
  const { clone, r } = floatCopy(el, 'fxtile cutting');
  clone.style.transform = tr === 'none' ? `rotate(${rot}deg)` : tr;
  el.remove();
  if (reduced) {
    clone.remove();
    return;
  }
  // the piece lifts off the page as the scissors come in
  void play(clone, [{ transform: `rotate(${rot}deg)` }, { transform: `translateY(-5px) scale(1.1) rotate(${rot - 3}deg)` }], { duration: MS.snipPass, easing: EASE.out, fill: 'forwards' });
  // the scissors that stood by the piece snip it (a slit opens across it), then go
  const sc = snipScissors();
  const slit = document.createElement('i');
  slit.className = 'slit';
  clone.appendChild(slit);
  const pass = MS.snipPass;
  void play(slit, [{ transform: 'scaleX(0)' }, { transform: 'scaleX(1)' }], { duration: pass, easing: 'linear', fill: 'forwards' });
  await wait(pass);
  if (sc) void sc.done.then(() => sc.icon.remove());
  confetti(clone, 7);
  // free: it pops off the page, then drops into the cuttings box (under the board): sideways
  // first, then falling faster and faster, spinning and shrinking, and the box gulps it down.
  // (If the box were above, the toss would arc over instead.)
  const m = boxMouth();
  const dx = m.x - (r.left + r.width / 2), dy = m.y - (r.top + r.height / 2);
  const spin = dx < 0 ? -1 : 1;
  const midY = dy > 0 ? dy * 0.28 : dy * 0.5 - 50;
  const D = MS.flutter;
  setTimeout(() => {
    boxBump('in');
    sfx.drop();
  }, (D * 0.92) / getSpeed());
  void play(
    clone,
    [
      { transform: `rotate(${rot}deg)`, easing: 'cubic-bezier(.2,.8,.4,1)' },
      { transform: `translate(${spin * 4}px, -8px) scale(1.18) rotate(${rot - spin * 10}deg)`, offset: 0.14, easing: 'cubic-bezier(.3,.3,.6,1)' },
      { transform: `translate(${dx * 0.62}px, ${midY}px) scale(0.85) rotate(${rot + spin * 200}deg)`, offset: 0.55, easing: 'cubic-bezier(.5,0,.9,.6)' },
      { transform: `translate(${dx}px, ${dy - 14}px) scale(0.42) rotate(${rot + spin * 400}deg)`, offset: 0.9 },
      { transform: `translate(${dx}px, ${dy + 10}px) scale(0.3) rotate(${rot + spin * 420}deg)`, opacity: 0 },
    ],
    { duration: D, fill: 'forwards' },
  ).then(() => clone.remove());
}

// --- the 3D scissors by the selected piece ------------------------------------------------------
export const SNIP3D = {
  /** Their box in board units (100 per cell). */
  size: 92,
  /** How they lie, added to the default pose (radians). */
  pose: { tilt: 0.1, spin: 0.2, roll: 0.5 },
  /** The snip: how fast the clip plays, and the hop they make as they cut. */
  speed: 1.4,
};

let guide3d: Icon3D | null = null;

/** The scissors standing by the selected piece, open; they follow its guide box. */
function guideScissors() {
  if (guide3d || !icons3dReady()) return;
  guide3d = addIcon('scissors', { anchor: () => document.querySelector('.guides .snipanchor'), clip: 'open' });
  guide3d.pose = { tilt: guide3d.pose.tilt + SNIP3D.pose.tilt, spin: guide3d.pose.spin + SNIP3D.pose.spin, roll: guide3d.pose.roll + SNIP3D.pose.roll };
}

/** On a confirmed cut: a copy stays where the guide scissors stood and snips. */
function snipScissors(): { icon: Icon3D; done: Promise<void> } | null {
  const at = guide3d?.last;
  if (!guide3d || !at) return null;
  const icon = addIcon('scissors', { rect: { ...at }, clip: 'open' });
  icon.pose = { ...guide3d.pose };
  const done = icon.play('snip', { speed: SNIP3D.speed });
  return { icon, done };
}

/** Where letters leave and enter the cuttings box: the carton's open top, on screen. */
function boxMouth() {
  const r = $('.box').getBoundingClientRect();
  return { x: r.left + r.width * 0.24, y: r.top + r.height * 0.32 };
}

let lastBump = 0;
/** The box jolts as a letter jumps out of it ('out') or drops into it ('in'). */
export function boxBump(dir: 'out' | 'in') {
  if (reduced) return;
  const now = performance.now();
  if (now - lastBump < 60) return;
  lastBump = now;
  const kf =
    dir === 'out'
      ? [{ transform: 'none' }, { transform: 'translateY(2px) scale(1.08, 0.88)', offset: 0.3 }, { transform: 'translateY(-3px) scale(0.96, 1.08)', offset: 0.65 }, { transform: 'none' }]
      : [{ transform: 'none' }, { transform: 'translateY(4px) scale(1.14, 0.82) rotate(-3deg)', offset: 0.35 }, { transform: 'scale(0.97, 1.05) rotate(1deg)', offset: 0.7 }, { transform: 'none' }];
  void play($('.box .boxart'), kf, { duration: dir === 'out' ? 200 : 300, easing: 'ease-out' });
}

/**
 * A new piece comes out of the box: a copy pops up out of the carton, flies in an arc to the
 * piece's place on the board, spinning down to its size, and lands with a squash; then the real
 * piece shows. Pieces come out one after another (`delay`).
 */
function flyFromBox(el: HTMLElement, delay: number) {
  const done = () => el.classList.remove('incoming');
  if (reduced) return done();
  const { clone, r } = floatCopy(el);
  const rot = el.style.getPropertyValue('--rot') || '0deg';
  const m = boxMouth();
  const dx = m.x - (r.left + r.width / 2), dy = m.y - (r.top + r.height / 2);
  const spin = (dx < 0 ? 1 : -1) * (200 + Math.random() * 160);
  const peak = dy * 0.45 - 40 - Math.random() * 30;
  clone.style.opacity = '0';
  setTimeout(() => {
    boxBump('out');
    sfx.flick();
  }, delay / getSpeed());
  void play(
    clone,
    [
      { transform: `translate(${dx}px, ${dy + 12}px) scale(0.2) rotate(${spin}deg)`, opacity: 0, easing: 'cubic-bezier(.2,.7,.5,1)' },
      { transform: `translate(${dx}px, ${dy - 26}px) scale(0.55) rotate(${spin * 0.75}deg)`, opacity: 1, offset: 0.16, easing: 'cubic-bezier(.3,.5,.5,1)' },
      { transform: `translate(${dx * 0.35}px, ${peak}px) scale(1.12) rotate(${spin * 0.2}deg)`, opacity: 1, offset: 0.62, easing: 'cubic-bezier(.4,0,.7,1)' },
      { transform: `translate(0, 3px) scale(1.12, 0.84) rotate(${rot})`, opacity: 1, offset: 0.86 },
      { transform: `translate(0, -1px) scale(0.97, 1.04) rotate(${rot})`, opacity: 1, offset: 0.94 },
      { transform: `rotate(${rot})`, opacity: 1 },
    ],
    { duration: MS.enter, delay, fill: 'both' },
  ).then(() => {
    done();
    clone.remove();
  });
}

/**
 * A moved piece is peeled off the board, hops over it in an arc (its shadow stays on the board,
 * shrinking and fading at the top of the hop) and lands with a squash and a puff of dust. Every
 * cell of a strip makes the same hop, so the strip travels as one.
 */
export function arcMove(moves: { id: number; from: DOMRect }[]) {
  const els = moves.map((m) => ({ ...m, el: tiles.get(m.id) })).filter((m): m is { id: number; from: DOMRect; el: HTMLElement } => !!m.el);
  if (!els.length) return Promise.resolve();
  for (const m of els) m.el.style.transition = 'none';
  renderBoard();
  const D = MS.hop;
  // dust where the piece's bottom lands, just as it touches down
  setTimeout(() => {
    const last = els[els.length - 1]!.el;
    if (last.isConnected) puff(last.getBoundingClientRect());
    thud(2);
    // the pieces already in the landing column take the knock
    const col = last.style.getPropertyValue('--c');
    const moved = new Set(els.map((m) => m.id));
    landSquash([...tiles].filter(([id, t]) => !moved.has(id) && t.style.getPropertyValue('--c') === col).map(([id]) => id));
  }, (D * 0.8) / getSpeed());
  return Promise.all(
    els.map(({ el, from }) => {
      const to = el.getBoundingClientRect();
      const dx = from.left - to.left;
      const dy = from.top - to.top;
      const rot = el.style.getPropertyValue('--rot') || '0deg';
      const lean = dx > 0 ? 16 : -16;
      // a longer hop goes higher
      const peak = Math.min(dy, 0) / 2 - 44 - Math.abs(dx) * 0.18;
      if (!reduced) {
        // a faint trail of copies a beat behind, so the hop reads as one swift motion
        for (const [k, lag] of [[0.28, 38], [0.14, 76]] as const) {
          const ghost = el.cloneNode(true) as HTMLElement;
          ghost.classList.add('trail');
          el.parentElement!.insertBefore(ghost, el);
          void play(ghost, hopFrames(dx, dy, peak, lean, rot).map((f) => ({ ...f, opacity: k })), { duration: D, delay: lag, easing: 'cubic-bezier(.35,.6,.4,1)', fill: 'backwards' }).then(() => ghost.remove());
        }
      }
      if (!reduced) {
        // the shadow travels on the board, under the hop
        const sh = document.createElement('span');
        sh.className = 'fxshadow';
        sh.style.cssText = `left:${to.left + 5}px;top:${to.top + 8}px;width:${to.width}px;height:${to.height}px`;
        $('.fx').appendChild(sh);
        void play(
          sh,
          [
            { transform: `translate(${dx}px, ${dy}px) scale(1)`, opacity: 0.9 },
            { transform: `translate(${dx * 0.55}px, ${dy * 0.55 + 10}px) scale(0.7)`, opacity: 0.35, offset: 0.5 },
            { transform: 'translate(0, 0) scale(1)', opacity: 0.9, offset: 0.86 },
            { transform: 'translate(0, 0) scale(1.05)', opacity: 0 },
          ],
          { duration: D, easing: 'cubic-bezier(.35,.6,.4,1)' },
        ).then(() => sh.remove());
      }
      return play(el, hopFrames(dx, dy, peak, lean, rot), { duration: D, easing: 'cubic-bezier(.35,.6,.4,1)' }).then(() => {
        el.style.transition = '';
      });
    }),
  ).then(() => undefined);
}

/** A hop from (dx, dy) back to the piece's place: crouch, spring up tilting toward the target,
 * over the top, land with a squash and settle. */
function hopFrames(dx: number, dy: number, peak: number, lean: number, rot: string): Keyframe[] {
  return [
    { transform: `translate(${dx}px, ${dy}px) rotate(${rot}) scale(1)`, zIndex: 4 },
    { transform: `translate(${dx}px, ${dy + 3}px) rotate(${-lean * 0.3}deg) scale(1.12, 0.86)`, offset: 0.1, zIndex: 4 },
    { transform: `translate(${dx * 0.85}px, ${dy * 0.85 + peak * 0.6}px) rotate(${-lean * 0.5}deg) scale(1.08, 1.22)`, offset: 0.28, zIndex: 4 },
    { transform: `translate(${dx / 2}px, ${dy / 2 + peak}px) rotate(${lean}deg) scale(1.26)`, offset: 0.52, zIndex: 4 },
    { transform: `translate(${dx * 0.1}px, ${peak * 0.2}px) rotate(${lean * 0.6}deg) scale(1.1, 1.18)`, offset: 0.76, zIndex: 4 },
    { transform: `translate(0, 5px) rotate(${rot}) scale(1.16, 0.82)`, offset: 0.86, zIndex: 4 },
    { transform: `translate(0, -3px) rotate(${rot}) scale(0.96, 1.06)`, offset: 0.94, zIndex: 4 },
    { transform: `rotate(${rot})`, zIndex: 4 },
  ];
}

/** Dust kicked up where a piece lands. */
export function puff(r: DOMRect) {
  if (reduced) return;
  for (let i = 0; i < 6; i++) {
    const d = document.createElement('i');
    d.className = 'dust';
    const side = i % 2 ? 1 : -1;
    d.style.cssText = `left:${r.left + r.width / 2 + side * r.width * 0.35}px;top:${r.top + r.height - 4}px`;
    $('.fx').appendChild(d);
    const far = 14 + Math.random() * 16;
    void play(d, [{ transform: 'translate(-50%,-50%) scale(0.6)', opacity: 0.7 }, { transform: `translate(${side * far - 4}px, ${-8 - Math.random() * 10}px) scale(1.4)`, opacity: 0 }], {
      duration: 420,
      easing: 'cubic-bezier(.2,.7,.4,1)',
    }).then(() => d.remove());
  }
}

/** The letters already on the board when new ones pour in at the end of a turn: each one wobbles
 * a little, at its own moment while the new ones arrive. */
export const JIGGLE = {
  /** Tilt and lift at the top of the wobble: deg, and % of the tile. */
  deg: 4,
  lift: 5,
  ms: 420,
};

export function jiggle(ids: number[], spanMs: number) {
  if (reduced) return;
  ids.forEach((id, i) => {
    const el = tiles.get(id);
    if (!el) return;
    const rot = el.style.getPropertyValue('--rot') || '0deg';
    const k = i % 2 ? -1 : 1;
    const delay = Math.max(0, spanMs - JIGGLE.ms) * (((id * 7919) % 97) / 97);
    void play(el, [
      { transform: `rotate(${rot})` },
      { transform: `rotate(calc(${rot} + ${k * JIGGLE.deg}deg)) translateY(-${JIGGLE.lift}%)`, offset: 0.35 },
      { transform: `rotate(calc(${rot} - ${k * JIGGLE.deg * 0.5}deg))`, offset: 0.7 },
      { transform: `rotate(${rot})` },
    ], { duration: JIGGLE.ms, delay, easing: 'ease-in-out' });
  });
}

/** Pieces that just dropped into place squash a little as they land. */
export function landSquash(ids: number[]) {
  if (reduced) return;
  for (const id of ids) {
    const el = tiles.get(id);
    if (!el) continue;
    const rot = el.style.getPropertyValue('--rot') || '0deg';
    void play(el, [{ transform: `rotate(${rot})` }, { transform: `rotate(${rot}) translateY(3%) scale(1.07, 0.9)`, offset: 0.35 }, { transform: `rotate(${rot}) scale(0.98, 1.03)`, offset: 0.7 }, { transform: `rotate(${rot})` }], {
      duration: 230,
      easing: 'ease-out',
    });
  }
}

/**
 * A word found on the board lights up where it is: its pieces bounce in reading order inside a
 * marching outline. Returns a function that clears the outline.
 */
export async function markWord(ids: number[], cells: Pos[], kind: string, tempo = 1) {
  const cs = cells.map(([c]) => c), rs = cells.map(([, r]) => r);
  const x = Math.min(...cs) * 100 + 6, y = Math.min(...rs) * 100 + 4;
  const w = (Math.max(...cs) - Math.min(...cs) + 1) * 100 - 12, h = (Math.max(...rs) - Math.min(...rs) + 1) * 100 - 8;
  const mk = $('.guides .mk');
  const outline = document.createElementNS('http://www.w3.org/2000/svg', 'rect');
  for (const [k, v] of Object.entries({ x, y, width: w, height: h, rx: 12, class: `wordmark k-${kind}` })) outline.setAttribute(k, String(v));
  mk.appendChild(outline);
  ids.forEach((id, i) => {
    const el = tiles.get(id);
    if (!el) return;
    const rot = el.style.getPropertyValue('--rot') || '0deg';
    void play(el, [{ transform: `rotate(${rot})` }, { transform: 'translateY(-12%) scale(1.16) rotate(0deg)', offset: 0.45 }, { transform: 'translateY(-4%) scale(1.06) rotate(0deg)' }], {
      duration: MS.mark * tempo,
      delay: i * MS.markStagger * tempo,
      easing: EASE.out,
      fill: 'forwards',
    });
  });
  await wait((MS.mark + MS.markStagger * (ids.length - 1)) * tempo);
  return () => outline.remove();
}

/** A few paper bits off a piece that was cut out. */
export function confetti(el: HTMLElement, n = 5) {
  if (reduced) return;
  const r = el.getBoundingClientRect();
  const paper = [...el.classList].find((c) => /^m\d$/.test(c)) ?? 'm0';
  for (let i = 0; i < n; i++) {
    const bit = document.createElement('i');
    bit.className = `bit ${paper}`;
    bit.style.cssText = `left:${r.left + r.width / 2}px;top:${r.top + r.height / 2}px`;
    $('.fx').appendChild(bit);
    const a = Math.random() * Math.PI * 2;
    const d = 26 + Math.random() * 34;
    void play(bit, [{ transform: 'translate(-50%,-50%) rotate(0)' }, { transform: `translate(${Math.cos(a) * d}px, ${Math.sin(a) * d + 34}px) rotate(${Math.random() * 400 - 200}deg)`, opacity: 0 }], {
      duration: 560,
      easing: 'cubic-bezier(.2,.7,.4,1)',
    }).then(() => bit.remove());
  }
}

/** Paper bits bursting out of a point on screen, in the given papers (m0..m3). */
export function burst(x: number, y: number, papers: string[], n = 10, reach = 60) {
  if (reduced) return;
  for (let i = 0; i < n; i++) {
    const bit = document.createElement('i');
    bit.className = `bit big ${papers[i % papers.length] ?? 'm0'}`;
    bit.style.cssText = `left:${x}px;top:${y}px`;
    $('.fx').appendChild(bit);
    const a = (i / n) * Math.PI * 2 + Math.random() * 0.5;
    const d = reach * (0.5 + Math.random() * 0.6);
    void play(bit, [{ transform: 'translate(-50%,-50%) scale(1.2) rotate(0)' }, { transform: `translate(${Math.cos(a) * d}px, ${Math.sin(a) * d + 40}px) scale(0.7) rotate(${Math.random() * 500 - 250}deg)`, opacity: 0 }], {
      duration: 650,
      easing: 'cubic-bezier(.15,.8,.35,1)',
    }).then(() => bit.remove());
  }
}

/** The board takes a hit (tape slapped on). */
export function thud(px = 3) {
  if (reduced) return;
  void play($('.boardwrap'), [{ transform: 'none' }, { transform: `translateY(${px}px) rotate(${px * 0.13}deg)` }, { transform: `translateY(${-px / 3}px) rotate(${-px * 0.07}deg)` }, { transform: 'none' }], { duration: 260, easing: EASE.out });
}

// ---------- previews ----------

/**
 * Pencil guides over the board while a piece is selected:
 *  - cut: a marching cut line round the piece (which floats aside), scissors snipping at its
 *    corner, and a dotted trail from every piece that would slide to its landing spot;
 *  - move: a dashed slot in each column the piece can go to, with a faint copy of it at the exact
 *    landing spot, and a pencil arc from the piece.
 */
function renderGuides(ghost: Map<number, Pos> | null) {
  const g = $('.guides .pv');
  guideScissors();
  const sel = idle() ? S.selected : null;
  if (!sel || !S.game.letterAt(...sel)) {
    g.innerHTML = '';
    return;
  }
  const game = S.game;
  const [sc, sr] = sel;
  const cx = (c: number) => c * 100 + 50;
  const cy = (r: number) => r * 100 + 50;
  let out = '';
  if (ghost) {
    for (let c = 0; c < COLS; c++) for (let r = 0; r < ROWS; r++) {
      const l = game.letterAt(c, r);
      const to = l && ghost.get(l.id);
      if (!l || !to || (c === sc && r === sr) || (to[0] === c && to[1] === r)) continue;
      const up = to[1] < r;
      const y1 = cy(r), y2 = cy(to[1]) + (up ? 44 : -44);
      out += `<path class="trail" d="M${cx(c)} ${y1}L${cx(to[0])} ${y2}"/><path class="trail-head" d="M${cx(to[0]) - 9} ${y2 + (up ? 12 : -12)}L${cx(to[0])} ${y2}L${cx(to[0]) + 9} ${y2 + (up ? 12 : -12)}"/>`;
    }
    const [sx, sy] = snipShift(sel);
    const fx = cx(sc) + 30 + sx, fy = cy(sr) - 32 + sy;
    // the cut line and the scissors get the boss face's sticker edge (a white band), so they read
    // over any paper; the piece itself gets one from .snippop
    out += `<g class="cutpop"><rect class="cutline" x="${fx - 37}" y="${fy - 37}" width="74" height="74" rx="8" transform="rotate(-10 ${fx} ${fy})"/>`;
    // the scissors are 3D (icons3d.ts), drawn over this empty box
    out += `<rect class="snipanchor" x="${fx + 6}" y="${fy - 84}" width="${SNIP3D.size}" height="${SNIP3D.size}" fill="none"/></g>`;
  }
  const piece = game.isMovable(sc, sr) ? game.movablePiece(sc)! : null;
  if (piece) {
    // the whole piece travels: each slot is as tall as the piece, with a faint copy of every letter
    const letters = piece.map(([c, r]) => game.letterAt(c, r)!);
    const top = piece[0]![1];
    for (let c = 0; c < COLS; c++) {
      if (c === sc || !game.canMove(sc, c)) continue;
      const lr = game.previewMove(sc, c);
      if (lr < 0) continue;
      const glyphs = letters
        .map((l, i) => letterSvg(l.ch, l.mag, l.clip ?? l.id, l.id).replace('<svg class="glyph"', `<svg class="glyph" x="${c * 100 + 14}" y="${(lr + i) * 100 + 14}" width="72" height="72"`))
        .join('');
      const mx = (cx(sc) + cx(c)) / 2, my = Math.min(cy(top), cy(lr)) - 60;
      out += `<g class="slot"><rect x="${c * 100 + 12}" y="${lr * 100 + 8}" width="76" height="${letters.length * 100 - 16}" rx="10"/>${glyphs}</g>`;
      out += `<path class="arc" d="M${cx(sc)} ${cy(top) - 30}Q${mx} ${my} ${cx(c)} ${cy(lr) - 42}"/>`;
    }
  }
  g.innerHTML = out;
}

// ---------- tape ----------

/**
 * Tape strips live in an SVG over the board, keyed by tape id: a new strip slaps down, a torn one
 * flies off, one that lost its glue drops. On the last glued round the strips curl at one end.
 */
export function renderTapes() {
  const v = S.view;
  const on = $('.tapes .on');
  const ids = new Set(v.tapes.map((t) => t.id));
  for (const id of [...tapeEls.keys()]) if (!ids.has(id)) removeTape(id, 'drop');
  const peel = v.status === 'playing' && S.game.tapeRoundsLeft(v.round) === 1;
  // a letter under tape was tapped: its strip trembles, holding on
  const sel = idle() ? S.selected : null;
  const holding = sel ? S.game.tapeAt(...sel)?.id : undefined;
  for (const t of v.tapes) {
    let el = tapeEls.get(t.id);
    if (!el) {
      el = document.createElementNS('http://www.w3.org/2000/svg', 'g');
      el.setAttribute('class', 'strip slap');
      el.innerHTML = tapeSvg(t.id, t.cells);
      on.appendChild(el);
      tapeEls.set(t.id, el);
    }
    el.classList.toggle('peel', peel);
    el.classList.toggle('holding', t.id === holding);
  }
  // next round's strips: redrawn only when they change, so the draw-on plays once
  const key = JSON.stringify(v.planned ?? []);
  if (key !== planKey) {
    planKey = key;
    $('.tapes .plan').innerHTML = (v.planned ?? []).map((cells, k) => planSvg(cells, k)).join('');
  }
}

export function removeTape(id: number, how: 'rip' | 'drop', delay = 0) {
  const el = tapeEls.get(id);
  if (!el) return;
  tapeEls.delete(id);
  el.classList.remove('slap', 'fly', 'holding');
  if (reduced) {
    el.remove();
    return;
  }
  if (how === 'rip') return ripStrip(el);
  // lost its glue: it peels up from one end, hangs a moment, and falls away
  const fromLeft = hashSeedish(id) < 0.5;
  el.style.transformOrigin = fromLeft ? '100% 50%' : '0% 50%';
  const s = fromLeft ? -1 : 1;
  void play(
    el,
    [
      { transform: 'none', opacity: 1 },
      { transform: `rotate(${s * 7}deg) translateY(-6px)`, offset: 0.28 },
      { transform: `rotate(${s * 4}deg) translateY(-4px)`, offset: 0.42 },
      { transform: `translate(${-s * 30}px, 160px) rotate(${-s * 28}deg) scale(0.9)`, opacity: 0 },
    ],
    { duration: MS.tapeDrop, delay: delay / getSpeed(), easing: 'cubic-bezier(.5,0,.75,.4)', fill: 'forwards' },
  ).then(() => el.remove());
}

const hashSeedish = (n: number) => hash(n * 7 + 3);

/**
 * A torn strip: it stretches and trembles for a beat, then splits across the middle and the two
 * halves fly apart, curling, with a few bits of tape.
 */
function ripStrip(el: SVGGElement) {
  const box = el.getBBox();
  const rect = el.getBoundingClientRect();
  const across = box.width >= box.height; // a sideways strip splits left | right
  const parent = el.parentNode!;
  const halves = [0, 1].map((k) => {
    const h = el.cloneNode(true) as SVGGElement;
    // each half keeps its side, with a ragged torn edge in the middle
    const jag = (n: number) => Array.from({ length: n + 1 }, (_, i) => [i / n, 50 + (i % 2 ? 3 : -3)] as const);
    const pts = across
      ? k === 0
        ? ['0% 0%', ...jag(6).map(([t, m]) => `${m}% ${(t * 100).toFixed(0)}%`), '0% 100%']
        : ['100% 0%', ...jag(6).map(([t, m]) => `${m}% ${(t * 100).toFixed(0)}%`), '100% 100%']
      : k === 0
        ? ['0% 0%', '100% 0%', ...jag(6).reverse().map(([t, m]) => `${(t * 100).toFixed(0)}% ${m}%`)]
        : ['0% 100%', '100% 100%', ...jag(6).reverse().map(([t, m]) => `${(t * 100).toFixed(0)}% ${m}%`)];
    h.style.clipPath = `polygon(${pts.join(',')})`;
    parent.appendChild(h);
    return h;
  });
  el.remove();
  const tremble = [{ transform: 'none' }, { transform: 'scale(1.04) rotate(-1.5deg)', offset: 0.15 }, { transform: 'scale(1.05) rotate(1.5deg)', offset: 0.28 }];
  halves.forEach((h, k) => {
    const s = k === 0 ? -1 : 1;
    const out = across ? `translate(${s * 120}px, -70px) rotate(${s * 40}deg) scale(0.75)` : `translate(${-s * 40}px, ${s * 130}px) rotate(${s * 35}deg) scale(0.75)`;
    void play(h, [...tremble, { transform: across ? `translate(${s * 14}px, -4px) rotate(${s * 6}deg)` : `translate(0, ${s * 14}px) rotate(${s * 6}deg)`, offset: 0.4 }, { transform: out, opacity: 0 }], {
      duration: MS.tapeRip,
      easing: 'cubic-bezier(.4,0,.6,1)',
      fill: 'forwards',
    }).then(() => h.remove());
  });
  // bits of tape at the tear
  if (!reduced) {
    const r = rect;
    setTimeout(() => {
      const cx = r.left + r.width / 2;
      const cy = r.top + r.height / 2;
      for (let i = 0; i < 7; i++) {
        const bit = document.createElement('i');
        bit.className = 'bit tapebit';
        bit.style.cssText = `left:${cx}px;top:${cy}px`;
        $('.fx').appendChild(bit);
        const a = Math.random() * Math.PI * 2, d = 20 + Math.random() * 30;
        void play(bit, [{ transform: 'translate(-50%,-50%)' }, { transform: `translate(${Math.cos(a) * d}px, ${Math.sin(a) * d + 30}px) rotate(${Math.random() * 360}deg)`, opacity: 0 }], { duration: 600, easing: 'cubic-bezier(.2,.7,.4,1)' }).then(() => bit.remove());
      }
    }, (MS.tapeRip * 0.3) / getSpeed());
  }
}

/**
 * A new strip comes from the creature: it flies from `from` (a point on screen) to its place,
 * spinning and stretched like tape pulled off the roll, and slaps down. Resolves at the slap.
 */
export async function flyTape(id: number, from: { x: number; y: number }) {
  const el = tapeEls.get(id);
  if (!el) return;
  el.classList.remove('slap');
  if (reduced) return;
  const svg = el.ownerSVGElement!;
  const sr = svg.getBoundingClientRect();
  const r = el.getBoundingClientRect();
  const k = (COLS * 100) / sr.width; // screen px to board units
  const fx = (from.x - (r.left + r.width / 2)) * k;
  const fy = (from.y - (r.top + r.height / 2)) * k;
  void play(
    el,
    [
      { transform: `translate(${fx}px, ${fy}px) rotate(-30deg) scale(0.25, 0.4)`, opacity: 0.6 },
      { transform: `translate(${fx * 0.35}px, ${fy * 0.35 - 30}px) rotate(10deg) scale(0.8, 0.7)`, opacity: 1, offset: 0.45 },
      { transform: 'translate(0, -14px) rotate(-3deg) scale(1.14, 1.2)', offset: 0.7 },
      { transform: 'translate(0, 2px) scale(1.02, 0.9)', offset: 0.82 },
      { transform: 'none' },
    ],
    { duration: MS.tapeFly, easing: 'cubic-bezier(.3,.5,.4,1)' },
  );
  await wait(MS.tapeFly * 0.76);
}

/** Where a strip sits on screen (for a horizontal word to fly into it). */
export const tapeRect = (id: number) => tapeEls.get(id)?.getBoundingClientRect();
