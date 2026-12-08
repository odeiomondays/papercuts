// Playable prototype of Cutcutcut. This file wires things up: it loads the day's game, takes the
// player's taps and hands each turn to the director, which replays it on screen.
//   state.ts     game (truth) and view (what the screen shows)
//   dom.ts       page skeleton
//   board.ts     cells, pieces, strips, previews, tape
//   stage.ts     creature, HP, paper balls, damage pops
//   hud.ts       name, chips, tally, hold-to-end, help, history, result, settings
//   director.ts  plays a turn step by step;  motion.ts  timing and animation helpers
import { makeChallenge, type PartSlot } from '../core/daily';
import { Game, parseDict, type GameEvent } from '../core/game';
import { LANGS } from '../core/lang';
import * as board from './board';
import { EXPRESSIONS, MOODS, type Expression, type Mood } from './boss-config';
import { loadArt } from './creature';
import { playTurn, type Turn } from './director';
import { $, app, buildSkeleton } from './dom';
import { installPaper, setPaperTint } from './paper';
import { PALETTE } from './boss-kit';
import { loadFonts } from './fonts';
import { introAccent, showIntro } from './intro';
import { initIcons3d } from './icons3d';
import { installFps } from './fps';
import { drawPaperTextures, installPapers } from './papers';
import { setScheme } from './scheme';
import { setTapeColors } from './tape';
import * as hud from './hud';
import { setSpeed } from './motion';
import * as sfx from './sfx';
import * as stage from './stage';
import { S, syncView } from './state';
import loadingCard from './loading.html?raw';

// the loading card (already in the page where the host put it there), until the game is up
if (!document.getElementById('loading')) document.body.insertAdjacentHTML('afterbegin', loadingCard);
document.documentElement.lang = S.lang === 'pt' ? 'pt-BR' : 'en';
sfx.setMuted(S.params.get('mute') === '1');
const [dict] = await Promise.all([fetch(LANGS[S.lang].dict).then(async (r) => parseDict(await r.text())), loadArt(), loadFonts()]);

installFps();
buildSkeleton();
installPaper(document.body);
// the 3D box and scissors (a missing model only costs the icons, not the game)
await initIcons3d(app).catch((e) => console.warn('3D icons off', e));
board.initBoard(onCell);
hud.initHud({ onEnd: () => void act(() => S.game.endRound(), { kind: 'end', cost: 0 }), onRestart: () => start() });
// A tap anywhere while a turn plays out speeds it up.
app.addEventListener('pointerdown', () => S.busy && setSpeed(3), { capture: true });

function start(intro = true) {
  S.game = new Game(makeChallenge(S.date, { lang: S.lang, ...(S.diff ? { difficulty: S.diff } : {}) }), dict);
  // The day's colours: papers, the boss's pattern and its tape all follow them.
  const colors = setScheme(S.game.challenge.seed, S.game.challenge.theme.id);
  drawPaperTextures(S.game.challenge.seed);
  installPapers();
  setTapeColors(colors.tape);
  // the page wears the theme's colour: its lead hue's light tone under the paper texture
  setPaperTint(PALETTE[colors.lead].light);
  document.documentElement.style.setProperty('--theme-accent', introAccent(colors));
  S.selected = null;
  S.busy = false;
  S.tally = { cuts: 0, best: 0, bestWord: '' };
  S.log = [{ text: S.T.intro(S.T.diff[S.game.challenge.difficulty.id], S.game.challenge.theme.name), kind: 'info' }];
  board.resetBoard();
  stage.resetStage();
  hud.resetHud();
  $('.fx').innerHTML = '';
  if (import.meta.env.DEV) devSetup();
  syncView();
  hud.renderName();
  render({ first: true });
  if (intro) void showIntro();
  hud.renderDev({ onChange: () => start(false), onShowWords: () => render(), onFace: stage.forceFace, onMood: stage.forceMood, mood: stage.dailyMood });
}

function render(opts: { first?: boolean } = {}) {
  stage.renderStage();
  board.renderBoard(opts);
  hud.renderHud();
}

/** Runs a move in the rules, then replays it; input waits until the replay ends. */
async function act(run: () => GameEvent[], turn: Turn) {
  if (S.busy || S.game.status !== 'playing') return;
  S.selected = null;
  const events = run();
  if (turn.kind === 'cut') S.tally.cuts++;
  hud.logEvents(events);
  S.busy = true;
  try {
    await playTurn(events, turn);
  } finally {
    setSpeed(1);
    S.busy = false;
    syncView();
    render();
  }
}

function onCell(c: number, r: number) {
  const g = S.game;
  if (g.status !== 'playing' || S.busy) return;
  const sel = S.selected;
  if (sel) {
    const [sc, sr] = sel;
    if (sc === c && sr === r) {
      // second tap on the same piece: cut it (a taped one just lets go of the selection)
      const piece = g.letterAt(c, r);
      if (piece && g.canCut(c, r)) void act(() => g.cut(c, r), { kind: 'cut', cost: 1, pieceId: piece.id });
      else if (g.isTaped(c, r)) {
        S.selected = null;
        render();
      }
      return;
    }
    if (sc !== c && g.isMovable(sc, sr) && g.canMove(sc, c)) {
      // a tap in another column moves the selected piece there (every cell of a strip)
      const moved = g.movablePiece(sc)!.flatMap(([x, y]) => {
        const id = g.letterAt(x, y)!.id;
        const from = board.tileOf(id)?.getBoundingClientRect();
        return from ? [{ id, from }] : [];
      });
      void act(() => g.move(sc, c), { kind: 'move', cost: 1, moved });
      return;
    }
  }
  S.selected = g.letterAt(c, r) ? [c, r] : null;
  render();
}

/** Dev-only URL switches for looking at states quickly. */
function devSetup() {
  const p = S.params;
  Object.assign(window, { __game: S.game, __act: act, __render: render, __S: S, __sync: () => (syncView(), render()), __cell: onCell });
  // ?skip=N ends N rounds at the start
  for (let i = 0; i < Number(p.get('skip') ?? 0); i++) S.game.endRound();
  // ?sel=c,r starts with a piece selected
  const sel = p.get('sel')?.split(',').map(Number);
  if (sel?.length === 2) S.selected = [sel[0]!, sel[1]!];
  // ?rip=head,arm1 detaches parts
  for (const s of p.get('rip')?.split(',') ?? []) {
    const part = S.game.parts.find((x) => x.slot === (s as PartSlot));
    if (part) part.attached = false;
  }
  // ?face=pain holds one expression
  const face = p.get('face');
  if (face && face in EXPRESSIONS) stage.forceFace(face as Expression);
  // ?mood=nervous holds one personality
  const mood = p.get('mood');
  if (mood && mood in MOODS) stage.forceMood(mood as Mood);
}

start();
// the game is up: the loading card fades away
const loading = document.getElementById('loading');
loading?.classList.add('out');
setTimeout(() => loading?.remove(), 400);
