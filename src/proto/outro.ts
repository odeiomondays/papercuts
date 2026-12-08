// The end screen, on the start screen's template (canvas "Papercuts: tela final"): the date and
// the game's name, today's boss knocked crooked (eyes shut, sad mouth) where the box stood, the
// result on the turns blob, words / best hit / letters cut, the best word on a black scrap, and
// COME BACK TOMORROW. Lost (out of turns): the boss stands as it is, laughing, the blob says how
// much was cut, and TRY AGAIN starts the day's game over (hud.ts wires the button).
import { $ } from './dom';
import { S } from './state';
import { INTRO_LAYOUT, at, fit, scaleCard, type Box } from './intro';
import { creatureSvg, type PartView } from './creature';
import { roughLine, rngOf } from './rough';
import type { Expression } from './boss-config';
import type { PartSlot } from '../core/daily';
import blob from './art/intro-turns-blob.svg?raw';
import tip1 from './art/intro-tip-1.svg?raw';
import loop from './art/intro-start-loop.svg?raw';

// --- parameters ---------------------------------------------------------------------------------
/** Each piece is its centre, size and tilt (px, deg) on the 393 x 852 card, as on the canvas. */
export const END_LAYOUT = {
  /** Where the boss stands (left, top, w, h): its cut-outs fit this box. */
  boss: [43, 149, 308, 337] as [number, number, number, number],
  /** Won: the whole boss leans, and each cut-out turns on its joint (deg). */
  beaten: {
    lean: -7,
    parts: { head: -26, body: 8, bodyback: 8, arm1: 10, arm2: 100, feet: 14 } as Record<PartSlot | 'bodyback', number>,
    face: 'beaten' as Expression,
  },
  /** Lost: it stands as it is, and laughs. */
  standing: { lean: 0, face: 'laugh' as Expression },
  /** The blob (in the theme's accent) and the result on it. */
  blob: [262, 189, 136, 124, 0] as Box,
  result: [262.5, 189, 87, 50, -10.07] as Box,
  resultSkew: -3.62,
  /** Words, best hit, letters cut; their labels; the two hand-drawn rules. */
  values: [[71, 509, 102, 34, 4], [192, 507, 124, 34, -3], [324, 507, 120, 34, -4]] as Box[],
  labels: [[71, 540, 102, 16, 0], [192, 540, 124, 16, 0], [324, 540, 120, 16, 0]] as Box[],
  rules: [[126, 519, 8, 66, 0], [260, 519, 8, 66, 0]] as Box[],
  /** The best word: its black scrap (left, top, w, h) and the text on it. */
  scrap: [110, 590, 172, 84] as [number, number, number, number],
  bestWord: [196, 627, 136, 54, -4] as Box,
  back: [197, 719, 278, 90, -4.31] as Box,
  /** Lost: TRY AGAIN in its place, a button in the start screen's scribbled loop (left, top, w, h;
   * the loop sits at its centre) and its words. */
  againBox: [2, 611, 389, 210] as [number, number, number, number],
  again: [197, 719, 278, 50, -4.31] as Box,
  /** Fade-in, ms. */
  fadeIn: 300,
};
// ----------------------------------------------------------------------------------------------

