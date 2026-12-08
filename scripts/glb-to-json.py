# Turns public/models/*.glb into *.gltf.json (glTF JSON with the binary embedded as a data URI),
# for hosts that serve .json but not .glb (claude.ai Artifacts). GLTFLoader reads either.
import base64, json, struct, sys, pathlib
for p in pathlib.Path(sys.argv[1] if len(sys.argv) > 1 else 'public/models').glob('*.glb'):
    b = p.read_bytes()
    assert b[:4] == b'glTF'
    off, doc, binc = 12, None, b''
    while off < len(b):
        n, t = struct.unpack_from('<I4s', b, off)
        c = b[off + 8: off + 8 + n]
        if t == b'JSON': doc = json.loads(c)
        elif t == b'BIN\x00': binc = c
        off += 8 + n
    doc['buffers'][0]['uri'] = 'data:application/octet-stream;base64,' + base64.b64encode(binc).decode()
    out = p.with_name(p.stem + '.gltf.json')
    out.write_text(json.dumps(doc, separators=(',', ':')))
    print(out, out.stat().st_size)
