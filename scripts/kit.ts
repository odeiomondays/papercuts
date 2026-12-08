// Catalogues the boss art kit in public/art/kit into public/art/kit/kit.json, which the game
// loads at start. Run it after adding, removing or replacing assets: `npm run kit`.
//
// Folders (one asset per file, any name; files sort by number):
//   head/ body/ arm/ feet/   bitmap cut-outs (.webp or .png, transparent, trimmed to the art)
//   cutout/                  vector shapes (.svg, 300x300 frame). Their paths are inlined so the
//                            game can fill them with a generated pattern.
//   scribble/                vector ink scribbles (.svg), laid over any part as extra marks
//   face/                    eyes and mouths (.svg); wired up in src/proto/boss-config.ts
// Per-asset tuning (joints, face anchors) lives in src/proto/boss-kit.ts, keyed by file path.
import { readdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';

const ROOT = 'public/art/kit';
const URL = 'art/kit';

const byNumber = (a: string, b: string) => (parseInt(a) || 0) - (parseInt(b) || 0) || a.localeCompare(b);
const list = (dir: string, ext: RegExp) => readdirSync(join(ROOT, dir)).filter((f) => ext.test(f)).sort(byNumber);

/** Width and height of a PNG or WebP (VP8, VP8L, VP8X). */
function size(file: string): [number, number] {
  const b = readFileSync(file);
  if (b.toString('ascii', 1, 4) === 'PNG') return [b.readUInt32BE(16), b.readUInt32BE(20)];
  const kind = b.toString('ascii', 12, 16);
  if (kind === 'VP8X') return [1 + b.readUIntLE(24, 3), 1 + b.readUIntLE(27, 3)];
  if (kind === 'VP8L') {
    const n = b.readUInt32LE(21);
    return [1 + (n & 0x3fff), 1 + ((n >> 14) & 0x3fff)];
  }
  if (kind === 'VP8 ') return [b.readUInt16LE(26) & 0x3fff, b.readUInt16LE(28) & 0x3fff];
  throw new Error(`unknown image format: ${file}`);
}

function svgSize(text: string): [number, number] {
  const vb = /viewBox="([\d.\s-]+)"/.exec(text)?.[1]?.trim().split(/\s+/).map(Number);
  if (vb && vb.length === 4) return [vb[2]!, vb[3]!];
  return [Number(/width="([\d.]+)"/.exec(text)?.[1] ?? 300), Number(/height="([\d.]+)"/.exec(text)?.[1] ?? 300)];
}

const bitmaps = (dir: string) =>
  list(dir, /\.(webp|png)$/i).map((f) => {
    const [w, h] = size(join(ROOT, dir, f));
    return { src: `${URL}/${dir}/${f}`, w, h };
  });

const vectors = (dir: string, inline: boolean) =>
  list(dir, /\.svg$/i).map((f) => {
    const text = readFileSync(join(ROOT, dir, f), 'utf8');
    const [w, h] = svgSize(text);
    const d = inline ? [...text.matchAll(/<path[^>]*\sd="([^"]+)"/g)].map((m) => m[1]!) : undefined;
    return { src: `${URL}/${dir}/${f}`, w, h, ...(d ? { d: [...new Set(d)] } : {}) };
  });

const kit = {
  head: bitmaps('head'),
  body: bitmaps('body'),
  arm: bitmaps('arm'),
  feet: bitmaps('feet'),
  cutout: vectors('cutout', true),
  scribble: vectors('scribble', false),
};
writeFileSync(join(ROOT, 'kit.json'), JSON.stringify(kit, null, 1));
console.log(Object.entries(kit).map(([k, v]) => `${k} ${v.length}`).join(', '));
