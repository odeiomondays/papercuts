// Squiggle: the "boiling line" of hand-drawn animation. A marker stroke is redrawn a few times
// with a slightly different wobble and the frames flip in a loop, so the drawing seems alive.
// One SVG filter (turbulence + displacement) per size, whose noise seed steps through a few
// values (SMIL <animate>, which iOS Safari runs; it ignores CSS-animated url() filters).
// Put .squig on an element inside an <svg> (a <g>), never on the <svg> itself: Safari ignores
// url() filters on HTML-level elements. Used on the scissors, the END TURN loop and the boss's
// scribbles (.squig.big). How strong and how fast: SQUIGGLE below.
import { reduced } from './motion';

// --- parameters ---------------------------------------------------------------------------------
export const SQUIGGLE = {
  /** Frames in the loop (each a different seed). */
  frames: 3,
  /** Noise frequency: higher is a finer, nervier wobble. Small icons, and the boss. */
  freq: { small: 0.05, big: 0.02 },
  /** How far lines get pushed, in the element's own units (the boss's units are larger). */
  scale: { small: 2.2, big: 5 },
  /** One full loop, ms (the frames split it evenly). */
  ms: 420,
};
// ------------------------------------------------------------------------------------------------

function filter(id: string, freq: number, scale: number) {
  const { frames, ms } = SQUIGGLE;
  const seeds = Array.from({ length: frames }, (_, i) => i * 7 + 3);
  const anim = reduced ? '' : `<animate attributeName="seed" values="${seeds.join(';')}" dur="${ms}ms" calcMode="discrete" repeatCount="indefinite"/>`;
  return `<filter id="${id}" x="-15%" y="-15%" width="130%" height="130%">
    <feTurbulence type="fractalNoise" baseFrequency="${freq}" numOctaves="2" seed="${seeds[0]}" result="n">${anim}</feTurbulence>
    <feDisplacementMap in="SourceGraphic" in2="n" scale="${scale}" xChannelSelector="R" yChannelSelector="G"/>
  </filter>`;
}

/** The sticker edge of the boss's face (creature.ts FACE_FILTER): the shape grown into a white
 * band under it. Used on the cut: its dashed line and scissors. `r` is in the user units of the
 * element it's on: 'cutpop' for the board's guides (100 a cell), 'cutpop-s' for the flying
 * scissors' own 34 x 30 frame. Both come out about 3 px on screen. */
function popFilter(id: string, r: number) {
  return `<filter id="${id}" x="-25%" y="-25%" width="150%" height="150%">
    <feMorphology in="SourceAlpha" operator="dilate" radius="${r}" result="band"/>
    <feFlood flood-color="#fff"/><feComposite in2="band" operator="in" result="white"/>
    <feMerge><feMergeNode in="white"/><feMergeNode in="SourceGraphic"/></feMerge>
  </filter>`;
}

/** The hidden SVG holding the filters, and the CSS that applies them. */
export function squiggleDefs() {
  const { freq, scale } = SQUIGGLE;
  return `<svg class="squig-defs" width="0" height="0" aria-hidden="true" style="position:absolute">
    ${filter('squig', freq.small, scale.small)}${filter('squigb', freq.big, scale.big)}
    ${popFilter('cutpop', 5.5)}${popFilter('cutpop-s', 2.4)}</svg>
    <style>.squig { filter: url(#squig); } .squig.big { filter: url(#squigb); }</style>`;
}
