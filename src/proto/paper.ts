// The page's paper: a port of the user's "Paper Texture Fill" Figma shader (cellular tooth,
// fibers, formation, crumple, folds, dust, matte lighting), from WGSL to WebGL GLSL. It renders
// once to a canvas the size of the page and becomes the page's background image; it re-renders
// when the page changes size. Settings are the ones on the Figma layout frame (PAPER below).
// Without WebGL the page keeps its flat paper colour.

// --- parameters: the Figma shader's properties ------------------------------------------------
export const PAPER = {
  color: [0.957, 0.937, 0.902] as [number, number, number],
  intensity: 0.7,
  tooth: 0.14,
  grain: 0.4,
  scale: 1.5,
  fibers: 0.35,
  fiberScale: 1,
  mottling: 0.35,
  sheen: 0.3,
  lightAngle: 65,
  lightElevation: 40,
  lightFalloff: 0.15,
  surfaceFlatness: 7,
  crumpleAmount: 0.15,
  crumpleScale: 4,
  fold: 0,
  foldStyle: 0,
  foldCount: 3,
  foldSharpness: 0.5,
  foldSeed: 0,
  dustAmount: 0,
  dustBrightness: 0.25,
  dustDensity: 80,
  dustSize: 0.004,
  seed: 1,
  /** Highest device pixel ratio rendered (the texture is fine grained; 2 is plenty). */
  maxDpr: 2,
};
// ----------------------------------------------------------------------------------------------

const VS = `attribute vec2 pos; varying vec2 uv;
void main() { uv = vec2(pos.x * 0.5 + 0.5, 0.5 - pos.y * 0.5); gl_Position = vec4(pos, 0.0, 1.0); }`;

