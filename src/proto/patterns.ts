// Generated patterns for the cutouts: a port of the Pattern Maker Figma plugin (the user's
// generative plugin, "Pattern Maker"), drawing the same eight kinds with the same controls:
// grid, stripes, zigzag, waves, scribble loops, dashes, crossing strokes and blobs. Each pattern
// is drawn as plain paths across a W x H frame (the cutout's own frame) and clipped to the
// cutout by the caller. The settings are drawn the way the plugin's Randomize button draws them;
// their ranges and the colour rules are data in boss-kit.ts (PATTERN).
import type { Rng } from '../core/rng';
import { PATTERN, type PatternKind } from './boss-kit';
import { patternColors, scheme } from './scheme';

type P = [number, number];

interface Settings {
  pattern: PatternKind;
  cell: number;
  weight: number;
  angle: number;
  wobble: number;
  roughness: number;
  irregularity: number;
  amplitude: number;
  frequency: number;
  density: number;
  length: number;
  seed: number;
  accentAmount: number;
}

export interface Pattern {
  /** The pattern's paths, in the W x H frame, to be clipped to the cutout. */
  svg: string;
  bg: string;
  ink: string;
  accent: string;
  kind: PatternKind;
  /** The sliders it was drawn with, to print the same pattern elsewhere (the HP bar). */
  settings: PatternSettings;
}

function clamp(v: number, lo: number, hi: number): number {
  if (!Number.isFinite(v)) return lo;
  return Math.max(lo, Math.min(hi, v));
}

