// Hand-drawn strokes: lines, boxes, loops and the small drawn icons of the layout (cuttings box,
// scissors, tally marks), as SVG paths with a marker's wobble. Seeded, so a drawing stays the
// same between renders. How wobbly is data: ROUGH below.
import { hashSeed, Rng } from '../core/rng';

// --- parameters: the hand -----------------------------------------------------------------------
export const ROUGH = {
  /** Sideways wobble, in px per 100 px of line (and never less than `minWobble`). */
  wobble: 1.1,
  minWobble: 0.6,
  /** Sample spacing along a line, px. */
  step: 14,
  /** How far a line may overshoot or stop short of its ends, px. */
  overshoot: 2.5,
  /** Ink. */
  ink: '#070202',
};
// ----------------------------------------------------------------------------------------------

type P = [number, number];
const f1 = (n: number) => n.toFixed(1);
export const rngOf = (key: string) => new Rng(hashSeed(`rough:${key}`));

/** Smooth path through points (quadratic midpoints). */
function smooth(pts: P[], closed = false) {
  if (pts.length < 3) return `M${pts.map((p) => p.map(f1).join(' ')).join('L')}`;
  const mid = (a: P, b: P): P => [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2];
  const all = closed ? [...pts, pts[0]!, pts[1]!] : pts;
  let d = `M${f1(all[0]![0])} ${f1(all[0]![1])}`;
  for (let i = 1; i < all.length - 1; i++) {
    const m = mid(all[i]!, all[i + 1]!);
    d += `Q${f1(all[i]![0])} ${f1(all[i]![1])} ${f1(m[0])} ${f1(m[1])}`;
  }
  if (!closed) d += `L${f1(all[all.length - 1]![0])} ${f1(all[all.length - 1]![1])}`;
  return d;
}

/** A wobbly line from a to b. */
export function roughLine(a: P, b: P, rng: Rng, wobble = ROUGH.wobble) {
  const len = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1;
  const ux = (b[0] - a[0]) / len, uy = (b[1] - a[1]) / len;
  const amp = Math.max(ROUGH.minWobble, (wobble * len) / 100);
  const o0 = (rng.next() - 0.5) * 2 * ROUGH.overshoot, o1 = (rng.next() - 0.5) * 2 * ROUGH.overshoot;
  const n = Math.max(2, Math.round(len / ROUGH.step));
  // a slow drift plus a little jitter, like a hand pulling a marker
  const ph = rng.next() * 6.28, fr = 0.6 + rng.next() * 1.4;
  const pts: P[] = [];
  for (let i = 0; i <= n; i++) {
    const t = i / n;
    const along = -o0 + t * (len + o0 + o1);
    const side = (Math.sin(ph + t * fr * 3.14) * 0.7 + (rng.next() - 0.5) * 0.6) * amp;
    pts.push([a[0] + ux * along - uy * side, a[1] + uy * along + ux * side]);
  }
  return smooth(pts);
}

/** A closed wobbly outline around a rounded rectangle; the pen overlaps where it started. */
export function roughRect(x: number, y: number, w: number, h: number, r: number, rng: Rng, wobble = ROUGH.wobble * 0.6) {
  r = Math.min(r, w / 2, h / 2);
  // sample the rounded rect's perimeter
  const pts: P[] = [];
  const per = 2 * (w + h - 4 * r) + 2 * Math.PI * r;
  const n = Math.max(12, Math.round(per / ROUGH.step));
  const at = (s: number): P => {
    const segs: [number, (u: number) => P][] = [
      [w - 2 * r, (u) => [x + r + u, y]],
      [(Math.PI * r) / 2, (u) => arc(x + w - r, y + r, -90 + (u / r) * (180 / Math.PI))],
      [h - 2 * r, (u) => [x + w, y + r + u]],
      [(Math.PI * r) / 2, (u) => arc(x + w - r, y + h - r, (u / r) * (180 / Math.PI))],
      [w - 2 * r, (u) => [x + w - r - u, y + h]],
      [(Math.PI * r) / 2, (u) => arc(x + r, y + h - r, 90 + (u / r) * (180 / Math.PI))],
      [h - 2 * r, (u) => [x, y + h - r - u]],
      [(Math.PI * r) / 2, (u) => arc(x + r, y + r, 180 + (u / r) * (180 / Math.PI))],
    ];
    for (let k = 0; k < segs.length; k++) {
      const [l, fn] = segs[k]!;
      if (s <= l || k === segs.length - 1) return fn(Math.min(s, l));
      s -= l;
    }
    return [x, y];
  };
  const arc = (cx: number, cy: number, deg: number): P => [cx + r * Math.cos((deg * Math.PI) / 180), cy + r * Math.sin((deg * Math.PI) / 180)];
  const amp = Math.max(ROUGH.minWobble, (wobble * Math.min(w, h)) / 100 + 0.8);
  const start = rng.next() * per;
  for (let i = 0; i <= n + 1; i++) {
    const s = (start + (i / n) * per * 1.03) % per;
    const [px, py] = at(s);
    pts.push([px + (rng.next() - 0.5) * amp, py + (rng.next() - 0.5) * amp]);
  }
  return smooth(pts);
}

