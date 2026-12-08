// The creature's side of the screen: the paper puppet and its face, its HP (a strip of its own
// red tape), the parts-left dots, damage pops, and ripped parts rolled up as paper balls at the
// screen edges. Renders from S.view, so damage and rips land when each word hits.
import type { PartSlot } from '../core/daily';
import { BIG_HIT_AT, FACE, MOODS, MOTION, REACTIONS, type Expression, type MoodDef, type Mood, type Move, type Reaction } from './boss-config';
import { Rng, hashSeed } from '../core/rng';
import { ballSvg, creatureSvg, cutoutOf, type PartView } from './creature';
import { $, app } from './dom';
import { partMark } from './icons';
import { drawPattern } from './patterns';
import { flash, getSpeed, MS, play, reduced, wait } from './motion';
import * as sfx from './sfx';
import { S } from './state';

const balls = new Map<PartSlot, HTMLElement>();
/** The puppet's markup as last drawn: unchanged markup isn't redrawn, so the idle motion runs on. */
let drawn = '';

/** Where each ripped part comes to rest: a third of the ball peeks in from the page edge. */
const BALL_REST: Record<PartSlot, { side: 'left' | 'right'; top: number; rot: number }> = {
  head: { side: 'right', top: 4, rot: 20 },
  body: { side: 'left', top: 22, rot: -35 },
  arm1: { side: 'left', top: 52, rot: 60 },
  arm2: { side: 'right', top: 34, rot: -50 },
  feet: { side: 'left', top: 78, rot: 15 },
};

export function resetStage() {
  $('.balls').innerHTML = '';
  $('.pops').innerHTML = '';
  balls.clear();
  drawn = '';
  reaction = null;
  forced = null;
  mood = forcedMood ?? dailyMood();
  motionVars();
  if (!blinking) blinkLoop();
}

// ---------- personality (MOODS in boss-config.ts) ----------

let mood: Mood = 'calm';
let forcedMood: Mood | null = null;

/** The day's boss draws its personality from the day's seed. */
export function dailyMood(): Mood {
  const rng = new Rng(hashSeed(`mood:${S.game.challenge.seed}`));
  const all = Object.entries(MOODS) as [Mood, MoodDef][];
  let r = rng.next() * all.reduce((t, [, d]) => t + d.weight, 0);
  for (const [k, d] of all) if ((r -= d.weight) < 0) return k;
  return all[0]![0];
}

/** Holds one personality (null: back to the day's). */
export function forceMood(m: Mood | null) {
  forcedMood = m;
  mood = m ?? dailyMood();
  motionVars();
}

/** MOTION (boss-config.ts), shaped by the boss's personality, as custom properties: style.css
 * animates the parts with them. */
function motionVars() {
  const m = MOTION;
  const d: MoodDef = MOODS[mood];
  const k = (mv: Move) => {
    const p = d.parts?.[mv] ?? {};
    return {
      amp: d.amp * (p.amp ?? 1),
      ms: (base: number) => `${Math.round(base / (d.speed * (p.speed ?? 1)))}ms`,
      steps: (base: number) => Math.max(2, p.steps ?? d.steps ?? base),
    };
  };
  const h = k('head'), b = k('body'), sw = k('swing'), wv = k('wave'), ft = k('feet');
  const vars: Record<string, string | number> = {
    'head-deg': `${m.head.deg * h.amp}deg`, 'head-lift': `${m.head.lift * h.amp}px`, 'head-squash': m.head.squash * h.amp, 'head-ms': h.ms(m.head.ms), 'head-steps': h.steps(m.head.steps),
    'body-scale': m.body.scale * b.amp, 'body-lean': `${m.body.lean * b.amp}deg`, 'body-ms': b.ms(m.body.ms), 'body-steps': b.steps(m.body.steps),
    'swing-deg': `${m.swing.deg * sw.amp}deg`, 'swing-ms': sw.ms(m.swing.ms), 'swing-steps': sw.steps(m.swing.steps),
    'wave-deg': `${m.wave.deg * wv.amp}deg`, 'wave-ms': wv.ms(m.wave.ms), 'wave-steps': wv.steps(m.wave.steps),
    'feet-deg': `${m.feet.deg * ft.amp}deg`, 'feet-hop': `${m.feet.hop * ft.amp}px`, 'feet-ms': ft.ms(m.feet.ms), 'feet-steps': ft.steps(m.feet.steps),
    squash: m.squash.scale, 'squash-ms': `${m.squash.ms}ms`,
    flail: `${m.flail.deg}deg`, 'flail-ms': `${m.flail.ms}ms`,
    jolt: `${m.jolt.deg}deg`, 'jolt-ms': `${m.jolt.ms}ms`,
    'shiver-px': `${d.shiver?.px ?? 0}px`, 'shiver-ms': `${d.shiver?.ms ?? 100}ms`,
  };
  const el = $<HTMLElement>('.creature-wrap');
  for (const [key, v] of Object.entries(vars)) el.style.setProperty(`--${key}`, String(v));
  el.classList.toggle('shiver', !!d.shiver);
  el.dataset.mood = mood;
}