// The plugin's own seeded random and value noise, so a seed draws the same pattern in both.
function makeRng(seed: number): () => number {
  let a = Math.imul(Math.floor(seed) + 1, 2654435761) >>> 0 || 1;
  return function () {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function makeNoise(seed: number): (x: number, y: number) => number {
  const hash = function (ix: number, iy: number): number {
    let h = (Math.imul(ix, 374761393) + Math.imul(iy, 668265263) + Math.imul(seed | 0, 1274126177)) | 0;
    h = Math.imul(h ^ (h >>> 13), 1274126177);
    h ^= h >>> 16;
    return (h >>> 0) / 4294967296;
  };
  return function (x: number, y: number): number {
    const ix = Math.floor(x);
    const iy = Math.floor(y);
    const fx = x - ix;
    const fy = y - iy;
    const sx = fx * fx * (3 - 2 * fx);
    const sy = fy * fy * (3 - 2 * fy);
    const a = hash(ix, iy);
    const b = hash(ix + 1, iy);
    const c = hash(ix, iy + 1);
    const d = hash(ix + 1, iy + 1);
    return a + (b - a) * sx + (c - a) * sy + (a - b - c + d) * sx * sy;
  };
}

function f(n: number): string {
  return String(Math.round(n * 10) / 10);
}

function polyPath(pts: P[]): string {
  if (pts.length < 2) return '';
  let d = 'M' + f(pts[0]![0]) + ' ' + f(pts[0]![1]);
  for (let i = 1; i < pts.length; i++) d += 'L' + f(pts[i]![0]) + ' ' + f(pts[i]![1]);
  return d;
}

function smoothPath(pts: P[]): string {
  if (pts.length < 2) return '';
  let d = 'M' + f(pts[0]![0]) + ' ' + f(pts[0]![1]);
  for (let i = 0; i < pts.length - 1; i++) {
    const p0 = pts[Math.max(0, i - 1)]!;
    const p1 = pts[i]!;
    const p2 = pts[i + 1]!;
    const p3 = pts[Math.min(pts.length - 1, i + 2)]!;
    d +=
      'C' + f(p1[0] + (p2[0] - p0[0]) / 6) + ' ' + f(p1[1] + (p2[1] - p0[1]) / 6) +
      ' ' + f(p2[0] - (p3[0] - p1[0]) / 6) + ' ' + f(p2[1] - (p3[1] - p1[1]) / 6) +
      ' ' + f(p2[0]) + ' ' + f(p2[1]);
  }
  return d;
}

function closedSmoothPath(pts: P[]): string {
  const n = pts.length;
  if (n < 3) return '';
  let d = 'M' + f(pts[0]![0]) + ' ' + f(pts[0]![1]);
  for (let i = 0; i < n; i++) {
    const p0 = pts[(i - 1 + n) % n]!;
    const p1 = pts[i]!;
    const p2 = pts[(i + 1) % n]!;
    const p3 = pts[(i + 2) % n]!;
    d +=
      'C' + f(p1[0] + (p2[0] - p0[0]) / 6) + ' ' + f(p1[1] + (p2[1] - p0[1]) / 6) +
      ' ' + f(p2[0] - (p3[0] - p1[0]) / 6) + ' ' + f(p2[1] - (p3[1] - p1[1]) / 6) +
      ' ' + f(p2[0]) + ' ' + f(p2[1]);
  }
  return d + 'Z';
}

interface Elem {
  d: string;
  accent: boolean;
}

/** The plugin's buildPattern, unchanged but for types and a finer minimum step (the cutout
 * frames here are 300 px, smaller than the plugin's usual canvases). */
function buildPattern(s: Settings, W: number, H: number): { elems: Elem[]; filled: boolean } {
  const cell = clamp(s.cell, 10, 600);
  const rng = makeRng(s.seed);
  const nz = makeNoise(s.seed + 11);
  const nz2 = makeNoise(s.seed + 97);
  const nz3 = makeNoise(s.seed + 5);
  const wobAmp = s.wobble * cell * 0.5;
  const wobFreq = 1 / (cell * 1.6);
  const rough = s.roughness * s.weight * 0.18;
  const irr = clamp(s.irregularity, 0, 1);
  const amp = s.amplitude;
  const freq = Math.max(0.1, s.frequency);
  const accentAmt = clamp(s.accentAmount, 0, 1);
  const elems: Elem[] = [];
  let filled = false;

  const Tw = function (x: number, y: number): P {
    let dx = (nz(x * wobFreq, y * wobFreq) - 0.5) * 2 * wobAmp;
    let dy = (nz2(x * wobFreq, y * wobFreq) - 0.5) * 2 * wobAmp;
    if (rough > 0) {
      dx += (rng() - 0.5) * 2 * rough;
      dy += (rng() - 0.5) * 2 * rough;
    }
    return [x + dx, y + dy];
  };
  const cx = W / 2;
  const cy = H / 2;
  const ang = (s.angle * Math.PI) / 180;
  const ca = Math.cos(ang);
  const sa = Math.sin(ang);
  const Tr = function (u: number, v: number): P {
    return Tw(cx + u * ca - v * sa, cy + u * sa + v * ca);
  };
  const R = Math.hypot(W, H) / 2 + cell;
  const n0 = Math.floor(-R / cell);
  const n1 = Math.ceil(R / cell);
  const lines = n1 - n0 + 1;
  let step = Math.max(3, cell / 5);
  step = Math.max(step, (lines * 2 * R) / 50000);
  const push = function (d: string): void {
    if (d && elems.length < 12000) elems.push({ d: d, accent: rng() < accentAmt });
  };
  const pattern = s.pattern;

  if (pattern === 'grid') {
    for (let i = n0; i <= n1; i++) {
      const u = i * cell + (rng() - 0.5) * cell * 0.5 * irr;
      const pts: P[] = [];
      for (let v = -R; v <= R + step; v += step) pts.push(Tr(u, Math.min(v, R)));
      push(smoothPath(pts));
    }
    for (let i = n0; i <= n1; i++) {
      const v = i * cell + (rng() - 0.5) * cell * 0.5 * irr;
      const pts: P[] = [];
      for (let u = -R; u <= R + step; u += step) pts.push(Tr(Math.min(u, R), v));
      push(smoothPath(pts));
    }
  } else if (pattern === 'stripes') {
    for (let i = n0; i <= n1; i++) {
      const v = i * cell + (rng() - 0.5) * cell * 0.5 * irr;
      const pts: P[] = [];
      for (let u = -R; u <= R + step; u += step) pts.push(Tr(Math.min(u, R), v));
      push(smoothPath(pts));
    }
  } else if (pattern === 'zigzag') {
    const half = (cell * 2) / freq / 2;
    const a = amp * cell * 0.5;
    const k0 = Math.floor(-R / half);
    const k1 = Math.ceil(R / half);
    const pieces = Math.max(1, Math.round(half / step));
    for (let i = n0; i <= n1; i++) {
      const v0 = i * cell + (rng() - 0.5) * cell * 0.5 * irr;
      const pts: P[] = [];
      for (let k = k0; k <= k1; k++) {
        const va = v0 + (Math.abs(k) % 2 === 0 ? -a : a);
        const vb = v0 + (Math.abs(k + 1) % 2 === 0 ? -a : a);
        for (let j = 0; j < pieces; j++) {
          const t = j / pieces;
          pts.push(Tr((k + t) * half, va + (vb - va) * t));
        }
      }
      push(polyPath(pts));
    }
  } else if (pattern === 'waves') {
    const period = (cell * 2) / freq;
    const a = amp * cell * 0.5;
    for (let i = n0; i <= n1; i++) {
      const v0 = i * cell + (rng() - 0.5) * cell * 0.5 * irr;
      const pts: P[] = [];
      for (let u = -R; u <= R + step; u += step) {
        const uu = Math.min(u, R);
        pts.push(Tr(uu, v0 + Math.sin((uu / period) * Math.PI * 2) * a));
      }
      push(smoothPath(pts));
    }
  } else if (pattern === 'scribble') {
    // Rows of overlapping cursive loops (a noise-modulated trochoid).
    const rBase = cell * (0.25 + amp * 0.5);
    const stretch = 1 + s.length * 3.2;
    const driftAmp = cell * 0.35;
    let spacing = cell * (0.4 + (1 - clamp(s.density, 0, 1)) * 1.6);
    let samp = 14;
    const loopsEst = (2 * R) / (rBase * stretch);
    const rowsEst = (2 * R) / spacing;
    if (rowsEst * loopsEst * samp > 60000) samp = 8;
    if (rowsEst * loopsEst * samp > 60000) spacing = spacing * ((rowsEst * loopsEst * samp) / 60000);
    const r0 = Math.floor(-R / spacing);
    const r1 = Math.ceil(R / spacing);
    const dth = (Math.PI * 2) / samp;
    for (let i = r0; i <= r1; i++) {
      const y0 = i * spacing + (rng() - 0.5) * spacing * 0.3 * irr;
      const off = rng() * 500;
      const pts: P[] = [];
      let xc = -R - rBase * 2;
      let th = rng() * Math.PI * 2;
      let guard = 0;
      while (xc < R + rBase * 2 && guard < 8000) {
        guard++;
        const phase = th / (Math.PI * 2);
        const rr = rBase * (1 + irr * 0.9 * (nz3(phase * 0.6 + off, 1.7) - 0.5) * 2);
        const adv = rr * stretch * (1 + irr * 0.5 * (nz3(phase * 0.5 + off + 50, 3.1) - 0.5) * 2);
        xc += (adv / (Math.PI * 2)) * dth;
        th += dth;
        const drift = (nz3(xc / ((cell * 2) / freq) + off, 9.9) - 0.5) * 2 * driftAmp;
        pts.push(Tr(xc - rr * Math.sin(th), y0 + drift + rr * Math.cos(th)));
      }
      push(smoothPath(pts));
    }
  } else if (pattern === 'strokes') {
    // Bowed strokes of varied length in a few dominant directions, some retraced.
    const lenBase = s.length * cell * 6;
    const perCell = Math.pow(clamp(s.density, 0, 1), 3) * 4;
    const dirCount = 2 + Math.floor(rng() * 3);
    const dirs: number[] = [];
    for (let k = 0; k < dirCount; k++) dirs.push(ang + (k / dirCount) * Math.PI + (rng() - 0.5) * 0.5);
    const gc = cell;
    const gx1 = Math.ceil(W / gc) + 2;
    const gy1 = Math.ceil(H / gc) + 2;
    for (let gy = -2; gy <= gy1; gy++) {
      for (let gx = -2; gx <= gx1; gx++) {
        const whole = Math.floor(perCell);
        const n = whole + (rng() < perCell - whole ? 1 : 0);
        for (let m = 0; m < n; m++) {
          const x = (gx + rng()) * gc;
          const y = (gy + rng()) * gc;
          const base = dirs[Math.floor(rng() * dirs.length)]!;
          const a = base + (rng() - 0.5) * Math.PI * 0.35 * (0.2 + irr);
          const len = lenBase * (0.4 + 1.2 * rng() * rng());
          const bend = (rng() - 0.5) * len * 0.3 * (0.3 + s.wobble);
          const dxu = Math.cos(a);
          const dyu = Math.sin(a);
          const passes = rng() < 0.3 ? 2 : 1;
          for (let pass = 0; pass < passes; pass++) {
            const pl = pass === 0 ? len : len * (0.7 + rng() * 0.2);
            const po = pass === 0 ? 0 : (rng() - 0.5) * s.weight * 1.2;
            const pts: P[] = [];
            for (let t = 0; t <= 5; t++) {
              const u = t / 5;
              const along = (u - 0.5) * pl;
              const bow = bend * (1 - (2 * u - 1) * (2 * u - 1)) + po;
              pts.push(Tw(x + dxu * along - dyu * bow, y + dyu * along + dxu * bow));
            }
            push(smoothPath(pts));
          }
        }
      }
    }
  } else if (pattern === 'dashes') {
    const lenPx = s.length * cell;
    const gx1 = Math.ceil(W / cell);
    const gy1 = Math.ceil(H / cell);
    for (let gy = -1; gy <= gy1; gy++) {
      for (let gx = -1; gx <= gx1; gx++) {
        if (rng() > s.density) continue;
        const x = (gx + 0.5 + (rng() - 0.5) * 0.6) * cell;
        const y = (gy + 0.5 + (rng() - 0.5) * 0.6) * cell;
        const a = ang + (rng() - 0.5) * Math.PI * irr;
        const dx = (Math.cos(a) * lenPx) / 2;
        const dy = (Math.sin(a) * lenPx) / 2;
        push(polyPath([Tw(x - dx, y - dy), Tw(x + dx, y + dy)]));
      }
    }
  } else {
    filled = true;
    const gx1 = Math.ceil(W / cell);
    const gy1 = Math.ceil(H / cell);
    for (let gy = -1; gy <= gy1; gy++) {
      for (let gx = -1; gx <= gx1; gx++) {
        if (rng() > s.density) continue;
        const x = (gx + 0.5 + (rng() - 0.5) * 0.6) * cell;
        const y = (gy + 0.5 + (rng() - 0.5) * 0.6) * cell;
        const r = cell * s.length * 0.5 * (0.7 + 0.6 * rng());
        const phase = rng() * Math.PI * 2;
        const pts: P[] = [];
        for (let i = 0; i < 10; i++) {
          const a = phase + (i / 10) * Math.PI * 2;
          const rad = r * (1 + (rng() - 0.5) * irr * 0.9);
          pts.push(Tw(x + Math.cos(a) * rad, y + Math.sin(a) * rad));
        }
        push(closedSmoothPath(pts));
      }
    }
  }
  return { elems: elems, filled: filled };
}

const between = (rng: Rng, [lo, hi]: readonly [number, number]) => lo + rng.next() * (hi - lo);

/** The plugin's controls, for a pattern drawn with fixed settings (the letter papers). */
export type PatternSettings = Omit<Settings, 'pattern'> & { pattern: PatternKind };

/** Draws a pattern with the given settings and colours: its paths across a W x H frame. */
export function drawPattern(s: PatternSettings, W: number, H: number, ink: string, accent = ink): string {
  const { elems, filled } = buildPattern(s, W, H);
  const draw = (d: string, color: string) =>
    !d ? '' : filled
      ? `<path d="${d}" fill="${color}"/>`
      : `<path d="${d}" fill="none" stroke="${color}" stroke-width="${f(clamp(s.weight, 0.5, 200))}" stroke-linecap="round" stroke-linejoin="round"/>`;
  return draw(elems.filter((e) => !e.accent).map((e) => e.d).join(''), ink) + draw(elems.filter((e) => e.accent).map((e) => e.d).join(''), accent);
}

/**
 * A seeded pattern across a W x H frame, its settings drawn like the plugin's Randomize: a
 * kind, the sliders within PATTERN's ranges, and three colours for background, ink and accent
 * from the day's scheme (scheme.ts patternColors), checked for contrast.
 */
export function makePattern(rng: Rng, W: number, H: number): Pattern {
  const P = PATTERN;
  const kinds = Object.entries(P.kinds) as [PatternKind, number][];
  let r = rng.next() * kinds.reduce((t, [, w]) => t + w, 0);
  let kind = kinds[0]![0];
  for (const [k, w] of kinds) if ((r -= w) < 0) { kind = k; break; }
  const s: PatternSettings = {
    pattern: kind,
    cell: between(rng, P.cell),
    weight: between(rng, P.weight),
    angle: rng.chance(P.straight) ? 0 : between(rng, P.angle),
    amplitude: between(rng, P.amplitude),
    frequency: between(rng, P.frequency),
    density: between(rng, P.density),
    length: between(rng, P.length),
    wobble: between(rng, P.wobble),
    roughness: between(rng, P.roughness),
    irregularity: between(rng, P.irregularity),
    accentAmount: between(rng, P.accent),
    seed: Math.floor(rng.next() * 99999),
  };
  const { bg, ink, accent } = patternColors(scheme(), rng);
  return { svg: drawPattern(s, W, H, ink, accent), bg, ink, accent, kind, settings: s };
}
