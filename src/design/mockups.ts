// Design proposals, drawn with the game's own parts (papers, glyphs, marker strokes), so what is
// approved here is what the game can build. Open /mockups.html on the dev server.
//   A  start screen (the boss stays a surprise)   B  cut preview (tap)
//   C  move preview (drag)                         D  HUD icons
import { makeChallenge } from '../core/daily';
import { COLS, ROWS } from '../core/game';
import { PALETTE } from '../proto/boss-kit';
import { loadFonts } from '../proto/fonts';
import { cutPath, letterSvg } from '../proto/letters';
import { installPaper, setPaperTint } from '../proto/paper';
import { drawPaperTextures, installPapers } from '../proto/papers';
import { gridSvg, roughLine, roughLoop, roughPoly, roughRect, rngOf } from '../proto/rough';
import { setScheme } from '../proto/scheme';
import { setTapeColors, tapeDefs } from '../proto/tape';
import { openBox, parcelSvg, scissors3d } from './objects';
import { tallySvg } from '../proto/rough';

await loadFonts();
const ch = makeChallenge('2026-12-05', { lang: 'pt' });
const colors = setScheme(ch.seed, ch.theme.id);
drawPaperTextures(ch.seed);
installPapers();
setTapeColors(colors.tape);
setPaperTint(PALETTE[colors.lead].light);
/** Scissor handles take the day's lead colour. */
const HANDLE = PALETTE[colors.lead].medium;

type P = [number, number];
const BOX = `viewBox="0 0 ${COLS * 100} ${ROWS * 100}" preserveAspectRatio="none"`;
const ink = (d: string, w = 3, extra = '') =>
  `<path d="${d}" fill="none" stroke="currentColor" stroke-width="${w}" stroke-linecap="round" stroke-linejoin="round"${extra}/>`;
let seq = 1;

/** A letter piece, as the board draws it. */
function tile(chs: string, mag: number, c: number, r: number, cls = '', rot = ((seq * 37) % 9) - 4) {
  const id = seq++;
  return `<span class="tile m${mag} ${cls}" style="--c:${c};--r:${r};--rot:${rot}deg;clip-path:${cutPath(id)}">${letterSvg(chs, mag, id, id)}</span>`;
}
/** A free-standing piece (not on the grid), `size` px. */
function chip(chs: string, mag: number, size = 46, rot = 0) {
  const id = seq++;
  return `<span class="chip m${mag}" style="width:${size}px;height:${size}px;transform:rotate(${rot}deg);clip-path:${cutPath(id)}">${letterSvg(chs, mag, id, id)}</span>`;
}

// the sample board (row 0 is the top, next to the boss; pieces hang upward)
const COLS_AT: [string, number][][] = [
  [['M', 2], ['R', 1]],
  [['S', 0]],
  [['S', 1], ['P', 1], ['C', 2], ['O', 1], ['R', 1], ['E', 1]],
  [['E', 3], ['W', 3]],
  [['O', 0], ['R', 2]],
  [['P', 0], ['OR', 3], ['E', 0], ['R', 3]],
  [['ING', 2], ['A', 0], ['P', 0], ['R', 0], ['O', 0]],
];

function board(opts: { skip?: (c: number, r: number) => boolean; cls?: (c: number, r: number) => string; extraTiles?: string; under?: string; over?: string }) {
  let tiles = '';
  COLS_AT.forEach((col, c) =>
    col.forEach(([t, m], r) => {
      if (opts.skip?.(c, r)) return;
      tiles += tile(t, m, c, r, opts.cls?.(c, r) ?? '');
    }),
  );
  return `<section class="boardwrap mock">
    <div class="ratio"></div>
    <svg class="under" ${BOX}>${opts.under ?? ''}</svg>
    <svg class="gridlines" ${BOX}>${gridSvg(COLS, ROWS, 1)}</svg>
    <div class="tiles">${tiles}${opts.extraTiles ?? ''}</div>
    <svg class="guides over" ${BOX}>${tapeDefs()}${opts.over ?? ''}</svg>
  </section>`;
}

// ---------- shared drawn bits ----------

const scisSvg = (_seed: number, cls = '', open = true) => `<span class="mscis ${cls}">${scissors3d(HANDLE, open)}</span>`;

/** A marker arrow from a to b with an open head. */
function arrow(a: P, b: P, seed: string, w = 5, head = 22) {
  const r = rngOf(`arrow:${seed}`);
  const ang = Math.atan2(b[1] - a[1], b[0] - a[0]);
  const h1: P = [b[0] - head * Math.cos(ang - 0.5), b[1] - head * Math.sin(ang - 0.5)];
  const h2: P = [b[0] - head * Math.cos(ang + 0.5), b[1] - head * Math.sin(ang + 0.5)];
  return ink(roughLine(a, b, r, 0.4), w) + ink(roughPoly([h1, b, h2], r, false, 0.3), w);
}

