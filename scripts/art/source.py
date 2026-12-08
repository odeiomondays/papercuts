"""Find open-licensed photos for every creature part word and download candidates.

Only public domain / CC0 / CC BY material, so the game's art can ship anywhere:
  - Cleveland Museum of Art open access (CC0 filter)
  - The Met open access (isPublicDomain)
  - Wikimedia Commons (licence checked per file; CC BY-SA and NC are skipped)

Writes art/candidates.json and downloads originals into art/sources/<WORD>/ through the vendored
fetch.py (polite delays, id-keyed filenames, image validation).

    python scripts/art/source.py            # all words
    python scripts/art/source.py OWL TEAPOT # some words
"""
import json, os, subprocess, sys, time, urllib.parse, urllib.request

ROOT = os.path.abspath(os.path.join(os.path.dirname(__file__), '..', '..'))
ART = os.path.join(ROOT, 'art')
LIB = os.path.join(os.path.dirname(__file__), 'lib')
UA = 'cutcutcut-art/0.1 (open-licensed game art sourcing; contact via the project repo)'

PER_QUERY = 4      # candidates kept per (source, query)
PER_WORD = 10      # cap per word

# word -> [(source, query)]. Queries aim at objects shot on a plain ground, so they cut out.
QUERIES = {
    # birds
    'OWL': [('cma', 'owl'), ('met', 'owl figure')],
    'HEN': [('cma', 'hen'), ('met', 'rooster figure'), ('cma', 'rooster')],
    'CROW': [('cma', 'crow'), ('met', 'crow'), ('cma', 'raven')],
    'PARROT': [('cma', 'parrot'), ('met', 'parrot figure')],
    'NEST': [('commons', 'bird nest isolated white background'), ('cma', 'nest')],
    'EGG': [('cma', 'egg'), ('commons', 'egg isolated white background')],
    'PIGEON': [('cma', 'pigeon'), ('met', 'dove figure'), ('cma', 'dove')],
    'WING': [('met', 'wing'), ('cma', 'wing')],
    'FEATHER': [('commons', 'feather isolated white background'), ('met', 'feather')],
    'CLAW': [('met', 'claw foot'), ('cma', 'claw')],
    'TALON': [('met', 'eagle talon'), ('cma', 'eagle claw'), ('met', 'claw and ball foot')],
    'WORM': [('commons', 'earthworm white background'), ('cma', 'worm')],
    'CAGE': [('met', 'bird cage'), ('cma', 'birdcage')],
    'SEED': [('commons', 'seed isolated white background'), ('cma', 'seed pod')],
    # insects
    'ANT': [('commons', 'USGS Bee Inventory ant'), ('commons', 'ant head macro white background')],
    'BEE': [('commons', 'USGS Bee Inventory bee face'), ('commons', 'USGS Bee Inventory Bombus')],
    'FLY': [('commons', 'USGS Bee Inventory fly'), ('commons', 'fly insect white background')],
    'WASP': [('commons', 'USGS Bee Inventory wasp'), ('commons', 'wasp white background')],
    'HIVE': [('commons', 'beehive skep'), ('cma', 'beehive'), ('met', 'beehive')],
    'MOTH': [('commons', 'USGS Bee Inventory moth'), ('cma', 'moth')],
    'BEETLE': [('commons', 'USGS Bee Inventory beetle'), ('cma', 'beetle'), ('met', 'scarab')],
    'LARVA': [('commons', 'larva white background'), ('commons', 'caterpillar white background')],
    'PINCER': [('commons', 'pincers tool'), ('met', 'pincers'), ('commons', 'earwig white background')],
    'STING': [('commons', 'USGS Bee Inventory stinger'), ('commons', 'wasp abdomen sting')],
    'ANTENNA': [('commons', 'insect antenna white background'), ('commons', 'USGS Bee Inventory antenna')],
    'LEG': [('cma', 'leg'), ('met', 'leg fragment')],
    'TWIG': [('commons', 'twig isolated white background'), ('commons', 'twig white background')],
    'WEB': [('commons', 'spider web black background'), ('commons', 'spider web')],
    'LEAF': [('commons', 'leaf isolated white background'), ('cma', 'leaf')],
    'HONEY': [('commons', 'honey jar white background'), ('met', 'honey pot')],
    # kitchen
    'POT': [('cma', 'cooking pot'), ('met', 'cooking pot'), ('cma', 'pot')],
    'PIE': [('commons', 'pie white background'), ('commons', 'apple pie')],
    'BUN': [('commons', 'bun bread white background'), ('commons', 'bread roll white background')],
    'TEAPOT': [('cma', 'teapot'), ('met', 'teapot')],
    'JAR': [('cma', 'jar'), ('met', 'storage jar')],
    'CAKE': [('commons', 'cake white background'), ('cma', 'cake mold')],
    'KETTLE': [('cma', 'kettle'), ('met', 'tea kettle')],
    'BOWL': [('cma', 'bowl'), ('met', 'bowl')],
    'SPOON': [('cma', 'spoon'), ('met', 'spoon')],
    'FORK': [('cma', 'fork'), ('met', 'fork')],
    'WHISK': [('commons', 'whisk white background'), ('commons', 'whisk kitchen')],
    'LADLE': [('cma', 'ladle'), ('met', 'ladle')],
    'BOTTLE': [('cma', 'bottle'), ('met', 'bottle')],
    'CARROT': [('commons', 'carrot isolated white background'), ('commons', 'carrot USDA')],
    'CANDLE': [('cma', 'candlestick'), ('met', 'candlestick'), ('commons', 'candle white background')],
    'CHERRY': [('commons', 'cherries isolated white background'), ('commons', 'cherry USDA ARS')],
    'APRON': [('met', 'apron'), ('cma', 'apron')],
    'TOAST': [('commons', 'toast bread white background'), ('commons', 'toast slice')],
    # humans
    'FACE': [('cma', 'head of a man'), ('met', 'head of a woman'), ('cma', 'portrait head')],
    'MASK': [('cma', 'mask'), ('met', 'mask')],
    'WIG': [('met', 'wig'), ('cma', 'wig')],
    'SHIRT': [('met', 'shirt'), ('cma', 'shirt')],
    'DRESS': [('met', 'dress'), ('cma', 'dress')],
    'SUIT': [('met', 'suit of armor'), ('met', 'suit')],
    'COAT': [('met', 'coat'), ('cma', 'coat')],
    'HAND': [('met', 'hand fragment'), ('cma', 'hand')],
    'ARM': [('met', 'arm fragment'), ('cma', 'arm reliquary')],
    'GLOVE': [('met', 'glove'), ('cma', 'glove')],
    'FIST': [('met', 'fist'), ('met', 'clenched hand')],
    'FOOT': [('met', 'foot fragment'), ('cma', 'foot')],
    'BOOT': [('met', 'boot'), ('cma', 'boot')],
    'SHOE': [('met', 'shoe'), ('cma', 'shoe')],
    'KNEE': [('met', 'knee'), ('met', 'leg of a statue')],
    'HAT': [('met', 'hat'), ('cma', 'hat')],
    'TIE': [('met', 'necktie'), ('commons', 'necktie white background')],
    'RING': [('cma', 'ring'), ('met', 'ring')],
    'WATCH': [('met', 'pocket watch'), ('cma', 'watch')],
}

