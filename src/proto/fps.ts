// Every animation on the page moves at FPS frames a second, like stop-motion paper: CSS
// animations, CSS transitions and Web Animations alike. A ticker holds each one (paused) and
// moves its clock forward only on the beat; when one reaches its end it is finished, so code
// awaiting it carries on. The 3D icons (icons3d.ts) step on the same beat (frameTime).

// --- parameters ---------------------------------------------------------------------------------
export const FPS = 16;
// ----------------------------------------------------------------------------------------------

const STEP = 1000 / FPS;
const held = new WeakSet<Animation>();
let last = 0;
let on = false;

/** The time of the current beat, ms (performance.now() rounded down to a frame). */
export const frameTime = () => Math.floor(performance.now() / STEP) * STEP;

/** Starts the ticker (once). */
export function installFps() {
  if (on || typeof document.getAnimations !== 'function') return;
  on = true;
  last = frameTime();
  const tick = () => {
    requestAnimationFrame(tick);
    const all = document.getAnimations();
    // anything that started since the last look: hold it where it is
    for (const a of all) {
      if (a.playState === 'running') {
        a.pause();
        held.add(a);
      }
    }
    const now = frameTime();
    if (now === last) return;
    const dt = now - last;
    last = now;
    for (const a of all) {
      if (!held.has(a) || a.playState !== 'paused') continue;
      const t = Number(a.currentTime ?? 0) + dt * a.playbackRate;
      const end = a.effect?.getComputedTiming().endTime;
      const endMs = typeof end === 'number' ? end : Number(end ?? Infinity);
      if (a.playbackRate > 0 ? t >= endMs : t <= 0) {
        held.delete(a);
        try {
          a.finish();
        } catch {
          a.currentTime = Math.max(0, Math.min(t, endMs));
        }
      } else a.currentTime = t;
    }
  };
  requestAnimationFrame(tick);
}
