"""Build the new cream-style lounge sofa GLB using the Stage 5H Vivy method.

Pipeline shape (same as scripts/vivy-quality/build_quality.py):
  * one mesh, one primitive, one material
  * PBR maps: baseColor JPEG + normal PNG + metallicRoughness JPEG (single atlas)
  * standard + lite LODs (fewer segments + smaller textures)
  * GLB written with embedded images, no external files

Geometry is procedural (superellipsoid cushions), palette is the cream style palette.
Run: python3 scripts/sofa-quality/build_sofa.py
"""
import base64, gzip, hashlib, io, json, math, struct, sys
from pathlib import Path
import numpy as np
from PIL import Image, ImageFilter, ImageDraw

ROOT = Path(__file__).resolve().parents[2]
OUT = ROOT / 'assets' / 'stage5g'
OUT.mkdir(parents=True, exist_ok=True)

# ---------------------------------------------------------------- palette (sRGB hex, cream palette)
CREAM = (255, 249, 232)   # #FFF9E8 body fabric
CREAM_SHADE = (242, 230, 211)  # #F2E6D3
SAGE = (184, 201, 167)    # #B8C9A7 mint/teal trim + cushions
WOOD = (217, 185, 143)    # #D9B98F light wood caps / feet
WOOD_DARK = (189, 155, 111)

# swatch rects in atlas UV (x0, y0, w, h) - glTF UV origin top-left
SW = {
    'cream': (0.0, 0.0, 0.5, 0.5),
    'sage': (0.5, 0.0, 0.5, 0.5),
    'wood': (0.0, 0.5, 0.5, 0.5),
    'cream2': (0.5, 0.5, 0.5, 0.5),
}

def sgnpow(x, e):
    return np.sign(x) * np.power(np.abs(x), e)

def superellipsoid(a, b, c, e1, e2, nu, nv):
    """Grid of a superellipsoid: x=a C(v,e1) C(u,e2), y=b S(v,e1), z=c C(v,e1) S(u,e2)."""
    u = np.linspace(-np.pi, np.pi, nu, endpoint=False)
    v = np.linspace(-np.pi / 2, np.pi / 2, nv + 1)
    U, V = np.meshgrid(u, v)  # (nv+1, nu)
    Cv = sgnpow(np.cos(V), e1); Sv = sgnpow(np.sin(V), e1)
    Cu = sgnpow(np.cos(U), e2); Su = sgnpow(np.sin(U), e2)
    P = np.stack([a * Cv * Cu, b * Sv, c * Cv * Su], axis=-1)  # (nv+1, nu, 3)
    uv = np.stack([(U + np.pi) / (2 * np.pi), (V + np.pi / 2) / np.pi], axis=-1)
    verts = P.reshape(-1, 3)
    uvs = uv.reshape(-1, 2)
    idx = []
    for j in range(nv):
        for i in range(nu):
            i2 = (i + 1) % nu
            p00 = j * nu + i; p01 = j * nu + i2
            p10 = (j + 1) * nu + i; p11 = (j + 1) * nu + i2
            idx.append((p00, p01, p11))
            idx.append((p00, p11, p10))
    return verts, uvs, np.array(idx, dtype=np.int64)

def normals_for(verts, tris, center):
    n = np.zeros_like(verts)
    v0 = verts[tris[:, 0]]; v1 = verts[tris[:, 1]]; v2 = verts[tris[:, 2]]
    fn = np.cross(v1 - v0, v2 - v0)
    # orient each face outward from `center`
    fc = (v0 + v1 + v2) / 3.0 - center
    s = np.sign((fn * fc).sum(1))
    s[s == 0] = 1.0
    fn = fn * s[:, None]
    for k in range(3):
        np.add.at(n, tris[:, k], fn)
    ln = np.linalg.norm(n, axis=1)
    ln[ln == 0] = 1.0
    return n / ln[:, None], s

def rot_matrix(rx=0, ry=0, rz=0):
    rx, ry, rz = [math.radians(t) for t in (rx, ry, rz)]
    cx, sx = math.cos(rx), math.sin(rx)
    cy, sy = math.cos(ry), math.sin(ry)
    cz, sz = math.cos(rz), math.sin(rz)
    Rx = np.array([[1, 0, 0], [0, cx, -sx], [0, sx, cx]])
    Ry = np.array([[cy, 0, sy], [0, 1, 0], [-sy, 0, cy]])
    Rz = np.array([[cz, -sz, 0], [sz, cz, 0], [0, 0, 1]])
    return Rz @ Ry @ Rx

