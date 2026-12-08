"""Cut creature parts out of the downloaded sources and export game sprites.

    python scripts/art/cutparts.py review     # measure every candidate, write contact sheets
    python scripts/art/cutparts.py build      # export the picks to public/art/parts/

Pipeline per picked source (all raster work happens here, the game only places images):
  1. knockout off the plain museum/lab ground (vendored knockout.py: auto tolerance, largest blob)
  2. orient: limbs turn so their long axis hangs down, narrow end up (that end is the joint)
  3. fray the contour, then lay a paper keyline round it, as if cut out with scissors
  4. one shared print treatment (levels, a little warmth, fine grain) so museum photos and
     lab macros sit together on the creature
  5. trim, scale, save WebP + manifest entry with the joint position

Picks live in art/picks.json: {"WORD": ["candidate id", ...]}. Words missing there use the best
measured candidate. Credits for everything exported go to art/attributions.md.
"""
import json, os, re, sys
import numpy as np
from PIL import Image, ImageDraw, ImageFilter, ImageFont, ImageEnhance

HERE = os.path.dirname(__file__)
sys.path.insert(0, os.path.join(HERE, 'lib'))
import knockout as ko  # noqa: E402
import cut as cutlib  # noqa: E402

ROOT = os.path.abspath(os.path.join(HERE, '..', '..'))
ART = os.path.join(ROOT, 'art')
OUT = os.path.join(ROOT, 'public', 'art', 'parts')

# --- parameters ---------------------------------------------------------------------------
WORK_EDGE = 640          # sources are matted at this size
SPRITE_EDGE = 300        # longest side of an exported sprite, before the keyline
KEYLINE = 7              # px of paper left round the cut, like a scissor margin
KEYLINE_COLOR = '#f6f1e4'
FRAY_SEED = 11
GRAIN = 7                # treatment grain strength (0-255 scale)
WARMTH = (1.03, 1.0, 0.95)
WEBP_QUALITY = 80
# -------------------------------------------------------------------------------------------


def slots_by_word():
    """Read part words and their slots from src/core/themes.ts."""
    src = open(os.path.join(ROOT, 'src', 'core', 'themes.ts'), encoding='utf-8').read()
    out = {}
    for slot, body in re.findall(r"(head|body|arm|leg|accessory): \[([^\]]*)\]", src):
        for w in re.findall(r"'([A-Z]+)'", body):
            out.setdefault(w, slot)
    return out


def load(path, edge=WORK_EDGE):
    im = Image.open(path)
    im.seek(0)
    im = im.convert('RGB')
    im.thumbnail((edge, edge), Image.LANCZOS)
    return im


