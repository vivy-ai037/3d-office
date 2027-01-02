"""Vivy detail-bones rig expansion (32 -> 96 joints).

Reads the existing stage5f standard / lite GLB (32-bone OfficeHumanoid rig, no clips),
keeps its geometry and textures untouched, and re-skins it onto a 96-joint rig by
subdividing the existing weights (no re-measure of the body skin):

  19 body   hips spine chest neck head, per side shoulder/upperArm/foreArm/hand/thigh/shin/foot
   2 toe    toe_L toe_R           (from foot, front of shoe)
   2 breast breast_L breast_R     (from chest)
   9 face   jaw lips nose eye_L eye_R brow_L brow_R cheek_L cheek_R (from head, gentle)
  30 finger finger_<thumb|index|middle|ring|pinky>_<1..3>_<L|R> (replaces fingers_L / fingers2_L)
  18 hair   hairBack<L|C|R>_<1..3>, hairSide_<L|R>_<1..3>, hairFront<L|C|R> (replaces the 5 hair bones)
  16 skirt  skirt_<front|frontL|left|backL|back|backR|right|frontR>_<1|2> (replaces the 4 skirt bones)

Conventions follow scripts/vivy-quality/build_quality.py: +X is the character's LEFT,
+Y up, +Z front, metres, T-pose.

Usage:
  python3 add_detail_bones.py --standard assets/stage5f/vivy-new-standard.glb \
                              --lite     assets/stage5f/vivy-new-lite.glb \
                              --output-dir assets/stage6f
"""
import argparse, json, math, struct
from pathlib import Path
import numpy as np

FINGER_NAMES = ['thumb', 'index', 'middle', 'ring', 'pinky']
# knuckle x (distance from centre, character's left = +X) per finger and 3 joints
FINGER_Z = {'thumb': 0.038, 'index': 0.025, 'middle': 0.010, 'ring': -0.004, 'pinky': -0.016}
# per finger: [x1, x2, x3] joint positions, [y offsets]
FINGER_X = {
    'thumb':  [0.448, 0.462, 0.476],
    'index':  [0.452, 0.470, 0.488],
    'middle': [0.455, 0.474, 0.493],
    'ring':   [0.452, 0.470, 0.488],
    'pinky':  [0.448, 0.464, 0.480],
}
FINGER_Y = {'thumb': 0.866, 'index': 0.870, 'middle': 0.870, 'ring': 0.870, 'pinky': 0.870}

SECTORS = [('front', 0), ('frontL', 45), ('left', 90), ('backL', 135),
           ('back', 180), ('backR', -135), ('right', -90), ('frontR', -45)]

FACE = {
    'jaw':   (0.0, 0.965, 0.058),
    'lips':  (0.0, 0.995, 0.082),
    'nose':  (0.0, 1.022, 0.090),
    'eye_L': (0.026, 1.040, 0.078), 'eye_R': (-0.026, 1.040, 0.078),
    'brow_L': (0.026, 1.062, 0.074), 'brow_R': (-0.026, 1.062, 0.074),
    'cheek_L': (0.040, 1.010, 0.060), 'cheek_R': (-0.040, 1.010, 0.060),
}


def smooth(a, b, v):
    t = np.clip((v - a) / (b - a), 0, 1)
    return t * t * (3 - 2 * t)


def read_glb(path):
    b = Path(path).read_bytes()
    assert b[:4] == b'glTF', 'not a glb'
    total = struct.unpack_from('<I', b, 8)[0]
    n = struct.unpack_from('<I', b, 12)[0]
    j = json.loads(b[20:20 + n])
    blob = b[28 + n:total]
    return j, blob


def write_glb(j, blob, path):
    js = json.dumps(j, separators=(',', ':')).encode('utf-8')
    while len(js) % 4:
        js += b' '
    while len(blob) % 4:
        blob += b'\x00'
    out = bytearray()
    out += struct.pack('<4sII', b'glTF', 2, 12 + 8 + len(js) + 8 + len(blob))
    out += struct.pack('<I4s', len(js), b'JSON') + js
    out += struct.pack('<I4s', len(blob), b'BIN\x00') + blob
    Path(path).write_bytes(out)


