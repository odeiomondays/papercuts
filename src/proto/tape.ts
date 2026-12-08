// The creature's tape, drawn as strips of patterned washi tape over the board (an SVG overlay,
// 100 units per cell). A strip runs through its cells' centres; an L shape is two strips
// overlapping at the corner. Ends are torn by hand (serrated); the last glued round curls one
// end up. The tape is nearly opaque on purpose: what's glued underneath only shows as a hint.
import { hashSeed, Rng } from '../core/rng';

type Pos = readonly [number, number];

// --- parameters: change the tape's look here -------------------------------------------------
export type WashiPattern = 'dots' | 'stripes' | 'gingham' | 'zigzag';
export const TAPE = {
  /** Strip width and how far it runs past its end cells' centres (board units: a cell is 100). */
  width: 66,
  overhang: 40,
  /** Torn ends: serrations across the end, and their depth. */
  teeth: 7,
  tooth: 5,
  /** How much the tape hides what's under it: 1 is solid paper, 0 is clear. */
  opacity: 0.88,
  /** Set from the day's scheme (scheme.ts): the boss's lead hue in its three tones. */
  colors: {
    base: '#d8261c', // the tape's colour
    deep: '#a3160e', // darker print on the tape
    light: '#f7d9d2', // pale print on the tape
    edge: 'rgba(110, 14, 8, 0.55)',
  },
  /** The curl on the last glued round: the strip's end folds back along a line from this far
   * in on its top edge to this far in on its bottom edge (board units), and the folded part
   * lies this flat (1: flat on the strip; less: lifted towards the fold). */
  fold: { top: 34, bottom: 8, lie: 0.9 },
  /** The washi prints a strip can have; each strip picks one by its id. */
  patterns: ['dots', 'stripes', 'gingham', 'zigzag'] as WashiPattern[],
};
// ----------------------------------------------------------------------------------------------

const CELL = 100;
const centre = ([c, r]: Pos): [number, number] => [c * CELL + CELL / 2, r * CELL + CELL / 2];

/** Splits a strip's cells into straight runs (an L gives two, sharing the corner cell). */
function runs(cells: Pos[]): [Pos, Pos][] {
  const out: [Pos, Pos][] = [];
  let start = 0;
  for (let i = 1; i < cells.length; i++) {
    const d = (a: Pos, b: Pos) => `${b[0] - a[0]},${b[1] - a[1]}`;
    if (i + 1 < cells.length && d(cells[i - 1]!, cells[i]!) === d(cells[i]!, cells[i + 1]!)) continue;
    out.push([cells[start]!, cells[i]!]);
    start = i;
  }
  if (!out.length) out.push([cells[0]!, cells[0]!]);
  return out;
}

type Pt = [number, number];
const fmt = (pts: Pt[]) => pts.map(([x, y]) => `${x.toFixed(1)},${y.toFixed(1)}`).join(' ');

/** Outline of one strip in its own frame: x along the tape, y across it, centred on 0,0. */
export function outline(len: number, rng: Rng) {
  return fmt(outlinePts(len, rng));
}

/** Cuts a polygon along the line a -> b: what stays (left of the line, going a to b, in SVG's
 * y-down frame) and what folds over. */
function split(poly: Pt[], a: Pt, b: Pt): [Pt[], Pt[]] {
  const side = (p: Pt) => (b[0] - a[0]) * (p[1] - a[1]) - (b[1] - a[1]) * (p[0] - a[0]);
  const keep: Pt[] = [], fold: Pt[] = [];
  poly.forEach((p, i) => {
    const q = poly[(i + 1) % poly.length]!;
    const sp = side(p), sq = side(q);
    (sp >= 0 ? keep : fold).push(p);
    if (sp >= 0 !== sq >= 0) {
      const t = sp / (sp - sq);
      const x: Pt = [p[0] + (q[0] - p[0]) * t, p[1] + (q[1] - p[1]) * t];
      keep.push(x);
      fold.push(x);
    }
  });
  return [keep, fold];
}

/** A point folded over the line a -> b (k = 1: mirrored; less: nearer the line). */
function mirror(p: Pt, a: Pt, b: Pt, k: number): Pt {
  const dx = b[0] - a[0], dy = b[1] - a[1];
  const t = ((p[0] - a[0]) * dx + (p[1] - a[1]) * dy) / (dx * dx + dy * dy);
  const fx = a[0] + dx * t, fy = a[1] + dy * t;
  return [fx - (p[0] - fx) * k, fy - (p[1] - fy) * k];
}

function outlinePts(len: number, rng: Rng): Pt[] {
  const { width, teeth, tooth } = TAPE;
  const h = width / 2;
  const x0 = -len / 2, x1 = len / 2;
  const pts: Pt[] = [];
  const wave = () => (rng.next() - 0.5) * 2.2;
  pts.push([x0, -h + wave()], [x0 + len * 0.33, -h + wave()], [x0 + len * 0.66, -h + wave()]);
  for (let i = 0; i <= teeth; i++) pts.push([x1 - (i % 2 ? tooth : 0) - rng.next() * 2, -h + (width * i) / teeth]);
  pts.push([x0 + len * 0.66, h + wave()], [x0 + len * 0.33, h + wave()]);
  for (let i = teeth; i >= 0; i--) pts.push([x0 + (i % 2 ? tooth : 0) + rng.next() * 2, -h + (width * i) / teeth]);
  return pts;
}

