// The start screen, as laid out in Figma (INTRO_LAYOUT): the date and the game's name, the
// cuttings box (3D, icons3d.ts) with a strip of the boss's tape bearing its name, the turns badge,
// health / cuts per turn / difficulty, two tips, and START CUTTING, held to start (hold.ts).
// Colours follow the day's theme. START: the card goes, the tape drops,
// the box opens, drops to where the boss's feet will be, and the boss climbs out of it to its
// place; then the box flies down to its place in the HUD, and the game shows behind it.
// Depth: while the boss comes out, it is drawn over the 3D box (the open lid and the inside) with
// the shape of the box's near walls cut out of it, so its cut-outs come out from inside.
import { $ } from './dom';
import { repaintSoon } from './board';
import { S } from './state';
import { hudBox, setHudIcons } from './hud';
import { play, reduced, wait } from './motion';
import { addIcon, icons3dReady, type Icon3D } from './icons3d';
import { holdButton } from './hold';
import { roughLine, rngOf } from './rough';
import { tapeSvg } from './tape';
import { PALETTE, type Hue } from './boss-kit';
import type { Scheme } from './scheme';
import blob from './art/intro-turns-blob.svg?raw';
import loop from './art/intro-start-loop.svg?raw';
import tip1 from './art/intro-tip-1.svg?raw';
import tip2 from './art/intro-tip-2.svg?raw';

// --- parameters ---------------------------------------------------------------------------------
export const INTRO = {
  /** Skip the screen with ?intro=0 (handy while tuning). */
  param: 'intro',
  /** Timings, ms: the card fading, the tape dropping, the box opening, the boss climbing out,
   * the screen fading, the box flying to the HUD. */
  cardOut: 260,
  tapeDrop: 520,
  boxOpen: 500,
  /** The box dropping to the boss's feet, ms, and where it stops: its centre this far below the
   * feet's bottom, as a share of the box's size. */
  down: 420,
  stand: 0.1,
  /** Where the cut-outs start, below the box's centre (share of its size), and how far above the
   * rim the walls still hide them, px (so the rim's line stays whole). */
  mouth: 0.23,
  rim: 6,
  /** Each cut-out of the boss flying out of the box, and the gap between one and the next. */
  partOut: 620,
  partGap: 120,
  /** The boss's parts, in the order they come out. */
  parts: ['s-bodyback', 's-body', 's-feet', 's-arm1', 's-arm2', 's-head'],
  /** A part starts this small, inside the box, and turns this much (deg) on the way. */
  partFrom: 0.15,
  partSpin: 40,
  /** How high above its place a part arcs, px. */
  partArc: 60,
  fly: 620,
  /** The box's arc on its way to the HUD, px. */
  flyArc: 60,
};
// ----------------------------------------------------------------------------------------------

export type Box = [cx: number, cy: number, w: number, h: number, deg: number];

/** The start screen as laid out in Figma (file 3DtyjyKESYh1TX4d7lsra2, frame 2092:4487), on a
 * 393 x 852 card scaled to fit the screen: each piece is its centre, size and tilt, px and deg. */
export const INTRO_LAYOUT = {
  size: [393, 852] as [number, number],
  /** The game's name on the start screen. */
  title: 'PAPERCUTS',
  date: [196, 48.5, 150, 17, -0.98] as Box,
  titleBox: [197, 95, 374, 78, -0.98] as Box,
  /** "Today's boss", over the box. */
  bossLabel: [307, 208, 190, 18, -2] as Box,
  /** Where the 3D box stands (unrotated; its tilt is added to the box's pose), and the tilt. */
  box: [199.3, 297.5, 260, 216.6, 0] as Box,
  boxRoll: 6.45,
  /** The tape with the boss's name: a 3-cell washi strip (Print=Stripes), and the name on it. */
  tape: [230, 306, 402, 156, -7.39] as Box,
  name: [233.6, 303.5, 315, 51, -9.75] as Box,
  /** The turns badge: its blob (in the theme's accent) and the text on it. */
  blob: [73.8, 227.2, 95.668, 80.305, -9.26] as Box,
  blobSkew: -3.33,
  turns: [73.7, 227, 75.4, 50, -10.07] as Box,
  /** Values and their labels: health, cuts per turn, difficulty; and the two hand-drawn rules. */
  values: [[71, 457, 102, 34, 4], [174, 455, 50, 34, -3], [324, 455, 120, 34, -4]] as Box[],
  labels: [[71, 488, 102, 16, 0], [192, 488, 124, 16, 0], [324, 488, 120, 16, 0]] as Box[],
  rules: [[126, 467, 8, 66, 0], [260, 467, 8, 66, 0]] as Box[],
  /** The 3D scissors (open) by the cuts per turn, and how they lie (radians added to their pose). */
  scissors: [216, 447, 40, 40, 0] as Box,
  scissorsPose: { tilt: 0.15, spin: 0.25, roll: 1.95 },
  /** The two tips: their black scraps (left, top, w, h) and the text on them. */
  tipScraps: [[22, 538, 172, 84], [212, 528, 162, 96]] as [number, number, number, number][],
  tips: [[108, 575, 136, 50, -4], [293, 582, 122, 50, 3.19]] as Box[],
  /** START: the scribbled loop's box (left, top, w, h), the words inside it and the hold hint under it. */
  startBox: [2, 636, 389, 210] as [number, number, number, number],
  startText: [197, 744, 278, 50, -4.31] as Box,
  startHint: [197, 831, 170, 18, -4.31] as Box,
  /** The accent (the turns badge): the first of the day's hues, in its medium tone, that is not
   * the page's, nor the tape's red, nor brown, and that black text reads on (contrast ratio). */
  accentSkip: ['red', 'brown'] as Hue[],
  accentContrast: 4.5,
};

