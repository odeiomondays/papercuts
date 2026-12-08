// Writes sample tape strips (each washi print x 1, 2 and 3 cells x glued or peeling, plus the dashed "next round"
// outline) as standalone SVGs for Figma. Pattern fills are expanded to plain shapes, since
// design tools don't import SVG <pattern>.
// npx tsx scripts/tape-samples.ts <outDir> [scheme seed]
import { mkdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { hashSeed, Rng } from '../src/core/rng';
import { makeScheme } from '../src/proto/scheme';
import { outline, TAPE, type WashiPattern } from '../src/proto/tape';

const out = process.argv[2] ?? 'dist-samples/tape';
mkdirSync(out, { recursive: true });
Object.assign(TAPE.colors, makeScheme(Number(process.argv[3] ?? 0)).tape);
const { base, deep, light, edge } = TAPE.colors;
const W = TAPE.width, h = W / 2;

const TILES: Record<WashiPattern, { w: number; h: number; rot?: number; body: string }> = {
  dots: { w: 18, h: 18, body: `<circle cx="4.5" cy="4.5" r="3.1" fill="${light}"/><circle cx="13.5" cy="13.5" r="3.1" fill="${light}"/><circle cx="13.5" cy="4.5" r="1.2" fill="${deep}"/><circle cx="4.5" cy="13.5" r="1.2" fill="${deep}"/>` },
  stripes: { w: 16, h: 16, rot: 40, body: `<rect width="6" height="16" fill="${deep}"/><rect x="9" width="2" height="16" fill="${light}"/>` },
  gingham: { w: 20, h: 20, body: `<rect width="10" height="20" fill="${light}" opacity="0.45"/><rect width="20" height="10" fill="${light}" opacity="0.45"/><rect width="10" height="10" fill="${deep}" opacity="0.35"/>` },
  zigzag: { w: 20, h: 14, body: `<path d="M0 10 5 4 10 10 15 4 20 10" fill="none" stroke="${light}" stroke-width="2.4"/><path d="M0 13.5h20" stroke="${deep}" stroke-width="1.2"/>` },
};

/** The print's tiles laid out over the strip's box (in the strip's own frame). */
function print(p: WashiPattern, len: number) {
  const t = TILES[p];
  // a rotated print covers the strip's circumcircle, a straight one just the strip
  const R = Math.hypot(len, W) / 2 + 8;
  const [X, Y] = t.rot ? [R, R] : [len / 2 + 8, h + 8];
  let s = '';
  for (let y = Math.floor(-Y / t.h) * t.h; y < Y; y += t.h)
    for (let x = Math.floor(-X / t.w) * t.w; x < X; x += t.w) s += `<g transform="translate(${x} ${y})">${t.body}</g>`;
  return `<rect x="${-X}" y="${-Y}" width="${2 * X}" height="${2 * Y}" fill="${base}"/>${t.rot ? `<g transform="rotate(${t.rot})">${s}</g>` : s}`;
}
const crepe = (len: number) => {
  let s = '';
  for (let x = -len / 2 - 5; x < len / 2 + 5; x += 5)
    s += `<rect x="${x}" y="${-h - 2}" width="1.2" height="${W + 4}" fill="rgb(60,10,5)" opacity="0.12"/><rect x="${x + 2.6}" y="${-h - 2}" width="0.6" height="${W + 4}" fill="#fff" opacity="0.18"/>`;
  return s;
};

const index: { file: string; pattern: string; cells: number; peeling?: boolean }[] = [];
const write = (file: string, len: number, inner: string) => {
  const fw = Math.ceil(len + 24), fh = Math.ceil(W + 52);
  writeFileSync(join(out, file), `<svg xmlns="http://www.w3.org/2000/svg" width="${fw}" height="${fh}" viewBox="${-fw / 2} ${-fh / 2} ${fw} ${fh}">${inner}</svg>`);
};
for (const p of TAPE.patterns) for (const cells of [1, 2, 3]) for (const peeling of [false, true]) {
  const len = (cells - 1) * 100 + TAPE.overhang * 2;
  const rng = new Rng(hashSeed(`sample:${p}:${cells}`));
  const pts = outline(len, rng);
  const e = len / 2;
  const id = `${p}-${cells}${peeling ? '-peel' : ''}`;
  const inner = `<defs><clipPath id="c-${id}"><polygon points="${pts}"/></clipPath></defs>
<polygon points="${pts}" fill="rgb(40,28,8)" opacity="0.25" transform="translate(2.5 3.5)"/>
<g opacity="${TAPE.opacity}" clip-path="url(#c-${id})">${print(p, len)}${crepe(len)}</g>
<polygon points="${pts}" fill="none" stroke="${edge}" stroke-width="1.2"/>
${peeling ? '' : '<!--'}<polygon points="${e - 34},${-h} ${e + 2},${-h - 16} ${e - 6},${h + 4}" fill="#000" opacity="0.18"/><polygon points="${e - 34},${-h} ${e + 4},${-h - 20} ${e - 8},${h}" fill="${light}" stroke="${edge}" stroke-width="1"/>${peeling ? '' : '-->'}`;
  write(`${id}.svg`, len, inner);
  index.push({ file: `${id}.svg`, pattern: p, cells, peeling });
}
for (const cells of [1, 2, 3]) {
  const len = (cells - 1) * 100 + TAPE.overhang * 2;
  const pts = outline(len, new Rng(hashSeed(`plan:${cells}`)));
  write(`plan-${cells}.svg`, len, `<polygon points="${pts}" fill="${base}" fill-opacity="0.06" stroke="${base}" stroke-width="3.5" stroke-dasharray="11 8" stroke-linejoin="round"/>`);
  index.push({ file: `plan-${cells}.svg`, pattern: 'plan', cells });
}
writeFileSync(join(out, 'index.json'), JSON.stringify(index, null, 1));
console.log(`${index.length} tape samples in ${out}`);
