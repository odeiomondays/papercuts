"""Contact sheet of the exported part sprites, on the game's paper colour.
    python scripts/art/sheet.py [out.png]"""
import json, os, sys
from PIL import Image, ImageDraw

ROOT = os.path.abspath(os.path.join(os.path.dirname(__file__), '..', '..'))
PARTS = os.path.join(ROOT, 'public', 'art', 'parts')
out = sys.argv[1] if len(sys.argv) > 1 else os.path.join(ROOT, 'art', 'review', 'sprites.png')
man = json.load(open(os.path.join(PARTS, 'manifest.json')))
items = [(w, s) for w, lst in man.items() for s in lst]
C, cols = 170, 8
rows = (len(items) + cols - 1) // cols
sheet = Image.new('RGB', (C * cols, C * rows), '#fbfaf6')
dr = ImageDraw.Draw(sheet)
for i, (w, s) in enumerate(items):
    im = Image.open(os.path.join(ROOT, 'public', s['src'])).convert('RGBA')
    im.thumbnail((C - 16, C - 30))
    x, y = (i % cols) * C, (i // cols) * C
    sheet.paste(im, (x + (C - im.width) // 2, y + 6), im)
    for k in ('top', 'bottom', 'neck', 'shL', 'shR', 'hipL', 'hipR'):
        ax, ay = s['a'][k]
        px, py = x + (C - im.width) // 2 + ax * im.width, y + 6 + ay * im.height
        col = {'top': 'red', 'bottom': 'blue'}.get(k, 'green')
        dr.ellipse([px - 2, py - 2, px + 2, py + 2], fill=col)
    dr.text((x + 6, y + C - 18), os.path.basename(s['src']), fill='black')
sheet.save(out)
print(out, sheet.size, len(items))