/** The day's accent colour for the start screen. */
export function introAccent(s: Scheme) {
  const lum = (hex: string) => {
    const [r, g, b] = [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16) / 255).map((c) => (c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4));
    return 0.2126 * r! + 0.7152 * g! + 0.0722 * b!;
  };
  const ink = lum('#070202');
  const pick = [...s.theme, ...s.hues].find((h) =>
    h !== s.lead && !INTRO_LAYOUT.accentSkip.includes(h) && (lum(PALETTE[h].medium) + 0.05) / (ink + 0.05) >= INTRO_LAYOUT.accentContrast);
  return PALETTE[pick ?? 'orange'].medium;
}

export const at = ([cx, cy, w, h, deg]: Box, extra = '') =>
  `left:${(cx - w / 2).toFixed(2)}px;top:${(cy - h / 2).toFixed(2)}px;width:${w}px;height:${h}px;transform:rotate(${deg}deg)${extra}`;

/** Shrinks a line (or a block) of text until it fits its box. */
export function fit(el: HTMLElement, min = 8) {
  let px = parseFloat(getComputedStyle(el).fontSize);
  while (px > min && (el.scrollWidth > el.clientWidth + 1 || el.scrollHeight > el.clientHeight + 1)) {
    px -= 0.5;
    el.style.fontSize = `${px}px`;
  }
}

/** The card's scale: as big as the screen allows. */
export function scaleCard() {
  const [w, h] = INTRO_LAYOUT.size;
  document.documentElement.style.setProperty('--intro-k', String(Math.min(innerWidth / w, innerHeight / h)));
}