const FS = `precision highp float;
varying vec2 uv;
uniform vec4 paper, u1, u2, u3, u4, u5, u6, u7;

float hash2(vec2 p) { vec2 q = fract(p * vec2(123.34, 456.21)); q = q + dot(q, q + 45.32); return fract(q.x * q.y); }
vec2 hash22(vec2 p) { return vec2(hash2(p), hash2(p + vec2(19.19, 7.31))); }
float vnoise(vec2 p) {
  vec2 i = floor(p); vec2 f = fract(p); vec2 u = f * f * (3.0 - 2.0 * f);
  float a = hash2(i), b = hash2(i + vec2(1.0, 0.0)), c = hash2(i + vec2(0.0, 1.0)), d = hash2(i + vec2(1.0, 1.0));
  return mix(mix(a, b, u.x), mix(c, d, u.x), u.y);
}
float fbm(vec2 p) {
  float v = 0.0; float amp = 0.5; vec2 q = p;
  mat2 rot = mat2(0.8, 0.6, -0.6, 0.8);
  for (int k = 0; k < 5; k++) { v += amp * vnoise(q); q = rot * q * 2.03 + vec2(17.0, 9.2); amp *= 0.5; }
  return v;
}
vec2 worley2(vec2 p) {
  vec2 c = floor(p); vec2 f = fract(p); float f1 = 8.0; float f2 = 8.0;
  for (int y = -1; y <= 1; y++) for (int x = -1; x <= 1; x++) {
    vec2 o = vec2(float(x), float(y)); vec2 r = o + hash22(c + o) - f; float d = dot(r, r);
    if (d < f1) { f2 = f1; f1 = d; } else if (d < f2) { f2 = d; }
  }
  return vec2(sqrt(f1), sqrt(f2));
}
vec2 fiberLayer(vec2 p, float cellSize, float seed, float density) {
  vec2 q = p / cellSize; vec2 c = floor(q); float m = 0.0; float tone = 0.0;
  for (int y = -1; y <= 1; y++) for (int x = -1; x <= 1; x++) {
    vec2 id = c + vec2(float(x), float(y));
    float present = step(1.0 - density, hash2(id + vec2(seed * 0.31, 4.7)));
    vec2 center = id + hash22(id + vec2(1.3, seed));
    float ang = hash2(id + vec2(9.1, 2.2)) * 6.2831853;
    float cs = cos(ang); float sn = sin(ang);
    vec2 d = q - center;
    float lx = cs * d.x + sn * d.y; float ly = -sn * d.x + cs * d.y;
    float bend = (hash2(id + vec2(5.5, 1.1)) - 0.5) * 1.8;
    float len = 0.4 + hash2(id + vec2(3.3, 8.8)) * 0.5;
    float width = (0.45 + hash2(id + vec2(7.7, 0.4)) * 0.8) / cellSize;
    ly = ly - bend * lx * lx + (vnoise(vec2(lx * 7.0, 0.0) + id * 3.1) - 0.5) * width * 2.0;
    float along = 1.0 - smoothstep(len * 0.5, len, abs(lx));
    float fade = 0.35 + 0.65 * hash2(id + vec2(4.4, 2.8));
    float line = (1.0 - smoothstep(width * 0.3, width, abs(ly))) * along * present * fade;
    if (line > m) { m = line; tone = hash2(id + vec2(2.1, 6.6)) - 0.5; }
  }
  return vec2(m, tone);
}
vec2 fiberField(vec2 p, float seed) {
  float fs = max(u1.z, 0.1);
  vec2 big = fiberLayer(p, 10.0 * fs, seed, 0.22);
  vec2 small = fiberLayer(p + vec2(31.7, 12.9), 4.5 * fs, seed + 5.0, 0.15);
  return big.x >= small.x * 0.6 ? big : vec2(small.x * 0.6, small.y);
}
float paperHeight(vec2 p, float seed) {
  vec2 w = worley2(p * 0.16); float bumps = 1.0 - smoothstep(0.0, 0.95, w.x);
  vec2 w2 = worley2(p * 0.45 + vec2(13.1, 7.7)); float small = 1.0 - smoothstep(0.0, 0.95, w2.x);
  float n = fbm(p * 0.09); float micro = vnoise(p * 0.85);
  float h = (bumps * 0.45 + small * 0.25 + n * 0.3) * u1.w * 1.6;
  h += micro * u1.x * 0.45;
  h += fiberField(p, seed).x * u1.y * 0.5;
  return h;
}
vec3 crumpleGrad(vec2 q0) {
  vec2 grad = vec2(0.0); float crease = 0.0; float amp = 1.0; vec2 q = q0;
  for (int oct = 0; oct < 2; oct++) {
    vec2 c = floor(q); vec2 f = fract(q); vec2 sumG = vec2(0.0); float sumW = 0.0; float f1 = 8.0; float f2 = 8.0;
    for (int y = -1; y <= 1; y++) for (int x = -1; x <= 1; x++) {
      vec2 o = vec2(float(x), float(y)); vec2 r = o + hash22(c + o) - f; float d2 = dot(r, r);
      float wgt = exp(-24.0 * d2);
      sumG += wgt * (hash22(c + o + vec2(31.0, 17.0)) - 0.5) * 2.0; sumW += wgt;
      if (d2 < f1) { f2 = f1; f1 = d2; } else if (d2 < f2) { f2 = d2; }
    }
    grad += sumG / max(sumW, 1e-5) * amp;
    if (oct == 0) crease = 1.0 - smoothstep(0.0, 0.06, sqrt(f2) - sqrt(f1));
    q = q * 2.3 + vec2(17.0, 5.0); amp *= 0.45;
  }
  return vec3(grad, crease);
}
vec3 foldInfo(int i, vec2 px, vec2 res) {
  float fi = float(i); float fseed = u5.w; float count = u5.y;
  if (u6.x < 0.5) {
    vec2 h = hash22(vec2(fi * 7.13 + fseed * 3.7, fseed * 1.91 + 2.0));
    vec2 center = (vec2(0.2) + h * 0.6) * res;
    float ang = hash2(vec2(fi * 3.1 + fseed, 11.0 + fseed * 0.7)) * 3.14159265;
    vec2 nrm = vec2(cos(ang), sin(ang));
    return vec3(dot(px - center, nrm), nrm);
  }
  bool horizontal = mod(fi, 2.0) < 0.5;
  float hCount = ceil(count * 0.5); float vCount = floor(count * 0.5); float j = floor(fi * 0.5);
  float t = horizontal ? (j + 1.0) / (hCount + 1.0) : (j + 1.0) / (vCount + 1.0);
  float d = horizontal ? px.y - t * res.y : px.x - t * res.x;
  vec2 nrm = horizontal ? vec2(0.0, 1.0) : vec2(1.0, 0.0);
  return vec3(d, nrm);
}
float dustMask(vec2 px, vec2 res) {
  float density = max(u4.z, 1.0); vec2 g = px / res.y * density; vec2 cell = floor(g);
  float rad = max(u4.w, 0.0001) * density; float seed = u6.w; float m = 0.0;
  for (int y = -1; y <= 1; y++) for (int x = -1; x <= 1; x++) {
    vec2 id = cell + vec2(float(x), float(y));
    float roll = hash2(id + vec2(seed * 1.7, 3.3));
    vec2 pos = id + hash22(id + vec2(seed, 8.1));
    float r = rad * (0.4 + hash2(id + vec2(2.9, seed)) * 1.2);
    float wob = 1.0 + (vnoise((g - pos) * 6.0 / max(r, 0.001) + id) - 0.5) * 0.6;
    float dist = length(g - pos) * wob;
    float speck = 1.0 - smoothstep(r * 0.5, r, dist);
    m = max(m, speck * (roll < u4.x ? 1.0 : 0.0));
  }
  return m;
}
void main() {
  vec2 res = u7.xy; vec2 px = uv * res; float seed = u6.w;
  float scale = max(u6.z, 0.05);
  vec2 seedOff = vec2(seed * 37.13, seed * 91.71);
  vec2 p = px / scale + seedOff;
  float e = 1.0;
  float h0 = paperHeight(p, seed);
  float hx = paperHeight(p + vec2(e / scale, 0.0), seed);
  float hy = paperHeight(p + vec2(0.0, e / scale), seed);
  vec2 grad = vec2(hx - h0, hy - h0) / e;
  float crumpleScale = max(u2.y, 0.1);
  vec3 cr = crumpleGrad(px / res.y * crumpleScale + seedOff * 0.01);
  grad += cr.xy * u2.x * 0.35;
  float foldLine = 0.0;
  float soft = mix(40.0, 0.6, clamp(u5.z, 0.0, 1.0));
  float lineW = mix(5.0, 1.0, clamp(u5.z, 0.0, 1.0));
  for (int i = 0; i < 8; i++) {
    if (float(i) < u5.y && u5.x > 0.0) {
      vec3 fd = foldInfo(i, px, res);
      float sgn = mod(float(i), 2.0) < 0.5 ? 1.0 : -1.0;
      grad += u5.x * sgn * 0.18 * fd.x / sqrt(fd.x * fd.x + soft * soft) * fd.yz;
      foldLine = max(foldLine, exp(-(fd.x * fd.x) / (lineW * lineW)));
    }
  }
  vec3 n = normalize(vec3(-grad.x, -grad.y, max(u2.z, 0.1) * 0.15));
  float az = u3.x; float el = u3.y;
  vec3 ldir = vec3(cos(el) * cos(az), cos(el) * sin(az), sin(el));
  float flatL = max(sin(el), 0.05);
  float diffuse = max(dot(n, ldir), 0.0) / flatL;
  vec3 refl = reflect(-ldir, n);
  float spec = (pow(max(refl.z, 0.0), 6.0) - pow(flatL, 6.0)) * u3.w * 0.09;
  vec3 paperRgb = paper.rgb; vec3 outRgb = paperRgb;
  float formation = fbm(p * 0.03) * 0.7 + fbm(p * 0.11 + vec2(7.0, 3.0)) * 0.3 - 0.5;
  float mott = u3.z;
  vec2 fib = fiberField(p, seed);
  vec3 fibTone = paperRgb * (fib.y > 0.0 ? 1.06 : 0.8);
  outRgb = mix(outRgb, fibTone, clamp(fib.x * u1.y * 0.7, 0.0, 1.0));
  float intensity = u2.w;
  float shade = mix(1.0, diffuse, intensity);
  shade += (vnoise(p * 0.85) - 0.5) * u1.x * 0.05;
  shade += formation * mott * 0.1;
  shade -= cr.z * u2.x * 0.04 * intensity;
  shade -= foldLine * u5.x * 0.08;
  vec2 cuv = uv - vec2(0.5);
  shade *= 1.0 + u6.y * dot(cuv, normalize(ldir.xy + vec2(1e-5))) * 0.35;
  outRgb = outRgb * shade + vec3(spec * intensity);
  if (u4.x > 0.0) outRgb = mix(outRgb, vec3(u4.y), dustMask(px, res));
  gl_FragColor = vec4(clamp(outRgb, 0.0, 1.0), 1.0);
}`;