// ---------- the face ----------
// The resting face follows the fight; game moments (REACTIONS) pull a face on top of it for a
// while; now and then it blinks. Every expression is already drawn on the head (creature.ts), so
// changing face only switches which one is on.

let reaction: { expr: Expression; until: number } | null = null;
let reactTimer = 0;
/** Prototype settings can hold one face, to look at the art. */
let forced: Expression | null = null;
let blinking = false;

function restingFace(): Expression {
  const v = S.view;
  if (v.status === 'won') return 'dead';
  if (v.status === 'lost') return 'laugh';
  if (v.aiming) return 'grin';
  if (v.hp / S.game.maxHp < FACE.worriedBelow) return 'worried';
  if (S.selected && !S.busy) return 'look';
  return 'neutral';
}

export function currentFace(): Expression {
  if (forced) return forced;
  if (reaction && performance.now() < reaction.until) return reaction.expr;
  return restingFace();
}

function applyFace() {
  const svg = app.querySelector('.creature');
  if (!svg || !S.view) return;
  const expr = currentFace();
  svg.setAttribute('data-expr', expr);
  // head torn off: the spare face on the body takes over
  svg.classList.toggle('headless', !(S.view.attached.get('head') ?? true));
  for (const g of svg.querySelectorAll('.face .ex')) g.classList.toggle('on', g.classList.contains(`ex-${expr}`));
}

/** A game moment pulls a face for a while (REACTIONS in boss-config.ts). */
export function react(kind: Reaction) {
  const r = REACTIONS[kind];
  const ms = r.ms / getSpeed();
  reaction = { expr: r.expr, until: performance.now() + ms };
  applyFace();
  clearTimeout(reactTimer);
  reactTimer = window.setTimeout(applyFace, ms + 20);
}

/** Holds one face (null: back to the game's). */
export function forceFace(e: Expression | null) {
  forced = e;
  applyFace();
}

function blinkLoop() {
  blinking = true;
  const { min, max, ms, during } = MOTION.blink;
  const often = (MOODS[mood] as MoodDef).blink ?? 1;
  setTimeout(() => {
    const svg = app.querySelector('.creature');
    if (svg && during.includes(currentFace())) {
      svg.classList.add('blinking');
      setTimeout(() => svg.classList.remove('blinking'), ms);
    }
    blinkLoop();
  }, (min + Math.random() * (max - min)) / often);
}

function hint(word: string) {
  if (S.showWords) return word;
  const n = S.game.hintLetters(word);
  return word.slice(0, n) + '·'.repeat(word.length - n);
}

// --- the HP bar's print --------------------------------------------------------------------------
/** The bar wears the same pattern as the cutout behind the boss, at the same size on screen; it is
 * scaled down only if fewer than this many of the pattern's cells would fit the bar's height. */
export const HP = { rows: 1.4, w: 400, h: 30 };
let printed = '';

