"""Floor bonsai GLB (kind=plant, replaces the old potted plant look).

Leo approved the 2D design sheet 2026-12-31: wide terracotta bowl pot,
twisted brown trunk with root flare, layered flat green foliage pads,
moss + grey rocks on dark soil. Procedural vertex-colour model per the
glb_furniture_vertex_color skill: one mesh, one PBR material,
POSITION/NORMAL/COLOR_0 only, pivot at bottom centre, metres.
Footprint stays the locked plant 1x1; authored bounds ~0.96x1.55x0.82.
Exports standard + lite, Actions payloads, catalogue entries, preview.
Run: python3 scripts/make-floor-bonsai.py
"""
import json, struct, pathlib, gzip, base64, math, hashlib

root = pathlib.Path(__file__).resolve().parents[1]
out = root / 'client/src/assets/furniture'
server = root / 'server/src/assets/furniture'

def srgb(hexstr):
    def lin(x):
        x /= 255
        return x / 12.92 if x <= .04045 else ((x + .055) / 1.055) ** 2.4
    return tuple(lin(int(hexstr[i:i+2], 16)) for i in (0, 2, 4))

class Mesh:
    def __init__(self):
        self.pos, self.norm, self.col, self.tris = [], [], [], []
        self.seed = 0
    def tri(self, a, b, c, color, jitter=0.05):
        ux, uy, uz = (b[i]-a[i] for i in range(3))
        vx, vy, vz = (c[i]-a[i] for i in range(3))
        nx, ny, nz = uy*vz-uz*vy, uz*vx-ux*vz, ux*vy-uy*vx
        ln = math.sqrt(nx*nx+ny*ny+nz*nz)
        if ln < 1e-9: return
        n = (nx/ln, ny/ln, nz/ln)
        self.seed += 1
        h = math.sin(self.seed * 127.1) * 43758.5453
        f = 1 + ((h - math.floor(h)) - .5) * 2 * jitter
        if n[1] > .35: f *= 1.07          # sunlit tops read lighter
        elif n[1] < -.35: f *= .82        # shaded undersides
        col = tuple(min(1, v * f) for v in color)
        base = len(self.pos)
        for p in (a, b, c):
            self.pos.append(p); self.norm.append(n); self.col.append(col)
        self.tris.append((a, b, c, col, n))
    def quad(self, a, b, c, d, color, jitter=0.05):
        self.tri(a, b, c, color, jitter); self.tri(a, c, d, color, jitter)

def lathe(m, profile, color, seg, jitter=0.03):
    # profile: [(r, y), ...] bottom->top, revolved around Y
    for i in range(len(profile)-1):
        r0, y0 = profile[i]; r1, y1 = profile[i+1]
        for s in range(seg):
            a0, a1 = s/seg*2*math.pi, (s+1)/seg*2*math.pi
            p = lambda r, y, a: (r*math.sin(a), y, r*math.cos(a))
            m.quad(p(r0,y0,a0), p(r0,y0,a1), p(r1,y1,a1), p(r1,y1,a0), color, jitter)

def tube(m, pts, radii, color, seg, twist=0.0, jitter=0.06):
    # rings perpendicular-ish to path (path mostly vertical / gentle)
    rings = []
    for i, (p, r) in enumerate(zip(pts, radii)):
        q = pts[min(i+1, len(pts)-1)]; o = pts[max(i-1, 0)]
        t = [q[k]-o[k] for k in range(3)]
        tl = math.sqrt(sum(v*v for v in t)) or 1
        t = [v/tl for v in t]
        ref = (0, 0, 1) if abs(t[2]) < .8 else (1, 0, 0)
        u = [t[1]*ref[2]-t[2]*ref[1], t[2]*ref[0]-t[0]*ref[2], t[0]*ref[1]-t[1]*ref[0]]
        ul = math.sqrt(sum(v*v for v in u)) or 1
        u = [v/ul for v in u]
        v = [t[1]*u[2]-t[2]*u[1], t[2]*u[0]-t[0]*u[2], t[0]*u[1]-t[1]*u[0]]
        ring = []
        for s in range(seg):
            a = s/seg*2*math.pi + twist * i
            # slight lobing so the trunk reads gnarled, not a pipe
            rr = r * (1 + .10*math.sin(a*3 + i*1.7))
            ring.append(tuple(p[k] + rr*(math.cos(a)*u[k] + math.sin(a)*v[k])
                              for k in range(3)))
        rings.append(ring)
    for i in range(len(rings)-1):
        for s in range(seg):
            s1 = (s+1) % seg
            m.quad(rings[i][s], rings[i][s1], rings[i+1][s1], rings[i+1][s],
                   color, jitter)
    # end cap fan
    c = pts[-1]
    for s in range(seg):
        m.tri(rings[-1][s], rings[-1][(s+1) % seg], c, color, jitter)

