// The boss's face and motion, in one place, so the art can be reskinned without touching code.
//
// FACE FEATURES are drawn in "face units": the face is 100 wide, centred on 0,0. Each feature is
// an image file (`src`, the Figma face vectors in public/art/kit/face) or inline SVG (`svg`).
//
// EXPRESSIONS combine features. REACTIONS say which expression a game event triggers and for how
// long. MOTION tunes the idle puppet animation (CSS reads these as custom properties).

export type Expression = 'neutral' | 'look' | 'pain' | 'shock' | 'grin' | 'worried' | 'laugh' | 'dead' | 'beaten';

export interface Feature {
  /** Inline SVG, centred on 0,0, in face units. */
  svg?: string;
  /** Or an image file (relative to the page) with its size in face units, centred unless `x`, `y`
   * (its top left corner) are given. */
  src?: string;
  w?: number;
  h?: number;
  x?: number;
  y?: number;
}

/**
 * The face art (Figma "Expressões", vectors in public/art/kit/face/). Each eye and mouth was drawn
 * in a shared frame; `box` is where the art sits in that frame (x, y, w, h in Figma px), so the
 * features keep their place relative to each other. `scale` turns Figma px into face units (the
 * face is 100 wide). The left eye is drawn; the right one is it mirrored.
 */
export const FACE_ART = {
  eye: { frame: [337.229, 576.686], scale: 0.1 },
  mouth: { frame: [814, 370], scale: 0.09 },
};
type Box = [x: number, y: number, w: number, h: number];
function art(kind: keyof typeof FACE_ART, n: number, [bx, by, bw, bh]: Box): Feature {
  const { frame: [fw, fh], scale: k } = FACE_ART[kind];
  return { src: `art/kit/face/${kind}-${n}.svg`, x: (bx - fw! / 2) * k, y: (by - fh! / 2) * k, w: bw * k, h: bh * k };
}

const INK = '#17140e';

export const FEATURES: Record<string, Feature> = {
  'eye-1': art('eye', 1, [76, 22.3, 185.161, 424.594]),
  'eye-2': art('eye', 2, [26.5, 70.2, 284.219, 436.117]),
  'eye-3': art('eye', 3, [13, 203, 310.473, 245.829]),
  'eye-4': art('eye', 4, [43.6, 125.1, 250.29, 322.233]),
  'eye-5': art('eye', 5, [0, 0, 337.229, 576.686]),
  'mouth-1': art('mouth', 1, [135, 76, 544.526, 218.398]),
  'mouth-2': art('mouth', 2, [165, 46, 414.797, 296.481]),
  'mouth-3': art('mouth', 3, [319.7, 159, 198.832, 112.831]),
  'mouth-4': art('mouth', 4, [266, 167, 282.738, 96.3327]),
  'mouth-5': art('mouth', 5, [0, 0, 814, 370]),
  // the knocked-out face keeps its drawn X eyes; the beaten one shuts them
  'eye-shut': { svg: `<path d="M-10-3Q0 7 10-3" stroke="${INK}" stroke-width="4" stroke-linecap="round" fill="none"/>` },
  'eye-x': { svg: `<path d="M-8-8 8 8M8-8-8 8" stroke="${INK}" stroke-width="4" stroke-linecap="round"/>` },
};

export interface FaceDef {
  /** Feature names (keys of FEATURES). The right eye is the left one mirrored. */
  eye: string;
  mouth: string;
}

export const EXPRESSIONS: Record<Expression, FaceDef> = {
  neutral: { eye: 'eye-1', mouth: 'mouth-3' },
  look: { eye: 'eye-3', mouth: 'mouth-3' }, // eyeing the board while you pick
  pain: { eye: 'eye-5', mouth: 'mouth-5' },
  shock: { eye: 'eye-2', mouth: 'mouth-4' },
  grin: { eye: 'eye-4', mouth: 'mouth-2' }, // about to tape you
  worried: { eye: 'eye-1', mouth: 'mouth-4' }, // low on HP
  laugh: { eye: 'eye-5', mouth: 'mouth-1' },
  dead: { eye: 'eye-x', mouth: 'mouth-3' },
  beaten: { eye: 'eye-shut', mouth: 'mouth-4' }, // the end screen: eyes shut, sad
};

export const FACE = {
  /** The face's size on a head, times the head's face width (HEAD_FACE in boss-kit.ts). */
  scale: 1.7,
  /** A sticker edge round every eye and mouth so the face reads on any head: a white band
   * (`white`), and optionally a thin line of `color` outside it (`ink`, 0 = none), in face units
   * (the face is 100 wide). */
  outline: { white: 3.2, ink: 0, color: '#17140e' },
  /** Eye centres (x apart from the middle, y) and mouth centre y, in face units. */
  eyeX: 22,
  eyeY: -6,
  mouthY: 24,
  /** With its head torn off, the face stays about where it was and drops a little, down to the
   * top of the body: `drop` is how far, as a share of the face's width, and `s` its new size
   * (times its size on the head). */
  headless: { drop: 0.35, s: 0.9 },
  /** Below this share of HP the resting face is 'worried'. */
  worriedBelow: 0.3,
};

/**
 * The resting face follows the fight: 'dead' when you win, 'laugh' when you lose, 'grin' while it
 * tapes, 'worried' on low HP, 'look' while you have a piece picked, else 'neutral'. Game moments
 * pull a face on top of that for a while:
 */