function paintHp() {
  const parts = S.game.challenge.parts;
  const svg = app.querySelector<SVGSVGElement>('.creature-wrap .creature');
  const vb = svg?.viewBox.baseVal;
  const r = svg?.getBoundingClientRect();
  if (!vb || !r?.width) return;
  const { pat, k } = cutoutOf(parts);
  const key = `${S.game.challenge.seed}:${pat.bg}:${pat.ink}:${parts.map((p) => p.word).join()}`;
  if (key === printed) return;
  printed = key;
  const unit = Math.min(r.width / vb.width, r.height / vb.height); // creature units -> screen px
  const sc = Math.min(k * unit, HP.h / (pat.settings.cell * HP.rows));
  $('.hpfill').innerHTML = `<rect width="${HP.w}" height="${HP.h}" fill="${pat.bg}"/><g transform="scale(${sc.toFixed(4)})">${drawPattern(pat.settings, HP.w / sc, HP.h / sc, pat.ink, pat.accent)}</g>`;
}

export function renderStage() {
  const v = S.view;
  const g = S.game;
  // arms go up right before the tape lands (while next round's tape only shows as a plan, they
  // keep their idle move, so the boss's personality shows)
  const aiming = v.status === 'playing' && v.aiming;
  const views: PartView[] = g.parts.map((p) => {
    const on = v.attached.get(p.slot) ?? p.attached;
    return {
      slot: p.slot,
      attached: on,
      ripping: false,
      aiming: aiming && on && (p.slot === 'arm1' || p.slot === 'arm2'),
      // a ripped part is gone from the figure (it's a paper ball at the edge now)
      label: on ? hint(p.word) : '',
    };
  });
  const svg = creatureSvg(g.challenge.parts, views);
  if (svg !== drawn) $('.creature-wrap').innerHTML = drawn = svg;
  $('.creature-wrap').classList.toggle('aiming', v.aiming);
  applyFace();
  paintHp();
  const pct = (v.hp / g.maxHp) * 100;
  $<HTMLElement>('.hpbar i').style.width = `${pct}%`;
  $<HTMLElement>('.hpbar s').style.width = `${pct}%`;
  $('.hpnum').textContent = `HP ${v.hp}`;
  $('.dots').innerHTML = g.parts.map((p) => partMark(v.attached.get(p.slot) ?? p.attached)).join('');
  for (const p of g.parts) if (!(v.attached.get(p.slot) ?? true) && !balls.has(p.slot)) ballEl(p.slot);
}

export function pop(text: string, cls: string) {
  const el = document.createElement('div');
  el.className = `pop ${cls}`;
  el.textContent = text;
  el.style.left = `${32 + Math.random() * 36}%`;
  $('.pops').appendChild(el);
  setTimeout(() => el.remove(), 1400);
}

/** A word lands: recoil, red flush, arms up, head back, a wince, the damage number. */
export function hit(damage: number, cls: string) {
  pop(`−${damage}`, cls);
  react(damage >= BIG_HIT_AT ? 'bigHit' : 'hit');
  void flash($('.creature-wrap'), 'hit', Math.max(450, MOTION.flail.ms, MOTION.jolt.ms, MOTION.squash.ms));
}

function ballEl(slot: PartSlot) {
  const p = S.game.challenge.parts.find((x) => x.slot === slot)!;
  const rest = BALL_REST[slot];
  const el = document.createElement('div');
  el.className = `ballwrap ${rest.side}`;
  el.style.cssText = `top:${rest.top}%;--rot:${rest.rot}deg`;
  el.innerHTML = ballSvg(p, S.game.challenge.parts);
  $('.balls').appendChild(el);
  balls.set(slot, el);
  return el;
}

