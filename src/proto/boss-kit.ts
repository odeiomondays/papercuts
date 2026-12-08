// The boss art kit: which assets make a creature and how they are put together. All numbers here
// are data, so the art can be swapped or retuned without touching the puppet code.
//
// The assets themselves sit in public/art/kit/<category>/ (exported from the Figma "Assets"
// section) and are catalogued by `npm run kit` into public/art/kit/kit.json. A creature is:
//   head  one Head image, wearing the face
//   body  one Body image laid on one Cutout (a vector shape filled with a generated pattern)
//   arm1, arm2  two Arm images, each its own asset (the second mirrored and raised)
//   feet  one Feet image (a single piece, no left and right)
// plus a few Scribbles, laid on any part to make each boss a little more its own.
//
// Points are normalised to the trimmed image (0..1 of its width and height).

type P = [number, number];

/** The palette (Figma "Colors"): seven hues in dark, medium and light. */
export const PALETTE = {
  blue: { dark: '#101348', medium: '#2241BC', light: '#ECEFFA' },
  yellow: { dark: '#BE851D', medium: '#FFCE19', light: '#FFF1DB' },
  red: { dark: '#A31C19', medium: '#E52B12', light: '#FEE4DA' },
  pink: { dark: '#B7328A', medium: '#F27BCD', light: '#FEEAEB' },
  teal: { dark: '#1D2424', medium: '#1F464D', light: '#EDF6F8' },
  orange: { dark: '#CC3203', medium: '#FC580F', light: '#FFE7DA' },
  brown: { dark: '#070202', medium: '#25120F', light: '#F2E1DA' },
} as const;
export type Hue = keyof typeof PALETTE;
export type Tone = 'dark' | 'medium' | 'light';

/** Size of each part's box in puppet units; an image is fitted inside, keeping its shape. */
export const BOX = {
  head: [150, 134] as P,
  body: [134, 130] as P,
  arm: [104, 116] as P,
  feet: [140, 98] as P,
};

/** Exaggeration: each part's box is scaled by a factor picked per boss (from the part's look)
 * in this range, so every boss gets its own caricature proportions: a huge head on a small body,
 * giant hands, clown feet. */
export const EXAGGERATE: Record<keyof typeof BOX, [number, number]> = {
  head: [1, 1.45],
  body: [0.85, 1.15],
  arm: [0.95, 1.5],
  feet: [0.95, 1.45],
};

/** The body's joints. `cutout` is the shape behind the body image: its size relative to the
 * image, how far it turns (degrees), and its offset (share of the body size). The body never
 * sits in the cutout's middle: the cutout always slides `side` to the left or right, plus a
 * little `drift` up or down. */
export const BODY = {
  neck: [0.5, 0.08] as P,
  shoulderL: [0.12, 0.32] as P,
  shoulderR: [0.88, 0.32] as P,
  hips: [0.5, 0.92] as P,
  cutout: { scale: 1.8, turn: 18, side: [0.16, 0.3] as P, drift: 0.1 },
};

/** Stacking: arms and feet always sit over the body's patterned cutout, and over the body's
 * picture this often (otherwise they tuck behind it). Drawn per limb, per boss. */
export const LIMBS = { overArt: 0.5 };

/** Heads hang from `pivot` (on the neck); the face sits at `face` (centre x, y and width, all
 * shares of the image). Per-image overrides are below. */
