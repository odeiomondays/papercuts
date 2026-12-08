// A hand-drawn look for 3D models: marker lines of constant width (like the user's Figma
// drawings), paper fill, optional hatching, redrawn a few times a second ("boiling").
//
// Four kinds of line, each switchable and tunable per icon (INK.lines):
//  - outline: the silhouette against the paper
//  - overlaps: where one part passes in front of another (a jump in depth)
//  - creases: where the surface folds (the normal turns more than an angle)
//  - seams: where one part (mesh) meets another, whatever the angle
// The outline can be drawn thicker or thinner than the inner lines (outerWidth / innerWidth).
//
// Passes:
//  1. the scene with INFO_MATERIAL into `info`: view normal (2 channels), part id, icon id + light,
//     plus depth.
//  2. `edge`: 1 px masks, R = outline, G = inner lines (overlaps, creases, seams).
//  3. `clean`: drops specks, marks with fewer than `speck` px around them.
//  4. `dx`: per mask, the horizontal distance to the nearest mark.
//  5. screen: the vertical half of an exact distance transform; ink goes where a mark is closer
//     than half its width. So lines are the same width at any angle, with round ends. The wobble
//     moves where this pass looks (smoothly), so lines shake without changing width.
import * as THREE from 'three';

/** Which lines one icon draws, and how picky each kind is. */
export interface LineSet {
  outline: boolean;
  overlaps: boolean;
  /** Depth jump, as a fraction of the distance, that counts as an overlap (lower = more lines). */
  overlapDepth: number;
  creases: boolean;
  /** How sharp a fold must be to get a line, degrees (lower = more lines). */
  creaseAngle: number;
  /** How far apart normals are compared, CSS px: rounded (bevelled) folds need a few px. */
  creaseReach: number;
  seams: boolean;
  /** Marks this small or smaller (px) are dropped, so stray dots go away. 0 = keep all. */
  speck: number;
}

/** Direction the light comes from (world), as two angles in degrees. */
export const LIGHT = { turn: -35, rise: 50 };

export function lightFrom(turn: number, rise: number, out = new THREE.Vector3()) {
  const t = THREE.MathUtils.degToRad(turn), r = THREE.MathUtils.degToRad(rise);
  return out.set(Math.sin(t) * Math.cos(r), Math.sin(r), Math.cos(t) * Math.cos(r)).normalize();
}

/** Every knob of the look, so it can be tuned (or swapped per icon) as data. */
export const INK = {
  paper: new THREE.Color('#f3efe6'),
  ink: new THREE.Color('#17140e'),
  /** Line widths in CSS px: the silhouette, and every line inside it. */
  outerWidth: 16,
  innerWidth: 16,
  /** Rough edge of the marker, px (0 = clean). */
  rough: 1.2,
  /** How far the line wanders, px; and the size of the wander, in screen fractions. */
  wobble: 4.1,
  wobbleScale: 4,
  /** Redraws per second: the boil. 0 freezes it. */
  boilFps: 4,
  /** Hatching: light below these gets one, then two directions of strokes. 0 = off. */
  hatch1: 0,
  hatch2: 0,
  /** Hatch stroke spacing and thickness, px. */
  hatchGap: 7.0,
  hatchWidth: 1.1,
  /** Direction the light comes from (world). */
  light: lightFrom(LIGHT.turn, LIGHT.rise),
  /** Per icon, in this order (at most 4): which lines it draws. */
  lines: {
    shoebox: { outline: true, overlaps: true, overlapDepth: 0.007, creases: true, creaseAngle: 46, creaseReach: 2.5, seams: false, speck: 0 },
    // thin parts: their own bevels pile up into specks, so the seams between parts carry the detail
    scissors: { outline: true, overlaps: true, overlapDepth: 0.002, creases: false, creaseAngle: 60, creaseReach: 2, seams: true, speck: 0 },
  } as Record<string, LineSet>,
};

/** Widest line the distance passes can draw, device px (half width + wobble room). */
const MAXR = 24;
/** Biggest speck the clean pass can drop, device px. */
const MAXS = 8;
const MAX_ICONS = 4;
/** Most regions that can each have their own size (InkRegion.k). */
const MAX_AT = 8;

