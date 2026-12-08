// Paper objects with volume, in the paper balls' language: flat faces lit from the top left
// (light top, mid front, dark side), a grain overlay, a thin dark edge and a soft shadow.
// No marker outlines: they read as things on the desk, not doodles.
import { PAPER_DEFS } from '../proto/creature';
import { rngOf } from '../proto/rough';

type P = [number, number];

// --- parameters ---------------------------------------------------------------------------------
export const OBJ = {
  /** Cardboard: top (lit), front, side (shade), inside. */
  kraft: { top: '#DDB98E', front: '#C69A6B', side: '#9E7247', inside: '#6B4627', flap: '#D2AA7C' },
  /** Steel for the blades: light edge to dark edge. */
  steel: ['#F4F6F8', '#B7BEC5', '#7D868F'],
  /** Edge line on every face. */
  edge: 'rgba(40,24,10,0.45)',
  /** How far corners wander off true, in the object's units (hand-cut, not CAD). */
  jitter: 0.6,
};
// ------------------------------------------------------------------------------------------------

let uid = 0;
const pts = (ps: P[]) => ps.map(([x, y]) => `${x.toFixed(1)},${y.toFixed(1)}`).join(' ');
function face(ps: P[], fill: string, seed: string, extra = '') {
  const r = rngOf(seed);
  const j = ps.map(([x, y]) => [x + (r.next() - 0.5) * OBJ.jitter * 2, y + (r.next() - 0.5) * OBJ.jitter * 2] as P);
  const p = pts(j);
  return `<polygon points="${p}" fill="${fill}" stroke="${OBJ.edge}" stroke-width="0.8" stroke-linejoin="round"${extra}/><polygon points="${p}" fill="url(#pgrain)"/>`;
}

/** Shared defs: the paper grain and a top-left light. */
function defs(id: string) {
  return `<defs>${PAPER_DEFS}
    <linearGradient id="${id}-lit" x1="0" y1="0" x2="0.4" y2="1"><stop offset="0" stop-color="#fff" stop-opacity="0.28"/><stop offset="0.6" stop-color="#fff" stop-opacity="0"/><stop offset="1" stop-color="#000" stop-opacity="0.18"/></linearGradient>
    <radialGradient id="${id}-shadow"><stop offset="0" stop-color="#000" stop-opacity="0.32"/><stop offset="1" stop-color="#000" stop-opacity="0"/></radialGradient></defs>`;
}

/** A shoebox seen from above, on the desk where the collage is made. */
export const SHOEBOX = {
  lid: '#D9B88C', lidRim: '#BF9868', body: '#A47A4E', wallLit: '#D6B489', wallFar: '#C29A6C', wallShade: '#9C7349', floor: '#B88D5E',
  /** How much of the lid's rim and the box's front the slight tilt shows, as a share of the depth. */
  rim: 12, front: 12,
};

const blurDef = (id: string, sd: number) => `<filter id="${id}-blur" x="-20%" y="-20%" width="140%" height="140%"><feGaussianBlur stdDeviation="${sd}"/></filter>`;

/**
 * The day's boss, still in its box: a shoebox seen from above, lid on, taped shut with the
 * day's red tape, a dymo label with its name. 300 x 236. START tears the tape.
 */
