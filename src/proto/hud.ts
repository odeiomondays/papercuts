// Everything around the board: the boss's name, the tape's slip (tapebox.ts), the cuttings box, the scissors
// (cuts left), the turn tally, the hold-to-end button, and (hidden in this layout) the help line
// and history; the result card and the prototype settings. Renders from S.view.
import type { GameEvent } from '../core/game';
import { EXPRESSIONS, MOODS, type Expression, type Mood } from './boss-config';
import { $ } from './dom';
import { icon } from './icons';
import { rngOf, roughRect, tallySvg } from './rough';
import { addIcon, icons3dReady, type Icon3D, type Pose } from './icons3d';
import { forcedMotion, play, reduced, setForcedMotion, systemReduced } from './motion';
import * as sfx from './sfx';
import { S } from './state';
import { renderTapeBox, resetTapeBox } from './tapebox';
import { holdButton } from './hold';

interface Handlers {
  onEnd: () => void;
  onRestart: () => void;
}

let prev = { actions: -1, round: -1 };
let resultShown = false;

export function initHud(h: Handlers) {
  $('.mute').addEventListener('click', () => {
    sfx.setMuted(!sfx.isMuted());
    renderHud();
  });
  initHold(h.onEnd);
  // result card buttons (the card is re-created per game)
  $('.result-layer').addEventListener('click', (e) => {
    const b = (e.target as HTMLElement).closest('button');
    if (b?.classList.contains('again')) h.onRestart();
    if (b?.classList.contains('copy')) void navigator.clipboard?.writeText(shareText());
  });
}

export function resetHud() {
  prev = { actions: -1, round: -1 };
  resetTapeBox();
  resultShown = false;
  $('.result-layer').innerHTML = '';
  $('.result-layer').classList.remove('on');
}

// --- 3D icons in the HUD -------------------------------------------------------------------------
/** Each pair of scissors lies a little differently (turn, tilt, roll; radians added to the
 * default pose); all are the same size. */
export const HUD3D = {
  scissors: [
    { tilt: 0.15, spin: 0.25, roll: 0.35 },
    { tilt: -0.2, spin: -0.3, roll: 0.12 },
    { tilt: 0.25, spin: 0.4, roll: -0.08 },
    { tilt: -0.1, spin: -0.1, roll: 0.25 },
    { tilt: 0.1, spin: 0.3, roll: 0.0 },
  ] as Pose[],
  /** The cuttings box in the HUD: open, so letters can go in and out. */
  box: { clip: 'open' },
};

const scis: { icon: Icon3D; left: boolean }[] = [];
let box3d: Icon3D | null = null;

/** The HUD's box (the intro flies it in from the start screen). */
export function hudBox(): Icon3D | null {
  renderBox3d();
  return box3d;
}

/** Hide or show the HUD's 3D icons (hidden under the start screen). */
export function setHudIcons(on: boolean) {
  renderBox3d();
  if (box3d) box3d.visible = on;
  for (const s of scis) s.icon.visible = on;
  hudIconsOn = on;
  // the count stands inside the box (3D), only once the box is in its place
  box3d?.setLabel(on && boxCount !== null ? String(boxCount) : null);
}
let hudIconsOn = true;
let boxCount: number | null = null;

function renderBox3d() {
  if (box3d || !icons3dReady()) return;
  box3d = addIcon('shoebox', { anchor: $('.box .boxart'), clip: HUD3D.box.clip });
  box3d.visible = hudIconsOn;
  if (hudIconsOn && boxCount !== null) box3d.setLabel(String(boxCount));
}

