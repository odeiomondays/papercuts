// The 3D icons in the game (the user's cuttings box and scissors from art3d/icons.blend), drawn
// with the ink shader on one transparent canvas over the page. Each icon follows an anchor
// element: it sits in the middle of the anchor's box and is sized from its untransformed size, so
// CSS animations on the anchor (a bump, a squash) move the 3D icon too. Line widths are screen px,
// so the stroke stays the same thickness whatever size the icon is drawn at.
//
// Only the icons' regions are computed, and only when something changed (a clip playing, an
// anchor moving, or the next "boil" redraw of the lines).
import * as THREE from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { INK, makeInkPass, tagModel, type InkRegion } from '../icons3d/ink';
import { reduced } from './motion';
import { frameTime } from './fps';
import { PAPER } from './paper';

// --- parameters ---------------------------------------------------------------------------------
export type IconName = 'shoebox' | 'scissors';

/** A way of facing the viewer, radians: tilt (toward the viewer), spin (turn), roll (in the page). */
export interface Pose { tilt: number; spin: number; roll: number }

export const ICONS3D = {
  /** glTF JSON with the data inside (scripts/glb-to-json.py, run after art3d/export.py): Artifacts
   * don't serve .glb. */
  files: { shoebox: 'models/shoebox.gltf.json', scissors: 'models/scissors.gltf.json' } as Record<IconName, string>,
  /** The clip whose last frame is each icon's resting pose. */
  rest: { shoebox: 'close', scissors: 'open' } as Record<IconName, string>,
  /** How much of the anchor's smaller side the model's biggest side takes. */
  fit: { shoebox: 1.0, scissors: 1.3 } as Record<IconName, number>,
  /** Default pose. The box: the dev viewer's look (its camera looks down about 21°, added here).
   * The scissors: lying flat, handles down, as in the Figma layout. */
  pose: {
    shoebox: { tilt: 0.12 + 0.36, spin: Math.PI - 0.55, roll: 0 },
    scissors: { tilt: Math.PI / 2, spin: 0, roll: Math.PI },
  } as Record<IconName, Pose>,
  /** Overlap lines: depth jump relative to the icon's size (the dev viewer's camera distance). */
  depthRef: 4,
  /** Room around an anchor for an open lid and the lines, as a share of its size, plus px. */
  margin: 0.6,
  marginPx: 18,
  /** The look is INK's (ink.ts), as tuned in the dev viewer (/icons3d.html). Its px values belong
   * to the size and screen it was tuned at: here each icon gets them in proportion to its own size,
   * so a small icon looks like the viewer's big one shrunk. */
  tunedAt: { size: 245, view: [480, 870] as [number, number] },
  // The icons are filled with the page's own colour (paper.ts, the day's theme), not INK.paper.
  /** The box's counter: a number standing in the box, behind its front wall. Sizes are shares
   * of the box's height; inset is how far behind the front wall, as a share of its depth. */
  label: { body: 'Cube', height: 1.5, lift: 0.45, inset: 0.45, font: "400 170px 'Permanent Marker', 'Comic Sans MS', cursive", color: '#000000',
    /** The red paper card the number is written on, sticking out of the box: its size in the
     * label's 512x256 canvas, its tilt (deg) and colour. */
    paper: { w: 250, h: 230, tilt: -7, color: '#d8261c' } },
  /** Canvas layer: over the intro (40) and the effects (44), under the HUD's numbers (46). */
  zIndex: 45,
};
// ----------------------------------------------------------------------------------------------

type Rect = { x: number; y: number; w: number; h: number };

export interface Icon3D {
  readonly name: IconName;
  /** Follow this element (or whatever the function returns: it may come and go). */
  anchor: Element | (() => Element | null) | null;
  /** Used when there is no anchor: a fixed box, CSS px. */
  rect: Rect | null;
  pose: Pose;
  /** Extra in-page offset (px) and scale, for code-driven moves. */
  offset: { x: number; y: number; s: number };
  visible: boolean;
  /** The last box it was drawn in (kept when the anchor goes away). */
  readonly last: Rect | null;
  play(clip: string, opts?: { speed?: number }): Promise<void>;
  /** Jump to the end of a clip. */
  hold(clip: string): void;
  /** The number inside the box (shoebox only); null hides it. */
  setLabel(text: string | null): void;
  /** The box's near walls as drawn now, a screen polygon (CSS px): the rim's three near corners,
   * then the same three at the bottom. What is inside the box goes behind it. Null if not drawn. */
  front(): [number, number][] | null;
  /** Glide from where it is to its (new) anchor or rect over `ms`. */
  glide(ms: number, arc?: number): Promise<void>;
  remove(): void;
}