/** A handwritten note in the board's units. */
const note = (x: number, y: number, text: string, size = 34, rot = -3, anchor = 'middle') =>
  `<text x="${x}" y="${y}" class="hand" font-size="${size}" text-anchor="${anchor}" transform="rotate(${rot} ${x} ${y})">${text}</text>`;

// ---------- A: start screen ----------

function startScreen() {
  const r = rngOf('mock-start');
  const stamp = `<svg class="stamp" viewBox="0 0 130 56">${ink(roughRect(3, 3, 124, 50, 6, r, 0.3), 3)}${ink(roughRect(9, 9, 112, 38, 4, r, 0.3), 1.6)}<text x="65" y="39" text-anchor="middle" class="hand" font-size="28">DIFÍCIL</text></svg>`;
  // the boss arrives in a shoebox seen from above, taped shut with the day's tape; START tears it open
  const env = parcelSvg(ch.name);
  const num = (v: string, k: string) => `<div class="n"><b>${v}</b><span>${k}</span></div>`;
  const ruleV = `<div class="rule">
      <div class="col3">${chip('C', 1, 34, -3)}${chip('A', 2, 34, 2)}${chip('T', 0, 34, -2)}</div>
      <svg class="rarrow" viewBox="0 0 40 90">${arrow([20, 6], [20, 82], 'rv', 4, 14)}</svg>
      <div class="rtext"><b>VERTICAL</b><span>ataca o chefe</span></div>
    </div>`;
  const ruleH = `<div class="rule">
      <div class="row3">${chip('T', 3, 34, 2)}${chip('O', 0, 34, -2)}${chip('P', 2, 34, 3)}</div>
      <svg class="rarrow wide" viewBox="0 0 90 40">${arrow([6, 20], [80, 20], 'rh', 4, 14)}</svg>
      <div class="rtext"><b>HORIZONTAL</b><span>rasga a fita<br>ou ganha +1 corte</span></div>
    </div>`;
  return `<div class="frame start-mock">
    <svg width="0" height="0" style="position:absolute">${tapeDefs()}</svg>
    <p class="kick">05.12.2026 · tema: ${ch.theme.name}</p>
    <div class="envwrap">${env}${stamp}</div>
    <div class="nums">${num('13', 'turnos')}${num('3', 'cortes / turno')}${num(String(ch.hp), 'HP')}</div>
    <p class="fine">32 letras · 10 na caixa · alvos 5–6</p>
    <div class="rules">${ruleV}${ruleH}</div>
    <button class="start mstart"><svg class="startloop" viewBox="0 0 240 70">${ink(roughLoop(120, 35, 116, 29, rngOf('start'), 2.2, -3), 3.2)}</svg><span>ABRIR E JOGAR</span></button>
  </div>`;
}

// ---------- B: cut preview ----------

function cutPreview() {
  // tap P (col 2, row 1): it lifts inside a black cut line; C O R E climb one row
  const rr = rngOf('mock-cut');
  const cx = 2, cy = 1;
  const over =
    // the cut line, in ink (red is the tape's)
    `<path d="${roughRect(cx * 100 - 6, cy * 100 - 12, 108, 108, 12, rr, 0.4)}" class="mcut-bg"/><path d="${roughRect(cx * 100 - 6, cy * 100 - 12, 108, 108, 12, rr, 0.4)}" class="mcut"/>` +
    // big scissors on the line, snipping
    `<g transform="translate(${cx * 100 + 66} ${cy * 100 - 100}) rotate(32)"><svg width="128" height="115" viewBox="0 0 40 36" overflow="visible" class="msnip">${scissors3d(HANDLE).replace(/^<svg[^>]*>|<\/svg>$/g, '')}</svg></g>` +
    // one arrow for the column: how far it climbs
    arrow([cx * 100 + 112, 5 * 100 + 80], [cx * 100 + 112, 2 * 100 + 20], 'cut-up', 8, 34) +
    `<g class="badge" transform="rotate(-4 ${cx * 100 + 205} ${3 * 100 + 80})"><rect x="${cx * 100 + 128}" y="${3 * 100 + 40}" width="150" height="76" rx="10"/>${note(cx * 100 + 203, 3 * 100 + 96, 'SOBE 1', 42, 0)}</g>` +
    '';
  const under = `<rect x="${cx * 100}" y="0" width="100" height="600" class="colwash"/><rect x="${cx * 100 + 14}" y="${cy * 100 + 10}" width="96" height="96" class="liftsh" transform="rotate(-6 ${cx * 100 + 60} ${cy * 100 + 60})"/>`;
  return `<div class="frame board-mock">
    <h3>Tocar = CORTAR</h3>
    <p class="sub">O resto do tabuleiro esmaece. A peça levanta dentro de uma linha de corte preta, e a coluna mostra <b>uma</b> seta com quanto sobe.</p>
    ${board({ cls: (c, r) => (c === cx && r === cy ? 'mlift' : c === cx ? '' : 'dim'), under, over })}
    <p class="hint"><span>toque de novo: corta</span><span class="cost">−1 ${scisSvg(9, 'tiny')}</span></p>
  </div>`;
}