export function parcelSvg(name: string, tapeFill = 'url(#washi-gingham)') {
  const id = `parcel${uid++}`;
  const S = SHOEBOX;
  const L = 20, R = 280, T = 28, B = 176; // the lid's top face
  const rimB = B + S.rim, bodyB = rimB + S.front;
  const tx = 206, tw = 17; // tape strip across the short side, over the rim and down the front
  const tape = (y0: number, y1: number, k0: number, k1: number) => pts([[tx - tw + k0, y0], [tx + tw + k0, y0], [tx + tw + k1, y1], [tx - tw + k1, y1]]);
  const tapeLayer = (p: string, shade: number) => `<polygon points="${p}" fill="${tapeFill}"/><polygon points="${p}" fill="url(#tape-crepe)"/>${shade ? `<polygon points="${p}" fill="#000" opacity="${shade}"/>` : ''}`;
  return `<svg class="parcel" viewBox="0 0 300 236" aria-label="o chefe do dia, ainda na caixa">${defs(id)}<defs>${blurDef(id, 6)}</defs>
    <rect x="${L + 10}" y="${T + 16}" width="${R - L}" height="${bodyB - T}" rx="4" fill="#000" opacity="0.28" filter="url(#${id}-blur)"/>
    ${face([[L + 3, rimB], [R - 3, rimB], [R - 3, bodyB], [L + 3, bodyB]], S.body, `${id}b`)}
    <rect x="${L + 3}" y="${rimB}" width="${R - L - 6}" height="3" fill="#000" opacity="0.25"/>
    ${face([[L, B], [R, B], [R, rimB], [L, rimB]], S.lidRim, `${id}r`)}
    ${face([[L, T], [R, T], [R, B], [L, B]], S.lid, `${id}t`)}
    <polygon points="${pts([[L, T], [R, T], [R, B], [L, B]])}" fill="url(#${id}-lit)"/>
    <path d="M${L + 2} ${T + 1.5}H${R - 2}" stroke="#fff" stroke-width="1.5" opacity="0.35"/>
    <g transform="rotate(2 74 60)"><rect x="40" y="44" width="68" height="34" fill="#F3EEE4" stroke="${OBJ.edge}" stroke-width="0.6"/>
      <text x="74" y="58" text-anchor="middle" class="type" font-size="8" style="fill:#3b2410;letter-spacing:.12em">TAM.</text>
      <text x="74" y="73" text-anchor="middle" class="type" font-size="14" style="fill:#3b2410">Nº 32</text></g>
    <g opacity="0.95">${tapeLayer(tape(T - 4, B, 0, -2), 0)}${tapeLayer(tape(B, rimB, -2, -2), 0.12)}${tapeLayer(tape(rimB, bodyB + 1, -2, -1), 0.24)}</g>
    <g transform="rotate(-3 104 126)"><rect x="30" y="112" width="148" height="28" fill="#141110"/><rect x="30" y="112" width="148" height="3" fill="#fff" opacity="0.12"/>
      <text x="104" y="131.5" text-anchor="middle" class="type" font-size="12.5" style="fill:#fff;letter-spacing:.08em">${name}</text></g>
  </svg>`;
}

/**
 * The cuttings box: a shoebox seen from above, lid off and tucked underneath, letter pieces
 * lying on its floor. The back layer (lid, walls, floor) and the front layer (the near rim)
 * sandwich the pieces. 74 x 58.
 */
export function openBox() {
  const id = `obox${uid++}`;
  const S = SHOEBOX;
  const L = 6, R = 68, T = 13, B = 49; // the rim, outer edge
  const w = 1.6; // wall thickness
  const far = 8, side = 2.6; // how much of the inner walls the tilt shows
  const iL = L + w, iR = R - w, iT = T + w, iB = B - w;
  const fL = iL + side, fR = iR - side, fT = iT + far; // the floor
  const back = `<svg class="ob-back" viewBox="0 0 74 58" aria-hidden="true">${defs(id)}<defs>${blurDef(id, 1.6)}</defs>
    <g transform="rotate(-8 34 24)">
      <rect x="${L - 1}" y="${T - 9}" width="${R - L + 2}" height="${B - T}" fill="#000" opacity="0.25" filter="url(#${id}-blur)" transform="translate(2 3)"/>
      ${face([[L - 1, T + B - T - 9], [R + 1, T + B - T - 9], [R + 1, B - 9 + 3], [L - 1, B - 9 + 3]], S.lidRim, `${id}lr`)}
      ${face([[L - 1, T - 9], [R + 1, T - 9], [R + 1, B - 9], [L - 1, B - 9]], S.lid, `${id}l`)}</g>
    <rect x="${L + 2}" y="${T + 3}" width="${R - L}" height="${B - T + 5}" rx="1" fill="#000" opacity="0.32" filter="url(#${id}-blur)"/>
    ${face([[L, B], [R, B], [R, B + 5], [L, B + 5]], S.body, `${id}fo`)}
    ${face([[L, T], [R, T], [R, B], [L, B]], S.wallLit, `${id}rim`)}
    ${face([[iL, iT], [iR, iT], [fR, fT], [fL, fT]], S.wallFar, `${id}wf`)}
    ${face([[iL, iT], [fL, fT], [fL, iB], [iL, iB]], S.wallShade, `${id}wl`)}
    ${face([[iR, iT], [iR, iB], [fR, iB], [fR, fT]], S.wallLit, `${id}wr`)}
    ${face([[fL, fT], [fR, fT], [fR, iB], [fL, iB]], S.floor, `${id}fl`)}
    <rect x="${fL}" y="${fT}" width="${fR - fL}" height="4" fill="#000" opacity="0.16"/>
    <rect x="${fL}" y="${fT}" width="3" height="${iB - fT}" fill="#000" opacity="0.12"/></svg>`;
  const front = `<svg class="ob-front" viewBox="0 0 74 58" aria-hidden="true">${defs(id + 'f')}
    ${face([[L, iB], [R, iB], [R, B], [L, B]], S.wallLit, `${id}nr`)}
    <path d="M${L} ${B}H${R}" stroke="#fff" stroke-width="0.6" opacity="0.4"/></svg>`;
  return { back, front };
}