OK_LICENCES = ('public domain', 'pd', 'cc0', 'cc by 1', 'cc by 2', 'cc by 3', 'cc by 4', 'cc-by-')
BAD_LICENCES = ('sa', 'nc', 'nd', 'gfdl')


def get_json(url):
    for attempt in range(4):
        try:
            req = urllib.request.Request(url, headers={'User-Agent': UA})
            with urllib.request.urlopen(req, timeout=40) as r:
                return json.load(r)
        except Exception as e:  # noqa: BLE001 - archives fail in many ways; retry politely
            time.sleep(2 * (attempt + 1))
            last = e
    print(f'  ! {url}: {last}', file=sys.stderr)
    return None


def cma(q):
    u = 'https://openaccess-api.clevelandart.org/api/artworks/?' + urllib.parse.urlencode(
        {'q': q, 'cc0': 1, 'has_image': 1, 'limit': PER_QUERY * 2})
    d = get_json(u) or {}
    out = []
    for a in d.get('data', []):
        img = (a.get('images') or {}).get('web') or {}
        if not img.get('url') or a.get('share_license_status') != 'CC0':
            continue
        creators = ', '.join(c.get('description', '') for c in a.get('creators') or [])
        out.append({'url': img['url'], 'id': f"cma{a['id']}", 'title': a.get('title', ''),
                    'creator': creators or 'Cleveland Museum of Art', 'license': 'CC0',
                    'source': a.get('url', '')})
    time.sleep(0.5)
    return out[:PER_QUERY]