/** Shows the start screen for the game in play; resolves when the player starts. */
export function showIntro(): Promise<void> {
  const layer = $('.intro');
  if (new URLSearchParams(location.search).get(INTRO.param) === '0') {
    layer.classList.remove('on');
    return Promise.resolve();
  }
  const { T, game } = S;
  const ch = game.challenge;
  const d = ch.difficulty;
  const L = INTRO_LAYOUT;
  const m = /^(\d{4})-(\d\d)-(\d\d)$/.exec(ch.date);
  const date = m ? `${m[3]}.${m[2]}.${m[1]}` : T.practice;
  const values = [String(ch.hp), String(d.cuts), T.diff[d.id]];
  const labels = [T.introHp, T.introCuts, T.introDiff];
  const [sx, sy, sw, sh] = L.startBox;
  layer.innerHTML = `
    <div class="intro-card">
      <p class="ic date" style="${at(L.date)}">${T.introKicker(date)}</p>
      <h1 class="ic title fit" style="${at(L.titleBox)}">${L.title}</h1>
      <p class="ic bosslbl fit" style="${at(L.bossLabel)}">${T.introBoss}</p>
      <i class="intro-scis" style="${at(L.scissors)}"></i>
      <i class="intro-box" style="${at(L.box)}"></i>
      ${values.map((v, i) => `<b class="ic val fit" style="${at(L.values[i]!)}">${v}</b>`).join('')}
      ${labels.map((v, i) => `<span class="ic lbl fit" style="${at(L.labels[i]!)}">${v}</span>`).join('')}
      ${L.rules.map((r, i) => `<svg class="ic rule" style="${at(r)}" viewBox="0 0 ${r[2]} ${r[3]}" aria-hidden="true"><path d="${roughLine([r[2] / 2, 1], [r[2] / 2, r[3] - 1], rngOf(`rule${i}`), 0.7)}" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round"/></svg>`).join('')}
      ${L.tipScraps.map(([x, y, w, h], i) => `<i class="ic scrap" style="left:${x}px;top:${y}px;width:${w}px;height:${h}px">${i ? tip2 : tip1}</i>`).join('')}
      ${T.introTips.map((t, i) => `<p class="ic tip fit" style="${at(L.tips[i]!)}">${t}</p>`).join('')}
      <button class="start" style="left:${sx}px;top:${sy}px;width:${sw}px;height:${sh}px" aria-label="${T.startGame}">
        <i class="startloop">${loop}</i>
        <span class="ic fit" style="${at([L.startText[0] - sx, L.startText[1] - sy, L.startText[2], L.startText[3], L.startText[4]])}">${T.startGame}</span>
        <span class="ic hint fit" style="${at([L.startHint[0] - sx, L.startHint[1] - sy, L.startHint[2], L.startHint[3], L.startHint[4]])}">${T.endSub}</span>
      </button>
    </div>`;
  // what stands in front of the 3D box: the tape with the boss's name, and the turns badge
  document.querySelector('.intro-front')?.remove();
  const front = document.createElement('div');
  front.className = 'intro-front';
  front.innerHTML = `
    <div class="intro-card">
      <div class="intro-tape">
        <svg class="ic" style="${at(L.tape)}" viewBox="-2 -9 304 118" aria-hidden="true">${tapeSvg(1, [[0, 0], [1, 0], [2, 0]], 'stripes')}</svg>
        <b class="ic name fit" style="${at(L.name)}">${ch.name}</b>
      </div>
      <div class="intro-badge">
        <i class="ic blob" style="${at(L.blob, ` skewX(${L.blobSkew}deg)`)}">${blob}</i>
        <b class="ic turns" style="${at(L.turns, ` skewX(${L.blobSkew - 0.29}deg)`)}"><span class="n">${d.rounds}</span><span class="t">${T.introTurns}</span></b>
      </div>
    </div>`;
  app().append(front);
  scaleCard();
  addEventListener('resize', scaleCard);
  layer.classList.add('on');
  app().classList.add('introing', 'hideboss');
  for (const el of document.querySelectorAll<HTMLElement>('.intro .fit, .intro-front .fit')) fit(el);
  // the HUD's box sits here, shut, until START, tilted as drawn
  setHudIcons(false);
  const box = hudBox();
  const pose = box ? { ...box.pose } : null;
  if (box) {
    box.visible = true;
    box.anchor = $('.intro-box');
    box.pose = { ...pose!, roll: pose!.roll + (L.boxRoll * Math.PI) / 180 };
    box.hold('close');
  }
  // the scissors by the cuts per turn: open, gone with the card
  const scis = icons3dReady() ? addIcon('scissors', { anchor: $('.intro-scis'), clip: 'open' }) : null;
  if (scis) {
    const p = scis.pose, o = L.scissorsPose;
    scis.pose = { tilt: p.tilt + o.tilt, spin: p.spin + o.spin, roll: p.roll + o.roll };
    scis.hold('open');
  }
  return new Promise((done) => {
    const start = $<HTMLButtonElement>('.intro .start');
    holdButton(start, {
      tilt: 0,
      onDone: () => void go().then(done),
      onTap: () => void play(start, [{ transform: 'rotate(0)' }, { transform: 'rotate(-2deg)' }, { transform: 'rotate(2deg)' }, { transform: 'rotate(0)' }], { duration: 300 }),
    });
  });

  async function go() {
    removeEventListener('resize', scaleCard);
    layer.classList.add('go');
    front.classList.add('go');
    if (scis) setTimeout(() => scis.remove(), INTRO.cardOut);
    void play(front.querySelector('.intro-tape')!, [{ transform: 'none' }, { transform: 'translate(10px, 260px) rotate(24deg)', opacity: 0 }], { duration: reduced ? 1 : INTRO.tapeDrop, easing: 'cubic-bezier(.5,0,.9,.6)', fill: 'forwards' }).then(() => front.remove());
    await wait(INTRO.cardOut);
    if (box) void box.play('open');
    await wait(INTRO.boxOpen * 0.6);
    if (box && !reduced) await dropBox(box);
    const uncover = box && !reduced ? behindFront(box) : null;
    await bossOut(box);
    // the box goes down to its place in the HUD, and the game shows behind
    layer.classList.add('fade');
    if (box) {
      box.pose = pose!;
      box.anchor = $('.box .boxart');
      await box.glide(INTRO.fly, INTRO.flyArc);
    }
    uncover?.();
    app().classList.remove('introing');
    layer.classList.remove('on', 'go', 'fade');
    setHudIcons(true);
    repaintSoon(0);
  }
}

const app = () => $('.intro').parentElement!;

/** The box drops from the start screen to where the boss's feet will be. */
async function dropBox(box: Icon3D) {
  const feet = app().querySelector('.creature-wrap .creature .part.s-feet');
  const from = $('.intro-box').getBoundingClientRect();
  if (!feet) return;
  const size = Math.min(from.width, from.height);
  const y = feet.getBoundingClientRect().bottom + size * INTRO.stand;
  box.anchor = null;
  box.rect = { x: from.left, y: y - from.height / 2, w: from.width, h: from.height };
  await box.glide(INTRO.down);
}

/** Draws the boss over the box, with the box's near walls cut out of it, following the box as it
 * moves. Returns the way back to the usual layers. */
function behindFront(box: Icon3D): () => void {
  const stage = $<HTMLElement>('.stage');
  stage.classList.add('emerging');
  let raf = 0;
  const cut = () => {
    raf = requestAnimationFrame(cut);
    const f = box.front();
    if (!f) return;
    const s = stage.getBoundingClientRect();
    const pts = f.map(([x, y], i) => `${(x - s.left).toFixed(1)} ${(y - s.top - (i < 3 ? INTRO.rim : 0)).toFixed(1)}`);
    stage.style.clipPath = `path(evenodd, "M-2000 -2000H3000V3000H-2000Z M${pts.join('L')}Z")`;
  };
  cut();
  return () => {
    cancelAnimationFrame(raf);
    stage.classList.remove('emerging');
    stage.style.clipPath = '';
  };
}

/** The boss's cut-outs come out of the box one by one and land in their places. */
async function bossOut(box: Icon3D | null) {
  const a = app();
  const svg = a.querySelector<SVGSVGElement>('.creature-wrap .creature');
  a.classList.remove('hideboss');
  if (!svg || reduced) return;
  // the box where it is now (or the start screen's, with no 3D)
  const b = box?.last, k = $('.intro-box').getBoundingClientRect();
  const mouth = b ? { x: b.x + b.w / 2, y: b.y + b.h * (0.5 + INTRO.mouth) } : { x: k.left + k.width / 2, y: k.top + k.height * 0.45 };
  const sr = svg.getBoundingClientRect();
  const unit = (svg.viewBox.baseVal?.width || sr.width) / sr.width;   // screen px -> svg units
  const parts = INTRO.parts.map((c) => svg.querySelector<SVGGElement>(`.part.${c}`)).filter((p): p is SVGGElement => !!p);
  const labels = [...svg.querySelectorAll<SVGGElement>('.dymo')];
  for (const l of labels) l.style.opacity = '0';
  const runs = parts.map((p, i) => {
    const r = p.getBoundingClientRect();
    const dx = (mouth.x - (r.left + r.width / 2)) * unit, dy = (mouth.y - (r.top + r.height / 2)) * unit;
    const up = INTRO.partArc * unit, spin = (i % 2 ? -1 : 1) * INTRO.partSpin;
    return play(p, [
      { transform: `translate(${dx}px, ${dy}px) scale(${INTRO.partFrom}) rotate(${spin}deg)`, opacity: 1 },
      { transform: `translate(${dx * 0.55}px, ${dy * 0.55 - up}px) scale(0.7) rotate(${-spin * 0.3}deg)`, offset: 0.55 },
      { transform: 'none' },
    ], { duration: INTRO.partOut, delay: i * INTRO.partGap, easing: 'cubic-bezier(.3,.7,.4,1.15)', fill: 'backwards' });
  });
  await Promise.all(runs);
  for (const l of labels) {
    l.style.opacity = '';
    void play(l, [{ opacity: 0 }, { opacity: 1 }], { duration: 250 });
  }
}

// for tuning from the console (dev only)
if (import.meta.env.DEV) Object.assign(window, { INTRO });
