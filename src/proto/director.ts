// Replays a turn on screen, one step at a time, from the events the rules emitted.
//
// The rules resolve a whole turn at once (cut, fall, words, chains, end of round). The director
// walks S.view through it in order and awaits each step's animation:
//   the cut piece snips off -> the pieces above slide into the gap -> a word lights up where it
//   is -> grows into the middle of the board -> flies into the creature (damage lands now) -> a
//   part word rips its part into a paper ball -> the gap closes -> the next word in the chain...
//   -> at the end of a round: new pieces rise in, the tape drops or slaps down, a tally mark.
// Timing comes from motion.ts; a tap while it plays speeds it up.
import { COLS, type GameEvent, type Letter, type Tape } from '../core/game';
import * as board from './board';
import { $ } from './dom';
import { renderHud } from './hud';
import { BIG_HIT_AT } from './boss-config';
import { EASE, MS, play, reduced, wait } from './motion';
import * as sfx from './sfx';
import * as stage from './stage';
import { S } from './state';
import { holdTapeBox, renderTapeBox, TAPEBOX } from './tapebox';

type WordEvent = Extract<GameEvent, { t: 'word' }>;

export interface Turn {
  kind: 'cut' | 'move' | 'end';
  /** Cuts it spends. */
  cost: number;
  /** The letter that was cut out. */
  pieceId?: number;
  /** The letters of the moved piece (every cell of a strip) and where each was on screen. */
  moved?: { id: number; from: DOMRect }[];
}

export async function playTurn(events: GameEvent[], turn: Turn) {
  const v = S.view;
  v.actionsLeft = Math.max(0, v.actionsLeft - turn.cost);
  renderHud();
  let acted = turn.kind === 'end';
  // each further word in a turn plays a little faster, so a combo builds up speed
  let words = 0;
  for (const e of events) {
    // The player's own cut or move plays right before the first board change.
    if (!acted && e.t === 'board') {
      acted = true;
      if (turn.kind === 'cut' && turn.pieceId != null) {
        leaveView([turn.pieceId]);
        sfx.snip();
        await board.cutAway(turn.pieceId);
      }
      if (turn.kind === 'move' && turn.moved?.length) {
        v.grid = e.grid.map((col) => col.slice());
        sfx.snip();
        await board.arcMove(turn.moved);
        continue;
      }
    }
    switch (e.t) {
      case 'tear':
        v.tapes = v.tapes.filter((t) => t.id !== e.tapeId);
        board.removeTape(e.tapeId, 'rip');
        renderTapeBox(); // looking for more tape
        stage.tapeTorn();
        sfx.rip();
        await wait(MS.tapeRip * 0.45);
        break;
      case 'board':
        await settle(e.grid, e.why);
        break;
      case 'word':
        await word(e, Math.max(0.6, 1 - 0.15 * words++));
        break;
      case 'rip':
        await stage.ripPart(e.slot, e.word);
        break;
      case 'tapeOff': {
        // the tape is sticking off: it falls while the slip says so, then the slip leaves too
        const n = v.tapes.length;
        if (!n) break;
        holdTapeBox('off');
        stage.tapeUnglued();
        v.tapes.forEach((t, i) => board.removeTape(t.id, 'drop', i * MS.tapeDropStagger));
        v.tapes = [];
        renderHud();
        await wait(TAPEBOX.offMs + (n - 1) * MS.tapeDropStagger);
        holdTapeBox('hidden');
        break;
      }
      case 'plan':
        // looking for more tape, then getting ready: the dashes show where it will go
        if (e.cells.length) {
          await wait(TAPEBOX.gapMs);
          holdTapeBox('looking');
          await wait(TAPEBOX.lookMs);
        }
        v.planned = e.cells.map((p) => [...p]);
        holdTapeBox(null);
        board.renderTapes();
        stage.renderStage();
        stage.react('scheme');
        await wait(MS.tapeSlap);
        break;
      case 'tape':
        await tapeLands(e.tapes);
        break;
      case 'round':
        v.round = e.round;
        v.actionsLeft = S.game.cutsPerRound;
        stage.renderStage(); // hints may show one more letter
        renderHud();
        await wait(MS.round);
        break;
      case 'won':
        v.status = 'won';
        await stage.crumpleRest();
        break;
      case 'lost':
        v.status = 'lost';
        await stage.laugh();
        break;
    }
  }
  holdTapeBox(null);
}