def met(q):
    u = 'https://collectionapi.metmuseum.org/public/collection/v1.1/search?' + urllib.parse.urlencode(
        {'q': q, 'hasImages': 'true', 'limit': PER_QUERY * 4})
    d = get_json(u) or {}
    out = []
    for oid in (d.get('objectIDs') or [])[: PER_QUERY * 4]:
        o = get_json(f'https://collectionapi.metmuseum.org/public/collection/v1/objects/{oid}') or {}
        time.sleep(0.25)
        if not o.get('isPublicDomain') or not o.get('primaryImageSmall'):
            continue
        out.append({'url': o['primaryImageSmall'], 'id': f'met{oid}', 'title': o.get('title', ''),
                    'creator': o.get('artistDisplayName') or 'The Metropolitan Museum of Art',
                    'license': 'CC0 (Met Open Access)', 'source': o.get('objectURL', '')})
        if len(out) >= PER_QUERY:
            break
    return out


def commons(q):
    u = 'https://commons.wikimedia.org/w/api.php?' + urllib.parse.urlencode({
        'action': 'query', 'format': 'json', 'generator': 'search', 'gsrnamespace': 6,
        'gsrsearch': f'{q} filetype:bitmap', 'gsrlimit': 20, 'prop': 'imageinfo',
        'iiprop': 'url|size|extmetadata', 'iiurlwidth': 1000})
    d = get_json(u) or {}
    out = []
    pages = sorted((d.get('query') or {}).get('pages', {}).values(), key=lambda p: p.get('index', 0))
    for p in pages:
        ii = (p.get('imageinfo') or [{}])[0]
        meta = ii.get('extmetadata') or {}
        lic = (meta.get('LicenseShortName') or {}).get('value', '')
        low = lic.lower()
        if not any(low.startswith(k) or k in low for k in OK_LICENCES):
            continue
        if any(f'-{b}' in low or f' {b}' in low for b in BAD_LICENCES):
            continue
        artist = (meta.get('Artist') or {}).get('value', '')
        artist = urllib.parse.unquote(__import__('re').sub(r'<[^>]+>', '', artist)).strip()
        out.append({'url': ii.get('thumburl') or ii.get('url'), 'id': f"wc{p['pageid']}",
                    'title': p['title'].removeprefix('File:'), 'creator': artist or 'Wikimedia Commons',
                    'license': lic, 'source': ii.get('descriptionurl', '')})
        if len(out) >= PER_QUERY:
            break
    time.sleep(0.5)
    return out


SOURCES = {'cma': cma, 'met': met, 'commons': commons}


def main():
    words = [w.upper() for w in sys.argv[1:]] or list(QUERIES)
    path = os.path.join(ART, 'candidates.json')
    allc = json.load(open(path, encoding='utf-8')) if os.path.exists(path) else {}
    for w in words:
        seen, cands = set(), []
        for src, q in QUERIES[w]:
            for c in SOURCES[src](q):
                if c['id'] not in seen:
                    seen.add(c['id'])
                    cands.append(c)
        cands = cands[:PER_WORD]
        allc[w] = cands
        print(f'{w}: {len(cands)} candidates', flush=True)
        os.makedirs(os.path.join(ART, 'sources', w), exist_ok=True)
        jf = os.path.join(ART, 'sources', w, '_items.json')
        json.dump(cands, open(jf, 'w', encoding='utf-8'), indent=1)
        if cands:
            subprocess.run([sys.executable, os.path.join(LIB, 'fetch.py'), '--out',
                            os.path.join(ART, 'sources', w), '--json', jf], check=False)
        json.dump(allc, open(path, 'w', encoding='utf-8'), indent=1)


if __name__ == '__main__':
    main()
