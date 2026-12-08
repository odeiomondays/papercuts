// Ransom-note letters drawn as vector paths (see scripts/build-glyphs.ts), so they look the
// same on every device. A letter's look has two layers:
//   - the clipping: typeface (from its paper's family), print treatment and case. Every piece
//     of one clipping shares these, as if the word was cut from one line of one magazine.
//   - the piece: a slight tilt and offset, and its own scissor cut.
// Paper (colour + texture) stays the game's signal; nothing here changes a paper's hue.
import { hashSeed, Rng } from '../core/rng';
import { GLYPH_FONTS, type GlyphFont } from './glyphs';
import { paperColors } from './papers';
import { contrast, redish } from './scheme';
import { PALETTE } from './boss-kit';

const BY_PAPER = [0, 1, 2, 3].map((p) => GLYPH_FONTS.filter((f) => f.paper === p));
/** Cap height every face is scaled to, in tile units (the tile is 100 x 100). */
const CAP = 68;
/** Faces drawn light enough to need extra weight on a small tile. */
const THIN = new Set(['baskerville', 'courierprime', 'oldstandard']);

// --- parameters: print treatments --------------------------------------------------------------
export const TREATMENT = {
  /** How often a clipping is printed each way (weights). `inverse` is a clipping cut from a
   * black page: the whole piece is black and the letter takes its paper's colour. */
  weights: { plain: 0.6, shadow: 0.22, inverse: 0.18 },
  /** The black of an inverse clipping. */
  black: '#141110',
};
// ----------------------------------------------------------------------------------------------

type Treat = keyof typeof TREATMENT.weights;

const rngOf = (seed: number, salt: string) => new Rng(hashSeed(`${salt}:${seed}`));

function clippingStyle(paper: number, seed: number) {
  const r = rngOf(seed, 'clip');
  const font = r.pick(BY_PAPER[paper] ?? BY_PAPER[0]!);
  const w = TREATMENT.weights;
  let x = r.next() * (w.plain + w.shadow + w.inverse);
  const treat: Treat = (x -= w.plain) < 0 ? 'plain' : x - w.shadow < 0 ? 'shadow' : 'inverse';
  return { font, treat, scale: 0.92 + r.next() * 0.12, lower: font.g.a !== undefined && r.next() < 0.22 };
}

/** Whether a clipping is cut from a black page (the tile then wears the `inv` class). */
export const isInverse = (paper: number, styleSeed: number) => clippingStyle(paper, styleSeed).treat === 'inverse';

function glyph(font: GlyphFont, ch: string, paper: number) {
  return font.g[ch] ?? font.g[ch.toUpperCase()] ?? BY_PAPER[paper]!.map((f) => f.g[ch.toUpperCase()]).find(Boolean)!;
}

/**
 * One piece's letter(s) as an SVG that fills its tile.
 * @param text the piece: a letter or a syllable (TH, ING, QU)
 * @param styleSeed shared by every piece of a clipping
 * @param pieceSeed this piece only
 */
export function letterSvg(text: string, paper: number, styleSeed: number, pieceSeed: number, allowLower = true) {
  const st = clippingStyle(paper, styleSeed);
  const pr = rngOf(pieceSeed, 'piece');
  const chars = [...(st.lower && allowLower ? text.toLowerCase() : text)];
  let k = (CAP / st.font.capH) * st.scale;
  // Lay glyphs out on a shared baseline, tight like a cut word.
  const gap = 4 / k;
  let cursor = 0;
  let y1 = Infinity, y2 = -Infinity;
  const placed = chars.map((ch) => {
    const [d, gx1, gy1, gx2, gy2] = glyph(st.font, ch, paper);
    const at = cursor - gx1;
    cursor += gx2 - gx1 + gap;
    y1 = Math.min(y1, gy1);
    y2 = Math.max(y2, gy2);
    return { d, at };
  });
  const width = cursor - gap;
  // Syllables and wide letters shrink to fit the tile.
  k = Math.min(k, 92 / width, 88 / (y2 - y1));
  const tx = 50 - (width / 2) * k + (pr.next() - 0.5) * 4;
  const ty = 50 - ((y1 + y2) / 2) * k + (pr.next() - 0.5) * 4;
  const tilt = ((pr.next() - 0.5) * 5).toFixed(1);
  const paths = placed.map((p) => `<path d="${p.d}" transform="translate(${p.at.toFixed(1)} 0)"/>`).join('');
  // A stroke in the fill colour thickens every glyph a touch (more for the light faces), so
  // letters hold up at 40px on a phone.
  const sw = ((THIN.has(st.font.id) ? 2.6 : 1.1) / k).toFixed(2);
  const g = (fill: string, dx = 0, dy = 0) =>
    `<g fill="${fill}" stroke="${fill}" stroke-width="${sw}" stroke-linejoin="round" transform="translate(${(tx + dx).toFixed(1)} ${(ty + dy).toFixed(1)}) scale(${k.toFixed(3)})">${paths}</g>`;

  // Each paper's letter colours, from the day's scheme (papers.ts).
  const { ink, accent, bg } = paperColors(paper);
  let body: string;
  if (st.treat === 'shadow') {
    // misregistered print: a second ink sits a little off the first
    body = g(accent, 3, 2.5) + g(ink);
  } else if (st.treat === 'inverse') {
    // cut from a black page: the tile is black (CSS .tile.inv) and the letter wears the paper's colour
    // (the light tone of its hue when the paper itself is too dark to read on black)
    const hue = paperColors(paper).hue;
    body = g(contrast(bg, TREATMENT.black) >= 4.5 && !redish(bg) ? bg : PALETTE[hue].light);
  } else {
    body = g(ink);
  }
  return `<svg class="glyph" viewBox="0 0 100 100" aria-hidden="true"><g transform="rotate(${tilt} 50 50)">${body}</g></svg>`;
}

/**
 * The scissor cut of one piece as a CSS clip-path. Edges that meet another piece of the same
 * strip are straight and full width, so the strip reads as one piece of paper.
 */
export function cutPath(seed: number, up = false, down = false) {
  const r = rngOf(seed, 'cut');
  const v = (a: number, b: number) => a + r.next() * (b - a);
  const pts: [number, number][] = [];
  const L = up || down ? 2 : 0;
  // top edge, left to right
  if (up) pts.push([2, 0], [98, 0]);
  else {
    pts.push([v(0, 6), v(2, 9)]);
    if (r.chance(0.5)) pts.push([v(35, 65), v(0, 5)]);
    pts.push([v(93, 100), v(0, 6)]);
  }
  // right side
  if (!up && !down && r.chance(0.35)) pts.push([v(96, 100), v(40, 60)]);
  // bottom edge, right to left
  if (down) pts.push([98, 100], [2, 100]);
  else {
    pts.push([v(94, 100), v(92, 100)]);
    if (r.chance(0.4)) pts.push([v(35, 65), v(95, 100)]);
    pts.push([v(L, 7), v(91, 100)]);
  }
  // a snipped corner now and then
  if (!up && r.chance(0.2)) pts.splice(0, 1, [v(0, 4), v(14, 22)], [v(10, 20), v(0, 4)]);
  return `polygon(${pts.map(([x, y]) => `${x.toFixed(1)}% ${y.toFixed(1)}%`).join(', ')})`;
}