export const INFO_MATERIAL = new THREE.ShaderMaterial({
  uniforms: { uLight: { value: new THREE.Vector3() } },
  side: THREE.DoubleSide,
  vertexShader: /* glsl */ `
    // set by tagModel: which icon (1..4) and which part (mesh) of it; untagged meshes read 0
    attribute float aIcon;
    attribute float aPart;
    varying vec3 vN;
    varying float vIcon, vPart;
    void main() {
      vN = normalize(normalMatrix * normal);
      vIcon = aIcon;
      vPart = aPart;
      gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
    }`,
  fragmentShader: /* glsl */ `
    uniform vec3 uLight;
    varying vec3 vN;
    varying float vIcon, vPart;
    void main() {
      vec3 n = normalize(vN);
      if (!gl_FrontFacing) n = -n;
      float light = clamp(dot(n, uLight) * 0.75 + 0.35, 0.0, 1.0);
      // octahedral normal in 2 channels, to leave room for the part id and icon id
      n /= abs(n.x) + abs(n.y) + abs(n.z);
      vec2 o = n.z >= 0.0 ? n.xy : (1.0 - abs(n.yx)) * vec2(n.x >= 0.0 ? 1.0 : -1.0, n.y >= 0.0 ? 1.0 : -1.0);
      gl_FragColor = vec4(o, floor(vPart + 0.5), floor(vIcon + 0.5) + light * 0.98);
    }`,
});

/** Tag a model for the ink: which icon it is (picks its INK.lines) and one id per mesh (seams). */
export function tagModel(model: THREE.Object3D, name: string) {
  const icon = Object.keys(INK.lines).indexOf(name) + 1;
  if (icon < 1 || icon > MAX_ICONS) throw new Error(`no INK.lines entry for ${name}`);
  let part = 0;
  model.traverse((o) => {
    if (!(o instanceof THREE.Mesh)) return;
    const g = o.geometry as THREE.BufferGeometry;
    const n = g.attributes.position!.count;
    g.setAttribute('aIcon', new THREE.BufferAttribute(new Float32Array(n).fill(icon), 1));
    g.setAttribute('aPart', new THREE.BufferAttribute(new Float32Array(n).fill(++part), 1));
  });
}

const QUAD_VS = /* glsl */ `
  varying vec2 vUv;
  void main() { vUv = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }`;

const NOISE = /* glsl */ `
  float hash(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
  float noise(vec2 p) {
    vec2 i = floor(p), f = fract(p);
    vec2 u = f * f * (3.0 - 2.0 * f);
    return mix(mix(hash(i), hash(i + vec2(1, 0)), u.x), mix(hash(i + vec2(0, 1)), hash(i + vec2(1, 1)), u.x), u.y);
  }`;

function pass(fragmentShader: string, uniforms: Record<string, THREE.IUniform>) {
  return new THREE.ShaderMaterial({ uniforms, vertexShader: QUAD_VS, fragmentShader, depthTest: false, depthWrite: false });
}

/** Options for a pass drawn over a page instead of on its own paper. */
export interface InkOptions {
  /** Paper only inside the models; transparent elsewhere (premultiplied alpha). */
  transparent?: boolean;
}

/** Where to draw, CSS px from the top-left; outside it nothing is computed (cheap on phones). */
export interface InkRegion {
  x: number; y: number; w: number; h: number;
  /** This icon's size against the size the look was tuned at: every px knob (widths, rough,
   * wobble and its waves) is multiplied by it, so a small icon looks like the big one shrunk. */
  k?: number;
}

