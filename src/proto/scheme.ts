// The day's colour scheme. The day's theme sets a couple of hues (SCHEME.themeHues). Each boss draws a few hues from the palette (boss-kit.ts PALETTE)
// instead of using all of them, so every stage has its own look. Everything coloured follows it:
// the four letter papers, the boss's cutout pattern and its tape.
//
// The draw is checked, not trusted: letters must contrast their paper (WCAG ratio), the four
// papers must read apart from each other, and a pattern's marks must show on its ground.
import { Rng, hashSeed } from '../core/rng';
import { PALETTE, type Hue } from './boss-kit';

// --- parameters: change how schemes are drawn here --------------------------------------------
export const SCHEME = {
  /** Hues a scheme may use for papers and letters (brown is kept as a neutral ink). Red is left
   * out on purpose: red belongs to the tape alone, so a letter is never red. */
  hues: ['blue', 'yellow', 'pink', 'teal', 'orange'] as Hue[],
  /** A letter colour this close (ΔE) to the tape's red counts as red and is never used. */
  notRed: 30,
  /** Hues that call up each theme: the day's scheme always holds them, and its lead hue (the
   * boss's cutout) is one of them. A theme not listed draws freely. */
  themeHues: { sea: ['blue', 'teal'], garden: ['teal', 'yellow'], kitchen: ['orange', 'yellow'], space: ['blue', 'pink'] } as Record<string, Hue[]>,
  /** The boss's cutout pattern only uses the theme's hues (every tone) plus these neutral inks
   * for its marks, so the cutout always reads as the day's theme. */
  patternNeutrals: [PALETTE.brown.dark, PALETTE.brown.light, '#141110', '#fbf7ef'],
  /** The tape's hue, the same every day. */
  tape: 'red' as Hue,
  /** Pairs too close to sit side by side as two papers. */
  clash: [['red', 'orange']] as [Hue, Hue][],
  /** A paper's ground: its hue's medium or light tone, light this often. */
  lightPaper: 0.35,
  /** At most this many light papers (light tones are all near white and look alike). */
  maxLight: 1,
  /** Minimum contrast ratios: letter on paper, inverse letter on its band, pattern marks. */
  contrast: { text: 4.5, base: 4.5, marks: 2.2 },
  /** Minimum colour difference (CIE76 ΔE) between two papers, and between a shadow/accent ink
   * and the ground it sits on. */
  apart: { papers: 28, accent: 30 },
  /** Neutral inks always on hand (dark and light). */
  neutrals: [PALETTE.brown.dark, PALETTE.blue.dark, PALETTE.brown.light],
};
// ----------------------------------------------------------------------------------------------

export interface PaperColors {
  hue: Hue;
  bg: string;
  /** The texture's colour. */
  tex: string;
  ink: string;
  accent: string;
  base: string;
}
export interface Scheme {
  /** The four papers' hues, in paper order. */
  hues: Hue[];
  /** The boss's lead hue: its cutout ground. (The tape is always SCHEME.tape.) */
  lead: Hue;
  /** The theme's hues (or just the lead, on a day without a theme): the cutout's colours. */
  theme: Hue[];
  papers: PaperColors[];
  /** Swatches the boss may use (the scheme's hues in every tone, plus the neutrals). */
  swatches: string[];
  tape: { base: string; deep: string; light: string; edge: string };
}

// ---------- colour maths ----------
const rgb = (hex: string) => [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16) / 255) as [number, number, number];
const lin = (c: number) => (c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4);
export function luminance(hex: string) {
  const [r, g, b] = rgb(hex).map(lin) as [number, number, number];
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}
export function contrast(a: string, b: string) {
  const [x, y] = [luminance(a), luminance(b)].sort((p, q) => q - p) as [number, number];
  return (x + 0.05) / (y + 0.05);
}
function lab(hex: string) {
  const [r, g, b] = rgb(hex).map(lin) as [number, number, number];
  const f = (t: number) => (t > 0.008856 ? Math.cbrt(t) : 7.787 * t + 16 / 116);
  const X = f((0.4124 * r + 0.3576 * g + 0.1805 * b) / 0.95047);
  const Y = f(0.2126 * r + 0.7152 * g + 0.0722 * b);
  const Z = f((0.0193 * r + 0.1192 * g + 0.9505 * b) / 1.08883);
  return [116 * Y - 16, 500 * (X - Y), 200 * (Y - Z)];
}
export const deltaE = (a: string, b: string) => Math.hypot(...lab(a).map((v, i) => v - lab(b)[i]!));
/** Reads as red (too close to the tape's hue): never a letter colour. */
export const redish = (hex: string) =>
  [PALETTE[SCHEME.tape].dark, PALETTE[SCHEME.tape].medium].some((r) => deltaE(hex, r) < SCHEME.notRed);