function renderScissors(n: number, left: number) {
  const cuts = $('.cuts');
  while (cuts.children.length < n) cuts.append(Object.assign(document.createElement('i'), { className: 'scis' }));
  while (cuts.children.length > n) cuts.lastElementChild!.remove();
  if (!icons3dReady()) return;
  [...cuts.children].forEach((el, i) => {
    const on = i < left;
    let s = scis[i];
    if (!s) {
      const d = HUD3D.scissors[i % HUD3D.scissors.length]!;
      const icon = addIcon('scissors', { anchor: () => (cuts.children[i] ?? null), clip: on ? 'open' : 'close' });
      icon.pose = { tilt: icon.pose.tilt + d.tilt, spin: icon.pose.spin + d.spin, roll: icon.pose.roll + d.roll };
      icon.visible = hudIconsOn;
      s = scis[i] = { icon, left: on };
    } else if (s.left !== on) {
      // a spent pair snaps shut; a new round opens them again, one after another
      if (reduced) s.icon.hold(on ? 'open' : 'close');
      else if (on) setTimeout(() => void s!.icon.play('open'), Math.max(0, i - prev.actions) * 70);
      else void s.icon.play('close');
      s.left = on;
    }
    el.classList.toggle('spent', !on);
  });
}

/** The boss's name, hand-lettered (once per game). */
export function renderName() {
  const { T } = S;
  const ch = S.game.challenge;
  const m = /^(\d{4})-(\d\d)-(\d\d)$/.exec(ch.date);
  const date = m ? `${m[3]}.${m[2]}.${m[1]}` : T.practice;
  $('.issue').textContent = T.issue(String(ch.seed % 1000).padStart(3, '0'), date);
  $('.name').textContent = ch.name;
  $('.name').title = T.kicker(ch.theme.name, T.diff[ch.difficulty.id]);
  $('.kicker').textContent = T.kicker(ch.theme.name, T.diff[ch.difficulty.id]);
}

export function renderHud() {
  const { T, game, view: v } = S;
  const mute = $('.mute');
  mute.innerHTML = icon(sfx.isMuted() ? 'mute' : 'sound');
  mute.setAttribute('aria-label', T.sound);

  renderTapeBox();

  // the cuttings box: letters off the board, waiting for the next refill
  const box = game.boxCount(v.grid);
  const boxn = $('.boxn');
  if (boxn.textContent !== String(box)) {
    if (boxn.textContent && !reduced) void play($('.box'), [{ transform: 'scale(1)' }, { transform: 'scale(1.12) rotate(-2deg)' }, { transform: 'scale(1)' }], { duration: 300 });
    boxn.textContent = String(box);
    boxCount = box;
    if (hudIconsOn) box3d?.setLabel(String(box));
  }
  $('.box').title = T.boxTitle(box);
  $('.box').setAttribute('aria-label', T.boxTitle(box));

  // cuts left as drawn scissors: a spent pair snaps shut and fades; a new round brings them back
  // (3D: open = a cut left, shut = spent; each pair lies at its own angle, all the same size)
  const cuts = $('.cuts');
  cuts.title = T.cutsLeft(v.actionsLeft);
  $('.cuts-l').textContent = T.cutsOf(v.actionsLeft, game.cutsPerRound);
  renderScissors(Math.max(game.cutsPerRound, v.actionsLeft), v.actionsLeft);
  prev.actions = v.actionsLeft;
  renderBox3d();

  // turns as tally marks; the mark for the turn just finished inks itself on
  const round = Math.min(v.round, game.maxRounds);
  const fresh = prev.round > 0 && v.round > prev.round ? v.round - 2 : -1;
  $('.rounds').innerHTML = `${tallySvg(v.round - 1, game.maxRounds, fresh)}<span class="r-label">${T.turnsOf(round, game.maxRounds)}</span>`;
  prev.round = v.round;

  const end = $<HTMLButtonElement>('.end');
  end.disabled = S.busy || v.status !== 'playing';
  $('.end .lbl').textContent = T.endTurn;
  end.title = T.endSub;

  renderHelp();
  renderHistory();
  renderResult();
}