function frame(a: Pos, b: Pos, rng: Rng) {
  const [ax, ay] = centre(a);
  const [bx, by] = centre(b);
  const len = Math.hypot(bx - ax, by - ay) + TAPE.overhang * 2;
  const deg = (Math.atan2(by - ay, bx - ax) * 180) / Math.PI + (rng.next() - 0.5) * 5;
  const cx = (ax + bx) / 2 + (rng.next() - 0.5) * 6;
  const cy = (ay + by) / 2 + (rng.next() - 0.5) * 6;
  return { len, transform: `translate(${cx.toFixed(1)} ${cy.toFixed(1)}) rotate(${deg.toFixed(1)})` };
}

/** The strips of one tape. The last strip also carries its peeling look (shown under .peel):
 * its far end folded back over itself, the fold's torn edge the same as the end's. */
export function tapeSvg(id: number, cells: Pos[], print?: WashiPattern) {
  const rng = new Rng(hashSeed(`tape:${id}`));
  const pattern = print ?? TAPE.patterns[hashSeed(`washi:${id}`) % TAPE.patterns.length] ?? 'dots';
  const rs = runs(cells);
  const { colors, opacity, width } = TAPE;
  return rs
    .map(([a, b], i) => {
      const { len, transform } = frame(a, b, rng);
      const poly = outlinePts(len, rng);
      const h = width / 2;
      const e = len / 2;
      const body = (pts: string) => `<polygon points="${pts}" fill="rgba(40,28,8,0.25)" transform="translate(2.5 3.5)"/>
        <g opacity="${opacity}">
          <polygon points="${pts}" fill="url(#washi-${pattern})"/>
          <polygon points="${pts}" fill="url(#tape-crepe)"/>
        </g>
        <polygon points="${pts}" fill="none" stroke="${colors.edge}" stroke-width="1.2"/>`;
      if (i !== rs.length - 1) return `<g transform="${transform}">${body(fmt(poly))}</g>`;
      const { top, bottom, lie } = TAPE.fold;
      const fa: Pt = [e - top, -h - 4], fb: Pt = [e - bottom, h + 4];
      const [keep, folded] = split(poly, fa, fb);
      const flap = fmt(folded.map((p) => mirror(p, fa, fb, lie)));
      return `<g transform="${transform}">
        <g class="tape-whole">${body(fmt(poly))}</g>
        <g class="tape-cut">${body(fmt(keep))}</g>
        <g class="flap"><polygon points="${flap}" fill="rgba(0,0,0,0.18)" transform="translate(-2 3)"/><polygon points="${flap}" fill="${colors.light}" stroke="${colors.edge}" stroke-width="1"/></g></g>`;
    })
    .join('');
}

/** Next round's strips: a dashed red outline where the tape will land. */
export function planSvg(cells: Pos[], k: number) {
  const rng = new Rng(hashSeed(`plan:${k}:${cells.map((c) => c.join('.')).join('|')}`));
  return runs(cells)
    .map(([a, b]) => {
      const { len, transform } = frame(a, b, rng);
      return `<polygon transform="${transform}" points="${outline(len, rng)}" class="tape-plan"/>`;
    })
    .join('');
}

/** The washi prints and the crepe texture, shared by every strip; goes in the overlay's <defs>.
 * Rebuild it (setTapeColors) when the scheme changes. */
export function tapeDefs() {
  const { base, deep, light } = TAPE.colors;
  return `<defs>
  <pattern id="tape-crepe" width="5" height="9" patternUnits="userSpaceOnUse">
    <rect width="1.2" height="9" fill="rgba(20,10,5,0.12)"/>
    <rect x="2.6" y="0" width="0.6" height="9" fill="rgba(255,255,255,0.18)"/>
  </pattern>
  <pattern id="washi-dots" width="18" height="18" patternUnits="userSpaceOnUse">
    <rect width="18" height="18" fill="${base}"/>
    <circle cx="4.5" cy="4.5" r="3.1" fill="${light}"/><circle cx="13.5" cy="13.5" r="3.1" fill="${light}"/>
    <circle cx="13.5" cy="4.5" r="1.2" fill="${deep}"/><circle cx="4.5" cy="13.5" r="1.2" fill="${deep}"/>
  </pattern>
  <pattern id="washi-stripes" width="16" height="16" patternUnits="userSpaceOnUse" patternTransform="rotate(40)">
    <rect width="16" height="16" fill="${base}"/>
    <rect width="6" height="16" fill="${deep}"/><rect x="9" width="2" height="16" fill="${light}"/>
  </pattern>
  <pattern id="washi-gingham" width="20" height="20" patternUnits="userSpaceOnUse">
    <rect width="20" height="20" fill="${base}"/>
    <rect width="10" height="20" fill="${light}" opacity="0.45"/><rect width="20" height="10" fill="${light}" opacity="0.45"/>
    <rect width="10" height="10" fill="${deep}" opacity="0.35"/>
  </pattern>
  <pattern id="washi-zigzag" width="20" height="14" patternUnits="userSpaceOnUse">
    <rect width="20" height="14" fill="${base}"/>
    <path d="M0 10 5 4 10 10 15 4 20 10" fill="none" stroke="${light}" stroke-width="2.4" stroke-linejoin="miter"/>
    <path d="M0 13.5h20" stroke="${deep}" stroke-width="1.2"/>
  </pattern></defs>`;
}

/** Takes the day's tape colours: the print patterns and the dashed outline of the next tape. */
export function setTapeColors(c: typeof TAPE.colors, root: HTMLElement = document.documentElement) {
  Object.assign(TAPE.colors, c);
  const defs = root.querySelector('.tapes defs');
  if (defs) defs.outerHTML = tapeDefs();
  root.style.setProperty('--tape', c.base);
  root.style.setProperty('--tape-deep', c.deep);
}
