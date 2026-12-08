// The 3D icons (shoebox, scissors) from public/models, drawn with the ink shader. Click a model to
// play its main move; the buttons play every clip in the file. Dev page: /icons3d.html
import * as THREE from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { INK, makeInkPass, tagModel } from './ink';
import { mountTuner } from './tune';

interface Icon {
  name: string;
  root: THREE.Group;
  mixer: THREE.AnimationMixer;
  clips: Map<string, THREE.AnimationClip>;
  current?: THREE.AnimationAction;
  /** What a click plays; a toggle (open/close) alternates. */
  tap: string[];
  tapIndex: number;
}

/** Where each icon sits, how big, and how it faces the camera. */
/** rest: the clip whose last frame is the starting pose (box shut, scissors open as drawn).
 * Which lines each icon draws lives in INK.lines (ink.ts). */
const LAYOUT: Record<string, { file: string; x: number; size: number; tilt: number; spin: number; tap: string[]; rest: string }> = {
  shoebox: { file: 'models/shoebox.glb', x: -2.2, size: 2.9, tilt: 0.12, spin: Math.PI - 0.55, tap: ['open', 'close'], rest: 'close' },
  scissors: { file: 'models/scissors.glb', x: 2.3, size: 3.0, tilt: 1.0, spin: 0.2, tap: ['snip'], rest: 'open' },
};

const canvas = document.querySelector<HTMLCanvasElement>('#view')!;
const renderer = new THREE.WebGLRenderer({ canvas, antialias: false });
renderer.setPixelRatio(Math.min(devicePixelRatio, 2));
const scene = new THREE.Scene();
const camera = new THREE.PerspectiveCamera(30, 1, 0.1, 60);
camera.position.set(0, 4.2, 10.5);
camera.lookAt(0, 0.6, 0);
const ink = makeInkPass(1, 1);
const icons: Icon[] = [];

/** Side by side on wide screens, stacked on tall ones; the camera backs off until both fit. */
function layout(aspect: number) {
  const tall = aspect < 1;
  for (const icon of icons) {
    const L = LAYOUT[icon.name]!;
    const k = icon.name === 'shoebox' ? -1 : 1;
    icon.root.position.set(tall ? 0 : L.x, tall ? (k < 0 ? 0.9 : -2.9) : -0.8, 0);
  }
  // room for both, with the box's lid open: about 8.8 x 5 units wide, or 4.4 x 9 stacked
  const [sw, sh] = tall ? [4.4, 9.0] : [8.8, 5.0];
  const vfov = THREE.MathUtils.degToRad(camera.fov);
  const dist = Math.max(sh / 2 / Math.tan(vfov / 2), sw / 2 / (Math.tan(vfov / 2) * aspect)) * 1.15;
  const dir = new THREE.Vector3(0, 0.38, 1).normalize();
  camera.position.copy(dir.multiplyScalar(dist)).add(new THREE.Vector3(0, 0.6, 0));
  camera.lookAt(0, tall ? -0.2 : 0.4, 0);
}

function resize() {
  const w = canvas.clientWidth, h = canvas.clientHeight;
  renderer.setSize(w, h, false);
  camera.aspect = w / h;
  layout(camera.aspect);
  camera.updateProjectionMatrix();
  const pr = renderer.getPixelRatio();
  ink.setSize(Math.floor(w * pr), Math.floor(h * pr), pr);
}
addEventListener('resize', resize);

function play(icon: Icon, name: string) {
  const clip = icon.clips.get(name);
  if (!clip) return;
  const action = icon.mixer.clipAction(clip);
  if (icon.current && icon.current !== action) icon.current.stop();
  action.reset();
  action.setLoop(THREE.LoopOnce, 1);
  action.clampWhenFinished = true;
  action.play();
  icon.current = action;
}

async function load() {
  const loader = new GLTFLoader();
  const bar = document.querySelector('#clips')!;
  for (const [name, L] of Object.entries(LAYOUT)) {
    const gltf = await loader.loadAsync(import.meta.env.BASE_URL + L.file);
    const model = gltf.scene;
    tagModel(model, name);
    // centre the model on its own floor, then size it
    const holder = new THREE.Group();
    holder.add(model);
    const box = new THREE.Box3().setFromObject(model);
    const c = box.getCenter(new THREE.Vector3());
    model.position.sub(new THREE.Vector3(c.x, box.min.y, c.z));
    const big = Math.max(...box.getSize(new THREE.Vector3()).toArray());
    holder.scale.setScalar(L.size / big);
    const root = new THREE.Group();
    root.add(holder);
    holder.rotation.set(L.tilt, L.spin, 0);
    root.position.x = L.x;
    scene.add(root);
    const icon: Icon = { name, root, mixer: new THREE.AnimationMixer(model), clips: new Map(gltf.animations.map((a) => [a.name, a])), tap: L.tap, tapIndex: 0 };
    icons.push(icon);
    // start from the rest pose: the end of the rest clip, held
    play(icon, L.rest);
    icon.mixer.update(10);
    const group = document.createElement('div');
    group.className = 'group';
    group.innerHTML = `<b>${name}</b>`;
    for (const clip of gltf.animations) {
      const b = document.createElement('button');
      b.textContent = clip.name;
      b.onclick = () => play(icon, clip.name);
      group.append(b);
    }
    bar.append(group);
  }
}

// click a model: play its tap move
const ray = new THREE.Raycaster();
canvas.addEventListener('pointerdown', (e) => {
  const r = canvas.getBoundingClientRect();
  ray.setFromCamera(new THREE.Vector2(((e.clientX - r.left) / r.width) * 2 - 1, -((e.clientY - r.top) / r.height) * 2 + 1), camera);
  for (const icon of icons) {
    if (ray.intersectObject(icon.root, true).length) {
      play(icon, icon.tap[icon.tapIndex % icon.tap.length]!);
      icon.tapIndex++;
      break;
    }
  }
});

document.querySelector<HTMLInputElement>('#inkon')!.onchange = (e) => {
  ink.material.uniforms.uOn!.value = (e.target as HTMLInputElement).checked ? 1 : 0;
};
const boilRate = INK.boilFps;
document.querySelector<HTMLInputElement>('#boil')!.onchange = (e) => {
  INK.boilFps = (e.target as HTMLInputElement).checked ? boilRate : 0;
};

mountTuner(document.body);

const clock = new THREE.Clock();
function frame() {
  const dt = clock.getDelta();
  for (const i of icons) i.mixer.update(dt);
  ink.render(renderer, scene, camera, clock.elapsedTime);
  requestAnimationFrame(frame);
}

await load();
resize();
frame();
// for debugging from the console
Object.assign(window, { icons3d: { icons, play, INK, camera } });