class Parts:
    def __init__(self):
        self.parts = []  # list of dict(verts,uvs,tris,swatch)
    def add(self, swatch, center, half, e1, e2, rot=(0, 0, 0), lo=1.0, local=None):
        """local: optional fn(verts)->verts in local space (before centre/rot)."""
        nu, nv = self.res
        a, b, c = half
        v, uv, t = superellipsoid(a, b, c, e1, e2, nu, nv)
        if local is not None:
            v = local(v)
        R = rot_matrix(*rot)
        ctr = np.array(center, dtype=np.float64)
        v = v @ R.T + ctr
        self.parts.append(dict(verts=v, uvs=uv, tris=t, swatch=swatch, lo=lo, center=ctr))

def build_parts(lite=False):
    P = Parts()
    P.res = (16, 8) if lite else (28, 14)

    def add_local(swatch, base_ctr, base_rot, off, half, e1, e2, extra_rot=(0, 0, 0)):
        """Part placed in another part's local frame (offset rotated with it)."""
        R = rot_matrix(*base_rot)
        ctr = np.array(base_ctr, dtype=np.float64) + R @ np.array(off, dtype=np.float64)
        P.add(swatch, tuple(ctr), half, e1, e2, rot=(base_rot[0]+extra_rot[0], base_rot[1]+extra_rot[1], base_rot[2]+extra_rot[2]))

    # feet (light wood balls)
    for x in (-0.97, 0.97):
        for z in (-0.33, 0.34):
            P.add('wood', (x, 0.068, z), (0.068, 0.068, 0.068), 0.95, 0.95)
    # base slab + mint bottom band
    P.add('cream', (0, 0.205, -0.01), (1.115, 0.105, 0.45), 0.30, 0.30)
    P.add('sage', (0, 0.112, -0.01), (1.135, 0.026, 0.472), 0.30, 0.30)
    # seat cushions (top = 0.44 exactly)
    for x in (-0.475, 0.475):
        P.add('cream', (x, 0.332, 0.06), (0.447, 0.108, 0.355), 0.55, 0.50)
    # arms + mint piping + wood caps
    for x in (-1.045, 1.045):
        P.add('cream', (x, 0.36, 0.0), (0.205, 0.27, 0.455), 0.35, 0.38)
        P.add('sage', (x, 0.615, 0.0), (0.20, 0.016, 0.44), 0.34, 0.38)
        P.add('wood', (x, 0.648, 0.0), (0.183, 0.024, 0.42), 0.42, 0.46)
    # back frame
    P.add('cream', (0, 0.60, -0.345), (1.115, 0.355, 0.135), 0.32, 0.34)
    # back cushions (lean back a little)
    for x in (-0.475, 0.475):
        P.add('cream', (x, 0.655, -0.245), (0.448, 0.30, 0.155), 0.52, 0.45, rot=(-8, 0, 0))
    # teal throw cushion leaning on the left seat
    P.add('sage', (-0.56, 0.60, -0.03), (0.215, 0.215, 0.078), 0.58, 0.52, rot=(-16, 0, 4))
    # mushroom pillow (cream) + mushroom emblem placed in its local frame
    pc = (0.56, 0.60, -0.02); prot = (-15, 0, 6)
    P.add('cream', pc, (0.19, 0.19, 0.068), 0.56, 0.5, rot=prot)
    add_local('sage', pc, prot, (0.0, 0.045, 0.062), (0.066, 0.040, 0.017), 0.95, 0.9)
    add_local('sage', pc, prot, (0.0, -0.030, 0.068), (0.026, 0.048, 0.014), 0.85, 0.85)
    # blanket draped over the right arm: top + outer drape + short inner drape
    P.add('sage', (1.025, 0.674, 0.13), (0.215, 0.022, 0.22), 0.38, 0.42, rot=(0, 0, -2))
    P.add('sage', (1.238, 0.55, 0.13), (0.016, 0.135, 0.21), 0.36, 0.40)
    P.add('cream2', (1.118, 0.585, 0.13), (0.10, 0.095, 0.20), 0.5, 0.5)  # cream lining peek
    P.add('sage', (0.80, 0.56, 0.13), (0.014, 0.11, 0.20), 0.36, 0.40)
    return P

