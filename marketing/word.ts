// Lays a word out in the game's own ransom-note tiles (letters.ts, papers.ts) on a transparent
// page, for marketing art. ?w=WORD&seed=N&date=YYYY-MM-DD&size=px
import { makeChallenge } from '../src/core/daily';
import { hashSeed, Rng } from '../src/core/rng';
import { todayUTC } from '../src/core/daily';
import { cutPath, isInverse, letterSvg } from '../src/proto/letters';
import { drawPaperTextures, installPapers } from '../src/proto/papers';
import { setScheme } from '../src/proto/scheme';

const q = new URLSearchParams(location.search);
const word = (q.get('w') ?? 'BATTLING').toUpperCase();
const seed = Number(q.get('seed') ?? 1);
const size = Number(q.get('size') ?? 200);
const ch = makeChallenge(q.get('date') ?? todayUTC());
setScheme(ch.seed, ch.theme.id);
drawPaperTextures(ch.seed);
installPapers();

const rng = new Rng(hashSeed(`word:${word}:${seed}`));
const root = document.querySelector<HTMLElement>('.word')!;
root.style.setProperty('--s', `${size}px`);
let last = -1;
[...word].forEach((c, i) => {
  if (c === ' ') { const sp = document.createElement('span'); sp.style.width = `${size * 0.4}px`; root.appendChild(sp); return; }
  let paper = rng.int(4);
  if (paper === last) paper = (paper + 1 + rng.int(3)) % 4;
  last = paper;
  const id = 1000 + seed * 97 + i * 13;
  const clip = id + Math.floor(rng.next() * 5000);
  const el = document.createElement('span');
  el.className = `tile m${paper}${isInverse(paper, clip) ? ' inv' : ''}`;
  el.innerHTML = letterSvg(c, paper, clip, id, false);
  el.style.clipPath = cutPath(id);
  el.style.setProperty('--rot', `${((rng.next() - 0.5) * 12).toFixed(1)}deg`);
  el.style.setProperty('--dy', `${((rng.next() - 0.5) * size * 0.12).toFixed(1)}px`);
  el.style.setProperty('--gap', `${(-size * (0.02 + rng.next() * 0.06)).toFixed(1)}px`);
  root.appendChild(el);
});
(window as any).__ready = true;