/** A square-cornered box drawn as four pen strokes, each running a little past the corner. */
export function roughBox(x: number, y: number, w: number, h: number, rng: Rng, over = 4, amp = 1.2) {
  const j = () => (rng.next() - 0.5) * amp;
  const c: P[] = [[x, y], [x + w, y], [x + w, y + h], [x, y + h]];
  let d = '';
  for (let k = 0; k < 4; k++) {
    const [ax, ay] = c[k]!, [bx, by] = c[(k + 1) % 4]!;
    const len = Math.hypot(bx - ax, by - ay), ux = (bx - ax) / len, uy = (by - ay) / len;
    const o1 = over * (0.4 + rng.next()), o2 = over * (0.4 + rng.next());
    const sx = ax - ux * o1 + j(), sy = ay - uy * o1 + j();
    const ex = bx + ux * o2 + j(), ey = by + uy * o2 + j();
    // one bow in the middle of the stroke, off the line by a hair
    const mx = (sx + ex) / 2 - uy * j() * 1.5, my = (sy + ey) / 2 + ux * j() * 1.5;
    d += `M${sx.toFixed(1)} ${sy.toFixed(1)}Q${mx.toFixed(1)} ${my.toFixed(1)} ${ex.toFixed(1)} ${ey.toFixed(1)}`;
  }
  return d;
}

/** A scribbled loop: `loops` laps round an ellipse, each a little off, like circling a word. */
export function roughLoop(cx: number, cy: number, rx: number, ry: number, rng: Rng, loops = 2.2, tilt = -4) {
  const pts: P[] = [];
  const n = Math.round(28 * loops);
  const t0 = rng.next() * 6.28;
  const k = (tilt * Math.PI) / 180;
  for (let i = 0; i <= n; i++) {
    const t = t0 + (i / n) * loops * 6.283;
    const lap = i / n;
    const sx = rx * (1 + (rng.next() - 0.5) * 0.05 + Math.sin(lap * 9) * 0.04);
    const sy = ry * (1 + (rng.next() - 0.5) * 0.08 - lap * 0.12);
    const ex = Math.cos(t) * sx, ey = Math.sin(t) * sy;
    pts.push([cx + ex * Math.cos(k) - ey * Math.sin(k), cy + ex * Math.sin(k) + ey * Math.cos(k) + lap * 3]);
  }
  return smooth(pts);
}

const path = (d: string, w: number, extra = '') => `<path d="${d}"${extra.includes('fill=') ? '' : ' fill="none"'} stroke="currentColor" stroke-width="${w}" stroke-linecap="round" stroke-linejoin="round"${extra}/>`;

/** The board's grid, in board units (100 per cell). */
/** Half the gutter between two board columns, in board units (a cell is 100). Words only read
 * down a column, so the columns are drawn as separate lanes with nothing ruled across. */
export const LANE_GAP = 8;

export function gridSvg(cols: number, rows: number, seed: number) {
  const rng = rngOf(`grid:${seed}`);
  const H = rows * 100, g = LANE_GAP;
  let s = '';
  for (let c = 0; c < cols; c++) {
    const x0 = c * 100 + g, x1 = (c + 1) * 100 - g;
    s += `<rect class="lane" x="${x0}" y="0" width="${x1 - x0}" height="${H}"/>`;
    s += path(roughPoly([[x0, 0], [x0, H], [x1, H], [x1, 0]], rng, true, 0.5), 2.4, ' vector-effect="non-scaling-stroke"');
  }
  return s;
}

/** A wobbly open or closed polyline through points (one marker stroke per segment). */
export function roughPoly(pts: P[], rng: Rng, closed = false, wobble = 0.5) {
  const all = closed ? [...pts, pts[0]!] : pts;
  let d = '';
  for (let i = 0; i < all.length - 1; i++) d += roughLine(all[i]!, all[i + 1]!, rng, wobble);
  return d;
}