/** Shows the end screen for the game just played. */
export function showOutro() {
  const { T, game } = S;
  const L = END_LAYOUT;
  const won = game.status === 'won';
  const ch = game.challenge;
  const m = /^(\d{4})-(\d\d)-(\d\d)$/.exec(ch.date);
  const date = m ? `${m[3]}.${m[2]}.${m[1]}` : T.practice;
  const pct = Math.round((1 - game.hp / game.maxHp) * 100);
  const values = [String(game.stats.words), String(S.tally.best), String(S.tally.cuts)];
  const [bx, by, bw, bh] = L.boss;
  const [sx, sy, sw, sh] = L.scrap;
  const [ax, ay, aw, ah] = L.againBox;
  const layer = $('.outro');
  // the boss whole again, no labels
  const views: PartView[] = game.parts.map((p) => ({ slot: p.slot, attached: true, ripping: false, aiming: false, label: '' }));
  layer.innerHTML = `
    <div class="intro-card" role="dialog" aria-label="${won ? T.resultWon : T.resultLost}">
      <div class="end-boss" style="left:${bx}px;top:${by}px;width:${bw}px;height:${bh}px">${creatureSvg(ch.parts, views)}</div>
      <p class="ic date" style="${at(INTRO_LAYOUT.date)}">${T.introKicker(date)}</p>
      <h1 class="ic title fit" style="${at(INTRO_LAYOUT.titleBox)}">${INTRO_LAYOUT.title}</h1>
      <i class="ic blob" style="${at(L.blob)}">${blob}</i>
      <b class="ic outcome" style="${at(L.result, ` skewX(${L.resultSkew}deg)`)}"><span class="n">${won ? T.endWon : T.endLost}</span><span class="t">${won ? T.endIn(game.round) : T.endCut(pct)}</span></b>
      ${values.map((v, i) => `<b class="ic val fit" style="${at(L.values[i]!)}">${v}</b>`).join('')}
      ${T.endStats.map((v, i) => `<span class="ic lbl fit" style="${at(L.labels[i]!)}">${v}</span>`).join('')}
      ${L.rules.map((r, i) => `<svg class="ic rule" style="${at(r)}" viewBox="0 0 ${r[2]} ${r[3]}" aria-hidden="true"><path d="${roughLine([r[2] / 2, 1], [r[2] / 2, r[3] - 1], rngOf(`endrule${i}`), 0.7)}" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round"/></svg>`).join('')}
      ${S.tally.bestWord ? `<i class="ic scrap" style="left:${sx}px;top:${sy}px;width:${sw}px;height:${sh}px">${tip1}</i>
      <p class="ic best" style="${at(L.bestWord)}"><span class="t">${T.endBestWord}</span><span class="w">${S.tally.bestWord}</span></p>` : ''}
      ${won ? `<p class="ic back fit" style="${at(L.back)}">${T.endBack}</p>` : `<button class="start again" style="left:${ax}px;top:${ay}px;width:${aw}px;height:${ah}px" aria-label="${T.endAgain}">
        <i class="startloop">${loop}</i>
        <span class="ic fit" style="${at([L.again[0] - ax, L.again[1] - ay, L.again[2], L.again[3], L.again[4]])}">${T.endAgain}</span>
      </button>`}
    </div>`;
  scaleCard();
  addEventListener('resize', scaleCard);
  layer.classList.add('on');
  for (const el of layer.querySelectorAll<HTMLElement>('.fit')) fit(el);
  pose(layer.querySelector<SVGSVGElement>('.end-boss svg')!, won);
  // for a host page (the Reddit app records results): the game is over
  dispatchEvent(new CustomEvent(END_EVENT, { detail: { date: ch.date, won, turns: game.round, pct } }));
}

/** Sent on window when a game ends, with { date, won, turns, pct }. */
export const END_EVENT = 'papercuts:end';

/** Puts the boss in its end pose, holds its face, and frames the svg round its cut-outs. */
function pose(svg: SVGSVGElement, won: boolean) {
  const L = END_LAYOUT;
  const p = won ? L.beaten : L.standing;
  svg.classList.add('still');
  for (const g of svg.querySelectorAll('.face .ex')) g.classList.toggle('on', g.classList.contains(`ex-${p.face}`));
  if (won) for (const [slot, deg] of Object.entries(L.beaten.parts)) {
    const g = svg.querySelector<SVGGElement>(`.part.s-${slot}`);
    if (g) g.style.transform = `rotate(${deg}deg)`;
  }
  // frame: the cut-outs as they lie now, in the svg's units, so the boss fills its box (the
  // backdrop's print runs far past its clipped shape, so it is left out and may spill a little)
  const inv = svg.getScreenCTM()?.inverse();
  let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity;
  for (const g of svg.querySelectorAll('.part:not(.s-bodyback) :is(image, path, polygon)')) {
    const b = g.getBoundingClientRect();
    if (!b.width || !inv) continue;
    for (const [x, y] of [[b.left, b.top], [b.right, b.bottom]] as const) {
      const q = new DOMPoint(x, y).matrixTransform(inv);
      x0 = Math.min(x0, q.x); y0 = Math.min(y0, q.y); x1 = Math.max(x1, q.x); y1 = Math.max(y1, q.y);
    }
  }
  if (x0 < x1) svg.setAttribute('viewBox', `${x0} ${y0} ${x1 - x0} ${y1 - y0}`);
  svg.style.transform = `rotate(${p.lean}deg)`;
}

/** Takes the end screen away (a new game). */
export function hideOutro() {
  const layer = $('.outro');
  layer.classList.remove('on');
  layer.innerHTML = '';
  removeEventListener('resize', scaleCard);
}