def accessor_array(j, blob, ai, dtype, shape):
    a = j['accessors'][ai]
    v = j['bufferViews'][a['bufferView']]
    o = v.get('byteOffset', 0) + a.get('byteOffset', 0)
    n = int(np.prod(shape)) if shape[0] > 0 else a['count']
    return np.frombuffer(blob, dtype=dtype, count=a['count'] * int(np.prod(shape[1:])), offset=o).reshape(shape)


def build_rig(names32):
    """Return ordered bone list: (name, parent_name_or_None, world_pos)."""
    idx32 = {n: i for i, n in enumerate(names32)}
    bones = []

    def add(name, parent, pos):
        bones.append((name, parent, tuple(float(v) for v in pos)))

    # the body bones keep their original rest positions from the source rig
    body_order = ['hips', 'spine', 'chest', 'neck', 'head']
    body_parent = {'hips': None, 'spine': 'hips', 'chest': 'spine', 'neck': 'chest', 'head': 'neck'}
    pos32 = WORLD32  # filled by caller
    for n in body_order:
        add(n, body_parent[n], pos32[n])
    for side in ('L', 'R'):
        for n, par in [('shoulder_' + side, 'chest'), ('upperArm_' + side, 'shoulder_' + side),
                       ('foreArm_' + side, 'upperArm_' + side), ('hand_' + side, 'foreArm_' + side),
                       ('thigh_' + side, 'hips'), ('shin_' + side, 'thigh_' + side),
                       ('foot_' + side, 'shin_' + side)]:
            add(n, par, pos32[n])
    # toes
    for side, s in (('L', 1), ('R', -1)):
        add('toe_' + side, 'foot_' + side, (s * 0.054, 0.040, 0.085))
    # breasts
    for side, s in (('L', 1), ('R', -1)):
        add('breast_' + side, 'chest', (s * 0.040, 0.800, 0.052))
    # face
    for n, p in FACE.items():
        add(n, 'head', p)
    # fingers (30)
    for side, s in (('L', 1), ('R', -1)):
        for fn in FINGER_NAMES:
            parent = 'hand_' + side
            for seg in (1, 2, 3):
                nm = f'finger_{fn}_{seg}_{side}'
                add(nm, parent, (s * FINGER_X[fn][seg - 1], FINGER_Y[fn], FINGER_Z[fn]))
                parent = nm
    # hair (18)
    for nm, x in (('L', -0.045), ('C', 0.0), ('R', 0.045)):
        add(f'hairBack{nm}_1', 'head', (x, 1.040, -0.050))
        add(f'hairBack{nm}_2', f'hairBack{nm}_1', (x * 1.25, 0.880, -0.080))
        add(f'hairBack{nm}_3', f'hairBack{nm}_2', (x * 1.35, 0.680, -0.090))
    for side, s in (('L', 1), ('R', -1)):
        add(f'hairSide_{side}_1', 'head', (s * 0.068, 1.000, -0.010))
        add(f'hairSide_{side}_2', f'hairSide_{side}_1', (s * 0.086, 0.840, -0.030))
        add(f'hairSide_{side}_3', f'hairSide_{side}_2', (s * 0.092, 0.660, -0.040))
    for nm, x in (('L', 0.038), ('C', 0.0), ('R', -0.038)):
        add(f'hairFront{nm}', 'head', (x, 1.085, 0.070))
    # skirt (16)
    for nm, deg in SECTORS:
        th = math.radians(deg)
        add(f'skirt_{nm}_1', 'hips', (0.102 * math.sin(th), 0.610, 0.082 * math.cos(th)))
        add(f'skirt_{nm}_2', f'skirt_{nm}_1', (0.132 * math.sin(th), 0.540, 0.108 * math.cos(th)))
    return bones


WORLD32 = {}