export function makeInkPass(width: number, height: number, opts: InkOptions = {}) {
  const info = new THREE.WebGLRenderTarget(width, height, { type: THREE.HalfFloatType, depthTexture: new THREE.DepthTexture(width, height) });
  const nearest = { minFilter: THREE.NearestFilter, magFilter: THREE.NearestFilter } as const;
  const edge = new THREE.WebGLRenderTarget(width, height, nearest);
  const clean = new THREE.WebGLRenderTarget(width, height, nearest);
  const dx = new THREE.WebGLRenderTarget(width, height, { type: THREE.HalfFloatType, ...nearest });
  const res = new THREE.Vector2(width, height);
  // per icon: which lines are on (outline, overlaps, creases, seams), and their numbers
  // (overlap depth, crease turn, crease step px, speck px)
  const lineOn = Array.from({ length: MAX_ICONS }, () => new THREE.Vector4());
  const lineNum = Array.from({ length: MAX_ICONS }, () => new THREE.Vector4());
  // orthographic only: per icon, the depth that counts as "its size" for overlap lines
  const depthRef = new Array<number>(MAX_ICONS).fill(1);

  const ICON = /* glsl */ `
    uniform sampler2D tInfo, tDepth;
    uniform vec2 uRes;
    uniform vec4 uOn[${MAX_ICONS}], uNum[${MAX_ICONS}];
    float iconOf(vec2 uv) { return floor(texture2D(tInfo, uv).a); }
    // the icon at uv, or at a neighbour when uv is paper (outline marks can sit on the paper side)
    int iconNear(vec2 uv) {
      vec2 px = 1.0 / uRes;
      float k = iconOf(uv);
      k = max(k, max(iconOf(uv + vec2(px.x, 0.0)), iconOf(uv - vec2(px.x, 0.0))));
      k = max(k, max(iconOf(uv + vec2(0.0, px.y)), iconOf(uv - vec2(0.0, px.y))));
      return int(clamp(k, 0.0, ${MAX_ICONS}.0)) - 1;
    }`;

  const edgeMat = pass(/* glsl */ `
    ${ICON}
    uniform float uNear, uFar, uOrtho;
    uniform float uRef[${MAX_ICONS}];
    varying vec2 vUv;
    float lin(vec2 uv) {
      float z = texture2D(tDepth, uv).x;
      if (z >= 1.0) return 1e6;   // paper: infinitely far
      if (uOrtho > 0.5) return uNear + z * (uFar - uNear);
      z = z * 2.0 - 1.0;
      return (2.0 * uNear * uFar) / (uFar + uNear - z * (uFar - uNear));
    }
    vec3 nrm(vec4 t) {
      vec3 n = vec3(t.xy, 1.0 - abs(t.x) - abs(t.y));
      float f = max(-n.z, 0.0);
      n.x += n.x >= 0.0 ? -f : f;
      n.y += n.y >= 0.0 ? -f : f;
      return normalize(n);
    }
    // how much the normal turns across +-step px around uv, along dir: only inside one part
    // (where parts meet is a seam, not a crease)
    float turn(vec2 uv, vec2 dir, float step) {
      vec2 o = dir * step / uRes;
      if (lin(uv + o) > 1e5 || lin(uv - o) > 1e5) return 0.0;
      vec4 a = texture2D(tInfo, uv + o), b = texture2D(tInfo, uv - o);
      if (abs(a.b - b.b) > 0.5 || abs(floor(a.a) - floor(b.a)) > 0.5) return 0.0;
      return length(nrm(a) - nrm(b));
    }
    void main() {
      // every mark is 1 px wide, so after the distance passes every line gets its set width
      vec2 px = 1.0 / uRes;
      int k = iconNear(vUv);
      if (k < 0) { gl_FragColor = vec4(0.0); return; }
      vec4 on = uOn[k], num = uNum[k];
      vec2 u1 = vUv + vec2(px.x, 0.0), u2 = vUv + vec2(0.0, px.y);
      float d0 = lin(vUv), d1 = lin(u1), d2 = lin(u2);
      bool b0 = d0 > 1e5, b1 = d1 > 1e5, b2 = d2 > 1e5;
      float outer = 0.0, inner = 0.0;
      // outline: model on one side, paper on the other
      if (on.x > 0.5 && (b0 != b1 || b0 != b2)) outer = 1.0;
      if (!b0) {
        // overlaps: a jump in depth between two model pixels
        // (relative to the distance; with an orthographic camera, to the icon's own size)
        float r1 = uOrtho > 0.5 ? uRef[k] : min(d0, d1), r2 = uOrtho > 0.5 ? uRef[k] : min(d0, d2);
        // A steep face (a wall seen nearly edge-on) changes depth fast but evenly, so a jump only
        // counts where the slope breaks: the step past this pixel against the step before it.
        // Without this a small icon's side walls fill in black.
        if (on.y > 0.5) {
          float dm1 = lin(vUv - vec2(px.x, 0.0)), dm2 = lin(vUv - vec2(0.0, px.y));
          float s1 = dm1 > 1e5 ? 0.0 : d0 - dm1, s2 = dm2 > 1e5 ? 0.0 : d0 - dm2;
          if ((!b1 && abs(d1 - d0) > num.x * r1 && abs(d1 - d0 - s1) > num.x * r1) ||
              (!b2 && abs(d2 - d0) > num.x * r2 && abs(d2 - d0 - s2) > num.x * r2)) inner = 1.0;
        }
        // seams: two different parts side by side
        if (on.w > 0.5) {
          float p0 = texture2D(tInfo, vUv).b;
          if ((!b1 && abs(texture2D(tInfo, u1).b - p0) > 0.5) || (!b2 && abs(texture2D(tInfo, u2).b - p0) > 0.5)) inner = 1.0;
        }
        // creases: the normal turns across a few px (bevels turn gradually). Keep only the pixel
        // where the turn peaks across the line (along the strongest of 4 directions), so the
        // mark is 1 px wide. Weak peaks beside a strong one stay too (hysteresis): solid, not dashed.
        if (on.z > 0.5 && inner < 0.5) {
          float T = num.y, step = num.z;
          vec2 D[4];
          D[0] = vec2(1.0, 0.0); D[1] = vec2(0.0, 1.0); D[2] = vec2(0.7071, 0.7071); D[3] = vec2(0.7071, -0.7071);
          float t = 0.0; vec2 dir = D[0];
          for (int i = 0; i < 4; i++) { float v = turn(vUv, D[i], step); if (v > t) { t = v; dir = D[i]; } }
          bool peak = t >= turn(vUv - dir * px, dir, step) && t > turn(vUv + dir * px, dir, step);
          if (peak && t > T) inner = 1.0;
          else if (peak && t > T * 0.5) {
            for (int j = 0; j < 4; j++) {
              vec2 a = vUv + D[j] * px * 1.5, b = vUv - D[j] * px * 1.5;
              if (max(turn(a, D[0], step), turn(a, D[1], step)) > T || max(turn(b, D[0], step), turn(b, D[1], step)) > T) { inner = 1.0; break; }
            }
          }
        }
      }
      gl_FragColor = vec4(outer, inner, 0.0, 1.0);
    }`, {
    tInfo: { value: info.texture }, tDepth: { value: info.depthTexture }, uRes: { value: res },
    uOn: { value: lineOn }, uNum: { value: lineNum }, uNear: { value: 0.1 }, uFar: { value: 100 },
    uOrtho: { value: 0 }, uRef: { value: depthRef },
  });

  // drop specks: a mark is kept if its window (radius = speck px) holds more than speck marks,
  // so a dot of up to `speck` px goes while a line (even its end) stays
  const cleanMat = pass(/* glsl */ `
    ${ICON}
    uniform sampler2D tEdge;
    varying vec2 vUv;
    void main() {
      vec4 m = texture2D(tEdge, vUv);
      int k = iconNear(vUv);
      float s = k < 0 ? 0.0 : uNum[k].w;
      if (s < 0.5 || m.r + m.g < 0.5) { gl_FragColor = m; return; }
      vec2 c = vec2(0.0);
      for (int j = -${MAXS}; j <= ${MAXS}; j++) {
        if (abs(float(j)) > s) continue;
        for (int i = -${MAXS}; i <= ${MAXS}; i++) {
          if (abs(float(i)) > s) continue;
          c += step(0.5, texture2D(tEdge, vUv + vec2(float(i), float(j)) / uRes).rg);
        }
      }
      gl_FragColor = vec4(m.r * step(s + 0.5, c.x), m.g * step(s + 0.5, c.y), 0.0, 1.0);
    }`, {
    tInfo: { value: info.texture }, tDepth: { value: info.depthTexture }, uRes: { value: res },
    uOn: { value: lineOn }, uNum: { value: lineNum }, tEdge: { value: edge.texture },
  });

  const dxMat = pass(/* glsl */ `
    uniform sampler2D tEdge;
    uniform vec2 uRes;
    uniform float uR;
    varying vec2 vUv;
    void main() {
      vec2 best = vec2(1e4);
      for (int i = -${MAXR}; i <= ${MAXR}; i++) {
        float fi = float(i);
        if (abs(fi) > uR) continue;
        vec2 m = texture2D(tEdge, vUv + vec2(fi / uRes.x, 0.0)).rg;
        if (m.x > 0.5) best.x = min(best.x, abs(fi));
        if (m.y > 0.5) best.y = min(best.y, abs(fi));
      }
      gl_FragColor = vec4(best, 0.0, 1.0);
    }`, { tEdge: { value: clean.texture }, uRes: { value: res }, uR: { value: 8 } });

  const finalMat = pass(/* glsl */ `
    uniform sampler2D tInfo, tDepth, tDx;
    uniform vec2 uRes;
    uniform float uR, uWidthOut, uWidthIn, uRough, uScale, uSeed, uWobble;
    // wobble wave size, device px
    uniform vec2 uCell;
    // per sized region: centre (device px), half size, k
    uniform vec4 uAt[${MAX_AT}];
    uniform int uAtN;
    uniform float uHatch1, uHatch2, uHatchGap, uHatchWidth, uOn, uClear;
    uniform vec3 uPaper, uInk;
    varying vec2 vUv;
    ${NOISE}
    // the size of the icon this pixel belongs to: the nearest region's
    float sizeAt(vec2 frag) {
      float k = 1.0, near = 1e9;
      for (int i = 0; i < ${MAX_AT}; i++) {
        if (i >= uAtN) break;
        float d = distance(frag, uAt[i].xy) / uAt[i].z;
        if (d < near) { near = d; k = uAt[i].w; }
      }
      return k;
    }
    void main() {
      vec2 frag = vUv * uRes;
      float k = sizeAt(frag);
      float halfOut = clamp((uWidthOut * k - 1.0) * 0.5, 0.5, ${MAXR - 2}.0);
      float halfIn = clamp((uWidthIn * k - 1.0) * 0.5, 0.5, ${MAXR - 2}.0);
      // the wobble: a smooth shove, re-rolled each boil frame
      vec2 wp = frag / (uCell * k);
      vec2 w = vec2(noise(wp + uSeed * 13.1), noise(wp + 7.3 + uSeed * 9.7)) - 0.5;
      vec2 uv = vUv + w * 2.0 * uWobble * k * uScale / uRes;
      // nearest mark of each kind: min over dy of dx(y + dy)^2 + dy^2
      vec2 best = vec2(1e8);
      for (int j = -${MAXR}; j <= ${MAXR}; j++) {
        float fj = float(j);
        if (abs(fj) > uR) continue;
        vec2 h = texture2D(tDx, uv + vec2(0.0, fj / uRes.y)).rg;
        best = min(best, h * h + fj * fj);
      }
      vec2 dist = sqrt(best);
      // marker edge: a little ragged, never thinner or thicker overall
      float rough = (noise(frag * 0.35 + uSeed * 5.0) - 0.5) * 2.0 * uRough * k * uScale;
      float line = max(1.0 - smoothstep(halfOut - 0.75 + rough, halfOut + 0.75 + rough, dist.x),
                       1.0 - smoothstep(halfIn - 0.75 + rough, halfIn + 0.75 + rough, dist.y));

      vec4 info = texture2D(tInfo, uv);
      float depth = texture2D(tDepth, uv).x;
      float light = (info.a - floor(info.a)) / 0.98;
      vec3 col = uPaper;
      if (depth < 1.0 && uOn > 0.5) {
        vec2 hp = frag + (vec2(noise(frag / 40.0 + uSeed), noise(frag / 40.0 + 5.0 + uSeed)) - 0.5) * 6.0;
        float gap = uHatchGap * uScale, hw = uHatchWidth * uScale;
        float s1 = abs(fract((hp.x + hp.y) / gap) - 0.5) * gap;
        float s2 = abs(fract((hp.x - hp.y * 0.8) / (gap * 0.9)) - 0.5) * gap * 0.9;
        float h = 0.0;
        h = max(h, (1.0 - smoothstep(hw * 0.5, hw, s1)) * smoothstep(uHatch1, uHatch1 - 0.08, light));
        h = max(h, (1.0 - smoothstep(hw * 0.5, hw, s2)) * smoothstep(uHatch2, uHatch2 - 0.08, light));
        col = mix(col, uInk, h * 0.85);
      } else if (depth < 1.0) {
        col = mix(uPaper, uInk, 0.25 + 0.6 * (1.0 - light));   // ink off: plain shading, to compare
      }
      if (uOn > 0.5) col = mix(col, uInk, line);
      col *= 0.97 + 0.03 * noise(frag * 0.9);   // paper grain
      if (uClear > 0.5) {
        // over a page: paper inside the model, ink on the lines, nothing elsewhere (premultiplied)
        float a = max(line * uOn, depth < 1.0 ? 1.0 : 0.0);
        gl_FragColor = vec4(col * a, a);
      } else {
        gl_FragColor = vec4(col, 1.0);
      }
    }`, {
    tInfo: { value: info.texture }, tDepth: { value: info.depthTexture }, tDx: { value: dx.texture }, uRes: { value: res },
    uR: { value: 8 }, uWidthOut: { value: 6 }, uWidthIn: { value: 6 }, uRough: { value: INK.rough }, uScale: { value: 1 }, uSeed: { value: 0 },
    uWobble: { value: INK.wobble }, uCell: { value: new THREE.Vector2(1, 1) },
    uAt: { value: Array.from({ length: MAX_AT }, () => new THREE.Vector4()) }, uAtN: { value: 0 },
    uHatch1: { value: INK.hatch1 }, uHatch2: { value: INK.hatch2 }, uHatchGap: { value: INK.hatchGap }, uHatchWidth: { value: INK.hatchWidth },
    uOn: { value: 1 }, uPaper: { value: INK.paper }, uInk: { value: INK.ink }, uClear: { value: opts.transparent ? 1 : 0 },
  });

  const quad = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), finalMat);
  const screen = new THREE.Scene();
  screen.add(quad);
  const cam = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1);
  let last = -1;
  let scale = 1;

  // Regions, device px from the bottom-left: each pass only computes inside them.
  type Rect = [number, number, number, number];
  const run = (renderer: THREE.WebGLRenderer, mat: THREE.ShaderMaterial, target: THREE.WebGLRenderTarget | null, rects: Rect[] | null) => {
    quad.material = mat;
    if (!rects) {
      if (target) target.scissorTest = false;
      else renderer.setScissorTest(false);
      renderer.setRenderTarget(target);
      renderer.render(screen, cam);
      return;
    }
    for (const [x, y, w, h] of rects) {
      if (target) {
        target.scissor.set(x, y, w, h);
        target.scissorTest = true;
      } else {
        renderer.setScissor(x / scale, y / scale, w / scale, h / scale);
        renderer.setScissorTest(true);
      }
      renderer.setRenderTarget(target);
      renderer.render(screen, cam);
    }
    if (target) target.scissorTest = false;
    else renderer.setScissorTest(false);
  };

  return {
    material: finalMat,
    /** Depth of the models (after render): lets an overlay hide behind them. */
    depthTexture: info.depthTexture,
    /** How far a line can reach past its surface, device px (half width + wobble), for an icon
     * of size k (InkRegion.k). */
    lineReach(k = 1) {
      return (Math.max(INK.outerWidth, INK.innerWidth) / 2 + INK.wobble) * k * scale + 1;
    },
    /** For sized regions (InkRegion.k): the screen the look was tuned on, CSS px, so the wobble's
     * waves keep their size; null = this canvas. */
    tunedView: null as [number, number] | null,
    /** Orthographic only: per icon (INK.lines order), the depth that counts as its size for
     * overlap lines. With a perspective camera the distance is used instead. */
    depthRef,
    /** w, h in device px; pixelRatio turns the CSS-px knobs into device px. */
    setSize(w: number, h: number, pixelRatio = 1) {
      info.setSize(w, h);
      edge.setSize(w, h);
      clean.setSize(w, h);
      dx.setSize(w, h);
      res.set(w, h);
      scale = pixelRatio;
    },
    /** regions (CSS px, top-left origin): where models are; nothing is computed elsewhere. */
    render(renderer: THREE.WebGLRenderer, world: THREE.Scene, camera: THREE.PerspectiveCamera | THREE.OrthographicCamera, time: number, regions?: InkRegion[]) {
      const frame = INK.boilFps > 0 ? Math.floor(time * INK.boilFps) : 0;
      if (frame !== last) {
        last = frame;
        finalMat.uniforms.uSeed!.value = (frame % 97) * 1.618;
      }
      // INK is live: copy every knob into the shaders each frame
      // marks are 1 px wide: the ink reaches (width - 1) / 2 past them
      // the widest search any region needs
      const sized = (regions ?? []).filter((r) => r.k).slice(0, MAX_AT);
      const kMax = sized.length ? Math.max(...sized.map((r) => r.k!)) : 1;
      const half = Math.min(MAXR - 2, Math.max(0.5, (Math.max(INK.outerWidth, INK.innerWidth) * kMax * scale - 1) / 2));
      const reach = Math.min(MAXR, Math.ceil(half + INK.rough * kMax * scale + 2));
      Object.values(INK.lines).slice(0, MAX_ICONS).forEach((L, i) => {
        lineOn[i]!.set(+L.outline, +L.overlaps, +L.creases, +L.seams);
        lineNum[i]!.set(L.overlapDepth, 2 * Math.sin(THREE.MathUtils.degToRad(L.creaseAngle) / 2),
          Math.max(1, Math.round(L.creaseReach * scale)), Math.min(MAXS, Math.round(L.speck * scale)));
      });
      const e = edgeMat.uniforms, f = finalMat.uniforms;
      e.uNear!.value = camera.near;
      e.uFar!.value = camera.far;
      dxMat.uniforms.uR!.value = reach;
      f.uR!.value = reach;
      f.uWidthOut!.value = INK.outerWidth * scale;
      f.uWidthIn!.value = INK.innerWidth * scale;
      sized.forEach((r, i) => (f.uAt!.value[i] as THREE.Vector4).set((r.x + r.w / 2) * scale, res.y - (r.y + r.h / 2) * scale, (r.w / 2) * scale, r.k!));
      f.uAtN!.value = sized.length;
      const view = sized.length ? this.tunedView : null;
      (f.uCell!.value as THREE.Vector2).set(view ? view[0] * scale : res.x, view ? view[1] * scale : res.y).divideScalar(Math.max(0.001, INK.wobbleScale));
      f.uRough!.value = INK.rough;
      f.uScale!.value = scale;
      f.uWobble!.value = INK.wobble;
      f.uHatch1!.value = INK.hatch1;
      f.uHatch2!.value = INK.hatch2;
      f.uHatchGap!.value = INK.hatchGap;
      f.uHatchWidth!.value = INK.hatchWidth;
      INFO_MATERIAL.uniforms.uLight!.value.copy(INK.light).transformDirection(camera.matrixWorldInverse);

      e.uOrtho!.value = (camera as THREE.OrthographicCamera).isOrthographicCamera ? 1 : 0;

      // the passes read their neighbours: the earlier ones run on a wider rect, so what the final
      // pass reads inside its own rect is always fresh
      let inner: Rect[] | null = null, outer: Rect[] | null = null;
      if (regions) {
        const H = res.y, grow = Math.ceil(2 * (reach + INK.wobble * kMax * scale) + MAXS + 4);
        const rect = (r: InkRegion, g: number): Rect => {
          const x0 = Math.max(0, Math.floor(r.x * scale) - g), x1 = Math.min(res.x, Math.ceil((r.x + r.w) * scale) + g);
          const y1 = Math.min(H, H - Math.floor(r.y * scale) + g), y0 = Math.max(0, H - Math.ceil((r.y + r.h) * scale) - g);
          return [x0, y0, Math.max(0, x1 - x0), Math.max(0, y1 - y0)];
        };
        const ok = (r: Rect) => r[2] > 0 && r[3] > 0;
        inner = regions.map((r) => rect(r, 0)).filter(ok);
        outer = regions.map((r) => rect(r, grow)).filter(ok);
      }

      world.overrideMaterial = INFO_MATERIAL;
      renderer.setRenderTarget(info);
      renderer.setClearColor(0x000000, 0);
      renderer.clear();
      if (!regions || outer!.length) renderer.render(world, camera);
      world.overrideMaterial = null;
      if (regions) {
        // the page under the overlay: clear all of it, then draw only the regions
        renderer.setRenderTarget(null);
        renderer.setScissorTest(false);
        renderer.clear();
        if (!outer!.length) return;
      }
      run(renderer, edgeMat, edge, outer);
      run(renderer, cleanMat, clean, outer);
      run(renderer, dxMat, dx, outer);
      run(renderer, finalMat, null, inner);
    },
  };
}
