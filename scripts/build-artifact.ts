// Packs the Vite build into one page for a claude.ai Artifact: inline CSS and JS,
// with dict.txt published next to it. Run `npm run artifact`.
import { copyFileSync, mkdirSync, readdirSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, join, relative } from 'node:path';

const dist = 'dist';
const out = 'dist-artifact';
const assets = readdirSync(join(dist, 'assets'));
const read = (ext: string) =>
  assets.filter((f) => f.endsWith(ext)).map((f) => readFileSync(join(dist, 'assets', f), 'utf8')).join('\n');

const js = read('.js');
const css = read('.css');
if (js.includes('</script')) throw new Error('bundle contains </script; cannot inline');

// the loading card, up until the game has its art, words and fonts (main.ts takes it away)
const loading = readFileSync('src/proto/loading.html', 'utf8');
const page = `<title>Cutcutcut</title>
<style>
${css}
</style>
${loading}<div id="app"></div>
<script type="module">
${js}
</script>
`;

mkdirSync(out, { recursive: true });
writeFileSync(join(out, 'cutcutcut.html'), page);
// the same page as a whole document, for a plain web host (GitHub Pages): a phone needs the
// viewport tag, or it lays the page out 980 px wide and shrinks it
writeFileSync(
  join(out, 'index.html'),
  `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover">
<title>PAPERCUTS</title>
</head>
<body>
${page.replace(/^<title>[^<]*<\/title>\s*/, '')}
</body>
</html>
`,
);
copyFileSync(join(dist, 'dict.txt'), join(out, 'dict.txt'));
// pt-BR debug build (?lang=pt)
copyFileSync(join(dist, 'dict-pt.txt'), join(out, 'dict-pt.txt'));
// The boss art kit (images, vectors and kit.json), published next to the page under the same
// relative paths.
const kit = join(dist, 'art', 'kit');
const files = readdirSync(kit, { recursive: true, withFileTypes: true }).filter((e) => e.isFile()).map((e) => relative(kit, join(e.parentPath, e.name)));
for (const f of files) {
  mkdirSync(dirname(join(out, 'art', 'kit', f)), { recursive: true });
  copyFileSync(join(kit, f), join(out, 'art', 'kit', f));
}
// Hand-drawn UI fonts, referenced from the CSS as fonts/*.woff2.
mkdirSync(join(out, 'fonts'), { recursive: true });
const fonts = readdirSync(join(dist, 'fonts'));
for (const f of fonts) copyFileSync(join(dist, 'fonts', f), join(out, 'fonts', f));
// The 3D icons (box, scissors), loaded as models/*.glb.
mkdirSync(join(out, 'models'), { recursive: true });
const models = readdirSync(join(dist, 'models')).filter((f) => f.endsWith('.json'));
for (const f of models) copyFileSync(join(dist, 'models', f), join(out, 'models', f));
console.log(`wrote ${out}/cutcutcut.html (${(page.length / 1024).toFixed(1)} KB) + dict.txt + ${files.length} art files + ${fonts.length} fonts + ${models.length} models`);