/** The part crumples where it hangs, then rolls out to rest half off the screen. */
export async function ripPart(slot: PartSlot, word: string, quiet = false) {
  const part = app.querySelector(`.creature .s-${slot}`)?.getBoundingClientRect();
  S.view.attached.set(slot, false);
  renderStage(); // the part leaves the figure (renderStage also makes its ball, at rest)
  sfx.rip();
  if (!quiet) {
    pop(`${word}!`, 'rip');
    react('rip');
  }
  const el = balls.get(slot);
  if (!el || !part || reduced) return;
  const to = el.getBoundingClientRect();
  const dx = part.left + part.width / 2 - (to.left + to.width / 2);
  const dy = part.top + part.height / 2 - (to.top + to.height / 2);
  const s = Math.max(0.8, Math.min(2.2, Math.max(part.width, part.height) / to.width));
  const rot = BALL_REST[slot].rot;
  void play(
    el,
    [
      { transform: `translate(${dx}px, ${dy}px) scale(${s * 1.15}, ${s * 0.85}) rotate(0deg)`, opacity: 0.4 },
      { transform: `translate(${dx}px, ${dy}px) scale(${s * 0.55}) rotate(-25deg)`, opacity: 1, offset: 0.22 },
      { transform: `translate(${dx * 0.45}px, ${dy * 0.45 - 40}px) scale(0.95) rotate(${rot - 200}deg)`, offset: 0.62 },
      { transform: `translate(0, 0) scale(1.08, 0.92) rotate(${rot - 15}deg)`, offset: 0.86 },
      { transform: `translate(0, 0) scale(1) rotate(${rot}deg)` },
    ],
    { duration: MS.rip, easing: 'cubic-bezier(.3,.6,.4,1)' },
  );
  // the next step can start once it's balled up and on its way
  await wait(MS.rip * 0.45);
}

/**
 * Won: X eyes for a beat, then whatever is left of the creature crumples, part by part, in quick
 * succession, the part with the face last.
 */
export async function crumpleRest() {
  reaction = null;
  applyFace();
  await wait(MOTION.ko);
  const last = (s: PartSlot) => (s === 'head' ? 2 : s === 'body' ? 1 : 0);
  for (const p of [...S.game.parts].sort((a, b) => last(a.slot) - last(b.slot))) {
    if (!(S.view.attached.get(p.slot) ?? false)) continue;
    void ripPart(p.slot, p.word, true);
    await wait(170);
  }
  await wait(MS.rip * 0.7);
}

/** Lost: the creature has a laugh. */
export function laugh() {
  reaction = null;
  applyFace();
  return flash($('.creature-wrap'), 'laugh', 1100);
}

// ---------- tape: the creature's side of taping and untaping ----------

/** Where a strip of tape leaves the creature from: one of its hands (alternating), or its middle. */
let throwHand = 0;
export function tapeOrigin(): { x: number; y: number } {
  const arms = (['arm1', 'arm2'] as PartSlot[]).filter((s) => S.view.attached.get(s) ?? true);
  const slot = arms.length ? arms[throwHand++ % arms.length] : undefined;
  const el = (slot && app.querySelector(`.creature .s-${slot}`)) || app.querySelector('.creature-wrap');
  const r = el!.getBoundingClientRect();
  return { x: r.left + r.width / 2, y: r.top + r.height * 0.55 };
}

/** It slaps a strip down: arms swing from behind its head down at the board, body lunges, grin. */
export function tapeThrow() {
  react('tape');
  void flash($('.creature-wrap'), 'throw', MS.tapeFly * 0.8);
}

/** A strip of its tape is torn off: it lunges after it, flailing, then shudders (shocked face). */
export function tapeTorn() {
  react('tear');
  void flash($('.creature-wrap'), 'untape', 640);
}

/** Its tape lost its glue: it droops, shoulders down, and shakes its head (worried face). */
export function tapeUnglued() {
  react('unglued');
  void flash($('.creature-wrap'), 'sulk', 900);
}

/** The turn ends and new letters pour in: it hops on the spot, grinning. */
export function newRound() {
  react('round');
  if (!reduced) void flash($('.creature-wrap'), 'hop', 640);
}

/** The stage and the board jolt (a big hit). Not #app itself: the effects layer is fixed inside it. */
export function shake(px = 6) {
  if (reduced) return;
  for (const el of [$('.stage'), $('.boardwrap')]) void play(el, [{ transform: 'none' }, { transform: `translate(${-px}px, ${px * 0.5}px) rotate(-0.4deg)` }, { transform: `translate(${px * 0.7}px, ${-px * 0.3}px) rotate(0.3deg)` }, { transform: `translate(${-px * 0.3}px, 0)` }, { transform: 'none' }], { duration: 300, easing: 'cubic-bezier(.3,.7,.4,1)' });
}
