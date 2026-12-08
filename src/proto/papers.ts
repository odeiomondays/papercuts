// The four letter papers: the board's tiles (and the title's letters) are cut from these. A
// paper is a game signal (letters on one paper make a bonus word), so the four must read apart at
// a glance: each has its own texture, a Pattern Maker pattern (patterns.ts) laid on the tile as a
// background image, and its own colour. Colours come from the day's scheme (scheme.ts): each
// boss draws its own hues, so every stage looks different. The letters printed on a paper take
// its `ink` (plain letters), `accent` (the off-register shadow) and `base` (letters knocked out
// of a dark headline band).
import { hashSeed, Rng } from '../core/rng';
import type { PatternKind } from './boss-kit';
import { drawPattern, type PatternSettings } from './patterns';
import { scheme, type PaperColors } from './scheme';

export interface Paper {
  name: string;
  /** Texture: the pattern's settings (any not given take TEXTURE_DEFAULTS) and strength. */
  texture: Partial<PatternSettings> & Pick<PatternSettings, 'pattern'>;
  textureOpacity: number;
}

// --- parameters: how each game draws its four paper textures -----------------------------------
export const PAPER_TEXTURES = {
  /** Kinds a paper may wear (weights). Four different kinds are drawn per game. */
  kinds: { grid: 1, stripes: 1, zigzag: 1, waves: 1, scribble: 0.8, dashes: 1, strokes: 1, blobs: 1 } as Record<PatternKind, number>,
  /** Slider ranges, at tile scale (CSS px of a ~49 px tile). */
  cell: [8, 15] as [number, number],
  weight: [0.9, 2.2] as [number, number],
  angle: [-45, 45] as [number, number],
  straight: 0.35,
  amplitude: [0.4, 1] as [number, number],
  frequency: [0.8, 1.8] as [number, number],
  density: [0.55, 0.95] as [number, number],
  length: [0.3, 0.6] as [number, number],
  wobble: [0, 0.4] as [number, number],
  roughness: [0, 0.35] as [number, number],
  irregularity: [0.2, 0.9] as [number, number],
  opacity: [0.4, 0.58] as [number, number],
};
// ----------------------------------------------------------------------------------------------

/** The four papers' textures in play; drawn per game by drawPaperTextures(). */
export let PAPERS: Paper[] = [
  { name: 'dashes', texture: { pattern: 'dashes', cell: 10, weight: 1.6, length: 0.45, density: 0.85, irregularity: 0.9, angle: 30 }, textureOpacity: 0.55 },
  { name: 'blobs', texture: { pattern: 'blobs', cell: 12, length: 0.35, density: 0.8, irregularity: 0.6 }, textureOpacity: 0.45 },
  { name: 'grid', texture: { pattern: 'grid', cell: 10, weight: 0.9, wobble: 0.15, roughness: 0.2 }, textureOpacity: 0.4 },
  { name: 'waves', texture: { pattern: 'waves', cell: 10, weight: 1.4, amplitude: 0.7, frequency: 1.4, angle: -20 }, textureOpacity: 0.5 },
];

/** Draws the game's four textures: four different kinds, sliders within PAPER_TEXTURES. */
export function drawPaperTextures(seed: number) {
  const T = PAPER_TEXTURES;
  const rng = new Rng(hashSeed(`papers:${seed}`));
  const pool = Object.entries(T.kinds).filter(([, w]) => w > 0) as [PatternKind, number][];
  const kinds: PatternKind[] = [];
  while (kinds.length < 4 && pool.length) {
    let r = rng.next() * pool.reduce((t, [, w]) => t + w, 0);
    const i = Math.max(0, pool.findIndex(([, w]) => (r -= w) < 0));
    kinds.push(pool.splice(i, 1)[0]![0]);
  }
  const b = ([lo, hi]: [number, number]) => lo + rng.next() * (hi - lo);
  PAPERS = kinds.map((pattern) => ({
    name: pattern,
    texture: {
      pattern, cell: b(T.cell), weight: b(T.weight), angle: rng.chance(T.straight) ? 0 : b(T.angle),
      amplitude: b(T.amplitude), frequency: b(T.frequency), density: b(T.density), length: b(T.length),
      wobble: b(T.wobble), roughness: b(T.roughness), irregularity: b(T.irregularity), seed: Math.floor(rng.next() * 99999),
    },
    textureOpacity: b(T.opacity),
  }));
  return PAPERS;
}

/** Pattern settings a texture leaves out. Sizes are in CSS px of the tile. */
export const TEXTURE_DEFAULTS: Omit<PatternSettings, 'pattern'> = {
  cell: 10, weight: 1.2, angle: 0, amplitude: 0.6, frequency: 1, density: 0.8, length: 0.4,
  wobble: 0.3, roughness: 0.3, irregularity: 0.3, accentAmount: 0, seed: 7,
};
/** The texture image's size (CSS px); bigger than a tile, so a tile never shows it repeat. */
const TILE = 180;

/** Paper i's colours in the scheme in play. */
export const paperColors = (i: number): PaperColors => scheme().papers[i] ?? scheme().papers[0]!;

/** A paper's texture as an SVG fragment in a W x H frame. */
export function textureSvg(i: number, W: number, H: number) {
  return drawPattern({ ...TEXTURE_DEFAULTS, ...PAPERS[i]!.texture }, W, H, paperColors(i).tex);
}

/** Sets each paper's colour and texture as CSS custom properties (--m0-bg, --m0-tex, ...). Call
 * again whenever the scheme changes. */
export function installPapers(root: HTMLElement = document.documentElement) {
  PAPERS.forEach((p, i) => {
    const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="${TILE}" height="${TILE}" viewBox="0 0 ${TILE} ${TILE}"><g opacity="${p.textureOpacity}">${textureSvg(i, TILE, TILE)}</g></svg>`;
    root.style.setProperty(`--m${i}-bg`, paperColors(i).bg);
    root.style.setProperty(`--m${i}-tex`, `url("data:image/svg+xml,${encodeURIComponent(svg)}")`);
  });
}