def reweight(pos, J, W, names32):
    """Return new weights array (N x nbones) from existing 32-bone weights."""
    n = len(pos)
    x, y, z = pos.T
    ax = np.abs(x)
    w32 = {nm: np.zeros(n, np.float64) for nm in names32}
    for k in range(4):
        for jidx in np.unique(J[:, k]):
            m = J[:, k] == jidx
            w32[names32[jidx]][m] += W[m, k]

    out = {nm: np.zeros(n, np.float64) for nm in names32 if not any(
        nm.startswith(p) for p in ('fingers', 'hair', 'skirt'))}
    for nm in out:
        out[nm] = w32[nm].copy()

    # --- fingers: split the fingers_L/R + fingers2_L/R share into 15 bones per hand
    for side, s in (('L', 1), ('R', -1)):
        total = w32['fingers_' + side] + w32['fingers2_' + side]
        m = (total > 1e-6) & (x * s > 0)
        if not m.any():
            continue
        zz = z[m]; xx = ax[m]; tt = total[m]
        fname = np.full(zz.shape, 'middle', dtype=object)
        # ordered band test, highest z first (thumb is front-most)
        fname[zz <= 0.001] = 'ring'
        fname[zz <= -0.010] = 'pinky'
        fname[zz >= 0.019] = 'index'
        fname[zz >= 0.031] = 'thumb'
        seg = np.ones(zz.shape, np.int8)
        seg[xx >= 0.468] = 2
        seg[xx >= 0.486] = 3
        is_thumb = fname == 'thumb'
        seg[is_thumb & (xx >= 0.452)] = 2
        seg[is_thumb & (xx >= 0.466)] = 3
        for fn in FINGER_NAMES:
            for sg in (1, 2, 3):
                sel = (fname == fn) & (seg == sg)
                if sel.any():
                    out.setdefault(f'finger_{fn}_{sg}_{side}', np.zeros(n))[np.where(m)[0][sel]] += tt[sel]

    # --- hair: 5 donor bones -> 18 chain bones
    hair_names = ['hairHead', 'hairUpper', 'hairLower', 'hairSide_L', 'hairSide_R']
    total = sum(w32[k] for k in hair_names)
    m = total > 1e-6
    idx = np.where(m)[0]
    if len(idx):
        hx, hy, hz, hax, ht = x[m], y[m], z[m], ax[m], total[m]
        ang = np.degrees(np.arctan2(hx, -hz))          # 0 = straight back, +-180 = front
        side_mask = hax >= 0.062
        # back chains L / C / R by x sign; side chains L / R by x sign
        for sel_name, sel in [
            ('hairBackC', (~side_mask) & (hax < 0.022)),
            ('hairBackL', (~side_mask) & (hx >= 0.022)),
            ('hairBackR', (~side_mask) & (hx <= -0.022)),
            ('hairSide_L', side_mask & (hx > 0)),
            ('hairSide_R', side_mask & (hx < 0)),
        ]:
            if not sel.any():
                continue
            lvl = np.ones(hy.shape, np.int8)
            lvl[hy < 0.930] = 2
            lvl[hy < 0.740] = 3
            for L in (1, 2, 3):
                s2 = sel & (lvl == L)
                if s2.any():
                    out.setdefault(f'{sel_name}_{L}', np.zeros(n))[idx[s2]] += ht[s2]
        # fringe: front bangs live on the head weight in the source rig — pull a share out of head
        fr = (y > 1.075) & (z > 0.030) & (ax < 0.060) & (out['head'] > 1e-6)
        fidx = np.where(fr)[0]
        if len(fidx):
            take = out['head'][fidx] * 0.45
            out['head'][fidx] -= take
            fx = x[fidx]
            nm = np.where(fx > 0.020, 'hairFrontL', np.where(fx < -0.020, 'hairFrontR', 'hairFrontC'))
            for k in ('hairFrontL', 'hairFrontC', 'hairFrontR'):
                s2 = nm == k
                if s2.any():
                    out.setdefault(k, np.zeros(n))[fidx[s2]] += take[s2]

    # --- skirt: 4 donor bones -> 16 sector/level bones
    sk_names = ['skirtFront', 'skirtBack', 'skirtThigh_L', 'skirtThigh_R']
    total = sum(w32[k] for k in sk_names)
    m = total > 1e-6
    idx = np.where(m)[0]
    if len(idx):
        sx, sy, sz, st = x[m], y[m], z[m], total[m]
        sang = np.degrees(np.arctan2(sx, sz))           # 0 = front, +90 = left(+X)
        angs = np.array([deg for _, deg in SECTORS])
        diff = np.abs((sang[:, None] - angs[None, :] + 180) % 360 - 180)
        sec_i = diff.argmin(1)
        lvl = np.where(sy > 0.575, 1, 2)
        for si, (nm, _) in enumerate(SECTORS):
            for L in (1, 2):
                s2 = (sec_i == si) & (lvl == L)
                if s2.any():
                    out.setdefault(f'skirt_{nm}_{L}', np.zeros(n))[idx[s2]] += st[s2]

    # --- face: gentle pull out of head
    fnames = list(FACE.keys())
    fpos = np.array([FACE[k] for k in fnames])
    fm = (y > 0.945) & (z > 0.030) & (ax < 0.072) & (out['head'] > 1e-6)
    idx = np.where(fm)[0]
    if len(idx):
        d = np.linalg.norm(pos[idx][:, None, :] - fpos[None, :, :], axis=2)
        near = d.argmin(1)
        near_d = d[np.arange(len(idx)), near]
        strength = 0.45 * np.exp(-(near_d / 0.030) ** 2)
        take = out['head'][idx] * strength
        out['head'][idx] -= take
        for k, nm in enumerate(fnames):
            s2 = near == k
            if s2.any():
                out.setdefault(nm, np.zeros(n))[idx[s2]] += take[s2]

    # --- toes
    for side, s in (('L', 1), ('R', -1)):
        tm = (y < 0.075) & (z > 0.055) & (x * s > 0) & (out['foot_' + side] > 1e-6)
        idx = np.where(tm)[0]
        if len(idx):
            take = out['foot_' + side][idx] * 0.72 * smooth(0.055, 0.095, z[idx])
            out['foot_' + side][idx] -= take
            out.setdefault('toe_' + side, np.zeros(n))[idx] += take

    # --- breasts
    for side, s in (('L', 1), ('R', -1)):
        bm = (y > 0.755) & (y < 0.855) & (z > 0.048) & (ax > 0.012) & (ax < 0.080) & (x * s > 0) & (out['chest'] > 1e-6)
        idx = np.where(bm)[0]
        if len(idx):
            take = out['chest'][idx] * 0.38 * smooth(0.048, 0.075, z[idx])
            out['chest'][idx] -= take
            out.setdefault('breast_' + side, np.zeros(n))[idx] += take

    return out


