// The creature as a paper puppet, assembled from the boss art kit
// (public/art/kit, catalogued in kit.json): a Head image wearing the face, a Body image laid on a
// Cutout filled with a generated pattern (patterns.ts, a port of the Pattern Maker plugin), two
// Arms (each its own asset; the second mirrored and raised), one Feet piece, and a few ink
// Scribbles on top. Which
// asset each part uses comes from the daily seed; how they are put together is data in
// boss-kit.ts. Parts are drawn in local coordinates, then hung from the body's joints, and the
// SVG viewBox is fitted to the pose. The part hints hang on label-maker tape. The face art,
// expressions and motion are in boss-config.ts; stage.ts picks which face shows.
import { Rng, hashSeed } from '../core/rng';
import type { CreaturePart, PartSlot } from '../core/daily';
import { EXPRESSIONS, FACE, FEATURES, MOTION, type Expression, type FaceDef } from './boss-config';
import { ARM, ARM_JOINTS, BODY, BOX, EXAGGERATE, FEET, HEAD, HEAD_FACE, LIMBS, SCRIBBLES } from './boss-kit';
import { makePattern, type Pattern } from './patterns';

type P = [number, number];

interface KitImage {
  src: string;
  w: number;
  h: number;
}
interface KitVector extends KitImage {
  /** Inlined paths (cutouts only), in the asset's own w x h frame. */
  d?: string[];
}
interface Kit {
  head: KitImage[];
  body: KitImage[];
  arm: KitImage[];
  feet: KitImage[];
  cutout: KitVector[];
  scribble: KitVector[];
}

let kit: Kit = { head: [], body: [], arm: [], feet: [], cutout: [], scribble: [] };
export async function loadArt() {
  try {
    kit = { ...kit, ...(await (await fetch('art/kit/kit.json')).json()) };
  } catch {
    // no kit: parts fall back to plain paper blobs
  }
}

export interface PartView {
  slot: PartSlot;
  attached: boolean;
  ripping: boolean;
  aiming: boolean;
  label: string;
}

// --- parameters (viewBox units) ---------------------------------------------------------
const BODY_AT: P = [200, 120];
const PAPER = '#f4efe4';
// ------------------------------------------------------------------------------------------

export interface Cutout {
  pat: Pattern;
  k: number;
}

interface Piece {
  svg: string;
  /** Body only: the patterned cutout behind it, drawn on its own layer under every limb. */
  back?: string;
  /** Body only: the cutout's print and the scale it is drawn at (creature units per pattern unit). */
  print?: Cutout;
  w: number;
  h: number;
  /** Joint the part hangs from, local coords. */
  pivot: P;
  /** The far end (hand, foot), local coords. */
  end: P;
  /** Body only: where the other parts hang. */
  joints?: { neck: P; shL: P; shR: P; hips: P };
  /** Head only: the face's centre and width, local coords. */
  face?: { cx: number; cy: number; w: number };
}

const base = (s: PartSlot) => (s === 'arm1' || s === 'arm2' ? 'arm' : s);

