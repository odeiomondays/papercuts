// Writes one sample tile per typeface x print treatment as standalone SVGs (for Figma or docs):
// the tile's paper colour and texture, its scissor cut and the letter, drawn like letters.ts.
// npx tsx scripts/letter-samples.ts <outDir> [letter] [scheme seed]
import { mkdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { GLYPH_FONTS } from '../src/proto/glyphs';
import { PAPERS, paperColors, textureSvg } from '../src/proto/papers';
import { setScheme } from '../src/proto/scheme';
import { cutPath } from '../src/proto/letters';

const out = process.argv[2] ?? 'dist-samples';
const ch = process.argv[3] ?? 'A';
setScheme(Number(process.argv[4] ?? 0));
const S = 120; // tile size in the SVG, px
const GAME_TILE = 42; // a tile's CSS size on a phone; the texture is drawn at that scale
const CAP = 58;
const THIN = new Set(['cutive', 'baskerville', 'courierprime', 'oldstandard']);
mkdirSync(out, { recursive: true });

const treats = ['plain', 'shadow', 'inverse'] as const;
const index: { file: string; font: string; paper: number; treat: string }[] = [];
GLYPH_FONTS.forEach((font, fi) => {
  const p = { ...paperColors(font.paper), textureOpacity: PAPERS[font.paper]!.textureOpacity };
  const tex = textureSvg(font.paper, GAME_TILE, GAME_TILE);
  const cut = cutPath(fi * 7 + 3).replace(/^polygon\(|\)$/g, '').split(', ')
    .map((xy) => xy.split(' ').map((v) => ((parseFloat(v) / 100) * S).toFixed(1)).join(',')).join(' ');
  const [d, x1, y1, x2, y2] = font.g[ch] ?? font.g[ch.toUpperCase()]!;
  let k = CAP / font.capH;
  k = Math.min(k, 86 / (x2 - x1), 80 / (y2 - y1));
  const tx = 50 - ((x1 + x2) / 2) * k, ty = 50 - ((y1 + y2) / 2) * k;
  const sw = ((THIN.has(font.id) ? 2.6 : 1.1) / k).toFixed(2);
  const g = (fill: string, dx = 0, dy = 0) =>
    `<g fill="${fill}" stroke="${fill}" stroke-width="${sw}" stroke-linejoin="round" transform="translate(${(tx + dx).toFixed(1)} ${(ty + dy).toFixed(1)}) scale(${k.toFixed(3)})"><path d="${d}"/></g>`;
  for (const treat of treats) {
    let body = g(p.ink);
    if (treat === 'shadow') body = g(p.accent, 3, 2.5) + g(p.ink);
    if (treat === 'inverse') {
      const bx1 = tx + x1 * k - 7, bx2 = tx + x2 * k + 7, by1 = ty + y1 * k - 7, by2 = ty + y2 * k + 7;
      body = `<polygon fill="${p.ink}" points="${bx1 - 1},${by1 + 1} ${bx2 + 1},${by1 - 0.5} ${bx2},${by2 + 1} ${bx1 + 0.5},${by2}"/>` + g(p.base);
    }
    const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="${S}" height="${S}" viewBox="0 0 ${S} ${S}">
<defs><clipPath id="cut"><polygon points="${cut}"/></clipPath></defs>
<g clip-path="url(#cut)"><rect width="${S}" height="${S}" fill="${p.bg}"/><g opacity="${p.textureOpacity}" transform="scale(${(S / GAME_TILE).toFixed(4)})">${tex}</g></g>
<g transform="scale(${S / 100})">${body}</g>
</svg>`;
    const file = `${font.id}-${treat}.svg`;
    writeFileSync(join(out, file), svg);
    index.push({ file, font: font.id, paper: font.paper, treat });
  }
});
writeFileSync(join(out, 'index.json'), JSON.stringify(index, null, 1));
console.log(`${index.length} samples in ${out}`);