interface Inst extends Icon3D {
  outer: THREE.Group;
  roll: THREE.Group;
  elev: THREE.Group;
  turn: THREE.Group;
  mixer: THREE.AnimationMixer;
  playing: number;
  from: Rect | null;
  t0: number;
  dur: number;
  arc: number;
  done: (() => void) | null;
  last: Rect | null;
  size: number;
}

interface Proto {
  model: THREE.Object3D;
  clips: Map<string, THREE.AnimationClip>;
  big: number;
  centre: THREE.Vector3;
  /** The box's body, in its own space: where the counter stands. */
  body?: THREE.Box3;
}

let renderer: THREE.WebGLRenderer | null = null;
let ink: ReturnType<typeof makeInkPass>;
const scene = new THREE.Scene();
const camera = new THREE.OrthographicCamera(0, 1, 0, -1, -5000, 5000);
const protos = new Map<IconName, Proto>();
const live: Inst[] = [];
let beat = 0;
let loading: Promise<void> | null = null;
let lastKey = '';
let dirty = true;

/** Loads the models and puts the canvas on the page; safe to call more than once. */
export function initIcons3d(host: HTMLElement): Promise<void> {
  if (loading) return loading;
  const canvas = document.createElement('canvas');
  canvas.className = 'ink3d';
  canvas.setAttribute('aria-hidden', 'true');
  canvas.style.cssText = `position:fixed;inset:0;width:100%;height:100%;pointer-events:none;z-index:${ICONS3D.zIndex}`;
  host.append(canvas);
  renderer = new THREE.WebGLRenderer({ canvas, alpha: true, premultipliedAlpha: true, antialias: false });
  renderer.setPixelRatio(Math.min(devicePixelRatio, 2));
  renderer.autoClear = true;
  ink = makeInkPass(1, 1, { transparent: true });
  ink.tunedView = ICONS3D.tunedAt.view;
  const resize = () => {
    const w = innerWidth, h = innerHeight, pr = renderer!.getPixelRatio();
    renderer!.setSize(w, h, false);
    camera.left = 0;
    camera.right = w;
    camera.top = 0;
    camera.bottom = -h;
    camera.updateProjectionMatrix();
    ink.setSize(Math.floor(w * pr), Math.floor(h * pr), pr);
    dirty = true;
  };
  addEventListener('resize', resize);
  resize();
  const loader = new GLTFLoader();
  loading = Promise.all(
    (Object.keys(ICONS3D.files) as IconName[]).map(async (name) => {
      const gltf = await loader.parseAsync(await fetchGlb(ICONS3D.files[name]), '');
      const model = gltf.scene;
      tagModel(model, name);
      const clips = new Map(gltf.animations.map((a) => [a.name, a]));
      // measure in the resting pose
      const mixer = new THREE.AnimationMixer(model);
      const rest = clips.get(ICONS3D.rest[name]);
      if (rest) {
        const a = mixer.clipAction(rest);
        a.setLoop(THREE.LoopOnce, 1);
        a.clampWhenFinished = true;
        a.play();
        mixer.update(10);
      }
      model.updateMatrixWorld(true);
      const box = new THREE.Box3().setFromObject(model);
      let body: THREE.Box3 | undefined;
      const bodyObj = name === 'shoebox' ? model.getObjectByName(ICONS3D.label.body) : undefined;
      if (bodyObj) {
        // its box in its own space: the world box's corners, brought back
        const wb = new THREE.Box3().setFromObject(bodyObj), inv = bodyObj.matrixWorld.clone().invert();
        body = new THREE.Box3();
        for (let i = 0; i < 8; i++) body.expandByPoint(new THREE.Vector3(i & 1 ? wb.max.x : wb.min.x, i & 2 ? wb.max.y : wb.min.y, i & 4 ? wb.max.z : wb.min.z).applyMatrix4(inv));
      }
      protos.set(name, { model, clips, big: Math.max(...box.getSize(new THREE.Vector3()).toArray()), centre: box.getCenter(new THREE.Vector3()), body });
    }),
  ).then(() => {
    requestAnimationFrame(frame);
  });
  return loading;
}