function renderHelp() {
  const { T, game, view: v } = S;
  let help = T.helpIdle;
  if (S.busy) help = T.busy;
  else if (v.status !== 'playing') help = v.status === 'won' ? T.helpWon : T.helpLost;
  else if (S.selected && game.letterAt(...S.selected)) {
    const [c, r] = S.selected;
    help = game.isTaped(c, r) ? T.helpGlued : game.isMovable(c, r) ? T.helpMove : T.helpCut;
  }
  const el = $('.help');
  el.textContent = help;
  el.classList.toggle('busy', S.busy);
}

// ---------- end round: held (hold.ts), so a stray tap never wastes the cuts left ----------

function initHold(onEnd: () => void) {
  holdButton($<HTMLButtonElement>('.end'), {
    can: () => !S.busy,
    onDone: onEnd,
    onTap: () => void ($('.help').textContent = S.T.holdHint),
  });
}

// ---------- history ----------

/** Turns a turn's events into history lines (newest first). */
export function logEvents(events: GameEvent[]) {
  const { T } = S;
  for (const e of events) {
    if (e.t === 'word' && e.tore != null) S.log.unshift({ text: T.toreTape(e.word), kind: 'tape' });
    else if (e.t === 'word') {
      const tag = [e.kind === 'part' ? T.partTag : e.kind === 'theme' ? T.themeTag : '', e.mono ? T.monoTag(e.word.length) : ''].filter(Boolean).join(' · ');
      S.log.unshift({ text: `${e.word} ${tag} −${e.damage}${e.chain > 1 ? ` (${T.combo(e.chain)})` : ''}`, kind: e.kind });
    } else if (e.t === 'tear' && events.some((w) => w.t === 'word' && w.tore === e.tapeId)) {
      // already logged with its word
    } else if (e.t === 'rip') S.log.unshift({ text: T.ripped(T.slot[e.slot], e.word), kind: 'part' });
    else if (e.t === 'tear') S.log.unshift({ text: T.tapeTorn, kind: 'tape' });
    else if (e.t === 'tapeOff') S.log.unshift({ text: T.tapeOff, kind: 'tape' });
    else if (e.t === 'tape') S.log.unshift({ text: T.taped(e.tapes.length), kind: 'tape' });
    else if (e.t === 'plan' && e.cells.length) S.log.unshift({ text: T.freeRoundLog, kind: 'tape' });
    else if (e.t === 'won') S.log.unshift({ text: T.won, kind: 'won' });
    else if (e.t === 'lost') S.log.unshift({ text: T.lost, kind: 'lost' });
  }
  S.log = S.log.slice(0, 12);
}

function renderHistory() {
  const latest = S.log[0];
  $('.history summary').innerHTML = `<span class="h-label">${S.T.history}</span>${latest ? `<span class="h-latest ${latest.kind}">${latest.text}</span>` : ''}`;
  $('.history .log').innerHTML = S.log.map((l) => `<li class="${l.kind}">${l.text}</li>`).join('');
}

// ---------- result ----------

export function shareText() {
  const { T, game } = S;
  const ch = game.challenge;
  const ripped = game.parts.filter((p) => !p.attached).length;
  const res = game.status === 'won' ? T.shareWon(game.round, game.maxRounds) : T.shareLost(Math.round((1 - game.hp / game.maxHp) * 100));
  return `Cutcutcut · ${ch.date} · ${T.diff[ch.difficulty.id]}\n${ch.name}: ${res} · ${T.shareParts(ripped, game.parts.length)} ✂️`;
}

/** At the end of a game, a card slides up over the board. */
function renderResult() {
  const layer = $('.result-layer');
  const show = !S.busy && S.view.status !== 'playing';
  if (!show || resultShown) {
    if (!show) layer.classList.remove('on');
    return;
  }
  resultShown = true;
  const { T } = S;
  const won = S.view.status === 'won';
  layer.innerHTML = `<div class="result ${S.view.status}" role="dialog" aria-label="${won ? T.resultWon : T.resultLost}">
      <svg class="r-frame" viewBox="0 0 360 220" preserveAspectRatio="none" aria-hidden="true"><path d="${roughRect(4, 4, 352, 212, 16, rngOf(`result:${S.game.challenge.seed}`))}" fill="none" stroke="currentColor" stroke-width="2.6" stroke-linecap="round" vector-effect="non-scaling-stroke"/></svg>
      <div class="r-kicker">${S.game.challenge.name}</div>
      <h3>${won ? T.resultWon : T.resultLost}</h3><pre>${shareText()}</pre>
      <div class="row"><button class="btn copy">${icon('copy')} ${T.copy}</button><button class="btn again">${icon('replay')} ${T.again}</button></div></div>`;
  requestAnimationFrame(() => layer.classList.add('on'));
}