export const HEAD = { pivot: [0.5, 0.94] as P, face: [0.5, 0.5, 0.58] as [number, number, number] };
export const HEAD_FACE: Record<string, [number, number, number]> = {
  'head/1.webp': [0.48, 0.6, 0.46], // teapot
  'head/2.webp': [0.5, 0.33, 0.62], // bulb
  'head/3.webp': [0.5, 0.33, 0.5], // flat bulb
  'head/4.webp': [0.5, 0.5, 0.56], // coin
  'head/5.webp': [0.5, 0.58, 0.55], // capsule
  'head/6.webp': [0.5, 0.33, 0.5], // pizza slice
  'head/7.webp': [0.42, 0.58, 0.46], // ringed planet
  'head/8.webp': [0.5, 0.62, 0.5], // house
  'head/9.webp': [0.46, 0.45, 0.5], // shell
  'head/10.webp': [0.5, 0.56, 0.6], // strawberry
  'head/11.webp': [0.5, 0.26, 0.66], // ice cream
  'head/12.webp': [0.5, 0.58, 0.58], // bucket
  'head/13.webp': [0.38, 0.6, 0.56], // pan
  'head/14.webp': [0.5, 0.62, 0.56], // cactus
  'head/15.webp': [0.44, 0.4, 0.46], // dish
  'head/16.webp': [0.62, 0.5, 0.36], // fish head
};

/** Arms are drawn diagonally (shoulder top right, hand bottom left); `pivot` is the shoulder and
 * `end` the hand. `aim` is where each arm points, in degrees
 * (0 = right, 90 = down): arm1 hangs down to the left, arm2 is raised to the right. */
export const ARM = { pivot: [0.86, 0.08] as P, end: [0.14, 0.9] as P, aim: { arm1: 128, arm2: -38 } };
export const ARM_JOINTS: Record<string, { pivot: P; end: P }> = {
  'arm/1.webp': { pivot: [0.82, 0.06], end: [0.34, 0.95] }, // snake
  'arm/2.webp': { pivot: [0.93, 0.1], end: [0.28, 0.8] }, // glove
  'arm/3.webp': { pivot: [0.93, 0.1], end: [0.25, 0.78] }, // glove, fist
  'arm/4.webp': { pivot: [0.76, 0.04], end: [0.1, 0.94] }, // branch
  'arm/5.webp': { pivot: [0.94, 0.06], end: [0.06, 0.92] }, // fish
  'arm/8.webp': { pivot: [0.42, 0.95], end: [0.6, 0.1] }, // mushroom
};

/** Feet hang from `pivot` (top middle) at the body's hips and sit behind it. */
export const FEET = { pivot: [0.5, 0.08] as P };

/** Scribbles: how many per boss, which parts they may land on, their size (share of the part's
 * box), and the chance one goes behind the part instead of on top. */
export const SCRIBBLES = {
  count: [2, 4] as [number, number],
  on: ['head', 'body', 'arm1', 'arm2', 'feet'] as const,
  size: [0.6, 1] as [number, number],
  behind: 0.45,
};

/**
 * Generated patterns for the cutouts (src/proto/patterns.ts, a port of the Pattern Maker
 * plugin). Each boss's body cutout gets one: a kind (by weight) and the plugin's sliders, drawn
 * like its Randomize button. Ranges are the plugin's, with `cell` and `weight` (px) scaled to the
 * 300 px cutout frames. Colours come from the day's scheme (scheme.ts): a ground mostly in the
 * boss's lead hue, marks that contrast it and an accent apart from both.
 */
export type PatternKind = 'grid' | 'stripes' | 'zigzag' | 'waves' | 'scribble' | 'dashes' | 'strokes' | 'blobs';
export const PATTERN = {
  kinds: { grid: 1, stripes: 1, zigzag: 1, waves: 1, scribble: 1, dashes: 1, strokes: 1, blobs: 1 } as Record<PatternKind, number>,
  cell: [16, 64] as [number, number],
  weight: [1, 10] as [number, number],
  /** Chance the pattern is not turned; otherwise its angle is drawn from `angle`. */
  straight: 0.3,
  angle: [-90, 90] as [number, number],
  amplitude: [0.2, 1.4] as [number, number],
  frequency: [0.5, 2.5] as [number, number],
  density: [0.4, 1] as [number, number],
  length: [0.15, 0.7] as [number, number],
  wobble: [0, 0.7] as [number, number],
  roughness: [0, 0.6] as [number, number],
  irregularity: [0, 1] as [number, number],
  /** Share of the marks drawn in the accent colour (the plugin's "Accent amount"). */
  accent: [0, 0.3] as [number, number],
};
