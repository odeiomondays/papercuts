// Turns open-licensed fonts into SVG path data for the ransom-note letters, so tiles look the
// same on every phone (no reliance on Impact/Georgia being installed) and stay light.
//   npx tsx scripts/build-glyphs.ts   -> src/proto/glyphs.ts
// Fonts come from Google Fonts (SIL Open Font License / Apache 2.0) and are cached in art/fonts/.
// Each paper gets its own family of faces, so a paper still reads as one kind of magazine.
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import opentype from 'opentype.js';

interface FontSpec {
  id: string;
  family: string;
  /** Google Fonts axis spec, e.g. "wght@900" or "ital@1". */
  axis?: string;
  paper: 0 | 1 | 2 | 3;
  license: string;
  /** Lowercase is drawn only for faces whose lowercase stays legible on a small tile. */
  lower: boolean;
}

// paper 0 newsprint: display serifs and a masthead blackletter; 1 kraft: typewriter and slab;
// 2 glossy: heavy sans; 3 notebook: marker, italic and a compact blackletter.
// Look-alikes were dropped (2026-12-04): Abril (≈ Playfair), Cutive Mono (≈ Courier Prime),
// Bebas Neue (≈ Anton), Kalam (≈ Permanent Marker).
export const FONTS: FontSpec[] = [
  { id: 'playfair', family: 'Playfair Display', axis: 'wght@900', paper: 0, license: 'OFL', lower: true },
  { id: 'oldstandard', family: 'Old Standard TT', axis: 'wght@700', paper: 0, license: 'OFL', lower: false },
  { id: 'grenze', family: 'Grenze Gotisch', axis: 'wght@800', paper: 0, license: 'OFL', lower: true },
  { id: 'courierprime', family: 'Courier Prime', axis: 'wght@700', paper: 1, license: 'OFL', lower: false },
  { id: 'alfaslab', family: 'Alfa Slab One', paper: 1, license: 'OFL', lower: true },
  { id: 'anton', family: 'Anton', paper: 2, license: 'OFL', lower: false },
  { id: 'archivoblack', family: 'Archivo Black', paper: 2, license: 'OFL', lower: true },
  { id: 'marker', family: 'Permanent Marker', paper: 3, license: 'Apache-2.0', lower: false },
  { id: 'baskerville', family: 'Libre Baskerville', axis: 'ital@1', paper: 3, license: 'OFL', lower: true },
  { id: 'pirata', family: 'Pirata One', paper: 3, license: 'OFL', lower: true },
];

const CACHE = 'art/fonts';
// An old desktop user agent makes the Google Fonts CSS API hand back plain TTF files.
const TTF_UA = 'Mozilla/5.0 (Windows NT 6.1) AppleWebKit/534.30 (KHTML, like Gecko) Chrome/12.0.742.112 Safari/534.30';
const UPPER = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ';
const LOWER = 'abcdefghijklmnopqrstuvwxyz';
const SIZE = 100; // glyphs are drawn at 100 units per em

async function ttf(spec: FontSpec): Promise<ArrayBuffer> {
  const file = join(CACHE, `${spec.id}.ttf`);
  if (!existsSync(file)) {
    const fam = spec.family.replace(/ /g, '+') + (spec.axis ? `:${spec.axis}` : '');
    const css = await (await fetch(`https://fonts.googleapis.com/css2?family=${fam}`, { headers: { 'User-Agent': TTF_UA } })).text();
    // TTF or WOFF (opentype.js reads both; not WOFF2)
    const url = css.match(/url\((https:[^)]+\.(?:ttf|woff))\)/)?.[1];
    if (!url) throw new Error(`no TTF for ${spec.family}: ${css.slice(0, 200)}`);
    const buf = Buffer.from(await (await fetch(url)).arrayBuffer());
    mkdirSync(CACHE, { recursive: true });
    writeFileSync(file, buf);
    console.log(`downloaded ${spec.family} (${(buf.length / 1024).toFixed(0)} KB)`);
  }
  const b = readFileSync(file);
  return b.buffer.slice(b.byteOffset, b.byteOffset + b.byteLength);
}

/** Relative path data on an integer grid: plenty for a 100-unit em on a 40px tile, and small. */
function pathData(p: opentype.Path) {
  let cx = 0, cy = 0, sx = 0, sy = 0;
  const parts: string[] = [];
  const nums = (vs: number[]) => vs.map((v, i) => (i && v >= 0 ? ' ' : '') + v).join('');
  for (const c of p.commands) {
    if (c.type === 'Z') {
      parts.push('z');
      cx = sx; cy = sy;
      continue;
    }
    const x = Math.round(c.x), y = Math.round(c.y);
    if (c.type === 'M') {
      parts.push('m' + nums([x - cx, y - cy]));
      sx = x; sy = y;
    } else if (c.type === 'L') {
      if (x === cx && y === cy) continue;
      parts.push('l' + nums([x - cx, y - cy]));
    } else if (c.type === 'Q') {
      parts.push('q' + nums([Math.round(c.x1) - cx, Math.round(c.y1) - cy, x - cx, y - cy]));
    } else {
      parts.push('c' + nums([Math.round(c.x1) - cx, Math.round(c.y1) - cy, Math.round(c.x2) - cx, Math.round(c.y2) - cy, x - cx, y - cy]));
    }
    cx = x; cy = y;
  }
  // The first command must be an absolute move.
  return parts.join('').replace(/^m/, 'M');
}

async function main() {
  const out: string[] = [];
  let total = 0;
  for (const spec of FONTS) {
    const font = opentype.parse(await ttf(spec));
    const glyphs: Record<string, [string, number, number, number, number]> = {};
    for (const ch of UPPER + (spec.lower ? LOWER : '')) {
      const p = font.getPath(ch, 0, 0, SIZE);
      const bb = p.getBoundingBox();
      const d = pathData(p);
      glyphs[ch] = [d, Math.round(bb.x1), Math.round(bb.y1), Math.round(bb.x2), Math.round(bb.y2)];
      total += d.length;
    }
    const capH = -glyphs.H![2];
    out.push(`  { id: '${spec.id}', paper: ${spec.paper}, capH: ${capH}, g: ${JSON.stringify(glyphs)} },`);
    console.log(`${spec.family.padEnd(18)} paper ${spec.paper}  cap ${capH}`);
  }
  const src = `// Generated by scripts/build-glyphs.ts from open-licensed fonts (OFL / Apache 2.0). Do not edit.
// Each glyph: [path at 100 units/em with the baseline at y=0, x1, y1, x2, y2 of its outline].
export interface GlyphFont { id: string; paper: number; capH: number; g: Record<string, [string, number, number, number, number]> }
export const GLYPH_FONTS: GlyphFont[] = [
${out.join('\n')}
];
export const FONT_CREDITS = ${JSON.stringify(FONTS.map((f) => `${f.family} (${f.license})`))};
`;
  writeFileSync('src/proto/glyphs.ts', src);
  console.log(`wrote src/proto/glyphs.ts (${(src.length / 1024).toFixed(0)} KB, paths ${(total / 1024).toFixed(0)} KB)`);
}

await main();
