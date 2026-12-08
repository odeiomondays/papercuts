// A tuning panel for the ink shader: the overall look (widths, marker, hatching, colours, light)
// and, per icon, which kinds of line it draws (outline, overlaps, creases, seams) and how picky
// each one is. "copy values" grabs everything as JSON. Values persist in localStorage.
import * as THREE from 'three';
import { INK, LIGHT, lightFrom, type LineSet } from './ink';

type LookKey = 'outerWidth' | 'innerWidth' | 'rough' | 'wobble' | 'wobbleScale' | 'boilFps' | 'hatch1' | 'hatch2' | 'hatchGap' | 'hatchWidth';
type LineNum = 'overlapDepth' | 'creaseAngle' | 'creaseReach' | 'speck';
type LineFlag = 'outline' | 'overlaps' | 'creases' | 'seams';

const LOOK: [LookKey, string, number, number, number][] = [
  ['outerWidth', 'outline width (px)', 1, 16, 0.5],
  ['innerWidth', 'inner lines width (px)', 1, 16, 0.5],
  ['rough', 'rough edge (px)', 0, 3, 0.1],
  ['wobble', 'line wobble (px)', 0, 8, 0.1],
  ['wobbleScale', 'wobble size', 1, 30, 0.5],
  ['boilFps', 'boil (redraws/s)', 0, 24, 1],
  ['hatch1', 'hatch: shade start (0 = off)', 0, 1, 0.01],
  ['hatch2', 'cross-hatch: shade start', 0, 1, 0.01],
  ['hatchGap', 'hatch spacing (px)', 2, 20, 0.5],
  ['hatchWidth', 'hatch stroke (px)', 0.2, 4, 0.1],
];

/** Per icon: a switch per kind of line, each followed by its own sliders. */
const LINES: [LineFlag, string, [LineNum, string, number, number, number][]][] = [
  ['outline', 'outline (silhouette)', []],
  ['overlaps', 'overlaps (part in front of part)', [['overlapDepth', 'depth jump (lower = more)', 0.002, 0.2, 0.001]]],
  ['creases', 'creases (folds)', [
    ['creaseAngle', 'fold angle ° (lower = more)', 5, 150, 1],
    ['creaseReach', 'fold reach px (rounded edges)', 1, 8, 0.5],
  ]],
  ['seams', 'seams (part meets part)', []],
];
const SPECK: [LineNum, string, number, number, number] = ['speck', 'drop specks up to (px)', 0, 8, 1];

const KEY = 'cutcutcut:ink3';   // new key: the line controls changed, old saved values don't apply

const light = { ...LIGHT };

function applyLight() {
  lightFrom(light.turn, light.rise, INK.light);
}

function values() {
  const out: Record<string, unknown> = {};
  for (const [k] of LOOK) out[k] = INK[k];
  out.paper = '#' + INK.paper.getHexString();
  out.ink = '#' + INK.ink.getHexString();
  out.light = { ...light };
  out.lines = JSON.parse(JSON.stringify(INK.lines));
  return out;
}

function apply(v: Record<string, any>) {
  for (const [k] of LOOK) if (typeof v[k] === 'number') INK[k] = v[k];
  if (v.paper) INK.paper.set(v.paper);
  if (v.ink) INK.ink.set(v.ink);
  if (v.light) Object.assign(light, v.light);
  if (v.lines) for (const [name, L] of Object.entries(INK.lines)) if (v.lines[name]) Object.assign(L, v.lines[name]);
  applyLight();
}