def merge(P):
    vs, ns, uvs, ts = [], [], [], []
    off = 0
    for part in P.parts:
        v = part['verts']; t = part['tris']; uv = part['uvs']
        n, s = normals_for(v, t, part['center'])
        # normal orientation sign already applied per face in normals_for; also flip triangle winding to match
        # (normals_for flips fn where inward, so orient triangles too)
        tri = t.copy()
        neg = s < 0
        if neg.any():
            tri[neg] = tri[neg][:, [0, 2, 1]]
        # map uv into swatch rect
        x0, y0, w, h = SW[part['swatch']]
        uv2 = np.stack([x0 + uv[:, 0] * w, y0 + uv[:, 1] * h], axis=-1)
        vs.append(v); ns.append(n); uvs.append(uv2)
        ts.append(tri + off)
        off += len(v)
    V = np.concatenate(vs); N = np.concatenate(ns); UV = np.concatenate(uvs); T = np.concatenate(ts)
    # drop degenerate triangles
    a = V[T[:, 0]]; b = V[T[:, 1]]; c = V[T[:, 2]]
    area = np.linalg.norm(np.cross(b - a, c - a), axis=1)
    T = T[area > 1e-12]
    return V, N, UV, T

# ------------------------------------------------------------------ textures
def smooth_noise(W, H, cells, rng):
    small = rng.random((cells, cells)).astype(np.float32)
    im = Image.fromarray(np.uint8(np.clip(small * 255, 0, 255)), 'L')
    im = im.resize((W, H), Image.BILINEAR)
    return np.asarray(im, dtype=np.float32) / 255.0

def make_textures(size, rng):
    """Return (base jpeg bytes, normal png bytes, mr jpeg bytes)."""
    W = H = size
    half = W // 2
    n = size / 512.0  # density scale so 512 == 1x weave cells
    base = np.zeros((H, W, 3), dtype=np.float32)
    nrm = np.zeros((H, W, 3), dtype=np.float32)
    mr = np.zeros((H, W, 3), dtype=np.float32)

    def region(x0, y0, colour, fabric=True, grain=0.0, rough=0.92):
        base[y0:y0 + half, x0:x0 + half] = np.array(colour, dtype=np.float32) / 255.0
        # height field for normal
        yy, xx = np.mgrid[0:half, 0:half].astype(np.float32)
        if fabric:
            weave = (np.sin(xx / n * (2 * np.pi / 12)) * 0.5 + 0.5) * (np.sin(yy / n * (2 * np.pi / 12)) * 0.5 + 0.5)
            h = weave * 0.55 + smooth_noise(half, half, max(4, int(24 * n)), rng) * 0.45
        else:
            grains = smooth_noise(half, half, max(4, int(3 * n)), rng)
            grains = np.asarray(Image.fromarray(np.uint8(grains * 255), 'L')
                                .filter(ImageFilter.GaussianBlur(max(1.0, 2.0 * n))), dtype=np.float32) / 255.0
            h = np.repeat(grains[:, :1], half, axis=1) * 0.7 + np.sin(yy / n * 0.02) * 0.3
        # base colour modulation
        mod = 0.965 + 0.07 * h if fabric else (0.93 + 0.14 * h)
        base[y0:y0 + half, x0:x0 + half] *= mod.clip(0.8, 1.12)[:, :, None]
        # normal from height (finite difference)
        dhy, dhx = np.gradient(h)
        strength = 1.6 if fabric else 1.1
        nxv = -dhx * strength; nyv = -dhy * strength; nzv = np.ones_like(h)
        ln = np.sqrt(nxv ** 2 + nyv ** 2 + nzv ** 2)
        nrm[y0:y0 + half, x0:x0 + half, 0] = nxv / ln * 0.5 + 0.5
        nrm[y0:y0 + half, x0:x0 + half, 1] = nyv / ln * 0.5 + 0.5
        nrm[y0:y0 + half, x0:x0 + half, 2] = nzv / ln * 0.5 + 0.5
        # metallic-roughness (G=roughness, B=metal=0)
        r = rough + (h - 0.5) * 0.05
        mr[y0:y0 + half, x0:x0 + half, 0] = 1.0
        mr[y0:y0 + half, x0:x0 + half, 1] = np.clip(r, 0, 1)
        mr[y0:y0 + half, x0:x0 + half, 2] = 0.0

    region(0, 0, CREAM, fabric=True)
    region(half, 0, SAGE, fabric=True)
    region(0, half, WOOD, fabric=False, rough=0.55)
    region(half, half, CREAM_SHADE, fabric=True)  # spare (unused by UVs)

    base_img = Image.fromarray(np.uint8(np.clip(base * 255.0, 0, 255)))
    nrm_img = Image.fromarray(np.uint8(np.clip(nrm * 255.0, 0, 255)))
    mr_img = Image.fromarray(np.uint8(np.clip(mr * 255.0, 0, 255)))

    def enc_jpeg(img, q=90):
        buf = io.BytesIO(); img.save(buf, format='JPEG', quality=q, subsampling=0, optimize=True); return buf.getvalue()
    def enc_png(img):
        buf = io.BytesIO(); img.save(buf, format='PNG', optimize=True); return buf.getvalue()
    return enc_jpeg(base_img, 92), enc_png(nrm_img), enc_jpeg(mr_img, 88)

