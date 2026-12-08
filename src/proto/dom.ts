// The page skeleton, built once, and a query helper. Layout follows the Figma layout frame
// ("iPhone 14 & 15 Pro - 2"): the boss's name and its HP bar, the boss with the tape's slip,
// the 7x6 board, under it the cuttings box (new letters come out of it, cut ones go back in)
// and the scissors, then the turn tally and END TURN. Everything is
// drawn by hand (rough.ts) on generated paper (paper.ts). Elements the layout doesn't show (help
// line, history, issue line) stay in the page but hidden, so the code that fills them still runs.
import { COLS, ROWS } from '../core/game';
import { icon } from './icons';
import { gridSvg, roughBox, roughLoop, rngOf } from './rough';
import { S } from './state';
import { squiggleDefs } from './squiggle';
import { tapeDefs } from './tape';
import { tapeBoxHtml } from './tapebox';

export const app = document.querySelector<HTMLDivElement>('#app')!;

export const $ = <T extends Element = HTMLElement>(s: string) => app.querySelector<T>(s)!;

/** 100 units per cell: the coordinate system of every board overlay. */
const BOARD_BOX = `viewBox="0 0 ${COLS * 100} ${ROWS * 100}" preserveAspectRatio="none" aria-hidden="true"`;

export function buildSkeleton() {
  const r = rngOf('frame');
  app.innerHTML = `${squiggleDefs()}
    <header class="top">
      <h1 class="name"></h1>
      <div class="hp">
        <div class="hpframe">
          <svg class="hpline" viewBox="0 0 347 41" preserveAspectRatio="none" aria-hidden="true"><path d="${roughBox(3, 3, 341, 35, r)}" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" vector-effect="non-scaling-stroke"/></svg>
          <div class="hpbar"><s></s><i><svg class="hpfill" viewBox="0 0 400 30" preserveAspectRatio="xMinYMin slice" aria-hidden="true"></svg></i></div>
        </div>
        <b class="hpnum"></b>
      </div>
      <span class="issue"></span><span class="kicker"></span><span class="dots"></span><button class="iconbtn mute" aria-label="Sound"></button>
    </header>
    <section class="stage"><div class="balls"></div><div class="creature-wrap"></div><div class="pops"></div>${tapeBoxHtml()}</section>
    <section class="boardwrap">
      <div class="board" role="grid"></div>
      <svg class="gridlines" ${BOARD_BOX}>${gridSvg(COLS, ROWS, 1)}</svg>
      <div class="tiles"></div>
      <svg class="guides" ${BOARD_BOX}></svg>
      <svg class="tapes" ${BOARD_BOX}>${tapeDefs()}<g class="plan"></g><g class="on"></g></svg>
    </section>
    <div class="hud">
      <div class="box" role="status"><i class="boxart"></i><b class="boxn"></b></div>
      <div class="cutsbox"><span class="cuts"></span><span class="cuts-l"></span></div>
    </div>
    <p class="help" aria-live="polite"></p>
    <footer class="bottom">
      <div class="rounds"></div>
      <button class="end"><svg class="endloop" viewBox="0 0 200 64" aria-hidden="true"><g class="squig"><path d="${roughLoop(100, 32, 92, 25, rngOf('end'), 2.3, -5)}" fill="none" stroke="currentColor" stroke-width="3.2" stroke-linecap="round" pathLength="100"/></g></svg><span class="lbl"></span></button>
    </footer>
    <details class="history"><summary></summary><ul class="log"></ul></details>
    <details class="dev"><summary>${icon('sliders')} ${S.T.dev}</summary><div class="devbody"></div></details>
    <div class="result-layer"></div>
    <div class="intro"></div>
    <div class="outro"></div>
    <div class="fx" aria-hidden="true"></div>`;
}