/**
 * Fetches a model saved as glTF JSON with its data inside (a data: URI) and rebuilds the binary
 * .glb in memory, so the loader makes no request of its own: Artifact pages block fetching
 * data: URIs, and don't serve .glb files.
 */
async function fetchGlb(url: string): Promise<ArrayBuffer> {
  const doc = await (await fetch(url)).json();
  const buf = doc.buffers?.[0];
  let bin = new Uint8Array(0);
  if (buf?.uri?.startsWith('data:')) {
    const raw = atob(buf.uri.slice(buf.uri.indexOf(',') + 1));
    bin = new Uint8Array(raw.length);
    for (let i = 0; i < raw.length; i++) bin[i] = raw.charCodeAt(i);
    delete buf.uri;
  }
  const pad = (n: number) => (n + 3) & ~3;
  const json = new TextEncoder().encode(JSON.stringify(doc));
  const jl = pad(json.length), bl = pad(bin.length);
  const out = new ArrayBuffer(12 + 8 + jl + (bl ? 8 + bl : 0));
  const v = new DataView(out), u = new Uint8Array(out);
  v.setUint32(0, 0x46546c67, true);   // 'glTF'
  v.setUint32(4, 2, true);
  v.setUint32(8, out.byteLength, true);
  v.setUint32(12, jl, true);
  v.setUint32(16, 0x4e4f534a, true);  // 'JSON'
  u.fill(0x20, 20, 20 + jl);
  u.set(json, 20);
  if (bl) {
    v.setUint32(20 + jl, bl, true);
    v.setUint32(24 + jl, 0x004e4942, true);   // 'BIN'
    u.set(bin, 28 + jl);
  }
  return out;
}

const ready = () => protos.size === Object.keys(ICONS3D.files).length;