/** The board after a step: pieces slide to their new places; after a round, new ones rise in. */
async function settle(grid: (Letter | null)[][], why: 'action' | 'chain' | 'refill') {
  const v = S.view;
  const before = new Map<number, string>();
  v.grid.forEach((col, c) => col.forEach((l, r) => l && before.set(l.id, `${c},${r}`)));
  v.grid = grid.map((col) => col.slice());
  let added = 0;
  const fell: number[] = [];
  v.grid.forEach((col, c) =>
    col.forEach((l, r) => {
      if (!l) return;
      const was = before.get(l.id);
      if (was === undefined) added++;
      else if (was !== `${c},${r}`) fell.push(l.id);
    }),
  );
  board.renderBoard({ enter: why === 'refill' });
  if (why === 'refill') {
    // the end of a turn, always (even with the box empty): the boss hops, and the letters on the
    // board stir (as new ones land, if any)
    const span = added ? MS.enter + added * MS.enterStagger : MS.turnStir;
    stage.newRound();
    board.jiggle([...before.keys()].filter((id) => v.grid.some((col) => col.some((l) => l?.id === id))), span);
    if (!added) await wait(span);
  }
  if (added) await wait(MS.enter + added * MS.enterStagger);
  else if (fell.length) {
    await wait(MS.fall * 0.8);
    board.landSquash(fell);
    await wait(MS.fall * 0.2);
  }
}

/**
 * A word, in four beats:
 *  - found: it lights up where it is;
 *  - joined: its pieces jump off the board one after another and land side by side in the
 *    middle on a slip of label tape that unrolls under them, then close ranks with a squeeze and
 *    stick together into one strip (the chime), with the word's worth stamped under it;
 *  - thrown: the strip pulls back and is thrown as one, leaving a blur behind it, into the
 *    creature, or, while the tape is on, into the tape (which tears: the 'tear' event follows);
 *  - impact: it slaps flat on its target with a burst of paper bits, the creature recoils, the
 *    damage lands (a big hit shakes the screen), and the spent strip drops away.
 */