def icosphere(subdiv):
    t = (1 + math.sqrt(5)) / 2
    verts = [(-1,t,0),(1,t,0),(-1,-t,0),(1,-t,0),(0,-1,t),(0,1,t),
             (0,-1,-t),(0,1,-t),(t,0,-1),(t,0,1),(-t,0,-1),(-t,0,1)]
    faces = [(0,11,5),(0,5,1),(0,1,7),(0,7,10),(0,10,11),(1,5,9),(5,11,4),
             (11,10,2),(10,7,6),(7,1,8),(3,9,4),(3,4,2),(3,2,6),(3,6,8),
             (3,8,9),(4,9,5),(2,4,11),(6,2,10),(8,6,7),(9,8,1)]
    verts = [tuple(c/math.sqrt(sum(x*x for x in v)) for c in v) for v in verts]
    for _ in range(subdiv):
        cache, new = {}, []
        def mid(a, b):
            k = tuple(sorted((a, b)))
            if k not in cache:
                m = tuple((verts[a][i]+verts[b][i])/2 for i in range(3))
                ln = math.sqrt(sum(x*x for x in m))
                verts.append(tuple(x/ln for x in m)); cache[k] = len(verts)-1
            return cache[k]
        for a, b, c in faces:
            ab, bc, ca = mid(a,b), mid(b,c), mid(c,a)
            new += [(a,ab,ca),(b,bc,ab),(c,ca,bc),(ab,bc,ca)]
        faces = new
    return verts, faces

def ellipsoid(m, centre, radii, color, subdiv, jitter=0.09, squash_bottom=0.0):
    verts, faces = icosphere(subdiv)
    def xf(v):
        y = v[1]
        if squash_bottom and y < 0: y *= (1 - squash_bottom)
        return (centre[0]+v[0]*radii[0], centre[1]+y*radii[1],
                centre[2]+v[2]*radii[2])
    for a, b, c in faces:
        m.tri(xf(verts[a]), xf(verts[b]), xf(verts[c]), color, jitter)

TERRA, TERRA_D = srgb('c96f4a'), srgb('b25a38')
SOIL, MOSS, MOSS_L = srgb('4a3421'), srgb('5da244'), srgb('86c256')
ROCK, ROCK_D = srgb('9aa0a4'), srgb('767c82')
BARK, BARK_D = srgb('8a5636'), srgb('6e4226')
LEAF = [srgb('4e9e38'), srgb('5cae3e'), srgb('6fbc46'), srgb('86c94f')]

# foliage pads: (centre, radii, shade) — layered tiers like the sheet
PADS = [
    ((-0.17, 1.40, -0.02), (0.30, 0.115, 0.24), 2),   # crown left
    (( 0.16, 1.34,  0.04), (0.27, 0.105, 0.22), 3),   # crown right
    ((-0.30, 1.16,  0.06), (0.23, 0.095, 0.19), 1),   # upper left
    (( 0.27, 1.10, -0.04), (0.25, 0.10,  0.20), 2),   # upper right
    ((-0.33, 0.92, -0.05), (0.18, 0.08,  0.15), 0),   # mid left
    (( 0.30, 0.86,  0.08), (0.20, 0.085, 0.16), 1),   # mid right
    ((-0.27, 0.72,  0.10), (0.14, 0.065, 0.12), 1),   # low left
    (( 0.05, 1.22, -0.20), (0.22, 0.09,  0.16), 0),   # back pad (depth)
]
TRUNK = [(0.0,0.30,0.0),(-0.05,0.44,0.02),(0.07,0.60,-0.02),
         (-0.03,0.78,0.01),(0.09,0.96,0.0),(0.01,1.12,-0.02),
         (-0.07,1.26,0.0),(-0.02,1.36,0.0)]
TRUNK_R = [0.115,0.10,0.082,0.068,0.055,0.044,0.034,0.024]