# ------------------------------------------------------------------ glb writer
def write_glb(path, V, N, UV, T, base, norm, mr):
    buf = bytearray()
    views, accs = [], []
    def view(data, target=None):
        while len(buf) % 4: buf.append(0)
        off = len(buf); buf.extend(data)
        v = {'buffer': 0, 'byteOffset': off, 'byteLength': len(data)}
        if target: v['target'] = target
        views.append(v); return len(views) - 1
    def accessor(arr, ctype, typ, count, target):
        a = {'bufferView': view(arr, target), 'componentType': ctype, 'count': count, 'type': typ}
        accs.append(a); return len(accs) - 1
    pos = V.astype('<f4'); pos_i = accessor(pos.tobytes(), 5126, 'VEC3', len(V), 34962)
    accs[pos_i].update(min=[float(x) for x in pos.min(0)], max=[float(x) for x in pos.max(0)])
    nrm_i = accessor(N.astype('<f4').tobytes(), 5126, 'VEC3', len(N), 34962)
    uv_i = accessor(UV.astype('<f4').tobytes(), 5126, 'VEC2', len(UV), 34962)
    if len(V) <= 65535:
        idx = T.astype('<u2').ravel(); ct = 5123
    else:
        idx = T.astype('<u4').ravel(); ct = 5125
    idx_i = accessor(idx.tobytes(), ct, 'SCALAR', len(idx), 34963)
    img_n = view(norm); img_b = view(base); img_m = view(mr)
    doc = {
        'asset': {'version': '2.0', 'generator': 'Office sofa quality builder',
                  'extras': {'lod': 'lite' if 'lite' in path.name else 'standard'}},
        'scene': 0, 'scenes': [{'nodes': [0]}],
        'nodes': [{'mesh': 0, 'name': 'SofaNewMesh'}],
        'meshes': [{'primitives': [{'attributes': {'POSITION': pos_i, 'NORMAL': nrm_i, 'TEXCOORD_0': uv_i},
                                    'indices': idx_i, 'material': 0}]}],
        'materials': [{'name': 'Material_0', 'normalTexture': {'index': 0},
                       'pbrMetallicRoughness': {'baseColorTexture': {'index': 1},
                                                'metallicRoughnessTexture': {'index': 2}}}],
        'textures': [{'sampler': 0, 'source': 0}, {'sampler': 0, 'source': 1}, {'sampler': 0, 'source': 2}],
        'samplers': [{'magFilter': 9729, 'minFilter': 9987}],
        'images': [{'name': 'Image_2', 'mimeType': 'image/png', 'bufferView': img_n},
                   {'name': 'Image_0', 'mimeType': 'image/jpeg', 'bufferView': img_b},
                   {'name': 'Image_1', 'mimeType': 'image/jpeg', 'bufferView': img_m}],
        'accessors': accs, 'bufferViews': views,
        'buffers': [{'byteLength': len(buf)}],
    }
    js = json.dumps(doc, separators=(',', ':')).encode()
    js += b' ' * (-len(js) % 4)
    binb = bytes(buf) + b'\0' * (-len(buf) % 4)
    doc['buffers'][0]['byteLength'] = len(binb)
    js = json.dumps(doc, separators=(',', ':')).encode(); js += b' ' * (-len(js) % 4)
    raw = struct.pack('<4sII', b'glTF', 2, 12 + 8 + len(js) + 8 + len(binb)) + \
          struct.pack('<I4s', len(js), b'JSON') + js + \
          struct.pack('<I4s', len(binb), b'BIN\0') + binb
    Path(path).write_bytes(raw)
    return raw