/** The kit's key for an asset (its path inside the kit), as boss-kit.ts tables use it. */
const keyOf = (a: KitImage) => a.src.replace(/^.*?art\/kit\//, '');

/** The part's asset: the daily `look` picks one. `skip` moves on that many places in the list,
 * so the second arm never repeats the first one's image, even when it shares its look. */
function assetFor<T>(list: T[], look: number, skip = 0): T | undefined {
  return list.length ? list[(Math.floor(look * 997) + skip) % list.length] : undefined;
}

/** The part's own labelled art (art.ts) when it names one, else one picked from its look. */
function artOf<T extends { src: string }>(list: T[], p: CreaturePart, skip = 0): T | undefined {
  if (p.art) {
    const a = list.find((x) => x.src.endsWith(`/${p.art}.webp`));
    if (a) return a;
  }
  return assetFor(list, p.look, skip);
}

/** A part's box, scaled by its exaggeration factor (EXAGGERATE, picked from the part's look). */
function boxOf(kind: keyof typeof BOX, look: number): P {
  const [lo, hi] = EXAGGERATE[kind];
  const t = (look * 53.17) % 1;
  const m = lo + (hi - lo) * t;
  return [BOX[kind][0] * m, BOX[kind][1] * m];
}

/** Fits an image into a box, keeping its shape. */
function fit(a: KitImage, [bw, bh]: P) {
  const k = Math.min(bw / a.w, bh / a.h);
  return { w: a.w * k, h: a.h * k };
}

const f1 = (n: number) => n.toFixed(1);
const image = (a: KitImage, w: number, h: number, x = 0, y = 0) =>
  `<image href="${a.src}" x="${f1(x)}" y="${f1(y)}" width="${f1(w)}" height="${f1(h)}" preserveAspectRatio="none"/>`;

// ---------- shared geometry ----------

/** A closed outline with scissor wobble: points round an ellipse-ish radius function. */
function blob(rng: Rng, cx: number, cy: number, rx: number, ry: number, n = 16, wob = 0.08) {
  const pts: P[] = [];
  for (let i = 0; i < n; i++) {
    const t = (i / n) * Math.PI * 2;
    const r = 1 + (rng.next() - 0.5) * 2 * wob;
    pts.push([cx + Math.cos(t) * rx * r, cy + Math.sin(t) * ry * r]);
  }
  return pts;
}
const poly = (pts: P[]) => pts.map(([x, y]) => `${x.toFixed(1)},${y.toFixed(1)}`).join(' ');
const pathOf = (pts: P[]) => `M${poly(pts).replace(/ /g, 'L')}Z`;

/** Paper grain laid over the paper balls: fine flecks, light and dark. */
export const PAPER_DEFS = (() => {
  const rng = new Rng(hashSeed('grain'));
  let flecks = '';
  for (let i = 0; i < 70; i++) {
    const light = rng.chance(0.5);
    flecks += `<circle cx="${(rng.next() * 48).toFixed(1)}" cy="${(rng.next() * 48).toFixed(1)}" r="${(0.3 + rng.next() * 0.6).toFixed(2)}" fill="${light ? '#fff' : '#000'}" opacity="${(light ? 0.22 : 0.12) * (0.5 + rng.next())}"/>`;
  }
  return `<pattern id="pgrain" width="48" height="48" patternUnits="userSpaceOnUse">${flecks}</pattern>
    <pattern id="halftone" width="7" height="7" patternUnits="userSpaceOnUse" patternTransform="rotate(18)"><circle cx="3.5" cy="3.5" r="1.7"/></pattern>`;
})();

// ---------- pieces ----------

/**
 * A cutout filled with a generated pattern, centred on (cx, cy), `size` wide, turned `turn`
 * degrees. The pattern is drawn across the cutout's own frame and clipped to its shape.
 */
function patterned(c: KitVector | undefined, id: string, rng: Rng, cx: number, cy: number, size: number, turn: number) {
  const fw = c?.w ?? 300, fh = c?.h ?? 300;
  const k = size / Math.max(fw, fh);
  const pat = makePattern(rng, fw, fh);
  const shapes = c?.d?.length ? c.d : [pathOf(blob(rng, fw / 2, fh / 2, fw / 2, fh / 2.2, 18, 0.12))];
  const ds = shapes.map((d) => `<path d="${d}"/>`).join('');
  const svg = `<g transform="translate(${f1(cx)} ${f1(cy)}) rotate(${f1(turn)}) scale(${k.toFixed(4)}) translate(${f1(-fw / 2)} ${f1(-fh / 2)})">` +
    `<clipPath id="${id}">${ds}</clipPath><g fill="${pat.bg}">${ds}</g><g clip-path="url(#${id})">${pat.svg}</g></g>`;
  return { svg, print: { pat, k } };
}

function headPiece(p: CreaturePart): Piece {
  const a = artOf(kit.head, p);
  if (!a) return blobPiece(p, BOX.head);
  const { w, h } = fit(a, boxOf('head', p.look));
  const [fx, fy, fw] = HEAD_FACE[keyOf(a)] ?? HEAD.face;
  return { svg: image(a, w, h), w, h, pivot: [HEAD.pivot[0] * w, HEAD.pivot[1] * h], end: [w / 2, 0], face: { cx: fx * w, cy: fy * h, w: fw * w * FACE.scale } };
}

function bodyPiece(p: CreaturePart, id: string, rng: Rng): Piece {
  const a = artOf(kit.body, p);
  const box = boxOf('body', p.look);
  const { w, h } = a ? fit(a, box) : { w: box[0], h: box[1] };
  const c = kit.cutout.length ? rng.pick(kit.cutout) : undefined;
  const { cutout: cc } = BODY;
  const size = Math.max(w, h) * cc.scale;
  // off-centre: always to one side, by side[0]..side[1] of the body's width
  const dx = (rng.chance(0.5) ? -1 : 1) * (cc.side[0] + rng.next() * (cc.side[1] - cc.side[0])) * w;
  const dy = (rng.next() * 2 - 1) * cc.drift * h;
  const back = patterned(c, `${id}-pat`, rng, w / 2 + dx, h / 2 + dy, size, (rng.next() * 2 - 1) * cc.turn);
  const at = (q: P): P => [q[0] * w, q[1] * h];
  return {
    svg: a ? image(a, w, h) : '',
    back: back.svg,
    print: back.print,
    w, h,
    pivot: [w / 2, h / 2],
    end: at(BODY.hips),
    joints: { neck: at(BODY.neck), shL: at(BODY.shoulderL), shR: at(BODY.shoulderR), hips: at(BODY.hips) },
  };
}

function armPiece(p: CreaturePart, skip = 0): Piece {
  const a = artOf(kit.arm, p, skip);
  if (!a) return blobPiece(p, BOX.arm);
  const { w, h } = fit(a, boxOf('arm', p.look));
  const j = ARM_JOINTS[keyOf(a)] ?? ARM;
  return { svg: image(a, w, h), w, h, pivot: [j.pivot[0] * w, j.pivot[1] * h], end: [j.end[0] * w, j.end[1] * h] };
}

function feetPiece(p: CreaturePart): Piece {
  const a = artOf(kit.feet, p);
  if (!a) return blobPiece(p, BOX.feet);
  const { w, h } = fit(a, boxOf('feet', p.look));
  return { svg: image(a, w, h), w, h, pivot: [FEET.pivot[0] * w, FEET.pivot[1] * h], end: [w / 2, h] };
}

/** Without a kit: a plain paper blob, so the puppet still stands. */
function blobPiece(p: CreaturePart, [w, h]: P): Piece {
  const rng = new Rng(hashSeed(`blob:${p.slot}:${p.word}`));
  return { svg: `<path d="${pathOf(blob(rng, w / 2, h / 2, w / 2.2, h / 2.2))}" fill="${PAPER}" stroke="#1d1a12"/>`, w, h, pivot: [w / 2, 4], end: [w / 2, h] };
}

/** The second arm moves past the first arm's image (1..n-1 places, from its own look), so the
 * two hands are always different assets. */
function armSkip(p: CreaturePart, parts: CreaturePart[]) {
  const n = kit.arm.length;
  const first = parts.find((q) => q.slot === 'arm1');
  if (p.slot !== 'arm2' || n < 2 || !first) return 0;
  const at = (look: number) => Math.floor(look * 997) % n;
  return at(p.look) === at(first.look) ? 1 + (Math.floor(p.look * 7919) % (n - 1)) : 0;
}

/** Every part's piece for one boss. `prefix` keeps pattern ids apart (the puppet vs. its paper balls). */
function piecesOf(parts: CreaturePart[], prefix: string) {
  const rng = new Rng(hashSeed(`boss:${parts.map((p) => `${p.word}${p.look.toFixed(4)}`).join()}`));
  const out = new Map<PartSlot, Piece>();
  const bodyPart = parts.find((p) => p.slot === 'body')!;
  const body = bodyPiece(bodyPart, `${prefix}-body`, rng);
  out.set('body', body);
  for (const p of parts) {
    if (p.slot === 'body') continue;
    const b = base(p.slot);
    out.set(p.slot, b === 'head' ? headPiece(p) : b === 'arm' ? armPiece(p, armSkip(p, parts)) : feetPiece(p));
  }
  return { pieces: out, rng };
}

/** The print on the cutout behind this boss's body. */
export const cutoutOf = (parts: CreaturePart[]) => piecesOf(parts, 'print').pieces.get('body')!.print!;

/** Scribbles for one boss: which part, which asset, where on the part, and over or under it. */
function scribblesFor(pieces: Map<PartSlot, Piece>, rng: Rng) {
  const out = new Map<PartSlot, { under: string; over: string }>();
  if (!kit.scribble.length) return out;
  const on = SCRIBBLES.on.filter((s) => pieces.has(s));
  const n = rng.range(SCRIBBLES.count[0], SCRIBBLES.count[1]);
  for (let i = 0; i < n; i++) {
    const s = rng.pick(on);
    const pc = pieces.get(s)!;
    const a = rng.pick(kit.scribble);
    const size = Math.min(pc.w, pc.h) * (SCRIBBLES.size[0] + rng.next() * (SCRIBBLES.size[1] - SCRIBBLES.size[0]));
    const x = pc.w * (0.15 + rng.next() * 0.7), y = pc.h * (0.15 + rng.next() * 0.7);
    const svg = `<g class="squig big" transform="translate(${f1(x)} ${f1(y)}) rotate(${(rng.next() * 360).toFixed(0)})">${image(a, size, (size * a.h) / a.w, -size / 2, (-size * a.h) / a.w / 2)}</g>`;
    const slot = out.get(s) ?? { under: '', over: '' };
    if (rng.chance(SCRIBBLES.behind)) slot.under += svg;
    else slot.over += svg;
    out.set(s, slot);
  }
  return out;
}

// ---------- the face (features, expressions and anchors live in boss-config.ts) ----------

/** One feature centred on 0,0: inline SVG, or an image file. */
function feature(name: string) {
  const f = FEATURES[name];
  if (!f) return '';
  if (!f.src) return f.svg ?? '';
  const w = f.w ?? 24, h = f.h ?? 24;
  return `<image href="${f.src}" x="${f1(f.x ?? -w / 2)}" y="${f1(f.y ?? -h / 2)}" width="${f1(w)}" height="${f1(h)}"/>`;
}

/** A feature on both sides of the face: the left one as drawn, the right one mirrored. */
function pair(name: string, y: number, deg = 0) {
  const f = feature(name);
  return `<g transform="translate(${-FACE.eyeX} ${y}) rotate(${deg})">${f}</g><g transform="translate(${FACE.eyeX} ${y}) scale(-1 1) rotate(${deg})">${f}</g>`;
}

function expression(d: FaceDef, blink: boolean) {
  return (
    `<g class="eyes">${pair(d.eye, FACE.eyeY)}</g>` +
    (blink ? `<g class="eyes-blink">${pair(MOTION.blink.eye, FACE.eyeY)}</g>` : '') +
    `<g transform="translate(0 ${FACE.mouthY})">${feature(d.mouth)}</g>`
  );
}

/** The sticker edge round the face's features (FACE.outline): the features' shape grown into a
 * white band (and, if `ink` is set, a thin line outside that), under the art. */
const FACE_FILTER = (() => {
  const { white, ink, color } = FACE.outline;
  const line = ink > 0
    ? `<feMorphology in="SourceAlpha" operator="dilate" radius="${white + ink}" result="outer"/>
    <feFlood flood-color="${color}"/><feComposite in2="outer" operator="in" result="ink"/>`
    : '';
  return `<filter id="face-pop" x="-25%" y="-25%" width="150%" height="150%">${line}
    <feMorphology in="SourceAlpha" operator="dilate" radius="${white}" result="inner"/>
    <feFlood flood-color="#fff"/><feComposite in2="inner" operator="in" result="white"/>
    <feMerge>${ink > 0 ? '<feMergeNode in="ink"/>' : ''}<feMergeNode in="white"/><feMergeNode in="SourceGraphic"/></feMerge>
  </filter>`;
})();

/**
 * The face at its anchor (centre and width, in the part's coordinates). Every expression is
 * drawn and stage.ts shows one at a time (class `on`), so a change of face is instant and never
 * re-renders the puppet.
 */
function faceSvg(a: { cx: number; cy: number; w: number }, cls = '') {
  const inner = (Object.entries(EXPRESSIONS) as [Expression, FaceDef][])
    .map(([name, d]) => `<g class="ex ex-${name}">${expression(d, MOTION.blink.during.includes(name))}</g>`)
    .join('');
  return `<g class="face ${cls}" transform="translate(${a.cx.toFixed(1)} ${a.cy.toFixed(1)}) scale(${(a.w / 100).toFixed(3)})"><g filter="url(#face-pop)">${inner}</g></g>`;
}

// ---------- assembly ----------

function rot([x, y]: P, deg: number): P {
  const t = (deg * Math.PI) / 180;
  return [x * Math.cos(t) - y * Math.sin(t), x * Math.sin(t) + y * Math.cos(t)];
}
const angle = ([x, y]: P) => (Math.atan2(y, x) * 180) / Math.PI;

/** The part hints' label tape, in viewBox units: type size, side padding, tape height, and how
 * much room the boss's frame keeps for a label (labels may spill past it). */
export const LABEL = { size: 17, pad: 7, height: 24, margin: 6 };

/** A hint on label-maker tape: white embossed capitals on a black strip, slightly crooked. */
function dymo(x: number, y: number, text: string, tilt: number) {
  const { size, pad, height } = LABEL;
  const w = pad * 2 + [...text].length * size * 0.68;
  return `<g class="dymo" transform="translate(${x.toFixed(1)} ${y.toFixed(1)}) rotate(${tilt.toFixed(1)})">
    <rect x="${(-w / 2).toFixed(1)}" y="${(-height * 0.6).toFixed(1)}" width="${w.toFixed(1)}" height="${height}" rx="2"/>
    <text x="0" y="${(height * 0.4 - size * 0.32).toFixed(1)}" text-anchor="middle" style="font-size:${size}px">${text}</text></g>`;
}

export function creatureSvg(parts: CreaturePart[], views: PartView[]) {
  const byslot = new Map(parts.map((p) => [p.slot, p]));
  const view = new Map(views.map((v) => [v.slot, v]));
  const headless = !view.get('head')!.attached;
  const { pieces, rng } = piecesOf(parts, 'cr');
  const scribbles = scribblesFor(pieces, rng);
  const body = pieces.get('body')!;
  const bodyTL: P = [BODY_AT[0] - body.w / 2, BODY_AT[1] - body.h / 2];
  const J = (q: P): P => [bodyTL[0] + q[0], bodyTL[1] + q[1]];
  const joints = body.joints!;
  const tilt = (s: PartSlot) => (byslot.get(s)!.look - 0.5) * 16;
  // An arm turns so the line from its shoulder to its hand points where ARM.aim says. The
  // mirrored arm's line is mirrored too.
  const armTurn = (s: 'arm1' | 'arm2', flip: boolean) => {
    const pc = pieces.get(s)!;
    const v: P = [pc.end[0] - pc.pivot[0], pc.end[1] - pc.pivot[1]];
    return ARM.aim[s] - angle(flip ? [-v[0], v[1]] : v) + tilt(s) * 0.5;
  };

  // Where each part's joint sits in the world, and its angle.
  const place: Record<PartSlot, { at: P; deg: number; flip?: boolean }> = {
    body: { at: BODY_AT, deg: tilt('body') * 0.3 },
    head: { at: [J(joints.neck)[0], J(joints.neck)[1] + 8], deg: tilt('head') },
    arm1: { at: J(joints.shL), deg: armTurn('arm1', false) },
    arm2: { at: J(joints.shR), deg: armTurn('arm2', true), flip: true },
    feet: { at: J(joints.hips), deg: tilt('feet') * 0.3 },
  };
  const world = (s: PartSlot, q: P): P => {
    const pc = pieces.get(s)!;
    const pl = place[s];
    const lx = (pl.flip ? pc.w - q[0] : q[0]) - (pl.flip ? pc.w - pc.pivot[0] : pc.pivot[0]);
    const [x, y] = rot([lx, q[1] - pc.pivot[1]], pl.deg);
    return [pl.at[0] + x, pl.at[1] + y];
  };

  // Fit the viewBox round every part's corners and its label.
  let minX = Infinity, minY = Infinity, maxX = -Infinity, maxY = -Infinity;
  const grow = ([x, y]: P, m = 0) => {
    minX = Math.min(minX, x - m); maxX = Math.max(maxX, x + m);
    minY = Math.min(minY, y - m); maxY = Math.max(maxY, y + m);
  };
  const labelAt = new Map<PartSlot, P>();
  for (const s of pieces.keys()) {
    const pc = pieces.get(s)!;
    for (const q of [[0, 0], [pc.w, 0], [0, pc.h], [pc.w, pc.h]] as P[]) grow(world(s, q));
    // Labels: on the body, to the right of the head and of the feet; arms get theirs beside the
    // limb's middle, pushed away from the body. (With the head gone the face is on the body, so
    // its label moves down.)
    let lab: P;
    if (s === 'body') lab = world(s, [pc.w / 2, pc.h * (headless ? 0.86 : 0.5)]);
    else if (s === 'head' || s === 'feet') {
      // just past the part's right edge, at its middle height
      const cs = ([[0, 0], [pc.w, 0], [0, pc.h], [pc.w, pc.h]] as P[]).map((q) => world(s, q));
      const right = Math.max(...cs.map(([x]) => x));
      const midY = cs.reduce((n, [, y]) => n + y, 0) / 4;
      const half = LABEL.pad + byslot.get(s)!.word.length * LABEL.size * 0.34;
      lab = [right + half + 4, midY];
    } else {
      // arms: beside the limb's middle, pushed away from the body (the left one further out)
      const mid = world(s, [pc.pivot[0] + (pc.end[0] - pc.pivot[0]) * 0.35, pc.pivot[1] + (pc.end[1] - pc.pivot[1]) * 0.35]);
      lab = [mid[0] + (mid[0] < BODY_AT[0] ? -58 : 26), mid[1] + 16];
    }
    labelAt.set(s, lab);
    grow(lab, LABEL.margin);
  }
  const vbW = Math.max(maxX - minX, 300);
  const vbH = Math.max(maxY - minY, 200);
  const vx = (minX + maxX) / 2 - vbW / 2;
  const vy = (minY + maxY) / 2 - vbH / 2;

  // Layers, back to front: the body's cutout, the limbs tucked behind the body's picture, the
  // body, the head, the limbs in front of it (LIMBS.overArt decides each limb).
  const stack = new Rng(hashSeed(`stack:${parts.map((p) => p.word).join()}`));
  const limbs: PartSlot[] = ['feet', 'arm1', 'arm2'];
  const over = new Set(limbs.filter(() => stack.chance(LIMBS.overArt)));
  const order: PartSlot[] = [...limbs.filter((s) => !over.has(s)), 'body', 'head', ...limbs.filter((s) => over.has(s))];
  // idle motion per part (CSS, tuned by MOTION in boss-config.ts)
  const idle = (s: PartSlot) => ({ head: 'nod', body: 'breathe', arm1: 'swing', arm2: 'wave', feet: 'tap' })[s];
  const part = (s: PartSlot, back = false) => {
    const pc = pieces.get(s)!;
    const pl = place[s];
    const v = view.get(s)!;
    const flip = pl.flip ? `translate(${pc.w} 0) scale(-1 1)` : '';
    const px = pl.flip ? pc.w - pc.pivot[0] : pc.pivot[0];
    const state = v.attached ? '' : v.ripping ? 'ripped ripping' : 'ripped';
    const sc = scribbles.get(s);
    // the head wears the face; the body keeps a spare that shows once the head is torn off
    const face =
      s === 'head' && pc.face ? faceSvg(pc.face)
      : s === 'body' ? faceSvg(spareFace(), 'alt')
      : '';
    if (back) return pc.back ? `<g class="part ${state} ${idle(s)} s-bodyback" style="transform-origin:${pl.at[0].toFixed(1)}px ${pl.at[1].toFixed(1)}px">
      <g transform="translate(${pl.at[0].toFixed(1)} ${pl.at[1].toFixed(1)}) rotate(${pl.deg.toFixed(1)}) translate(${(-px).toFixed(1)} ${(-pc.pivot[1]).toFixed(1)})"><g transform="${flip}">${pc.back}</g></g></g>` : '';
    return `<g class="part ${state} ${v.aiming ? 'aim' : ''} ${idle(s)} s-${s}" style="transform-origin:${pl.at[0].toFixed(1)}px ${pl.at[1].toFixed(1)}px">
      <g transform="translate(${pl.at[0].toFixed(1)} ${pl.at[1].toFixed(1)}) rotate(${pl.deg.toFixed(1)}) translate(${(-px).toFixed(1)} ${(-pc.pivot[1]).toFixed(1)})"><g transform="${flip}">${sc?.under ?? ''}${pc.svg}${sc?.over ?? ''}</g>${face}</g>
    </g>`;
  };
  // The spare face, in the body's coordinates: where the head's face sat (the head hangs from the
  // neck, 8 units down), dropped a little (FACE.headless).
  function spareFace() {
    const hd = pieces.get('head');
    const f = hd?.face;
    if (!hd || !f) return { cx: body.w / 2, cy: body.h * 0.1, w: body.w * 0.6 };
    const w = f.w * FACE.headless.s;
    return { cx: joints.neck[0] + f.cx - hd.pivot[0], cy: joints.neck[1] + 8 + f.cy - hd.pivot[1] + f.w * FACE.headless.drop, w };
  }
  const groups = (pieces.has('body') ? part('body', true) : '') + order.filter((s) => pieces.has(s)).map((s) => part(s)).join('');
  const labels = order
    .map((s) => {
      const label = view.get(s)!.label;
      if (!label) return '';
      const [lx, ly] = labelAt.get(s)!;
      return dymo(lx, ly, label, (byslot.get(s)!.look - 0.5) * 8);
    })
    .join('');

  return `<svg viewBox="${vx.toFixed(1)} ${vy.toFixed(1)} ${vbW.toFixed(1)} ${vbH.toFixed(1)}" class="creature" aria-label="creature">
    <defs>${FACE_FILTER}</defs>${groups}${labels}</svg>`;
}

/**
 * A ripped-off part, crumpled into a paper ball: the part's own art squeezed into a lumpy
 * outline, with creases and a little shading. 64 x 64.
 */
export function ballSvg(p: CreaturePart, parts: CreaturePart[]) {
  const pc = piecesOf(parts, `ball-${p.slot}`).pieces.get(p.slot)!;
  const rng = new Rng(hashSeed(`ball:${p.slot}:${p.word}`));
  const S = 64, c = S / 2;
  const outline = blob(rng, c, c, 27, 25, 15, 0.14);
  const k = (S * 1.15) / Math.max(pc.w, pc.h);
  const id = `ball-${p.slot}`;
  // creases: short polylines between random points inside the ball, light and dark
  const creases = Array.from({ length: 7 }, (_, i) => {
    const a = rng.next() * Math.PI * 2, r1 = rng.next() * 18, r2 = 8 + rng.next() * 16, b = a + 1.2 + rng.next() * 2;
    const pts: P[] = [[c + Math.cos(a) * r1, c + Math.sin(a) * r1], [c + Math.cos((a + b) / 2) * 10 * rng.next(), c + Math.sin((a + b) / 2) * 10 * rng.next()], [c + Math.cos(b) * r2, c + Math.sin(b) * r2]];
    return `<polyline points="${poly(pts)}" fill="none" stroke="${i % 2 ? 'rgba(255,255,255,0.55)' : 'rgba(0,0,0,0.3)'}" stroke-width="${i % 2 ? 1.4 : 1}" stroke-linejoin="bevel"/>`;
  }).join('');
  return `<svg viewBox="0 0 ${S} ${S}" class="ball" aria-hidden="true">
    <defs>${PAPER_DEFS}<clipPath id="${id}"><polygon points="${poly(outline)}"/></clipPath>
      <radialGradient id="${id}-sh" cx="0.35" cy="0.3" r="0.75"><stop offset="0" stop-color="#fff" stop-opacity="0.35"/><stop offset="0.55" stop-color="#fff" stop-opacity="0"/><stop offset="1" stop-color="#000" stop-opacity="0.35"/></radialGradient></defs>
    <polygon points="${poly(outline)}" fill="${PAPER}"/>
    <g clip-path="url(#${id})"><g transform="translate(${c} ${c}) rotate(${(rng.next() * 60 - 30).toFixed(0)}) scale(${k.toFixed(3)}) translate(${(-pc.w / 2).toFixed(1)} ${(-pc.h / 2).toFixed(1)})">${pc.back ?? ''}${pc.svg}</g>
      ${creases}<polygon points="${poly(outline)}" fill="url(#${id}-sh)"/></g>
    <polygon points="${poly(outline)}" fill="none" stroke="rgba(0,0,0,0.35)" stroke-width="1"/></svg>`;
}