/** Renders the paper at w x h CSS px and returns it as an image URL (or null without WebGL). */
export function renderPaper(w: number, h: number, dpr = Math.min(window.devicePixelRatio || 1, PAPER.maxDpr)): string | null {
  const canvas = document.createElement('canvas');
  canvas.width = Math.round(w * dpr);
  canvas.height = Math.round(h * dpr);
  const gl = canvas.getContext('webgl', { preserveDrawingBuffer: true, antialias: false });
  if (!gl) return null;
  const sh = (type: number, src: string) => {
    const s = gl.createShader(type)!;
    gl.shaderSource(s, src);
    gl.compileShader(s);
    if (!gl.getShaderParameter(s, gl.COMPILE_STATUS)) throw new Error(gl.getShaderInfoLog(s) ?? 'shader');
    return s;
  };
  try {
    const prog = gl.createProgram()!;
    gl.attachShader(prog, sh(gl.VERTEX_SHADER, VS));
    gl.attachShader(prog, sh(gl.FRAGMENT_SHADER, FS));
    gl.linkProgram(prog);
    gl.useProgram(prog);
    const buf = gl.createBuffer();
    gl.bindBuffer(gl.ARRAY_BUFFER, buf);
    gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 1, -1, -1, 1, -1, 1, 1, -1, 1, 1]), gl.STATIC_DRAW);
    const loc = gl.getAttribLocation(prog, 'pos');
    gl.enableVertexAttribArray(loc);
    gl.vertexAttribPointer(loc, 2, gl.FLOAT, false, 0, 0);
    const P = PAPER, deg = Math.PI / 180;
    const set = (name: string, v: number[]) => gl.uniform4fv(gl.getUniformLocation(prog, name), v);
    set('paper', [...P.color, 1]);
    set('u1', [P.grain, P.fibers, P.fiberScale, P.tooth]);
    set('u2', [P.crumpleAmount, P.crumpleScale, P.surfaceFlatness, P.intensity]);
    set('u3', [P.lightAngle * deg, P.lightElevation * deg, P.mottling, P.sheen]);
    set('u4', [P.dustAmount, P.dustBrightness, P.dustDensity, P.dustSize]);
    set('u5', [P.fold, P.foldCount, P.foldSharpness, P.foldSeed]);
    set('u6', [P.foldStyle, P.lightFalloff, P.scale, P.seed]);
    // the shader works in CSS px, so the paper looks the same on any screen density
    set('u7', [w, h, 0, 0]);
    gl.viewport(0, 0, canvas.width, canvas.height);
    gl.drawArrays(gl.TRIANGLES, 0, 6);
    return canvas.toDataURL('image/jpeg', 0.9);
  } catch {
    return null;
  } finally {
    gl.getExtension('WEBGL_lose_context')?.loseContext();
  }
}

let refresh: () => void = () => undefined;

/** Tints the sheet: `hex` becomes the paper's ground, the texture stays on top. The game sets
 * it to the light tone of the day's lead (theme) hue. */
export function setPaperTint(hex: string) {
  PAPER.color = [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16) / 255) as [number, number, number];
  document.documentElement.style.setProperty('--paper', hex);
  refresh();
}

/** Lays the paper under `el` and keeps it fitted when the element grows. */
export function installPaper(el: HTMLElement) {
  let size = '';
  refresh = () => {
    size = '';
    apply();
  };
  const apply = () => {
    const w = Math.ceil(el.clientWidth), h = Math.ceil(Math.max(el.scrollHeight, window.innerHeight));
    const key = `${w}x${Math.ceil(h / 200) * 200}`;
    if (key === size || !w) return;
    size = key;
    const url = renderPaper(w, Math.ceil(h / 200) * 200);
    if (url) {
      el.style.backgroundImage = `url(${url})`;
      el.style.backgroundSize = '100% auto';
      // for layers that cover the screen with the same sheet (the start screen)
      document.documentElement.style.setProperty('--paper-img', `url(${url})`);
    }
  };
  apply();
  new ResizeObserver(() => apply()).observe(el);
}