/** A new icon on the page. Call after initIcons3d has resolved. */
export function addIcon(name: IconName, opts: { anchor?: Icon3D['anchor']; rect?: Rect; pose?: Partial<Pose>; clip?: string } = {}): Icon3D {
  const p = protos.get(name);
  if (!p) throw new Error(`3D icon ${name} not loaded`);
  const model = p.model.clone(true);
  const centre = new THREE.Group();
  centre.add(model);
  model.position.copy(p.centre).negate();
  const turn = new THREE.Group();
  turn.add(centre);
  turn.scale.setScalar(1 / p.big);
  const elev = new THREE.Group();
  elev.add(turn);
  const roll = new THREE.Group();
  roll.add(elev);
  const outer = new THREE.Group();
  outer.add(roll);
  scene.add(outer);
  const mixer = new THREE.AnimationMixer(model);
  let token = 0;
  const label = p.body ? makeLabel(model, p.body, () => inst.size) : null;
  const inst: Inst = {
    name,
    anchor: opts.anchor ?? null,
    rect: opts.rect ?? null,
    pose: { ...ICONS3D.pose[name], ...opts.pose },
    offset: { x: 0, y: 0, s: 1 },
    visible: true,
    last: null,
    outer, roll, elev, turn, mixer,
    playing: 0,
    from: null, t0: 0, dur: 0, arc: 0, done: null,
    size: 0,
    play(clip, o = {}) {
      const c = p.clips.get(clip);
      if (!c) return Promise.resolve();
      mixer.stopAllAction();
      const a = mixer.clipAction(c);
      a.reset();
      a.setLoop(THREE.LoopOnce, 1);
      a.clampWhenFinished = true;
      a.timeScale = o.speed ?? 1;
      a.play();
      dirty = true;
      if (reduced) {
        mixer.update(c.duration / a.timeScale + 1);
        return Promise.resolve();
      }
      const my = ++token;
      inst.playing++;
      return new Promise((done) => {
        const end = (e: { action: THREE.AnimationAction }) => {
          if (e.action !== a) return;
          mixer.removeEventListener('finished', end);
          inst.playing--;
          done();
        };
        mixer.addEventListener('finished', end);
        // a newer clip replaces this one: finish it
        const check = () => {
          if (my !== token && a.isRunning() === false) {
            mixer.removeEventListener('finished', end);
            inst.playing--;
            done();
          } else if (inst.playing > 0 && my === token) requestAnimationFrame(check);
        };
        requestAnimationFrame(check);
      });
    },
    hold(clip) {
      const c = p.clips.get(clip);
      if (!c) return;
      token++;
      mixer.stopAllAction();
      const a = mixer.clipAction(c);
      a.reset();
      a.setLoop(THREE.LoopOnce, 1);
      a.clampWhenFinished = true;
      a.play();
      mixer.update(c.duration + 1);
      dirty = true;
    },
    setLabel(text) {
      label?.set(text);
      dirty = true;
    },
    front() {
      const host = p.body && model.getObjectByName(ICONS3D.label.body);
      if (!host || !inst.outer.visible) return null;
      host.updateWorldMatrix(true, false);
      const { min, max } = p.body!;
      const at = (x: number, y: number, z: number): [number, number] => {
        const v = new THREE.Vector3(x, y, z).applyMatrix4(host.matrixWorld);
        return [v.x, -v.y];
      };
      // the four corners of the walls, left to right as seen; of the middle two, the near one is lower
      const c = [[min.x, min.z], [max.x, min.z], [max.x, max.z], [min.x, max.z]]
        .map(([x, z]) => ({ top: at(x!, max.y, z!), low: at(x!, min.y, z!) }))
        .sort((a, b) => a.top[0] - b.top[0]);
      const l = c[0]!, r = c[3]!, near = c[1]!.top[1] > c[2]!.top[1] ? c[1]! : c[2]!;
      return [l.top, near.top, r.top, r.low, near.low, l.low];
    },
    glide(ms, arc = 0) {
      inst.from = inst.last;
      inst.t0 = frameTime();
      inst.dur = reduced ? 0 : ms;
      inst.arc = arc;
      dirty = true;
      return new Promise((done) => (inst.done = done));
    },
    remove() {
      scene.remove(outer);
      label?.dispose();
      const i = live.indexOf(inst);
      if (i >= 0) live.splice(i, 1);
      inst.done?.();
      dirty = true;
    },
  };
  inst.hold(opts.clip ?? ICONS3D.rest[name]);
  live.push(inst);
  return inst;
}

// --- the box's counter ----------------------------------------------------------------------------
// Drawn after the ink, as a flat number on a card inside the box. It hides wherever the models are
// nearer (the front wall), and a little around them, so the front wall's line stays on top.
const labelScene = new THREE.Scene();
const labels = new Set<{ mesh: THREE.Mesh; proxy: THREE.Object3D; icon: () => number }>();
const labelMat = () =>
  new THREE.ShaderMaterial({
    uniforms: { tMap: { value: null }, tDepth: { value: null }, uRes: { value: new THREE.Vector2() }, uReach: { value: 8 } },
    transparent: true,
    depthTest: false,
    depthWrite: false,
    blending: THREE.CustomBlending,
    blendSrc: THREE.OneFactor,
    blendDst: THREE.OneMinusSrcAlphaFactor,
    vertexShader: /* glsl */ `
      varying vec2 vUv;
      void main() { vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }`,
    fragmentShader: /* glsl */ `
      uniform sampler2D tMap, tDepth;
      uniform vec2 uRes;
      uniform float uReach;
      varying vec2 vUv;
      void main() {
        vec4 c = texture2D(tMap, vUv);
        if (c.a < 0.02) discard;
        vec2 s = gl_FragCoord.xy / uRes;
        float z = gl_FragCoord.z - 1e-5;
        for (int i = 0; i < 9; i++) {
          float a = float(i) * 0.7854;
          vec2 o = i == 8 ? vec2(0.0) : vec2(cos(a), sin(a)) * uReach;
          if (texture2D(tDepth, s + o / uRes).x < z) discard;
        }
        gl_FragColor = vec4(c.rgb * c.a, c.a);
      }`,
  });