def process(src, dest, lite):
    j, blob = read_glb(src)
    prim = j['meshes'][0]['primitives'][0]
    pos = accessor_array(j, blob, prim['attributes']['POSITION'], '<f4', (-1, 3)).astype(np.float64)
    J = accessor_array(j, blob, prim['attributes']['JOINTS_0'], 'u1', (-1, 4))
    W = accessor_array(j, blob, prim['attributes']['WEIGHTS_0'], '<f4', (-1, 4)).astype(np.float64)
    names32 = [j['nodes'][i]['name'] for i in j['skins'][0]['joints']]

    old_skin_ibm = j['skins'][0]['inverseBindMatrices']
    # world positions of the 32 donor bones from their node translations (hierarchy is flat rest pose)
    world = {}
    def visit(ni, parent_pos):
        nd = j['nodes'][ni]
        t = np.array(nd.get('translation', [0, 0, 0]), dtype=np.float64)
        wp = parent_pos + t
        world[nd['name']] = wp
        for c in nd.get('children', []):
            visit(c, wp)
    for root in j['scenes'][0]['nodes']:
        if 'mesh' in j['nodes'][root]:
            continue
        visit(root, np.zeros(3))
    WORLD32.clear(); WORLD32.update({k: tuple(v) for k, v in world.items()})

    bones = build_rig(names32)
    nb = len(bones)
    bidx = {n: i for i, (n, _, _) in enumerate(bones)}

    w = reweight(pos, J, W, names32)
    missing = [n for n in w if n not in bidx if w[n].max() > 1e-6]
    assert not missing, missing
    mat = np.zeros((len(pos), nb), np.float32)
    for n, v in w.items():
        mat[:, bidx[n]] += v.astype(np.float32)
    mat[mat < 1e-4] = 0
    order = np.argsort(-mat, axis=1)[:, :4]
    wtop = np.take_along_axis(mat, order, axis=1)
    ssum = wtop.sum(1, keepdims=True)
    assert (ssum > 0.999).all(), ssum.min()
    wtop = wtop / ssum
    Jnew = order.astype(np.uint8)
    Wnew = wtop.astype('<f4')

    # ---- rebuild nodes: 0 = mesh node, 1.. = bones (definition order)
    old_scene = j['scenes'][0]
    mesh_node = None
    for ni in old_scene['nodes']:
        if 'mesh' in j['nodes'][ni]:
            mesh_node = j['nodes'][ni]
    assert mesh_node is not None
    world_new = {n: np.array(WORLD32.get(n, p), dtype=np.float64) for n, par, p in bones}
    nodes = [{'name': mesh_node.get('name', 'VivyNewMesh'), 'mesh': 0, 'skin': 0}]
    children = {n: [] for n, _, _ in bones}
    for n, par, _ in bones:
        if par:
            children[par].append(1 + bidx[n])
    for n, par, _ in bones:
        t = world_new[n] - (world_new[par] if par else 0.0)
        nd = {'name': n, 'translation': [float(v) for v in t]}
        if children[n]:
            nd['children'] = children[n]
        nodes.append(nd)
    j['nodes'] = nodes
    root = bidx['hips']
    j['scenes'] = [{'name': 'Scene', 'nodes': [0, 1 + root]}]
    j['skins'] = [{'name': 'OfficeHumanoid', 'skeleton': 1 + root,
                   'joints': [1 + i for i in range(nb)],
                   'inverseBindMatrices': old_skin_ibm}]

    # ---- append new buffers (JOINTS_0 ubyte VEC4, WEIGHTS_0 float VEC4, IBM float MAT4)
    out_blob = bytearray(blob)
    def append2(data, target=None):
        while len(out_blob) % 4:
            out_blob.append(0)
        v = {'buffer': 0, 'byteOffset': len(out_blob), 'byteLength': len(data)}
        if target:
            v['target'] = target
        j['bufferViews'].append(v)
        out_blob.extend(data)
        return len(j['bufferViews']) - 1

    jv = append2(Jnew.tobytes())
    wv = append2(Wnew.tobytes())
    ibm = np.zeros((nb, 16), dtype='<f4')
    for i, (n, par, _) in enumerate(bones):
        q = world_new[n]
        ibm[i] = np.array([[1, 0, 0, 0], [0, 1, 0, 0], [0, 0, 1, 0], [-q[0], -q[1], -q[2], 1]], dtype='<f4').reshape(-1)
    iv = append2(ibm.tobytes())

    acc = j['accessors']
    ja = prim['attributes']['JOINTS_0']
    wa = prim['attributes']['WEIGHTS_0']
    acc[ja] = {'bufferView': jv, 'componentType': 5121, 'count': int(len(pos)), 'type': 'VEC4'}
    acc[wa] = {'bufferView': wv, 'componentType': 5126, 'count': int(len(pos)), 'type': 'VEC4'}
    ibm_acc = j['skins'][0]['inverseBindMatrices']
    acc[ibm_acc] = {'bufferView': iv, 'componentType': 5126, 'count': nb, 'type': 'MAT4'}
    j['buffers'][0]['byteLength'] = len(out_blob)
    j['asset']['generator'] = 'Vivy detail-bones rig expansion (32 -> 96 joints)'
    j['asset']['extras'] = {'source': 'assets/stage5f/vivy-new-%s.glb' % ('lite' if lite else 'standard'),
                            'rig': 'OfficeHumanoid96', 'lod': 'lite' if lite else 'standard',
                            'bones': nb}
    write_glb(j, bytes(out_blob), dest)
    print(dest, 'bones', nb, 'verts', len(pos), 'bytes', Path(dest).stat().st_size)
    return bones


if __name__ == '__main__':
    ap = argparse.ArgumentParser()
    ap.add_argument('--standard', type=Path, required=True)
    ap.add_argument('--lite', type=Path, required=True)
    ap.add_argument('--output-dir', type=Path, required=True)
    a = ap.parse_args()
    a.output_dir.mkdir(parents=True, exist_ok=True)
    for src, lite in ((a.standard, False), (a.lite, True)):
        dest = a.output_dir / ('vivy-new-%s.glb' % ('lite' if lite else 'standard'))
        process(src, dest, lite)