// ---------- prototype settings ----------

export function renderDev(h: { onChange: () => void; onShowWords: () => void; onFace: (e: Expression | null) => void; onMood: (m: Mood | null) => void; mood: () => Mood }) {
  const { T } = S;
  $('.devbody').innerHTML = `
    <label>${T.language} <select class="lang">
      <option value="en" ${S.lang === 'en' ? 'selected' : ''}>English</option>
      <option value="pt" ${S.lang === 'pt' ? 'selected' : ''}>Português (debug)</option>
    </select></label>
    <label>${T.date} <input type="date" class="date" value="${/^\d{4}-\d\d-\d\d$/.test(S.date) ? S.date : ''}"></label>
    <label>${T.difficulty} <select class="diff">
      <option value="">${T.fromSeed}</option>
      ${(['easy', 'medium', 'hard'] as const).map((d) => `<option value="${d}" ${S.diff === d ? 'selected' : ''}>${T.diff[d]}</option>`).join('')}
    </select></label>
    <label><input type="checkbox" class="words" ${S.showWords ? 'checked' : ''}> ${T.showWords}</label>
    ${systemReduced || forcedMotion ? `<label><input type="checkbox" class="forcemotion" ${forcedMotion ? 'checked' : ''}> ${T.forceMotion}</label>` : ''}
    <label>${T.face} <select class="facepick">
      <option value="">${T.faceAuto}</option>
      ${Object.keys(EXPRESSIONS).map((e) => `<option value="${e}">${e}</option>`).join('')}
    </select></label>
    <label>${T.mood} <select class="moodpick">
      <option value="">${T.moodAuto} (${h.mood()})</option>
      ${Object.keys(MOODS).map((m) => `<option value="${m}">${m}</option>`).join('')}
    </select></label>
    <button class="btn random">${T.randomSeed}</button>`;
  // hold one expression on the creature, to check the face art (boss-config.ts)
  $<HTMLSelectElement>('.facepick').addEventListener('change', (e) => h.onFace(((e.target as HTMLSelectElement).value || null) as Expression | null));
  $<HTMLInputElement>('.forcemotion')?.addEventListener('change', (e) => setForcedMotion((e.target as HTMLInputElement).checked));
  // hold one personality, to compare how bosses move (MOODS in boss-config.ts)
  $<HTMLSelectElement>('.moodpick').addEventListener('change', (e) => h.onMood(((e.target as HTMLSelectElement).value || null) as Mood | null));
  // switching language reloads: the dictionary and the day's words change
  $<HTMLSelectElement>('.lang').addEventListener('change', (e) => {
    const p = new URLSearchParams(location.search);
    p.set('lang', (e.target as HTMLSelectElement).value);
    location.search = p.toString();
  });
  $<HTMLInputElement>('.date').addEventListener('change', (e) => {
    S.date = (e.target as HTMLInputElement).value || S.date;
    h.onChange();
  });
  $<HTMLSelectElement>('.diff').addEventListener('change', (e) => {
    S.diff = ((e.target as HTMLSelectElement).value || null) as typeof S.diff;
    h.onChange();
  });
  $<HTMLInputElement>('.words').addEventListener('change', (e) => {
    S.showWords = (e.target as HTMLInputElement).checked;
    h.onShowWords();
  });
  $('.random').addEventListener('click', () => {
    S.date = `practice-${Math.random().toString(36).slice(2, 8)}`;
    h.onChange();
  });
}