/** `icon`: the box's drawn size now, px. */
function makeLabel(model: THREE.Object3D, body: THREE.Box3, icon: () => number) {
  const L = ICONS3D.label;
  const host = model.getObjectByName(L.body) ?? model;
  const size = body.getSize(new THREE.Vector3());
  const h = size.y * L.height, w = h * 2;
  const proxy = new THREE.Object3D();
  // the front wall is the body's -z side (the side that faces the viewer)
  proxy.position.set((body.min.x + body.max.x) / 2, body.max.y + size.y * L.lift, body.min.z + size.z * L.inset);
  proxy.rotation.y = Math.PI;
  host.add(proxy);
  const canvas = document.createElement('canvas');
  canvas.width = 512;
  canvas.height = 256;
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.NoColorSpace;
  const mat = labelMat();
  mat.uniforms.tMap!.value = tex;
  const mesh = new THREE.Mesh(new THREE.PlaneGeometry(w, h), mat);
  mesh.matrixAutoUpdate = false;
  mesh.matrixWorldAutoUpdate = false;
  mesh.visible = false;
  labelScene.add(mesh);
  const entry = { mesh, proxy, icon };
  labels.add(entry);
  let text: string | null = null;
  const draw = () => {
    const g = canvas.getContext('2d')!;
    g.clearRect(0, 0, 512, 256);
    if (text) {
      // the red card: a cut scrap, a little crooked
      const P = L.paper;
      g.save();
      g.translate(256, 128);
      g.rotate((P.tilt * Math.PI) / 180);
      g.fillStyle = P.color;
      const w = P.w / 2, h = P.h / 2;
      g.beginPath();
      g.moveTo(-w, -h + 6);
      g.lineTo(-w * 0.3, -h);
      g.lineTo(w, -h + 10);
      g.lineTo(w - 6, h * 0.2);
      g.lineTo(w - 2, h);
      g.lineTo(-w + 8, h - 4);
      g.lineTo(-w + 3, 0);
      g.closePath();
      g.fill();
      g.restore();
      g.font = L.font;
      g.fillStyle = L.color;
      g.textAlign = 'center';
      g.textBaseline = 'middle';
      g.fillText(text, 256, 140);
    }
    tex.needsUpdate = true;
    dirty = true;
  };
  return {
    set(t: string | null) {
      if (t === text) return;
      text = t;
      mesh.visible = !!t;
      draw();
      // the hand font may still be on its way
      if (t) void document.fonts?.load(L.font).then(draw);
    },
    dispose() {
      labelScene.remove(mesh);
      host.remove(proxy);
      labels.delete(entry);
      tex.dispose();
    },
  };
}

function drawLabels() {
  if (!labels.size || !renderer) return;
  const size = renderer.getDrawingBufferSize(new THREE.Vector2());
  let any = false;
  for (const { mesh, proxy, icon } of labels) {
    // shown only with its box
    let o: THREE.Object3D | null = proxy, shown = true;
    while (o) {
      if (!o.visible) shown = false;
      o = o.parent;
    }
    mesh.matrixWorld.copy(proxy.matrixWorld);
    const u = (mesh.material as THREE.ShaderMaterial).uniforms;
    u.tDepth!.value = ink.depthTexture;
    u.uRes!.value.copy(size);
    u.uReach!.value = ink.lineReach(icon() / ICONS3D.tunedAt.size);
    mesh.userData.shown = shown;
    if (shown && mesh.visible) any = true;
  }
  if (!any) return;
  const hidden: THREE.Mesh[] = [];
  for (const { mesh } of labels) if (!mesh.userData.shown && mesh.visible) (mesh.visible = false, hidden.push(mesh));
  renderer.setRenderTarget(null);
  renderer.autoClear = false;
  renderer.render(labelScene, camera);
  renderer.autoClear = true;
  for (const m of hidden) m.visible = true;
}

function anchorRect(inst: Inst): (Rect & { nw: number; nh: number }) | null {
  const a = typeof inst.anchor === 'function' ? inst.anchor() : inst.anchor;
  if (a) {
    if (!a.isConnected) return null;
    const r = a.getBoundingClientRect();
    if (r.width < 1 || r.height < 1) return null;
    // untransformed size, so a CSS squash on the anchor squashes the icon instead of resizing it
    const el = a as HTMLElement;
    const nw = el.offsetWidth || r.width, nh = el.offsetHeight || r.height;
    return { x: r.left, y: r.top, w: r.width, h: r.height, nw, nh };
  }
  if (inst.rect) return { ...inst.rect, nw: inst.rect.w, nh: inst.rect.h };
  return null;
}

