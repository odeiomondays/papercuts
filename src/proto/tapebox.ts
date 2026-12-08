// The tape's story, told beside the boss: a one-cell sample of its tape over a red slip with the
// message. The cycle: getting ready (free turn, the dashed plan is on the board) -> you are taped!
// 1/3, 2/3, 3/3 (the slip grows each turn) -> the tape is sticking off (it falls, the slip leaves)
// -> looking for more tape -> getting ready again.
import { TAPE_ON_ROUNDS } from '../core/game';
import { $ } from './dom';
import { play, reduced } from './motion';
import { rngOf } from './rough';
import { S } from './state';
import { tapeSvg, type WashiPattern } from './tape';

// --- parameters ---------------------------------------------------------------------------------
export const TAPEBOX = {
  /** The slip's size on the 1st, 2nd and 3rd taped turn. */
  grow: [1, 1.14, 1.3],
  /** The sample's print. */
  pattern: 'gingham' as WashiPattern,
  /** How long the passing messages stay, ms: sticking off, looking for more. */
  offMs: 1100,
  lookMs: 900,
  /** Pause between the slip leaving and coming back, ms. */
  gapMs: 500,
};
// ----------------------------------------------------------------------------------------------

export type TapeStage = 'ready' | 'taped' | 'off' | 'looking' | 'hidden';

/** A message the replay is holding up, over what the board's state alone would say. */
let held: TapeStage | null = null;
let shown = '';

/** The slip's outline: a lumpy blob. */
const blob = (() => {
  const r = rngOf('bubble');
  const pts: string[] = [];
  for (let i = 0; i < 18; i++) {
    const t = (i / 18) * Math.PI * 2;
    const k = 1 + (r.next() - 0.5) * 0.1;
    pts.push(`${(45 + Math.cos(t) * 42 * k).toFixed(1)} ${(25 + Math.sin(t) * 21 * k).toFixed(1)}`);
  }
  return `M${pts.join('L')}Z`;
})();

export const tapeBoxHtml = () =>
  `<div class="tapebox hidden"><svg class="sample" viewBox="0 -6 100 96" aria-hidden="true"></svg><div class="slip"><svg viewBox="0 0 90 50" preserveAspectRatio="none" aria-hidden="true"><path d="${blob}"/></svg><span aria-live="polite"></span></div></div>`;

export function resetTapeBox() {
  held = null;
  shown = '';
}

/** Holds a message up while the turn replays; null goes back to what the state says. */
export function holdTapeBox(stage: TapeStage | null) {
  held = stage;
  renderTapeBox();
}

function stageNow(): TapeStage {
  const v = S.view;
  if (v.status !== 'playing') return 'hidden';
  if (held) return held;
  if (v.tapes.length) return 'taped';
  // no arms, no more tape
  if (!(['arm1', 'arm2'] as const).some((a) => v.attached.get(a) ?? false)) return 'hidden';
  return v.planned?.length ? 'ready' : 'looking';
}

export function renderTapeBox() {
  const { T, game, view: v } = S;
  const stage = stageNow();
  // which taped turn (the strips land at the end of the free turn, already counting as the 1st)
  const turn = Math.min(TAPE_ON_ROUNDS, Math.max(1, game.tapePhase(v.round)));
  const key = stage === 'taped' ? `${stage}:${turn}` : stage;
  if (key === shown) return;
  const was = shown;
  shown = key;
  const el = $<HTMLElement>('.tapebox');
  el.className = `tapebox ${stage}`;
  if (stage === 'hidden') {
    if (was && was !== 'hidden' && !reduced)
      void play(el, [{ visibility: 'visible', transform: 'none' }, { visibility: 'visible', transform: 'translateX(-150px) rotate(-18deg)' }], { duration: 320, easing: 'cubic-bezier(.5,0,.9,.6)' });
    return;
  }
  el.querySelector('span')!.textContent =
    stage === 'ready' ? T.tapeReady : stage === 'off' ? T.tapeSticking : stage === 'looking' ? T.tapeLooking : T.tapeOn(turn, TAPE_ON_ROUNDS);
  el.title = stage === 'ready' ? T.freeTitle : T.tapeTitle;
  el.style.setProperty('--grow', String(stage === 'taped' ? TAPEBOX.grow[turn - 1] : stage === 'off' ? TAPEBOX.grow.at(-1) : 1));
  // the sample curls up whenever the board's strips do: the last taped turn, and falling off
  const peel = stage === 'off' || (stage === 'taped' && turn === TAPE_ON_ROUNDS);
  el.querySelector('.sample')!.innerHTML = `<g class="strip${peel ? ' peel' : ''}">${tapeSvg(1, [[0, 0]], TAPEBOX.pattern)}</g>`;
  if (!was || reduced) return;
  if (was === 'hidden') void play(el, [{ transform: 'translateX(-150px) rotate(-14deg)' }, { transform: 'translateX(6px) rotate(3deg)', offset: 0.7 }, { transform: 'none' }], { duration: 360, easing: 'cubic-bezier(.3,.7,.4,1)' });
  else void play(el, [{ transform: 'scale(1)' }, { transform: 'scale(1.12) rotate(-3deg)' }, { transform: 'scale(1)' }], { duration: 360 });
}

// for tuning from the console (dev only)
if (import.meta.env.DEV) Object.assign(window, { TAPEBOX });
