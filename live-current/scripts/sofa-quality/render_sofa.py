"""Software z-buffer preview renderer for the new sofa GLB (no dependencies beyond numpy/PIL)."""
import io, math, sys
import numpy as np
from PIL import Image

def load_glb(path):
    import json, struct
    b = open(path, 'rb').read()
    n = struct.unpack_from('<I', b, 12)[0]
    g = json.loads(b[20:20+n]); bin_ = b[28+n:]
    prim = g['meshes'][0]['primitives'][0]
    def acc(i, dt, ncomp):
        a = g['accessors'][i]; v = g['bufferViews'][a['bufferView']]
        return np.frombuffer(bin_, dtype=dt, count=a['count']*ncomp, offset=v['byteOffset']).reshape(-1, ncomp).astype(np.float64)
    V = acc(prim['attributes']['POSITION'], '<f4', 3)
    N = acc(prim['attributes']['NORMAL'], '<f4', 3)
    UV = acc(prim['attributes']['TEXCOORD_0'], '<f4', 2)
    ia = g['accessors'][prim['indices']]
    it = '<u2' if ia['componentType'] == 5123 else '<u4'
    T = np.frombuffer(bin_, dtype=it, count=ia['count'], offset=g['bufferViews'][ia['bufferView']]['byteOffset']).reshape(-1, 3).astype(np.int64)
    def img(i):
        a = g['images'][i]['bufferView']; v = g['bufferViews'][a]
        return Image.open(io.BytesIO(bin_[v['byteOffset']:v['byteOffset']+v['byteLength']])).convert('RGB')
    base = img(1)
    return V, N, UV, T, base

def render(V, N, UV, T, base_img, w=1000, h=760, az=32, el=16, dist=5.8, fov=30, target=(0, 0.42, 0)):
    azr, elr = math.radians(az), math.radians(el)
    tg = np.array(target, dtype=np.float64)
    eye = np.array([tg[0] + dist*math.cos(elr)*math.sin(azr), tg[1] + dist*math.sin(elr), tg[2] + dist*math.cos(elr)*math.cos(azr)])
    fwd = tg - eye; fwd /= np.linalg.norm(fwd)
    right = np.cross(fwd, [0, 1, 0]); right /= np.linalg.norm(right)
    up = np.cross(right, fwd)
    f = (h/2)/math.tan(math.radians(fov)/2)
    tv = V - eye
    xc = tv @ right; yc = tv @ up; zc = tv @ fwd
    sx = w/2 + f*xc/zc; sy = h/2 - f*yc/zc
    tex = np.asarray(base_img).astype(np.float32)
    th, tw = tex.shape[:2]
    bg = np.array([236, 233, 226], dtype=np.float32)
    colbuf = np.empty((h, w, 3), dtype=np.float32); colbuf[:] = bg
    zbuf = np.zeros((h, w), dtype=np.float64)   # stores 1/z, larger = closer
    # per-face geometric normals for face normal sign check are not needed: use vertex normals
    # turntable lighting: key light rides with the camera so every view reads
    key = (right * 0.45 + up * 0.70 - fwd * 0.65); key /= np.linalg.norm(key)
    fill = (right * -0.60 - up * 0.15 - fwd * 0.40); fill /= np.linalg.norm(fill)
    for a, b, c in T:
        z0, z1, z2 = zc[a], zc[b], zc[c]
        if min(z0, z1, z2) <= 0.15: continue
        x0, y0, x1, y1, x2, y2 = sx[a], sy[a], sx[b], sy[b], sx[c], sy[c]
        minx = max(int(math.floor(min(x0, x1, x2))), 0); maxx = min(int(math.ceil(max(x0, x1, x2))), w-1)
        miny = max(int(math.floor(min(y0, y1, y2))), 0); maxy = min(int(math.ceil(max(y0, y1, y2))), h-1)
        if minx > maxx or miny > maxy: continue
        den = (y1 - y2)*(x0 - x2) + (x2 - x1)*(y0 - y2)
        if abs(den) < 1e-12: continue
        xs = np.arange(minx, maxx+1) + 0.5
        ys = np.arange(miny, maxy+1) + 0.5
        PX, PY = np.meshgrid(xs, ys)
        l0 = ((y1 - y2)*(PX - x2) + (x2 - x1)*(PY - y2)) / den
        l1 = ((y2 - y0)*(PX - x2) + (x0 - x2)*(PY - y2)) / den
        l2 = 1.0 - l0 - l1
        inside = (l0 >= -1e-6) & (l1 >= -1e-6) & (l2 >= -1e-6)
        if not inside.any(): continue
        iz = l0/z0 + l1/z1 + l2/z2   # 1/z at pixel
        sub = zbuf[miny:maxy+1, minx:maxx+1]
        m = inside & (iz > sub)
        if not m.any(): continue
        sub[m] = iz[m]
        # perspective-correct attributes
        wz = 1.0/iz[m]
        la = l0[m]*wz/z0; lb = l1[m]*wz/z1; lc = l2[m]*wz/z2
        u = la*UV[a][0] + lb*UV[b][0] + lc*UV[c][0]
        v = la*UV[a][1] + lb*UV[b][1] + lc*UV[c][1]
        tx = np.clip((u*(tw-1)).astype(np.int32), 0, tw-1)
        ty = np.clip((v*(th-1)).astype(np.int32), 0, th-1)
        base = tex[ty, tx]/255.0
        nx = la*N[a][0] + lb*N[b][0] + lc*N[c][0]
        ny = la*N[a][1] + lb*N[b][1] + lc*N[c][1]
        nz = la*N[a][2] + lb*N[b][2] + lc*N[c][2]
        ln = np.sqrt(nx*nx + ny*ny + nz*nz) + 1e-9
        nx /= ln; ny /= ln; nz /= ln
        lam = np.clip(nx*key[0] + ny*key[1] + nz*key[2], 0, 1)
        fil = np.clip(nx*fill[0] + ny*fill[1] + nz*fill[2], 0, 1)
        # view direction for a mild rim (returns better read of rounded shapes)
        shade = 0.46 + 0.46*lam + 0.14*fil
        out = base * shade[:, None] * 255.0
        col = colbuf[miny:maxy+1, minx:maxx+1]
        col[m] = out
    img = Image.fromarray(np.uint8(np.clip(colbuf, 0, 255)))
    return img

def main():
    glb = sys.argv[1] if len(sys.argv) > 1 else 'assets/stage5g/sofa-standard.glb'
    outprefix = sys.argv[2] if len(sys.argv) > 2 else 'assets/stage5g/_sofa'
    V, N, UV, T, base = load_glb(glb)
    print('loaded', len(V), 'verts', len(T), 'tris', base.size)
    views = [('34', 32, 16), ('front', 0, 6), ('side', -90, 6), ('back', 180, 12)]
    imgs = []
    for nm, az, el in views:
        im = render(V, N, UV, T, base, az=az, el=el)
        im.save(f'{outprefix}_{nm}.png')
        imgs.append(im)
        print('rendered', nm)
    # contact sheet 2x2
    w, h = imgs[0].size
    sheet = Image.new('RGB', (w*2, h*2), (236, 233, 226))
    for i, im in enumerate(imgs):
        sheet.paste(im, ((i % 2)*w, (i//2)*h))
    sheet.save(f'{outprefix}_sheet.png')
    print('sheet saved')

if __name__ == '__main__':
    main()