const alpha = (hex: string, a: number) => `rgba(${rgb(hex).map((c) => Math.round(c * 255)).join(', ')}, ${a})`;

// ---------- the draw ----------

/** One paper in `hue`: its ground, then inks that pass the contrast rules. */
function paperOf(hue: Hue, light: boolean, others: Hue[], rng: Rng): PaperColors | null {
  const t = PALETTE[hue];
  const bg = light ? t.light : t.medium;
  const tex = light ? t.medium : luminance(t.medium) > 0.2 ? t.dark : t.light;
  const inks = [t.dark, t.light, ...SCHEME.neutrals].filter((c) => contrast(c, bg) >= SCHEME.contrast.text && !redish(c));
  if (!inks.length) return null;
  const ink = rng.pick(inks);
  const bases = [t.light, bg, ...SCHEME.neutrals, ...others.map((h) => PALETTE[h].light)].filter((c) => contrast(c, ink) >= SCHEME.contrast.base && c !== ink);
  const accents = [...others, hue].map((h) => PALETTE[h].medium).filter((c) => deltaE(c, bg) >= SCHEME.apart.accent && deltaE(c, ink) >= SCHEME.apart.accent / 2 && !redish(c));
  if (!bases.length) return null;
  return { hue, bg, tex, ink, base: rng.pick(bases), accent: accents.length ? rng.pick(accents) : ink };
}

function tries(rng: Rng, themeId?: string): Scheme | null {
  const must = (themeId && SCHEME.themeHues[themeId]) || [];
  const hues = rng.shuffle([...must, ...rng.shuffle(SCHEME.hues.filter((h) => !must.includes(h))).slice(0, 4 - must.length)]);
  if (SCHEME.clash.some(([a, b]) => hues.includes(a) && hues.includes(b))) return null;
  // the lead hue's light tone is the page itself, so its paper is never the light one
  const lead = rng.pick(must.length ? must : hues);
  let lights = 0;
  const papers: PaperColors[] = [];
  for (const h of hues) {
    const light = h !== lead && lights < SCHEME.maxLight && rng.chance(SCHEME.lightPaper);
    if (light) lights++;
    const p = paperOf(h, light, hues.filter((o) => o !== h), rng);
    if (!p) return null;
    papers.push(p);
  }
  for (let i = 0; i < papers.length; i++)
    for (let j = i + 1; j < papers.length; j++) if (deltaE(papers[i]!.bg, papers[j]!.bg) < SCHEME.apart.papers) return null;
  // the page is the lead hue's light tone (main.ts): every paper must stand off it too
  if (papers.some((p) => deltaE(p.bg, PALETTE[lead].light) < SCHEME.apart.papers)) return null;
  const L = PALETTE[SCHEME.tape];
  return {
    hues,
    lead,
    theme: must.length ? [...must] : [lead],
    papers,
    swatches: [...hues.flatMap((h) => [PALETTE[h].dark, PALETTE[h].medium, PALETTE[h].light]), ...SCHEME.neutrals],
    tape: { base: L.medium, deep: L.dark, light: L.light, edge: alpha(L.dark, 0.6) },
  };
}

/** The scheme for a seed: drawn again until every rule holds. */
export function makeScheme(seed: number, themeId?: string): Scheme {
  const rng = new Rng(hashSeed(`scheme:${seed}`));
  for (let i = 0; i < 400; i++) {
    const s = tries(rng, themeId);
    if (s) return s;
  }
  throw new Error('no colour scheme passes the rules; loosen SCHEME');
}

/**
 * Three colours for a pattern on the boss, all from the day's theme: a ground in a theme hue,
 * marks that show on it and an accent apart from both (theme tones, or a neutral ink).
 */
export function patternColors(s: Scheme, rng: Rng) {
  const tones = s.theme.flatMap((h) => [PALETTE[h].dark, PALETTE[h].medium, PALETTE[h].light]);
  const pool = [...tones, ...SCHEME.patternNeutrals];
  // the page is the lead's light tone: the cutout's ground must stand off it, like a paper does
  const grounds = tones.filter((c) => deltaE(c, PALETTE[s.lead].light) >= SCHEME.apart.papers);
  const bg = rng.pick(grounds.length ? grounds : tones);
  const inks = pool.filter((c) => contrast(c, bg) >= SCHEME.contrast.marks);
  const ink = inks.length ? rng.pick(inks) : contrast(bg, '#070202') > contrast(bg, '#ffffff') ? '#070202' : '#ffffff';
  const accents = pool.filter((c) => deltaE(c, bg) >= SCHEME.apart.accent && deltaE(c, ink) >= SCHEME.apart.accent);
  return { bg, ink, accent: accents.length ? rng.pick(accents) : ink };
}

let current = makeScheme(0);
/** The scheme in play. */
export const scheme = () => current;
export function setScheme(seed: number, themeId?: string) {
  current = makeScheme(seed, themeId);
  return current;
}