def bg_field(arr):
    """A background that changes down the frame: museum photos sit on a sweep that runs from
    dark grey at the top to white at the bottom, so one flat colour can't key them. Each row's
    ground is read off its left and right edges (median over a band of rows, so an object
    touching a side doesn't leak in) and blended across."""
    h, w, _ = arr.shape
    k = max(3, w // 60)
    L, R = np.median(arr[:, :k], axis=1), np.median(arr[:, -k:], axis=1)
    win = max(3, h // 40)
    pad = lambda v: np.pad(v, ((win, win), (0, 0)), mode='edge')  # noqa: E731
    L = np.stack([np.median(pad(L)[i:i + 2 * win + 1], axis=0) for i in range(h)])
    R = np.stack([np.median(pad(R)[i:i + 2 * win + 1], axis=0) for i in range(h)])
    t = np.linspace(0, 1, w)[None, :, None]
    return L[:, None, :] * (1 - t) + R[:, None, :] * t


def matte(im):
    """Knock the subject off its ground; tries a flat ground and a sweep, keeps the better."""
    arr = np.asarray(im).astype(float)
    flat = matte_with(im, arr, ko.sample_bg(arr))
    sweep = matte_with(im, arr, bg_field(arr))
    return max(flat, sweep, key=lambda r: r[1]['score'])


def matte_with(im, arr, bg):
    """Returns (alpha L image, metrics) for one background model."""
    sep = ko.separation(arr, bg)
    shave = ko.mount_border(arr, bg)
    box = (0, 0, im.width, im.height)
    if shave:
        dx, dy = int(im.width * shave / 100), int(im.height * shave / 100)
        box = (dx, dy, im.width - dx, im.height - dy)
        arr = arr[dy:im.height - dy, dx:im.width - dx]
        bg = ko.sample_bg(arr) if np.ndim(bg) == 1 else bg_field(arr)
    tol, swing, _ = ko.auto_tolerance(arr, bg)
    a = ko.keep_largest(ko.matte(arr, bg, tol))
    m = ko.shape_metrics(a)
    fg = a > 128
    ring = np.concatenate([fg[:3].ravel(), fg[-3:].ravel(), fg[:, :3].ravel(), fg[:, -3:].ravel()])
    m.update(sep=float(sep), tol=float(tol), swing=float(swing), contact=float(ring.mean()), box=box)
    m['ok'] = bool(sep >= 40 and 3 < m['kept'] < 80 and m['contact'] < 0.04 and swing < 35)
    m['score'] = (1 if m['ok'] else 0) * 100 - m['contact'] * 200 - m['swing'] * 0.5 - abs(m['kept'] - 35) * 0.3
    full = Image.new('L', im.size, 0)
    full.paste(Image.fromarray(a, 'L'), box[:2])
    return full, m


def candidates(word):
    d = os.path.join(ART, 'sources', word)
    items = json.load(open(os.path.join(d, '_items.json'), encoding='utf-8')) if os.path.exists(os.path.join(d, '_items.json')) else []
    files = [f for f in os.listdir(d) if not f.startswith('_')] if os.path.isdir(d) else []
    out = []
    for it in items:
        tail = re.sub(r'[^a-z0-9]+', '_', it['id'].lower())[:24]
        f = next((f for f in files if os.path.splitext(f)[0].endswith(tail)), None)
        if f:
            out.append(dict(it, file=os.path.join(d, f)))
    return out


def checker(size, cell=10):
    im = Image.new('RGB', size, '#ddd')
    dr = ImageDraw.Draw(im)
    for y in range(0, size[1], cell):
        for x in range((y // cell % 2) * cell, size[0], cell * 2):
            dr.rectangle([x, y, x + cell - 1, y + cell - 1], fill='#bbb')
    return im


def review():
    words = [w.upper() for w in sys.argv[2:]] or list(slots_by_word())
    results = {}
    CELL, COLS_, ROWS_PER = 150, 10, 11
    font = ImageFont.load_default()
    sheets = [words[i:i + ROWS_PER] for i in range(0, len(words), ROWS_PER)]
    for si, chunk in enumerate(sheets):
        sheet = Image.new('RGB', (90 + CELL * COLS_, CELL * len(chunk)), 'white')
        dr = ImageDraw.Draw(sheet)
        for ri, w in enumerate(chunk):
            dr.text((6, ri * CELL + 6), w, fill='black', font=font)
            res = []
            for ci, c in enumerate(candidates(w)[:COLS_]):
                try:
                    im = load(c['file'])
                    a, m = matte(im)
                except Exception as e:  # noqa: BLE001
                    print(f'  {w} {c["id"]}: {e}')
                    continue
                res.append({'id': c['id'], 'score': round(m['score'], 1), 'ok': m['ok'],
                            'kept': round(m['kept']), 'contact': round(m['contact'], 3), 'swing': round(m['swing'])})
                tile = checker((CELL - 6, CELL - 22))
                cut = im.copy()
                cut.putalpha(a)
                cut.thumbnail((CELL - 8, CELL - 24))
                tile.paste(cut, ((tile.width - cut.width) // 2, (tile.height - cut.height) // 2), cut)
                x, y = 90 + ci * CELL, ri * CELL
                sheet.paste(tile, (x + 3, y + 3))
                dr.text((x + 4, y + CELL - 17), f"{ci} {'OK' if m['ok'] else '--'} {m['score']:.0f}", fill='green' if m['ok'] else 'red', font=font)
            results[w] = res
        p = os.path.join(ART, 'review', f'{TAG}{si}.png')
        os.makedirs(os.path.dirname(p), exist_ok=True)
        sheet.save(p)
        print('wrote', p)
    json.dump(results, open(os.path.join(ART, 'review', f'scores_{TAG}.json'), 'w'), indent=1)


TAG = os.environ.get('SHEET', 'sheet')  # lets two reviews run side by side without clobbering


def all_scores():
    import glob
    out = {}
    for f in sorted(glob.glob(os.path.join(ART, 'review', 'scores*.json')), key=os.path.getmtime):
        out.update(json.load(open(f)))
    return out


def orient(rgba, slot):
    """Limbs hang from their joint: long axis vertical, narrow end on top."""
    if slot not in ('arm', 'leg'):
        return rgba
    a = np.asarray(rgba)[..., 3] > 128
    ys, xs = np.nonzero(a)
    if len(xs) < 10:
        return rgba
    pts = np.stack([xs - xs.mean(), ys - ys.mean()])
    evals, evecs = np.linalg.eigh(np.cov(pts))
    vx, vy = evecs[:, np.argmax(evals)]
    elong = np.sqrt(evals.max() / max(evals.min(), 1e-6))
    # Already standing (a boot, a bottle) stays as it is for legs; limbs otherwise turn.
    angle = np.degrees(np.arctan2(vx, vy))  # angle of the long axis from vertical
    if slot == 'leg' and abs(((angle + 90) % 180) - 90) < 30:
        angle = 0
    if elong < 1.25:
        angle = 0
    out = rgba.rotate(-angle if abs(angle) <= 90 else 180 - angle, resample=Image.BICUBIC, expand=True)
    out = out.crop(out.getbbox())
    # Narrow end up: compare the width of the top and bottom fifths.
    a = np.asarray(out)[..., 3] > 128
    h = a.shape[0]
    top, bot = a[: h // 5].sum(1).mean(), a[-h // 5:].sum(1).mean()
    if slot == 'arm' and top > bot * 1.1:
        out = out.rotate(180, expand=True)
    return out


def treat(rgb):
    """The shared print treatment: every photo part gets exactly this."""
    from PIL import ImageOps
    im = ImageOps.autocontrast(rgb, cutoff=1)
    im = ImageEnhance.Color(im).enhance(1.12)
    arr = np.asarray(im).astype(float) * np.array(WARMTH)
    rng = np.random.default_rng(FRAY_SEED)
    arr += rng.normal(0, GRAIN, arr.shape[:2])[..., None]
    return Image.fromarray(np.clip(arr, 0, 255).astype('uint8'), 'RGB')


def keyline(rgba, px=KEYLINE, color=KEYLINE_COLOR, seed=0):
    """Paper margin round the cut: dilate the alpha, roughen it a little, fill with paper."""
    pad = px * 2
    big = Image.new('RGBA', (rgba.width + pad * 2, rgba.height + pad * 2), (0, 0, 0, 0))
    big.paste(rgba, (pad, pad), rgba)
    a = big.split()[3].point(lambda v: 255 if v > 100 else 0)
    margin = a.filter(ImageFilter.MaxFilter(px * 2 + 1))
    # scissor wobble: blur + threshold with a seeded noise field
    rng = np.random.default_rng(seed)
    noise = Image.fromarray((rng.random((margin.height // 6 + 1, margin.width // 6 + 1)) * 255).astype('uint8'), 'L')
    noise = noise.resize(margin.size, Image.BICUBIC)
    m = np.asarray(margin.filter(ImageFilter.GaussianBlur(px * 0.6))).astype(float)
    m = m + (np.asarray(noise).astype(float) - 128) * 0.5
    margin = Image.fromarray(((m > 128) * 255).astype('uint8'), 'L').filter(ImageFilter.GaussianBlur(0.6))
    paper = Image.new('RGBA', big.size, color)
    paper.putalpha(margin)
    paper.alpha_composite(big)
    return paper.crop(paper.getbbox())


def build():
    words = slots_by_word()
    picks = json.load(open(os.path.join(ART, 'picks.json'))) if os.path.exists(os.path.join(ART, 'picks.json')) else {}
    scores = all_scores()
    os.makedirs(OUT, exist_ok=True)
    manifest, credits = {}, []
    only = {w.upper() for w in sys.argv[2:]}
    for w, slot in words.items():
        if only and w not in only:
            continue
        clist = candidates(w)
        cands = {c['id']: c for c in clist}
        ids = picks.get(w)
        # picks may name a candidate by id or by its column on the review sheet
        ids = [clist[i]['id'] if isinstance(i, int) and i < len(clist) else i for i in ids] if ids is not None else None
        if ids is None:
            best = sorted((s for s in scores.get(w, []) if s['ok']), key=lambda s: -s['score'])
            ids = [best[0]['id']] if best else []
        for n, cid in enumerate(ids):
            c = cands.get(cid)
            if not c:
                print(f'  {w}: pick {cid} not found')
                continue
            im = load(c['file'])
            a, m = matte(im)
            a = a.filter(ImageFilter.MinFilter(3)).filter(ImageFilter.GaussianBlur(0.6))
            rgba = treat(im).convert('RGBA')
            rgba.putalpha(a)
            rgba = rgba.crop(a.getbbox())
            # fray the cut a touch so it reads as scissors, not a die-stamp
            rgba = cutlib_fray(rgba, FRAY_SEED + n)
            rgba = orient(rgba, slot)
            rgba.thumbnail((SPRITE_EDGE, SPRITE_EDGE), Image.LANCZOS)
            rgba = keyline(rgba, seed=FRAY_SEED + n)
            name = f'{w.lower()}{n or ""}.webp'
            rgba.save(os.path.join(OUT, name), 'WEBP', quality=WEBP_QUALITY, method=6)
            manifest.setdefault(w, []).append({'src': f'art/parts/{name}', 'w': rgba.width, 'h': rgba.height, 'kind': 'photo',
                                               'credit': cid, 'a': anchors(rgba)})
            credits.append((w, name, c))
            print(f'{w:8} {name:16} {rgba.width}x{rgba.height}  {c["title"][:50]}')
    if only:
        # partial rebuild: keep the other words' entries
        old = json.load(open(os.path.join(OUT, 'manifest.json')))
        old.update(manifest)
        manifest = {w: old[w] for w in words if w in old}
    else:
        # full rebuild: drop sprites no longer picked
        keep = {os.path.basename(s['src']) for lst in manifest.values() for s in lst}
        for f in os.listdir(OUT):
            if f.endswith('.webp') and f not in keep:
                os.remove(os.path.join(OUT, f))
        write_attributions(credits)
    json.dump(manifest, open(os.path.join(OUT, 'manifest.json'), 'w'), indent=1)


def anchors(rgba):
    """Joint points measured on the silhouette, normalised to 0..1 (x, y).

    top/bottom: middle of the first/last few rows (a limb's joint and its hand or foot).
    neck: top middle; shoulders: the outline's sides a quarter of the way down, tucked in;
    hips: the sides near the bottom, tucked further in so legs hang under the body."""
    a = np.asarray(rgba)[..., 3] > 128
    h, w = a.shape
    rows = np.nonzero(a.any(1))[0]
    y0, y1 = int(rows[0]), int(rows[-1])

    def mid(ya, yb):
        ys, xs = np.nonzero(a[ya:yb + 1])
        return float(xs.mean()) if len(xs) else w / 2

    def sides(y, tuck):
        xs = np.nonzero(a[min(max(y, 0), h - 1)])[0]
        if not len(xs):
            return w * 0.25, w * 0.75
        l, r = float(xs[0]), float(xs[-1])
        return l + (r - l) * tuck, r - (r - l) * tuck

    band = max(2, (y1 - y0) // 12)
    top = (mid(y0, y0 + band), y0 + band * 0.5)
    bottom = (mid(y1 - band, y1), y1 - band * 0.5)
    ys = int(y0 + (y1 - y0) * 0.28)
    yh = int(y0 + (y1 - y0) * 0.84)
    sl, sr = sides(ys, 0.1)
    hl, hr = sides(yh, 0.24)
    n = lambda x, y: [round(x / w, 3), round(y / h, 3)]  # noqa: E731
    return {'top': n(*top), 'bottom': n(*bottom), 'neck': n(top[0], y0 + band),
            'shL': n(sl, ys), 'shR': n(sr, ys), 'hipL': n(hl, yh), 'hipR': n(hr, yh)}


def cutlib_fray(rgba, seed):
    """cut.py's rough edge applied to an existing alpha (its --from-alpha mode)."""
    try:
        alpha = cutlib._roughen_alpha(rgba.split()[3], 3.0, 0.5, np.random.default_rng(seed))
        out = rgba.copy()
        out.putalpha(alpha)
        return out
    except Exception:  # noqa: BLE001 - fall back to the plain cut if the helper's API differs
        return rgba


def write_attributions(credits):
    lines = ['# Creature part images', '',
             'Every photo part in the game is public domain or CC0 (or CC BY where noted), cut out and',
             'treated by `scripts/art/cutparts.py`. Sources:', '',
             '| Part | File | Title | Creator | Licence | Source |', '|---|---|---|---|---|---|']
    for w, name, c in credits:
        cell = lambda s: str(s).replace('|', '/').replace('\n', ' ')[:90]  # noqa: E731
        lines.append(f"| {w} | {name} | {cell(c['title'])} | {cell(c['creator'])} | {cell(c['license'])} | {c['source']} |")
    lines += ['', 'CC BY items (if any) need the credit above shown in the game credits.']
    open(os.path.join(ART, 'attributions.md'), 'w', encoding='utf-8').write('\n'.join(lines) + '\n')


if __name__ == '__main__':
    {'review': review, 'build': build}[sys.argv[1] if len(sys.argv) > 1 else 'review']()