const ease = (t: number) => (t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2);

function frame() {
  requestAnimationFrame(frame);
  if (!renderer || !ready()) return;
  // everything steps on the page's beat (fps.ts): clips, glides and redraws
  const now = frameTime();
  if (now === beat && !dirty) return;
  const dt = beat ? Math.min((now - beat) / 1000, 0.25) : 0;
  beat = now;
  const regions: InkRegion[] = [];
  const keys: string[] = [];
  let animating = false;
  const refs = new Array<number>(4).fill(0);
  for (const inst of live) {
    if (inst.playing > 0) {
      inst.mixer.update(dt);
      animating = true;
    }
    const r = inst.visible ? anchorRect(inst) : null;
    if (!r) {
      inst.outer.visible = false;
      continue;
    }
    // the icon's box: the anchor's (gliding from where it was, along an arc)
    let cx = r.x + r.w / 2, cy = r.y + r.h / 2;
    let size = Math.min(r.nw, r.nh);
    let sx = r.w / r.nw, sy = r.h / r.nh;
    if (inst.from && inst.dur >= 0) {
      const t = inst.dur > 0 ? Math.min(1, (now - inst.t0) / inst.dur) : 1;
      const k = ease(t);
      const f = inst.from;
      cx = f.x + f.w / 2 + (cx - f.x - f.w / 2) * k;
      cy = f.y + f.h / 2 + (cy - f.y - f.h / 2) * k - Math.sin(Math.PI * k) * inst.arc;
      const fs = Math.min(f.w, f.h);
      size = fs + (size - fs) * k;
      sx = 1 + (sx - 1) * k;
      sy = 1 + (sy - 1) * k;
      animating = true;
      if (t >= 1) {
        inst.from = null;
        const d = inst.done;
        inst.done = null;
        d?.();
      }
    }
    cx += inst.offset.x;
    cy += inst.offset.y;
    size *= inst.offset.s;
    const px = size * ICONS3D.fit[inst.name];
    inst.size = px;
    inst.last = { x: cx - size / 2, y: cy - size / 2, w: size, h: size };
    inst.outer.visible = true;
    inst.outer.position.set(cx, -cy, 0);
    inst.outer.scale.set(px * sx, px * sy, px);
    inst.roll.rotation.z = -inst.pose.roll;
    inst.elev.rotation.x = 0;
    inst.turn.rotation.set(inst.pose.tilt, inst.pose.spin, 0);
    const m = Math.max(px * sx, px * sy) * (0.5 + ICONS3D.margin) + ICONS3D.marginPx;
    regions.push({ x: cx - m, y: cy - m, w: 2 * m, h: 2 * m, k: px / ICONS3D.tunedAt.size });
    keys.push(`${cx.toFixed(1)},${cy.toFixed(1)},${(px * sx).toFixed(1)},${(px * sy).toFixed(1)},${inst.pose.tilt},${inst.pose.spin},${inst.pose.roll}`);
    const k = Object.keys(INK.lines).indexOf(inst.name);
    if (k >= 0) refs[k] = Math.max(refs[k]!, px * ICONS3D.depthRef);
  }
  refs.forEach((v, i) => (ink.depthRef[i] = v || 1));
  const boil = INK.boilFps > 0 ? Math.floor((now / 1000) * INK.boilFps) : 0;
  // raw values: the ink pass writes colours as they are, like the page's sheet
  INK.paper.setRGB(...PAPER.color, THREE.LinearSRGBColorSpace);
  const key = keys.join('|') + '#' + boil + '#' + INK.paper.getHexString();
  if (!dirty && !animating && key === lastKey) return;
  lastKey = key;
  dirty = false;
  ink.render(renderer, scene, camera, now / 1000, regions);
  drawLabels();
}

/** Whether the icons are ready to use (the models loaded). */
export const icons3dReady = () => ready();

// for tuning from the console (dev only)
if (import.meta.env.DEV) Object.assign(window, { icons3d: { live, ICONS3D, INK, poke: () => (dirty = true) } });
