// Printed pictograms: crisp geometric strokes on a 24-unit grid, the way a stencil or a rubber
// stamp would draw them. Plus the punched round ticket and the parts-left stamps.

const PATHS = {
  scissors:
    '<circle cx="6.5" cy="17.5" r="3.2"/><circle cx="17.5" cy="17.5" r="3.2"/>' +
    '<path d="M8.6 15.1 17.6 3.5M15.4 15.1 6.4 3.5"/>',
  tape:
    '<circle cx="10" cy="11" r="7.5"/><circle cx="10" cy="11" r="3"/>' +
    '<path d="M10 18.5h11.5l-1.2-1.4 1.2-1.4"/>',
  sound: '<path d="M3.5 9.5h3.8L12.5 5v14l-5.2-4.5H3.5z" fill="currentColor" stroke="none"/><path d="M16 8.6a5 5 0 0 1 0 6.8M18.8 6a9 9 0 0 1 0 12"/>',
  mute: '<path d="M3.5 9.5h3.8L12.5 5v14l-5.2-4.5H3.5z" fill="currentColor" stroke="none"/><path d="m16 9.5 5 5m0-5-5 5"/>',
  arrow: '<path d="M3.5 12h16M14 6.5l5.5 5.5-5.5 5.5"/>',
  copy: '<rect x="8" y="8" width="12" height="12"/><path d="M16 8V4H4v12h4"/>',
  replay: '<path d="M19.5 12a7.5 7.5 0 1 1-2.2-5.3"/><path d="M18.5 3.5v4h-4"/>',
  sliders: '<path d="M4 6h16M4 12h16M4 18h16"/><rect x="7" y="4" width="3" height="4" fill="currentColor"/><rect x="14" y="10" width="3" height="4" fill="currentColor"/><rect x="9" y="16" width="3" height="4" fill="currentColor"/>',
} as const;

export type IconName = keyof typeof PATHS;

/** An icon as inline SVG; `cls` adds classes for colour and state. */
export function icon(name: IconName, cls = '') {
  return `<svg class="ico ${cls}" viewBox="0 0 24 24" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="square" stroke-linejoin="miter">${PATHS[name]}</svg>`;
}

/** Parts left: a stamped square per part; a ripped one is an empty box, struck through. */
export function partMark(attached: boolean) {
  return `<svg class="pmark ${attached ? 'on' : 'off'}" viewBox="0 0 12 12" aria-hidden="true">${
    attached ? '<rect x="1" y="1" width="10" height="10" fill="currentColor"/>' : '<rect x="1.5" y="1.5" width="9" height="9" fill="none" stroke="currentColor" stroke-width="1.2"/><path d="M2 10 10 2" stroke="currentColor" stroke-width="1.2"/>'
  }</svg>`;
}

/** One inked stroke from (x0,y0) to (x1,y1): a brush mark, full in the middle, tapered at the ends. */
function stroke(x0: number, y0: number, x1: number, y1: number, w: number) {
  const dx = x1 - x0, dy = y1 - y0, len = Math.hypot(dx, dy) || 1;
  const nx = (-dy / len) * (w / 2), ny = (dx / len) * (w / 2);
  const mx = (x0 + x1) / 2, my = (y0 + y1) / 2;
  const f = (v: number) => v.toFixed(2);
  // ends at 30% width, the middle at full width, joined with quadratic curves
  return `M${f(x0 + nx * 0.3)} ${f(y0 + ny * 0.3)}Q${f(mx + nx * 1.25)} ${f(my + ny * 1.25)} ${f(x1 + nx * 0.3)} ${f(y1 + ny * 0.3)}L${f(x1 - nx * 0.3)} ${f(y1 - ny * 0.3)}Q${f(mx - nx * 1.25)} ${f(my - ny * 1.25)} ${f(x0 - nx * 0.3)} ${f(y0 - ny * 0.3)}Z`;
}

/** A stable little wobble per mark (no Math.random: the tally redraws every render). */
const wob = (i: number, k: number) => (((Math.imul(i * 7 + k, 2654435761) >>> 0) % 1000) / 1000 - 0.5) * 1.6;

/**
 * Tally marks for rounds, in groups of five: rounds played in ink, this round in red, the rest
 * in pencil. `fresh` is the mark just inked, so it can draw itself on.
 */
export function tally(used: number, total: number, fresh = -1) {
  const marks: string[] = [];
  let x = 4;
  for (let i = 0; i < total; i++) {
    const cls = (i < used ? 'used' : i === used ? 'now' : 'todo') + (i === fresh ? ' fresh' : '');
    const w = i < used ? 2.3 : i === used ? 2.6 : 1.5;
    if (i % 5 === 4) {
      // the fifth strikes the four before it
      marks.push(`<path class="${cls}" d="${stroke(x - 4 * 6.4 - 2.5 + wob(i, 1), 18.5 + wob(i, 2), x - 1.5 + wob(i, 3), 5.5 + wob(i, 4), w)}"/>`);
      x += 7;
    } else {
      marks.push(`<path class="${cls}" d="${stroke(x + wob(i, 1), 4 + wob(i, 2) * 0.6, x + wob(i, 3), 20 + wob(i, 4) * 0.6, w)}"/>`);
      x += 6.4;
    }
  }
  return `<svg class="tally" viewBox="0 0 ${Math.ceil(x)} 24" aria-hidden="true">${marks.join('')}</svg>`;
}