# ------------------------------------------------------------------ preview renderer
def render_view(V, N, UV, T, base_img, w=900, h=700, az=35, el=18, dist=5.6, fov=30, target=(0, 0.40, 0)):
    az, el = math.radians(az), math.radians(el)
    eye = np.array([dist * math.cos(el) * math.sin(az), target[1] + dist * math.sin(el), dist * math.cos(el) * math.cos(az)])
    fwd = np.array(target) - eye; fwd /= np.linalg.norm(fwd)
    right = np.cross(fwd, [0, 1, 0]); right /= np.linalg.norm(right)
    up = np.cross(right, fwd)
    f = (h / 2) / math.tan(math.radians(fov) / 2)
    tv = V - eye
    xc = tv @ right; yc = tv @ up; zc = tv @ fwd
    sx = w / 2 + f * xc / zc; sy = h / 2 - f * yc / zc
    img = Image.new('RGB', (w, h), (238, 236, 230))
    dr = ImageDraw.Draw(img)
    # per-face shading and colour
    v0, v1, v2 = V[T[:, 0]], V[T[:, 1]], V[T[:, 2]]
    fn = np.cross(v1 - v0, v2 - v0)
    fn /= (np.linalg.norm(fn, axis=1, keepdims=True) + 1e-12)
    C = np.array([0.30, 0.72, 0.62]); C /= np.linalg.norm(C)
    L2 = np.array([-0.6, 0.45, 0.5]); L2 /= np.linalg.norm(L2)
    lam = np.clip(fn @ C, 0, 1) * 0.55 + np.clip(fn @ L2, 0, 1) * 0.15 + 0.36
    ctr_uv = UV[T].mean(1)
    th, tw = base_img.size[1], base_img.size[0]
    px = (ctr_uv[:, 0] * (tw - 1)).astype(int).clip(0, tw - 1)
    py = (ctr_uv[:, 1] * (th - 1)).astype(int).clip(0, th - 1)
    ta = np.asarray(base_img)
    col = ta[py, px].astype(np.float32) * lam[:, None]
    zmean = zc[T].mean(1)
    order = np.argsort(-zmean)
    for t in order:
        if zmean[t] <= 0.1: continue
        i0, i1, i2 = T[t]
        if min(zc[i0], zc[i1], zc[i2]) <= 0.05: continue
        c = np.clip(col[t], 0, 255).astype(int)
        dr.polygon([(sx[i0], sy[i0]), (sx[i1], sy[i1]), (sx[i2], sy[i2])], fill=tuple(c))
    return img

def main():
    for lite in (False, True):
        P = build_parts(lite=lite)
        V, N, UV, T = merge(P)
        ts = 512 if lite else 1024
        rng = np.random.default_rng(7)
        base, norm, mr = make_textures(ts, rng)
        name = 'sofa-lite.glb' if lite else 'sofa-standard.glb'
        raw = write_glb(OUT / name, V, N, UV, T, base, norm, mr)
        print(name, len(raw), 'bytes', len(T), 'tris', len(V), 'verts',
              'base', len(base), 'normal', len(norm), 'mr', len(mr), 'sha', hashlib.sha256(raw).hexdigest()[:16])
        if not lite:
            # preview
            from PIL import Image as I
            base_img = I.open(io.BytesIO(base)).convert('RGB')
            for (nm, az, el) in [('34', 32, 16), ('front', 0, 8), ('side', 90, 8), ('back', 180, 12)]:
                im = render_view(V, N, UV, T, base_img, az=az, el=el)
                im.save(OUT / f'_preview_{nm}.png')
                print('preview', nm)
    print('done')

if __name__ == '__main__':
    main()