async function word(e: WordEvent, tempo = 1) {
  const v = S.view;
  const torn = e.tore != null;
  const kind = torn ? 'tear' : e.kind;
  const t = (ms: number) => ms * tempo;
  const unmark = await board.markWord(e.ids, e.cells, kind, tempo);
  const fx = $('.fx');
  const boardBox = $('.boardwrap').getBoundingClientRect();
  const pieces = e.ids.map((id) => board.takeTile(id)).filter((x): x is HTMLElement => !!x);
  leaveView(e.ids);
  unmark();
  const n = pieces.length;
  const gap = 5;
  const size = Math.min(62, (boardBox.width * 0.86 - gap * (n - 1)) / n);
  const rowW = n * size + (n - 1) * gap;
  const midX = boardBox.left + boardBox.width / 2;
  const x0 = midX - rowW / 2;
  const y = boardBox.top + boardBox.height * 0.36;
  const pad = 9;
  const squeeze = gap + 3; // closing ranks: each gap shuts and the pieces overlap a little
  const joinedW = rowW - squeeze * (n - 1);

  // the slip of label tape the word is glued onto, unrolling from the left as the pieces land
  const slip = document.createElement('div');
  slip.className = `fxslip ${kind}`;
  slip.style.cssText = `left:${x0 - pad}px;top:${y - pad}px;width:${rowW + pad * 2}px;height:${size + pad * 2}px`;
  fx.appendChild(slip);
  void play(slip, [{ transform: 'scaleX(0) rotate(-1deg)' }, { transform: 'scaleX(1) rotate(-1deg)' }], { duration: t(MS.grow * 0.5 + MS.growStagger * (n - 1)), delay: t(MS.grow * 0.6), easing: EASE.out, fill: 'both' });

  // the pieces jump off the board into their places on the slip
  const papers: string[] = [];
  const flying = pieces.map((el, i) => {
    const rot = parseFloat(el.style.getPropertyValue('--rot')) || 0;
    const { clone, r } = board.floatCopy(el);
    papers.push([...el.classList].find((c) => /^m\d$/.test(c)) ?? 'm0');
    el.remove();
    const k = size / clone.offsetWidth;
    const tx = x0 + i * (size + gap) + size / 2 - (r.left + r.width / 2);
    const ty = y + size / 2 - (r.top + r.height / 2);
    const tilt = (i % 2 ? 1 : -1) * (1.5 + Math.random() * 2.5);
    const shift = ((n - 1) / 2 - i) * squeeze; // towards the middle when they close ranks
    const at = (dx = 0, sx = 1, sy = 1, tl = tilt) => `translate(${tx + dx}px, ${ty}px) scale(${k * sx}, ${k * sy}) rotate(${tl}deg)`;
    return { clone, r, k, tx, ty, tilt, shift, at, rot };
  });
  board.renderBoard();
  await Promise.all(
    flying.map((f, i) =>
      play(
        f.clone,
        [
          { transform: `rotate(${f.rot}deg)` },
          { transform: `translate(0, -10px) scale(1.12) rotate(${f.rot - 6}deg)`, offset: 0.15 },
          { transform: `translate(${f.tx * 0.5}px, ${Math.min(f.ty, 0) * 0.5 - 46}px) scale(${f.k * 1.15}) rotate(${-f.tilt * 4}deg)`, offset: 0.55 },
          { transform: f.at(0, 1.1, 0.88), offset: 0.84 },
          { transform: f.at() },
        ],
        { duration: t(MS.grow), delay: t(i * MS.growStagger), easing: 'cubic-bezier(.3,.6,.4,1)', fill: 'forwards' },
      ),
    ),
  );

  // they close ranks and stick: a squeeze from the middle out, the slip pulls in with them
  sfx.chime(e.kind, e.chain);
  stage.react('brace');
  slip.style.transformOrigin = '50% 50%';
  void play(slip, [{ transform: 'scaleX(1) rotate(-1deg)' }, { transform: `scale(${(joinedW + pad * 2) / (rowW + pad * 2) * 0.97}, 1.06) rotate(-1deg)`, offset: 0.5 }, { transform: `scaleX(${(joinedW + pad * 2) / (rowW + pad * 2)}) rotate(-1deg)` }], { duration: t(MS.join), easing: EASE.out, fill: 'forwards' });
  await Promise.all(
    flying.map((f, i) =>
      play(f.clone, [{ transform: f.at() }, { transform: f.at(f.shift * 1.15, 1.1, 0.9, f.tilt * 0.3), offset: 0.5 }, { transform: f.at(f.shift, 1, 1, f.tilt * 0.4) }], {
        duration: t(MS.join),
        delay: t(Math.abs(i - (n - 1) / 2) * 18),
        easing: EASE.out,
        fill: 'forwards',
      }),
    ),
  );

  // the word's worth, stamped under it
  const tag = document.createElement('div');
  tag.className = `fxtag ${kind}${e.mono ? ' mono' : ''}`;
  const { T } = S;
  tag.textContent =
    torn
      ? T.tearsTape
      : `−${e.damage}${e.kind === 'part' ? ` · ${T.partTag}` : e.kind === 'theme' ? ` · ${T.themeTag}` : ''}${e.mono ? ' ★' : ''}${e.chain > 1 ? ` · ${T.combo(e.chain)}` : ''}`;
  tag.style.cssText = `left:${midX}px;top:${y + size + pad + 8}px`;
  fx.appendChild(tag);
  void play(tag, [{ opacity: 0, transform: 'translate(-50%, 0) scale(1.7) rotate(-9deg)' }, { opacity: 1, transform: 'translate(-50%, 0) scale(0.94) rotate(-2deg)', offset: 0.6 }, { opacity: 1, transform: 'translate(-50%, 0) scale(1) rotate(-2deg)' }], { duration: 200, easing: EASE.in, fill: 'forwards' });
  await wait(t(MS.hold));

  // one strip now: pieces and slip go into one group, thrown together
  const word = document.createElement('div');
  word.className = 'fxword';
  const gx = x0 - pad, gy = y - pad;
  word.style.cssText = `left:${gx}px;top:${gy}px;width:${rowW + pad * 2}px;height:${size + pad * 2}px`;
  fx.appendChild(word);
  for (const el of [slip, ...flying.map((f) => f.clone)]) {
    const tf = getComputedStyle(el).transform;
    el.style.transform = tf;
    for (const a of el.getAnimations()) a.cancel();
    el.style.left = `${parseFloat(el.style.left) - gx}px`;
    el.style.top = `${parseFloat(el.style.top) - gy}px`;
    el.style.position = 'absolute';
    word.appendChild(el);
  }
  void play(tag, [{ opacity: 1 }, { opacity: 0, transform: 'translate(-50%, 6px) scale(.9) rotate(-2deg)' }], { duration: 160, fill: 'forwards' }).then(() => tag.remove());

  const stageBox = $('.creature-wrap').getBoundingClientRect();
  // while the tape is on, the word hits the tape instead: where the word's column meets it
  const strip = torn ? board.tapeRect(e.tore!) : undefined;
  const col = e.cells[0]![0];
  const hitX = strip ? strip.left + (strip.width * (col + 0.5)) / COLS : stageBox.left + stageBox.width / 2;
  const hitY = strip ? strip.top + strip.height / 2 : stageBox.top + stageBox.height * 0.45;
  const dx = hitX - midX, dy = hitY - (y + size / 2);
  const len = Math.hypot(dx, dy) || 1;
  const ux = dx / len, uy = dy / len;
  const spin = dx >= 0 ? 1 : -1;
  const end = strip ? 0.5 : 0.42;
  // wind-up: pulled back, away from the target
  await play(word, [{ transform: 'none' }, { transform: `translate(${-ux * 16}px, ${-uy * 16}px) rotate(${-spin * 7}deg) scale(0.94, 1.05)` }], { duration: t(MS.windup), easing: EASE.out, fill: 'forwards' });
  sfx.whoosh();
  const throwKf = [
    { transform: `translate(${-ux * 16}px, ${-uy * 16}px) rotate(${-spin * 7}deg) scale(0.94, 1.05)` },
    { transform: `translate(${dx}px, ${dy}px) rotate(${spin * 10}deg) scale(${end * 1.1}, ${end * 0.95})` },
  ];
  const throwOpts: KeyframeAnimationOptions = { duration: t(MS.fly), easing: EASE.in, fill: 'forwards' };
  // a blur of afterimages behind it
  const trail = reduced ? [] : [0.32, 0.16].map((o, i) => {
    const ghost = word.cloneNode(true) as HTMLElement;
    ghost.style.opacity = String(o);
    fx.insertBefore(ghost, word);
    void play(ghost, throwKf, { ...throwOpts, delay: t((i + 1) * 30) }).then(() => ghost.remove());
    return ghost;
  });
  await play(word, throwKf, throwOpts);
  for (const g of trail) g.remove();

  // impact: it slaps flat on the target
  const flat = `translate(${dx}px, ${dy}px) rotate(${spin * 4}deg) scale(${end * 1.3}, ${end * 0.6})`;
  void play(word, [{ transform: throwKf[1]!.transform as string }, { transform: flat, offset: 0.25 }, { transform: `translate(${dx}px, ${dy + 70}px) rotate(${spin * 35}deg) scale(${end * 0.9})`, opacity: 0 }], {
    duration: t(MS.impact + 220),
    easing: 'cubic-bezier(.3,.5,.6,1)',
    fill: 'forwards',
  }).then(() => word.remove());
  if (strip) {
    board.burst(hitX, hitY, papers, 10, 50);
    sfx.thwack(false);
    board.thud(5);
    await wait(t(MS.impact * 0.5));
    return;
  }
  const big = e.damage >= BIG_HIT_AT;
  board.burst(hitX, hitY, papers, big ? 16 : 10, big ? 90 : 60);
  sfx.thwack(big);
  stage.shake(big ? 8 : 3);
  v.hp = Math.max(0, v.hp - e.damage);
  stage.renderStage();
  stage.hit(e.damage, `${e.kind}${e.mono ? ' mono' : ''}`);
  await wait(t(MS.impact));
}

/** Pieces that left the board (cut out, or lifted off by a word) leave the view's grid too. */
function leaveView(ids: number[]) {
  const gone = new Set(ids);
  for (const col of S.view.grid) for (let r = 0; r < col.length; r++) if (col[r] && gone.has(col[r]!.id)) col[r] = null;
}

/**
 * The creature tapes: arms go up, then for each strip it swings its arms down at the board and
 * the strip flies from its hand, stretched like tape pulled off a roll, and slaps down.
 */
async function tapeLands(tapes: Tape[]) {
  const v = S.view;
  v.aiming = true;
  stage.renderStage();
  await wait(MS.tapeAim);
  for (const t of tapes) {
    const from = stage.tapeOrigin();
    v.tapes.push({ id: t.id, cells: [...t.cells] });
    board.renderBoard();
    stage.tapeThrow();
    sfx.whoosh();
    await board.flyTape(t.id, from);
    sfx.tape();
    board.thud(4);
    await wait(MS.tapeStagger);
  }
  v.aiming = false;
  v.planned = null;
  board.renderTapes();
  stage.renderStage();
  renderHud();
  await wait(MS.tapeSlap);
}