export type Reaction = 'brace' | 'hit' | 'bigHit' | 'rip' | 'tear' | 'scheme' | 'tape' | 'unglued' | 'round';
export const REACTIONS: Record<Reaction, { expr: Expression; ms: number }> = {
  brace: { expr: 'worried', ms: 1100 }, // a word lines up in the middle, about to hit it
  hit: { expr: 'pain', ms: 700 },
  bigHit: { expr: 'pain', ms: 1100 }, // damage >= BIG_HIT_AT
  rip: { expr: 'shock', ms: 900 }, // one of its parts torn off
  tear: { expr: 'shock', ms: 500 }, // a strip of its tape torn off
  scheme: { expr: 'grin', ms: 900 }, // it picks where next round's tape goes
  tape: { expr: 'grin', ms: 700 }, // it slaps a strip of tape onto the board
  unglued: { expr: 'worried', ms: 1000 }, // its tape lost its glue and falls off
  round: { expr: 'grin', ms: 1000 }, // the turn ends: new letters pour in, it hops
};
/** Damage from which a hit is a big one (a 4-letter theme word does 8). */
export const BIG_HIT_AT = 8;

/** Idle and reaction motion. Steps make it move like stop-motion paper puppetry. */
export const MOTION = {
  // Each part has its own idle move; `steps` is how many stop-motion frames per stretch of it.
  head: { deg: 6, lift: 4, squash: 0.05, ms: 2700, steps: 3 }, // nods side to side, lifting and squashing on its neck
  body: { scale: 0.04, lean: 2.5, ms: 2300, steps: 3 }, // breathes in squash and stretch, leaning a little
  swing: { deg: 11, ms: 1900, steps: 4 }, // the low arm swings like a pendulum
  wave: { deg: 16, ms: 3200, steps: 2 }, // the raised arm rests, then waves three times
  feet: { deg: 5, hop: 4, ms: 1700, steps: 2 }, // the feet tap: a hop on one side, then the other
  squash: { scale: 0.12, ms: 480 }, // on a hit the body squashes down and springs back
  flail: { deg: 24, ms: 520 }, // arms thrown up on a hit
  jolt: { deg: 11, ms: 460 }, // the head snaps back on a hit
  ko: 450, // won: the X-eyed face holds this long before it crumples
  // random gap between blinks, blink length, the eyes drawn while blinking, and the faces that blink
  blink: { min: 2200, max: 5400, ms: 140, eye: 'eye-5', during: ['neutral', 'look', 'worried', 'grin'] as Expression[] },
};

/**
 * Personality: how this boss moves when idle. Each day's boss draws one (by `weight`) and it
 * scales MOTION: `speed` (x faster; below 1 is slower), `amp` (x bigger moves) and `steps`
 * (stop-motion frames per stretch: fewer is jerkier, more is smoother), for the whole body and,
 * on top of that, per move (`parts`). `shiver` makes the whole puppet tremble (px, ms per shake);
 * `blink` scales how often it blinks. Prototype settings → Mood (or `?mood=nervous`) holds one.
 */
export type Move = 'head' | 'body' | 'swing' | 'wave' | 'feet';
export interface MoodDef {
  weight: number;
  speed: number;
  amp: number;
  steps?: number;
  shiver?: { px: number; ms: number };
  blink?: number;
  parts?: Partial<Record<Move, { speed?: number; amp?: number; steps?: number }>>;
}
export const MOODS = {
  // fidgety: quick small jerky moves, a tremble, feet that won't stop tapping, blinks a lot
  nervous: { weight: 2, speed: 1.9, amp: 0.65, steps: 2, shiver: { px: 0.9, ms: 70 }, blink: 2.2, parts: { feet: { speed: 1.5, amp: 1.4 }, head: { amp: 0.5, speed: 1.3 } } },
  // calm: slow, smooth, unbothered
  calm: { weight: 2, speed: 0.6, amp: 0.85, steps: 6, blink: 0.8, parts: { wave: { speed: 0.7, amp: 0.7 }, feet: { amp: 0.5 } } },
  // hyper: fast and huge, waving like mad, bouncing on its feet
  hyper: { weight: 1, speed: 1.6, amp: 1.7, steps: 3, blink: 1.4, parts: { wave: { speed: 1.5, amp: 1.4 }, feet: { amp: 1.6 } } },
  // sleepy: very slow, the head lolling heavily, barely lifts its arm
  sleepy: { weight: 1, speed: 0.45, amp: 0.7, steps: 4, blink: 0.6, parts: { head: { amp: 2.2, speed: 0.8 }, wave: { amp: 0.35 }, feet: { amp: 0.3 } } },
  // cocky: a slow swagger, big lean and head tilt, a quick showy wave
  cocky: { weight: 1, speed: 0.85, amp: 1.2, parts: { body: { amp: 2.2 }, head: { amp: 1.5 }, wave: { speed: 1.4, amp: 1.2 }, feet: { speed: 0.6 } } },
  // grumpy: stiff and jerky, arms held in, stomping
  grumpy: { weight: 1, speed: 0.8, amp: 0.5, steps: 2, blink: 0.7, parts: { swing: { amp: 0.3 }, wave: { amp: 0.25, speed: 0.6 }, feet: { speed: 1.4, amp: 1.2, steps: 2 }, head: { amp: 0.7 } } },
} satisfies Record<string, MoodDef>;
export type Mood = keyof typeof MOODS;