/**
 * Scissors with volume: steel blades lit along one edge, plastic handles in the day's colour
 * with a highlight, a screw at the pivot. Open or shut. 40 x 36.
 */
export function scissors3d(handle: string, open = true) {
  const id = `sc${uid++}`;
  const pv: P = [20, 15];
  const tips: [P, P] = open ? [[5, 1.5], [35, 1.5]] : [[18.4, 0.5], [21.6, 0.5]];
  const rings: [P, P] = open ? [[29, 27.5], [11, 27.5]] : [[24.5, 28], [15.5, 28]];
  const blade = (tip: P, ring: P, k: number) => {
    const ux = ring[0] - tip[0], uy = ring[1] - tip[1], L = Math.hypot(ux, uy);
    const nx = (-uy / L) * k, ny = (ux / L) * k;
    const at = (t: number, w: number): P => [tip[0] + ux * t + nx * w, tip[1] + uy * t + ny * w];
    const tp = Math.hypot(pv[0] - tip[0], pv[1] - tip[1]) / L;
    const outline: P[] = [tip, at(tp, 2.6), at(0.8, 1.5), at(0.8, -1.5), at(tp, -1.1)];
    const bevel: P[] = [tip, at(tp, -1.1), at(tp, 0.4)];
    return `<polygon points="${pts(outline)}" fill="url(#${id}-steel)" stroke="${OBJ.edge}" stroke-width="0.6" stroke-linejoin="round"/>
      <polygon points="${pts(bevel)}" fill="#fff" opacity="0.55"/>`;
  };
  const ring = ([cx, cy]: P, rot: number) => `<g transform="rotate(${rot} ${cx} ${cy})">
      <path d="M${cx - 7} ${cy}a7 5.6 0 1 0 14 0a7 5.6 0 1 0 -14 0ZM${cx - 3.9} ${cy}a3.9 2.9 0 1 1 7.8 0a3.9 2.9 0 1 1 -7.8 0Z" fill="${handle}" fill-rule="evenodd" stroke="${OBJ.edge}" stroke-width="0.6"/>
      <path d="M${cx - 7} ${cy}a7 5.6 0 1 0 14 0a7 5.6 0 1 0 -14 0ZM${cx - 3.9} ${cy}a3.9 2.9 0 1 1 7.8 0a3.9 2.9 0 1 1 -7.8 0Z" fill="url(#${id}-plastic)" fill-rule="evenodd"/>
      <path d="M${cx - 5.6} ${cy - 1.6}a6 4.4 0 0 1 6 -3.4" fill="none" stroke="#fff" stroke-width="1.1" stroke-linecap="round" opacity="0.7"/></g>`;
  return `<svg class="s3d${open ? '' : ' shut'}" viewBox="0 0 40 36" aria-hidden="true"><defs>
      <linearGradient id="${id}-steel" x1="0" y1="0" x2="1" y2="0.3"><stop offset="0" stop-color="${OBJ.steel[0]}"/><stop offset="0.5" stop-color="${OBJ.steel[1]}"/><stop offset="1" stop-color="${OBJ.steel[2]}"/></linearGradient>
      <radialGradient id="${id}-plastic" cx="0.35" cy="0.3" r="0.8"><stop offset="0" stop-color="#fff" stop-opacity="0.3"/><stop offset="0.5" stop-color="#fff" stop-opacity="0"/><stop offset="1" stop-color="#000" stop-opacity="0.35"/></radialGradient></defs>
    ${ring(rings[1], -8)}${blade(tips[1], rings[1], -1)}
    ${ring(rings[0], 8)}${blade(tips[0], rings[0], 1)}
    <circle cx="${pv[0]}" cy="${pv[1]}" r="1.9" fill="#d9dde1" stroke="${OBJ.edge}" stroke-width="0.6"/><path d="M${pv[0] - 1} ${pv[1]}h2" stroke="#555" stroke-width="0.5"/></svg>`;
}