def build(seg, subdiv):
    m = Mesh()
    # terracotta bowl: foot, belly, rim lip, inner wall down to soil
    lathe(m, [(0.001,0.0),(0.24,0.0),(0.255,0.035),(0.30,0.07),
              (0.365,0.20),(0.385,0.29),(0.40,0.315),(0.40,0.345),
              (0.365,0.35),(0.345,0.325)], TERRA, seg)
    lathe(m, [(0.345,0.325),(0.001,0.318)], SOIL, seg, jitter=0.08)
    # trunk + roots + branches
    tube(m, TRUNK, TRUNK_R, BARK, seg, twist=0.35)
    for i in range(5):
        a = i/5*2*math.pi + 0.5
        dx, dz = math.sin(a), math.cos(a)
        tube(m, [(dx*0.03,0.36,dz*0.03),(dx*0.13,0.325,dz*0.13),
                 (dx*0.22,0.315,dz*0.22)], [0.045,0.032,0.014],
             BARK_D, max(5, seg//2), twist=0.3)
    branch_from = [6,5,5,4,3,3,2,5]
    for (centre, radii, _), fi in zip(PADS, branch_from):
        src = TRUNK[fi]
        dst = (centre[0]*0.85, centre[1]-radii[1]*0.75, centre[2]*0.92)
        mid = ((src[0]+dst[0])/2, (src[1]+dst[1])/2 - 0.015,
               (src[2]+dst[2])/2)
        tube(m, [src, mid, dst], [0.030,0.020,0.010], BARK_D,
             max(5, seg//2), twist=0.4)
    # foliage pads, moss, rocks
    for centre, radii, shade in PADS:
        centre=(centre[0]*0.92,centre[1],centre[2]); radii=(radii[0]*0.92,radii[1],radii[2])
        ellipsoid(m, centre, radii, LEAF[shade], subdiv,
                  jitter=0.10, squash_bottom=0.35)
    moss = [(-0.24,0.10),(0.20,-0.16),(0.26,0.12),(-0.12,-0.24),
            (0.05,0.26),(-0.28,-0.08),(0.14,0.20),(-0.05,-0.14)]
    for i, (x, z) in enumerate(moss):
        ellipsoid(m, (x, 0.322, z), (0.075,0.028,0.06),
                  MOSS_L if i % 2 else MOSS, max(0, subdiv-1), jitter=0.12)
    rocks = [(0.24,0.02,0.075),(-0.20,0.18,0.06),(0.10,-0.24,0.055),
             (-0.27,-0.16,0.05),(0.28,-0.10,0.045)]
    for i, (x, z, r) in enumerate(rocks):
        ellipsoid(m, (x, 0.32+r*0.45, z), (r, r*0.72, r*0.85),
                  ROCK if i % 2 else ROCK_D, max(0, subdiv-1), jitter=0.07)
    return m

def write_glb(m, path):
    data = bytearray(); views = []; access = []
    def accessor(values, typ):
        while len(data) % 4: data.append(0)
        start = len(data)
        flat = [x for v in values for x in v]
        data.extend(struct.pack('<'+'f'*len(flat), *flat))
        views.append(dict(buffer=0, byteOffset=start,
                          byteLength=len(data)-start, target=34962))
        a = dict(bufferView=len(views)-1, componentType=5126,
                 count=len(values), type=typ)
        if typ == 'VEC3':
            a.update(min=[min(v[i] for v in values) for i in range(3)],
                     max=[max(v[i] for v in values) for i in range(3)])
        access.append(a); return len(access)-1
    idx = list(range(len(m.pos)))
    while len(data) % 4: data.append(0)
    start = len(data)
    data.extend(struct.pack('<'+'I'*len(idx), *idx))
    views.append(dict(buffer=0, byteOffset=start,
                      byteLength=len(data)-start, target=34963))
    access.append(dict(bufferView=len(views)-1, componentType=5125,
                       count=len(idx), type='SCALAR'))
    def accessor_bytes(values, component, conv):
        while len(data) % 4: data.append(0)
        start = len(data)
        data.extend(bytes(conv(v) for vec in values for v in vec))
        views.append(dict(buffer=0, byteOffset=start,
                          byteLength=len(data)-start, target=34962))
        access.append(dict(bufferView=len(views)-1, componentType=component,
                           count=len(values), type='VEC3', normalized=True))
        return len(access)-1
    prim = dict(attributes=dict(
                    POSITION=accessor(m.pos,'VEC3'),
                    NORMAL=accessor_bytes(m.norm, 5120,
                        lambda v: max(-127, min(127, round(v*127))) & 0xff),
                    COLOR_0=accessor_bytes(m.col, 5121,
                        lambda v: max(0, min(255, round(v*255))))),
                indices=0, material=0)
    g = dict(asset=dict(version='2.0', generator='3D Office floor bonsai'),
             scene=0, scenes=[dict(nodes=[0])], nodes=[dict(mesh=0)],
             meshes=[dict(primitives=[prim])],
             materials=[dict(name='bonsai', pbrMetallicRoughness=dict(
                 roughnessFactor=0.85, metallicFactor=0))],
             buffers=[dict(byteLength=len(data))],
             bufferViews=views, accessors=access)
    j = json.dumps(g, separators=(',',':')).encode(); j += b' '*(-len(j)%4)
    blob = (struct.pack('<4sII', b'glTF', 2, 12+8+len(j)+8+len(data))
            + struct.pack('<I4s', len(j), b'JSON') + j
            + struct.pack('<I4s', len(data), b'BIN\x00') + data)
    path.write_bytes(blob)
    return blob

def preview(m, path):
    from PIL import Image, ImageDraw
    W, H = 720, 720
    img = Image.new('RGB', (W, H), (247, 244, 238))
    dr = ImageDraw.Draw(img)
    # soft ground ellipse
    dr.ellipse([W*0.18, H*0.86, W*0.82, H*0.95], fill=(226, 220, 208))
    az, el = math.radians(32), math.radians(24)
    def proj(p):
        x, y, z = p
        xr = x*math.cos(az) - z*math.sin(az)
        zr = x*math.sin(az) + z*math.cos(az)
        yr = y*math.cos(el) - zr*math.sin(el)
        depth = y*math.sin(el) + zr*math.cos(el)
        s = H*0.52
        return (W/2 + xr*s, H*0.90 - yr*s), depth
    def to_srgb(c):
        return tuple(int(255*(12.92*v if v <= .0031308
                              else 1.055*v**(1/2.4)-.055)) for v in c)
    light = (-0.45, 0.8, 0.55)
    ll = math.sqrt(sum(v*v for v in light)); light = tuple(v/ll for v in light)
    drawn = []
    for a, b, c, col, n in m.tris:
        pa, da = proj(a); pb, db = proj(b); pc, dc = proj(c)
        diff = .55 + .55*max(0, sum(n[i]*light[i] for i in range(3)))
        rgb = tuple(min(255, int(v*diff)) for v in to_srgb(col))
        drawn.append(((da+db+dc)/3, [pa, pb, pc], rgb))
    for _, pts, rgb in sorted(drawn, key=lambda t: t[0]):
        dr.polygon(pts, fill=rgb)
    img.save(path)

entries = []
for id_, variant, seg, subdiv in [('floor-bonsai','standard',28,2),
                                  ('floor-bonsai-lite','lite',14,1)]:
    m = build(seg, subdiv)
    blob = write_glb(m, out/(id_+'.glb'))
    payload = dict(bytes=len(blob),
                   chunk=base64.b64encode(gzip.compress(blob, mtime=0)).decode())
    (server/(id_+'.ts')).write_text(
        'export const payload = ' + json.dumps(payload, separators=(',',':')) + ';\n')
    xs = [p[0] for p in m.pos]; ys = [p[1] for p in m.pos]; zs = [p[2] for p in m.pos]
    print(id_, len(blob), 'bytes', len(m.tris), 'tris bounds',
          [round(max(v)-min(v),3) for v in (xs,ys,zs)],
          'minY', round(min(ys),4))
    entries.append(dict(id=id_, kind='plant', label='落地盆景'
                        + ('（輕量）' if variant=='lite' else ''),
                        w=1, d=1, seatTop=None,
                        sha256=hashlib.sha256(blob).hexdigest(),
                        bytes=len(blob), variant=variant, instanced=True))
    if variant == 'standard':
        preview(m, root/'bonsai-preview.png')

# register in the server catalogue (append; existing entries untouched)
fpath = server.parent/'furniture.ts'
text = fpath.read_text()
catalog = json.loads(text.split('furnitureCatalog = ')[1].split(' as const;')[0])
catalog = [e for e in catalog if e['id'] not in ('floor-bonsai','floor-bonsai-lite')]
catalog += entries
imports = ''.join(f"import {{payload as p{i}}} from './furniture/{e['id']}';\n"
                  for i, e in enumerate(catalog))
fpath.write_text(imports + 'export const furnitureCatalog = '
                 + json.dumps(catalog, ensure_ascii=False, separators=(',',':'))
                 + ' as const;\nexport const furniturePayloads = {'
                 + ','.join(f"'{e['id']}':p{i}" for i, e in enumerate(catalog))
                 + '};\n')
print('catalogue now', len(catalog), 'assets')