export function mountTuner(host: HTMLElement) {
  const defaults = values();
  try {
    const saved = JSON.parse(localStorage.getItem(KEY) ?? 'null');
    if (saved) apply(saved);
  } catch { /* bad saved values: keep the defaults */ }
  applyLight();
  const save = () => localStorage.setItem(KEY, JSON.stringify(values()));
  const shows: (() => void)[] = [];

  const panel = document.createElement('details');
  panel.className = 'tuner';
  panel.open = true;
  panel.innerHTML = '<summary>shader</summary>';

  const section = (title: string, open = true) => {
    const d = document.createElement('details');
    d.className = 'tuner-section';
    d.open = open;
    d.innerHTML = `<summary>${title}</summary>`;
    panel.append(d);
    return d;
  };
  const row = (into: HTMLElement, label: string, input: HTMLInputElement, out?: HTMLElement) => {
    const l = document.createElement('label');
    l.append(Object.assign(document.createElement('span'), { textContent: label }), input);
    if (out) l.append(out);
    into.append(l);
    return l;
  };
  const slider = (into: HTMLElement, label: string, min: number, max: number, step: number, get: () => number, set: (v: number) => void) => {
    const i = Object.assign(document.createElement('input'), { type: 'range', min: String(min), max: String(max), step: String(step) });
    const o = document.createElement('output');
    const show = () => { i.value = String(get()); o.textContent = String(+get().toFixed(3)); };
    i.oninput = () => { set(+i.value); show(); save(); };
    show();
    shows.push(show);
    return row(into, label, i, o);
  };
  const toggle = (into: HTMLElement, label: string, get: () => boolean, set: (v: boolean) => void, after: () => void) => {
    const i = Object.assign(document.createElement('input'), { type: 'checkbox' });
    const show = () => { i.checked = get(); after(); };
    i.onchange = () => { set(i.checked); show(); save(); };
    const l = row(into, label, i);
    l.className = 'tuner-toggle';
    i.checked = get();
    shows.push(show);
    return show;
  };
  const color = (into: HTMLElement, label: string, c: THREE.Color) => {
    const i = Object.assign(document.createElement('input'), { type: 'color', value: '#' + c.getHexString() });
    i.oninput = () => { c.set(i.value); save(); };
    row(into, label, i);
    shows.push(() => { i.value = '#' + c.getHexString(); });
  };

  // per icon: which lines, and how picky
  for (const [name, L] of Object.entries(INK.lines) as [string, LineSet][]) {
    const box = section(`lines: ${name}`);
    for (const [flag, label, nums] of LINES) {
      // the switch, then its sliders; sliders of a switched-off kind are dimmed
      const subs: HTMLElement[] = [];
      const dim = () => subs.forEach((s) => s.classList.toggle('off', !L[flag]));
      toggle(box, label, () => L[flag], (v) => (L[flag] = v), dim);
      for (const [k, l, min, max, step] of nums) subs.push(slider(box, '· ' + l, min, max, step, () => L[k], (v) => (L[k] = v)));
      dim();
    }
    const [k, l, min, max, step] = SPECK;
    slider(box, l, min, max, step, () => L[k], (v) => (L[k] = v));
  }

  const look = section('look', false);
  for (const [k, label, min, max, step] of LOOK) slider(look, label, min, max, step, () => INK[k], (v) => (INK[k] = v));
  slider(look, 'light: turn (°)', -180, 180, 1, () => light.turn, (v) => { light.turn = v; applyLight(); });
  slider(look, 'light: height (°)', 5, 90, 1, () => light.rise, (v) => { light.rise = v; applyLight(); });
  color(look, 'paper', INK.paper);
  color(look, 'ink', INK.ink);

  const buttons = document.createElement('div');
  buttons.className = 'tuner-buttons';
  const copy = Object.assign(document.createElement('button'), { textContent: 'copy values' });
  copy.onclick = async () => {
    const text = JSON.stringify(values(), null, 2);
    try { await navigator.clipboard.writeText(text); copy.textContent = 'copied!'; } catch { prompt('values', text); }
    setTimeout(() => (copy.textContent = 'copy values'), 1200);
  };
  const reset = Object.assign(document.createElement('button'), { textContent: 'reset' });
  reset.onclick = () => {
    localStorage.removeItem(KEY);
    apply(JSON.parse(JSON.stringify(defaults)));
    shows.forEach((s) => s());
  };
  buttons.append(copy, reset);
  panel.append(buttons);
  host.append(panel);
}