// Icons: few strokes, each one a recognisable part of the object (a box's front, its open flaps,
// a letter tile; a pair of scissors' rings and blades). A steady hand (low wobble) so they read
// as drawings of things, not scribbles. ICON sets the hand.
export const ICON = { wobble: 0.35, stroke: 2.2 };

/** The cuttings box: an open carton, flaps up, a letter tile sticking out. 78 x 48 frame; the
 * count (.boxn) sits to its right. */
export function boxSvg(seed = 1) {
  const rng = rngOf(`box:${seed}`);
  const w = ICON.wobble, k = ICON.stroke;
  return `<svg class="boxart" viewBox="0 0 78 48" aria-hidden="true">
    ${path(roughPoly([[11, 14], [13, 1.5], [26, 3], [24, 15.5]], rng, true, w), k * 0.85, ' fill="var(--paper, #fff)"')}
    ${path(roughPoly([[15, 13], [18.6, 4.2], [21.6, 14]], rng, false, w * 0.6) + roughLine([16.4, 10], [20.6, 10.6], rng, w * 0.6), k * 0.8)}
    ${path(roughPoly([[4, 20], [10, 15], [34, 15], [28, 20]], rng, true, w), k)}
    ${path(roughPoly([[4, 20], [28, 20], [28, 44], [4, 44]], rng, true, w), k, ' fill="var(--paper, #fff)"')}
    ${path(roughPoly([[28, 20], [34, 15], [34, 39], [28, 44]], rng, true, w), k, ' fill="var(--paper, #fff)"')}
    ${path(roughPoly([[4, 20], [-1, 12]], rng, false, w) + roughPoly([[34, 15], [40, 8]], rng, false, w), k)}
    ${path(roughLine([10, 31], [22, 31], rng, w), k * 0.6, ' opacity="0.55"')}
  </svg>`;
}

/** The scissors' strokes in a 34 x 30 frame: two finger rings, two pointed blades crossing at a
 * pivot. `open` false draws them shut (a spent cut). */
export function scissorsPaths(seed: number, open = true) {
  const rng = rngOf(`scissors:${seed}`);
  const w = ICON.wobble, k = ICON.stroke;
  const ring = (cx: number, cy: number) => path(roughLoop(cx, cy, 5.2, 4.6, rng, 1.04, 0), k);
  // a blade: from the ring up past the pivot to a point, as a thin closed sliver
  const blade = (base: P, tip: P) => {
    const dx = tip[0] - base[0], dy = tip[1] - base[1], len = Math.hypot(dx, dy);
    const nx = (-dy / len) * 1.9, ny = (dx / len) * 1.9;
    return path(roughPoly([[base[0] - nx, base[1] - ny], tip, [base[0] + nx, base[1] + ny]], rng, false, w), k * 0.9);
  };
  const tips: [P, P] = open ? [[29, 2], [5, 2]] : [[20, 1.5], [14, 1.5]];
  return `${ring(9, 23.5)}${ring(25, 23.5)}
    ${blade([12, 19.5], tips[0])}${blade([22, 19.5], tips[1])}
    <circle cx="17" cy="${open ? 12.2 : 11}" r="1.4" fill="currentColor"/>`;
}

/** A small pair of scissors, drawn. 34 x 30 frame. */
export function scissorsSvg(seed: number, cls = '') {
  return `<svg class="scis ${cls}" viewBox="0 0 34 30" aria-hidden="true"><g class="squig">${scissorsPaths(seed, !cls.includes('spent'))}</g></svg>`;
}

/** Tally marks for the turns: one stroke per turn, spent ones in ink. */
export function tallySvg(spent: number, total: number, fresh: number, seed = 1) {
  const rng = rngOf(`tally:${seed}`);
  const gap = 9;
  let s = '';
  for (let i = 0; i < total; i++) {
    const x = 3 + i * gap + (rng.next() - 0.5) * 1.5;
    const d = roughLine([x, 2 + rng.next() * 2], [x + (rng.next() - 0.4) * 2, 20 - rng.next() * 2], rng, 3);
    s += `<path class="${i < spent ? 'used' : 'todo'}${i === fresh ? ' fresh' : ''}" d="${d}" fill="none" stroke-width="2" stroke-linecap="round"/>`;
  }
  return `<svg class="tally" viewBox="0 0 ${total * gap + 4} 22" width="${total * gap + 4}" height="22" aria-hidden="true">${s}</svg>`;
}
