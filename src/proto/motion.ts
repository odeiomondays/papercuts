// Motion tokens and promise-based animation helpers.
//
// Every timing in the game lives here (TS) or in the matching --t-* custom properties (CSS), so
// the feel can be tuned in one place. Animations return promises, so a turn can be replayed as a
// script of awaited steps (see director.ts). Tapping during a replay speeds everything up:
// running Web Animations get a faster playback rate, waits shrink, and CSS transitions read
// --speed.

/** Durations in ms at normal speed. */
export const MS = {
  snip: 300, // the cut piece jolts and flutters off
  snipPass: 240, // scissors run across the piece before it comes free
  flutter: 720, // ...then it is tossed back into the cuttings box
  hop: 620, // a moved piece's hop over the board
  fall: 320, // pieces slide into the gap
  enter: 560, // a new piece is thrown out of the box into its place
  enterStagger: 45,
  mark: 260, // a found word lights up where it is, before it lifts
  markStagger: 55,
  grow: 380, // ...each piece flies into its place in the middle of the board
  growStagger: 55,
  join: 220, // ...the pieces close ranks and stick together into one strip
  hold: 420, // ...holds there long enough to read
  windup: 150, // ...pulls back
  fly: 280, // ...and is thrown into the creature
  impact: 300,
  rip: 1000, // a ripped part crumples and rolls off the edge
  tapeAim: 380, // the creature raises its arms before taping
  tapeSlap: 300,
  tapeFly: 520, // a strip flies from the creature's hands and slaps onto the board
  tapeStagger: 140,
  tapeRip: 650, // a torn strip splits in two and the halves fly apart
  tapeDrop: 900, // a strip that lost its glue peels up from one end and falls
  tapeDropStagger: 110,
  round: 420,
  /** The end of a turn with no new letters: how long the board stirs (and the boss hops), ms. */
  turnStir: 700,
} as const;

/** Easings, named by what they do. */
export const EASE = {
  /** overshoots and settles: things arriving */
  pop: 'cubic-bezier(.2,1.5,.45,1)',
  /** fast start, soft landing */
  out: 'cubic-bezier(.2,.8,.3,1)',
  /** slow start, fast exit: things leaving */
  in: 'cubic-bezier(.5,0,.9,.6)',
  /** smooth both ends */
  inOut: 'cubic-bezier(.45,0,.25,1)',
} as const;

/**
 * Motion is cut down when the system asks for reduced motion, unless it is forced on (Prototype
 * settings → "Animate anyway", kept in localStorage, or `?motion=1`), to test the animations on
 * a machine with reduced motion set.
 */
const MOTION_KEY = 'cutcutcut:force-motion';
export const forcedMotion = (() => {
  if (new URLSearchParams(location.search).get('motion') === '1') return true;
  try {
    return localStorage.getItem(MOTION_KEY) === '1';
  } catch {
    return false;
  }
})();
if (forcedMotion) document.documentElement.classList.add('force-motion');
export const systemReduced = matchMedia('(prefers-reduced-motion: reduce)').matches;
export const reduced = systemReduced && !forcedMotion;

/** Turns forced motion on or off; the page reloads, since timings are read at start. */
export function setForcedMotion(on: boolean) {
  try {
    if (on) localStorage.setItem(MOTION_KEY, '1');
    else localStorage.removeItem(MOTION_KEY);
  } catch {
    // no storage (sandboxed page): fall back to the URL
  }
  const p = new URLSearchParams(location.search);
  if (on) p.set('motion', '1');
  else p.delete('motion');
  location.search = p.toString();
}

let speed = 1;
export const getSpeed = () => speed;

/** Changes the speed of everything playing now and everything after. */
export function setSpeed(s: number) {
  if (s === speed) return;
  speed = s;
  document.documentElement.style.setProperty('--speed', String(s));
  for (const a of document.getAnimations()) {
    // idle loops (sway, marching ants) keep their own pace
    if (a instanceof CSSAnimation && a.effect?.getComputedTiming().iterations === Infinity) continue;
    a.updatePlaybackRate(s);
  }
}

/** Resolves after `ms` (scaled by the current speed). */
export function wait(ms: number): Promise<void> {
  return new Promise((r) => setTimeout(r, ms / speed));
}

/** Web Animation on an element, as a promise that resolves when it ends (or is cancelled). */
export function play(el: Element, keyframes: Keyframe[], opts: KeyframeAnimationOptions): Promise<void> {
  const a = el.animate(keyframes, opts);
  if (speed !== 1) a.updatePlaybackRate(speed);
  return a.finished.then(
    () => undefined,
    () => undefined,
  );
}

/** Restarts a CSS animation class on an element (e.g. a hit) and resolves when it ends. */
export function flash(el: Element, cls: string, ms: number): Promise<void> {
  el.classList.remove(cls);
  void (el as HTMLElement).offsetWidth;
  el.classList.add(cls);
  return wait(ms).then(() => el.classList.remove(cls));
}
