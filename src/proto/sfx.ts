// Tiny synthesized sound effects (no audio files): scissors snip, word chime, paper rip, tape.
let ctx: AudioContext | null = null;
let muted = false;

export function setMuted(m: boolean) {
  muted = m;
}
export function isMuted() {
  return muted;
}

function ac(): AudioContext | null {
  if (muted) return null;
  try {
    ctx ??= new AudioContext();
    if (ctx.state === 'suspended') void ctx.resume();
    return ctx;
  } catch {
    return null;
  }
}

function noise(a: AudioContext, seconds: number): AudioBufferSourceNode {
  const buf = a.createBuffer(1, Math.ceil(a.sampleRate * seconds), a.sampleRate);
  const d = buf.getChannelData(0);
  for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
  const src = a.createBufferSource();
  src.buffer = buf;
  return src;
}

function env(a: AudioContext, peak: number, attack: number, decay: number, at = a.currentTime): GainNode {
  const g = a.createGain();
  g.gain.setValueAtTime(0.0001, at);
  g.gain.exponentialRampToValueAtTime(peak, at + attack);
  g.gain.exponentialRampToValueAtTime(0.0001, at + attack + decay);
  g.connect(a.destination);
  return g;
}

/** Two quick metallic clicks: scissors closing. */
export function snip() {
  const a = ac();
  if (!a) return;
  for (const dt of [0, 0.06]) {
    const t = a.currentTime + dt;
    const n = noise(a, 0.05);
    const hp = a.createBiquadFilter();
    hp.type = 'highpass';
    hp.frequency.value = 3500;
    n.connect(hp).connect(env(a, 0.35, 0.002, 0.04, t));
    n.start(t);
  }
}

/** Rising notes, one per word in the chain. */
export function chime(kind: 'plain' | 'theme' | 'part', chain = 1) {
  const a = ac();
  if (!a) return;
  const base = kind === 'part' ? 660 : kind === 'theme' ? 523 : 440;
  [0, 4, 7].forEach((semi, i) => {
    const t = a.currentTime + i * 0.07;
    const o = a.createOscillator();
    o.type = 'triangle';
    o.frequency.value = base * Math.pow(2, (semi + (chain - 1) * 2) / 12);
    o.connect(env(a, 0.18, 0.01, 0.22, t));
    o.start(t);
    o.stop(t + 0.3);
  });
}

/** Long filtered noise sweep: paper tearing. */
export function rip() {
  const a = ac();
  if (!a) return;
  const n = noise(a, 0.5);
  const bp = a.createBiquadFilter();
  bp.type = 'bandpass';
  bp.Q.value = 1.2;
  bp.frequency.setValueAtTime(900, a.currentTime);
  bp.frequency.exponentialRampToValueAtTime(3200, a.currentTime + 0.45);
  n.connect(bp).connect(env(a, 0.5, 0.01, 0.45));
  n.start();
}

/** Low thump with a sticky crackle: tape slapped on. */
export function tape() {
  const a = ac();
  if (!a) return;
  const o = a.createOscillator();
  o.type = 'sine';
  o.frequency.setValueAtTime(160, a.currentTime);
  o.frequency.exponentialRampToValueAtTime(60, a.currentTime + 0.15);
  o.connect(env(a, 0.4, 0.005, 0.18));
  o.start();
  o.stop(a.currentTime + 0.25);
  const n = noise(a, 0.2);
  const lp = a.createBiquadFilter();
  lp.type = 'lowpass';
  lp.frequency.value = 1800;
  n.connect(lp).connect(env(a, 0.12, 0.01, 0.18));
  n.start();
}

/** A falling filtered-noise sweep: a word thrown through the air. */
export function whoosh() {
  const a = ac();
  if (!a) return;
  const n = noise(a, 0.3);
  const bp = a.createBiquadFilter();
  bp.type = 'bandpass';
  bp.Q.value = 2;
  bp.frequency.setValueAtTime(2400, a.currentTime);
  bp.frequency.exponentialRampToValueAtTime(500, a.currentTime + 0.26);
  n.connect(bp).connect(env(a, 0.22, 0.04, 0.22));
  n.start();
}

/** A paper slap: a short thump with a crisp edge (a word lands on the creature). */
export function thwack(big = false) {
  const a = ac();
  if (!a) return;
  const o = a.createOscillator();
  o.type = 'sine';
  o.frequency.setValueAtTime(big ? 140 : 190, a.currentTime);
  o.frequency.exponentialRampToValueAtTime(50, a.currentTime + 0.12);
  o.connect(env(a, big ? 0.5 : 0.35, 0.003, 0.14));
  o.start();
  o.stop(a.currentTime + 0.2);
  const n = noise(a, 0.08);
  const hp = a.createBiquadFilter();
  hp.type = 'highpass';
  hp.frequency.value = 2200;
  n.connect(hp).connect(env(a, 0.25, 0.002, 0.06));
  n.start();
}

/** A paper scrap dropping into the cardboard box: a soft low knock with a papery rustle. */
export function drop() {
  const a = ac();
  if (!a) return;
  const o = a.createOscillator();
  o.type = 'triangle';
  o.frequency.setValueAtTime(220, a.currentTime);
  o.frequency.exponentialRampToValueAtTime(90, a.currentTime + 0.08);
  o.connect(env(a, 0.22, 0.003, 0.09));
  o.start();
  o.stop(a.currentTime + 0.14);
  const n = noise(a, 0.1);
  const bp = a.createBiquadFilter();
  bp.type = 'bandpass';
  bp.frequency.value = 1400;
  n.connect(bp).connect(env(a, 0.1, 0.004, 0.07));
  n.start();
}

let lastFlick = 0;
/** A scrap flicked out of the box: a tiny dry tick (throttled, as many come out in a row). */
export function flick() {
  const a = ac();
  if (!a || a.currentTime - lastFlick < 0.05) return;
  lastFlick = a.currentTime;
  const n = noise(a, 0.03);
  const bp = a.createBiquadFilter();
  bp.type = 'bandpass';
  bp.frequency.value = 2600 + Math.random() * 1200;
  bp.Q.value = 3;
  n.connect(bp).connect(env(a, 0.08, 0.002, 0.025));
  n.start();
}
