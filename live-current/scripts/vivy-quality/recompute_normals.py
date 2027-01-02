"""Recompute smooth vertex normals for a skinned GLB (after decimation).

Area-weighted average of adjacent face normals, welded by position so UV / weight seams do not
create shading breaks. Writes the new NORMAL values into the existing NORMAL bufferView.

  python3 recompute_normals.py --glb assets/stage6h/vivy-new-standard.glb --out assets/stage6h2/vivy-new-standard.glb
"""
import argparse, json, struct
from pathlib import Path
import numpy as np

CT = {5121: 'u1', 5123: '<u2', 5125: '<u4', 5126: '<f4'}
NC = {'SCALAR': 1, 'VEC2': 2, 'VEC3': 3, 'VEC4': 4}


def read_glb(path):
    b = Path(path).read_bytes()
    n = struct.unpack_from('<I', b, 12)[0]
    j = json.loads(b[20:20 + n])
    total = struct.unpack_from('<I', b, 8)[0]
    return j, bytearray(b[28 + n:total])


def view_span(j, ai):
    a = j['accessors'][ai]
    v = j['bufferViews'][a['bufferView']]
    o = v.get('byteOffset', 0) + a.get('byteOffset', 0)
    return a, o


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument('--glb', type=Path, required=True)
    ap.add_argument('--out', type=Path, required=True)
    a = ap.parse_args()
    j, blob = read_glb(a.glb)
    prim = j['meshes'][0]['primitives'][0]
    npos, nidx, nnrm = prim['attributes']['POSITION'], prim['indices'], prim['attributes']['NORMAL']

    def arr(ai, n):
        ac, o = view_span(j, ai)
        return np.frombuffer(blob, dtype=CT[ac['componentType']], count=ac['count'] * n, offset=o).reshape(-1, n) if n > 1 \
            else np.frombuffer(blob, dtype=CT[ac['componentType']], count=ac['count'], offset=o)

    pos = arr(npos, 3).astype(np.float64)
    idx = arr(nidx, 1).astype(np.int64).reshape(-1, 3)
    tri = pos[idx]
    fn = np.cross(tri[:, 1] - tri[:, 0], tri[:, 2] - tri[:, 0])     # area-weighted face normals
    fn_len = np.linalg.norm(fn, axis=1)
    fn /= np.maximum(fn_len[:, None], 1e-20)

    key = np.round(pos * 1e5).astype(np.int64)
    _, inv = np.unique(key, axis=0, return_inverse=True)
    wn = np.zeros((int(inv.max()) + 1, 3), np.float64)
    np.add.at(wn, inv[idx.reshape(-1)], np.repeat(fn * fn_len[:, None], 3, axis=0))
    wn /= np.maximum(np.linalg.norm(wn, axis=1, keepdims=True), 1e-20)
    smooth = wn[inv]

    # hard-edge guard: where the original authored normal disagreed strongly with the geometric
    # average AND the vertex has no welded neighbours (a lone record), keep the authored normal.
    ac, o = view_span(j, nnrm)
    orig = np.frombuffer(blob, dtype='<f4', count=ac['count'] * 3, offset=o).reshape(-1, 3).astype(np.float64)
    counts = np.bincount(inv, minlength=int(inv.max()) + 1)
    lone = counts[inv] == 1
    d = (orig * smooth).sum(1)
    keep_orig = lone & (d < 0.5)
    out = smooth.copy()
    out[keep_orig] = orig[keep_orig]
    out /= np.maximum(np.linalg.norm(out, axis=1, keepdims=True), 1e-20)

    blob[o:o + ac['count'] * 12] = out.astype('<f4').tobytes()
    ac.pop('min', None); ac.pop('max', None)

    js = json.dumps(j, separators=(',', ':')).encode('utf-8')
    while len(js) % 4:
        js += b' '
    while len(blob) % 4:
        blob.append(0)
    a.out.parent.mkdir(parents=True, exist_ok=True)
    with open(a.out, 'wb') as f:
        f.write(struct.pack('<4sII', b'glTF', 2, 12 + 8 + len(js) + 8 + len(blob)))
        f.write(struct.pack('<I4s', len(js), b'JSON') + js)
        f.write(struct.pack('<I4s', len(blob), b'BIN\x00') + bytes(blob))
    print('normals recomputed:', a.out, 'verts', len(pos), 'mean dot orig %.3f' % d.mean(), 'lone kept', int(keep_orig.sum()))


if __name__ == '__main__':
    main()
