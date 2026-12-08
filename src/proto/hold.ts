// Hold-to-act buttons (START, END TURN): the action fires only after the button is held for a
// while, so a stray tap never starts the game or wastes the cuts left. While held, the button's
// --hold CSS variable runs from 0 to 1 (its loop draws in) and it carries the class `holding`.
import { play } from './motion';

// --- parameters ---------------------------------------------------------------------------------
export const HOLD = {
  /** How long to hold, ms. */
  ms: 1000,
  /** A release before this counts as a tap (the button can tell the player to hold), ms. */
  tap: 300,
};
// ----------------------------------------------------------------------------------------------

export interface HoldOptions {
  /** Whether a hold may start now. */
  can?: () => boolean;
  onDone: () => void;
  /** A quick tap instead of a hold. */
  onTap?: () => void;
  /** The little bump when it fires (deg of the button's own tilt). */
  tilt?: number;
}

export function holdButton(el: HTMLElement, o: HoldOptions) {
  let t0 = 0;
  let raf = 0;
  // The loop draws itself round: dashes sized to each stroke's real length, set here rather than
  // through pathLength, which some webviews (iOS) ignore for dashes.
  const lens = new Map<SVGPathElement, number>();
  const draw = (p: number | null) => {
    for (const path of el.querySelectorAll<SVGPathElement>('svg path')) {
      if (p === null) {
        path.style.strokeDasharray = '';
        path.style.strokeDashoffset = '';
        continue;
      }
      let len = lens.get(path);
      if (len === undefined) {
        // dashes in real length: pathLength would rescale them where it is honoured
        path.removeAttribute('pathLength');
        lens.set(path, (len = path.getTotalLength()));
      }
      path.style.strokeDasharray = `${len} ${len}`;
      path.style.strokeDashoffset = String(len * (1 - p));
    }
  };
  const stop = () => {
    cancelAnimationFrame(raf);
    t0 = 0;
    el.classList.remove('holding');
    el.style.setProperty('--hold', '0');
    draw(null);
  };
  const tick = () => {
    const p = Math.min(1, (performance.now() - t0) / HOLD.ms);
    el.style.setProperty('--hold', p.toFixed(3));
    draw(p);
    if (p < 1) {
      raf = requestAnimationFrame(tick);
      return;
    }
    stop();
    navigator.vibrate?.(30);
    const t = o.tilt ?? -1;
    void play(el, [{ transform: `rotate(${t}deg) scale(1)` }, { transform: `rotate(${t - 2}deg) scale(1.08)` }, { transform: `rotate(${t}deg) scale(1)` }], { duration: 260 });
    o.onDone();
  };
  const begin = () => {
    if ((el as HTMLButtonElement).disabled || t0 || (o.can && !o.can())) return;
    t0 = performance.now();
    el.classList.add('holding');
    draw(0);
    raf = requestAnimationFrame(tick);
  };
  el.addEventListener('pointerdown', (e) => {
    el.setPointerCapture(e.pointerId);
    begin();
  });
  el.addEventListener('pointerup', () => {
    if (t0 && performance.now() - t0 < HOLD.tap) o.onTap?.();
    stop();
  });
  el.addEventListener('pointercancel', stop);
  // In a webview (Reddit's app) a held finger is taken for a scroll, a long-press menu or text
  // selection, which cancels the pointer at once: the hold never draws. Keep the touch ours.
  el.addEventListener('touchstart', (e) => e.preventDefault(), { passive: false });
  el.addEventListener('contextmenu', (e) => e.preventDefault());
  el.addEventListener('keydown', (e) => {
    if ((e.key === 'Enter' || e.key === ' ') && !e.repeat) {
      e.preventDefault();
      begin();
    }
  });
  el.addEventListener('keyup', (e) => {
    if (e.key === 'Enter' || e.key === ' ') stop();
  });
  return { stop };
}