// ---------- C: move preview ----------

function movePreview() {
  // drag R (col 0, row 1) over column 3: it lands under W (row 2)
  const from: P = [0, 1], to: P = [3, 2];
  const rr = rngOf('mock-move');
  const under = `<rect x="${to[0] * 100}" y="0" width="100" height="600" class="colwash on"/>`;
  const over =
    `<path d="${roughRect(from[0] * 100 + 8, from[1] * 100 + 8, 84, 84, 8, rr, 0.4)}" class="hole"/>` +
    `<path d="${roughRect(to[0] * 100 + 6, to[1] * 100 + 6, 88, 88, 8, rr, 0.4)}" class="landing"/>` +
    `<g class="badge"><rect x="${to[0] * 100 + 112}" y="${to[1] * 100 + 14}" width="190" height="72" rx="10"/>${note(to[0] * 100 + 207, to[1] * 100 + 66, 'CAI AQUI', 48, 0)}</g>` +
    // the finger, holding the piece a little above its tip
    `<circle cx="${to[0] * 100 + 80}" cy="${4 * 100 + 60}" r="46" class="finger"/>`;
  const dragged = `<span class="tile m1 mdrag" style="--c:${to[0] + 0.2};--r:${3.25};--rot:-6deg;clip-path:${cutPath(900)}">${letterSvg('R', 1, 900, 900)}</span>`;
  const ghost = `<span class="tile m1 mghost" style="--c:${to[0]};--r:${to[1]};--rot:0deg;clip-path:${cutPath(900)}">${letterSvg('R', 1, 900, 900)}</span>`;
  return `<div class="frame board-mock">
    <h3>Arrastar = MOVER</h3>
    <p class="sub">Só aparece a coluna sob o dedo: ela acende, e a <b>própria peça</b> translúcida mostra onde vai cair. Sem fantasmas nas outras colunas.</p>
    ${board({ skip: (c, r) => c === from[0] && r === from[1], cls: (c) => (c === to[0] ? '' : 'dim'), under, over, extraTiles: ghost + dragged })}
    <p class="hint"><span>solte: move</span><span class="cost">−1 ${scisSvg(10, 'tiny')}</span></p>
  </div>`;
}

// ---------- D: HUD icons ----------

function icons() {
  // cuttings box: a shoebox seen from above, lid tucked under it, letter pieces on its floor
  const ob = openBox();
  const box = (n: string) => `<div class="mbox">
      <div class="obox">${ob.back}<span class="ob-chips">${chip('A', 1, 18, -12)}${chip('K', 3, 17, 9)}${chip('E', 0, 15, -3)}</span>${ob.front}</div>
      <b>${n}</b><span>na caixa</span></div>`;
  // cuts: open scissors left; a spent pair is shut and greyed
  const cuts = (left: number, of: number) =>
    `<div class="mcuts">${Array.from({ length: of }, (_, i) => scisSvg(i, i < left ? '' : 'spent', i < left)).join('')}<span class="lbl">${left}<br>cortes</span></div>`;
  // turns: unchanged from the game
  const turns = `<div class="rounds">${tallySvg(3, 13, -1)}<span class="r-label">turnos 4/13</span></div>`;
  const notice = `<div class="mnotice"><span class="dymo">SEM FITA</span><span class="t">palavra na horizontal = +1 corte</span></div>`;
  return `<div class="frame icons-mock">
    <h3>Ícones do HUD</h3>
    <p class="sub">Objetos de papel com volume, como as bolinhas: caixa de sapato vista de cima, tampa por baixo e peças de letra deitadas no fundo; tesouras com lâmina de aço e cabo na cor do dia (gasta = fechada e cinza). Turnos ficam como estão.</p>
    <div class="showcase"><div class="obox">${ob.back}<span class="ob-chips">${chip('A', 1, 18, -12)}${chip('K', 3, 17, 9)}${chip('E', 0, 15, -3)}</span>${ob.front}</div>${scisSvg(0)}${scisSvg(1, 'spent', false)}</div>
    <p class="cap">ampliado 2× · em tamanho real:</p>
    <div class="hudrow">${box('10')}${cuts(2, 3)}</div>
    <div class="hudrow">${turns}</div>
    <div class="hudrow">${notice}</div>
  </div>`;
}

const sheet = document.querySelector<HTMLElement>('#sheet')!;
sheet.innerHTML = startScreen() + cutPreview() + movePreview() + icons();
installPaper(document.body);
