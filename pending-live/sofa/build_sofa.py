#!/usr/bin/env python3
"""Cute office sofa, mushroom-lamp method, REDO for puffiness (2026-12-31).

Why v1 read as stacked slabs ("疊件"): every part was the desk-5
superellipsoid boxy(e~0.5) = flat plateau faces + near-vertical walls,
parts merely touching (seat slab on base slab, throw = 3 flat boards,
pillows = flat slabs, piping tubes floating, dark seam boxes protruding,
wood cap = thin plank overhanging). Skill says cushions must be
continuous-profile lofts, plateau profile, not a 4-layer extrusion.

v2 geometry: a real cushion loft. Superellipse rings run centre->edge
(12+ profile layers, concentrated in the roll zone); thickness profile
is crowned at centre, rolls down at the edge (waterfall), pinches at a
seam ring, then a belly rim band, then a flatter underside - all welded,
smooth normals, so the surface bulges continuously instead of slabbing.
Parts overlap/tuck into each other (seat sunk into base and under arms,
back cushions over seat rear, pillows nestled) so no stacked notches.
Pillows get pinched pointy corner ears. Throw is one continuous draped
cloth loft over the arm (fold waves, wavy hems, cream border painted
per-vertex, solid thickness), not boards. Seam/AO/fabric weave/wood
grain/mushroom art all baked per-vertex; COLOR_0 uint8 VEC4; single
mesh/material; POSITION/NORMAL/COLOR_0 only; bottom pivot, metres,
x/z footprint centred. Design 1.60 x 0.82 x 0.72 m. Preview only."""
import json, math, os, sys, hashlib, struct
import numpy as np
from PIL import Image, ImageDraw
sys.path.insert(0, os.path.expanduser('~/workspace/3d-office/workstation-desk-5'))
sys.path.insert(0, os.path.expanduser('~/workspace/3d-office/office-chair'))
from build_workstation_desk_5 import Mesh, lathe, mix, sstep, hexc, spow, _catmull
from build_office_chair import write_glb, validate, _panel, rot

CREAM = hexc('#EFD9AE'); CREAM_D = hexc('#DEC79E'); CREAM_L = hexc('#F9EDD2')
TEAL = hexc('#6AAB9C'); TEAL_D = hexc('#4E8A7D'); MINT = hexc('#93C6AF'); MINT_L = hexc('#B5DCC6')
WOOD = hexc('#F2D3A4'); WOOD_L = hexc('#F9E3BE'); WOOD_D = hexc('#E4BE87')

def fabric(base, dark, light, a=1.0, b=1.0, seam=0.17, weave=0.05):
    """Per-vertex fabric: weave, crown lightening, seam-ring AO.
    s = superellipse radial coord recovered from local xy."""
    def fn(p):
        x, y, z = p
        s = min(1.15, (abs(x / a) ** 3.4 + abs(y / b) ** 3.4) ** (1 / 3.4))
        w = 0.5 + 0.5 * math.sin(x * 260) * math.sin(y * 240 + z * 200)
        c = mix(base, light, weave * w + 0.05 * max(0.0, 1 - s * s))
        c = mix(c, dark, weave * (1 - w))
        c = mix(c, dark, seam * math.exp(-((s - 0.965) / 0.030) ** 2))   # seam groove AO
        c = mix(c, dark, 0.16 * sstep(0.90, 1.05, s))                    # edge roll AO
        return c
    return fn

def wood_col(a, b):
    """Pale wood, grain painted per vertex (v1 wood was too dark/orange)."""
    def fn(p):
        x, y, z = p   # local: x across cap, y along cap (depth), z up
        warp = 0.6 * math.sin(y * 3.0 + x * 6.0)
        band = 0.5 + 0.5 * math.sin(x * 46.0 + warp * 2.0)
        line = sstep(0.86, 1.0, 0.5 + 0.5 * math.sin(x * 130.0 + warp * 4.0))
        c = mix(WOOD, WOOD_L, 0.55 * band)
        c = mix(c, WOOD_D, 0.28 * (1 - band) + 0.16 * line)
        s = min(1.15, (abs(x / a) ** 3.4 + abs(y / b) ** 3.4) ** (1 / 3.4))
        return mix(c, WOOD_D, 0.22 * sstep(0.88, 1.02, s))
    return fn

def mushroom_pillow(a, b):
    base = fabric(CREAM, CREAM_D, CREAM_L, a, b, seam=0.14)
    def fn(p):
        x, y, z = p; c = base(p)
        if z <= 0: return c
        X, Y = x / a, y / b
        stem = (abs(X) < 0.16 + 0.07 * sstep(0.0, -0.55, Y)) and (-0.55 < Y < 0.05)
        if stem: c = mix(c, hexc('#FFFDF4'), 0.95)
        cap = math.hypot(X / 0.52, (Y - 0.14) / 0.36)
        if Y > -0.02: c = mix(c, TEAL, sstep(1.0, 0.86, cap))
        if math.hypot(X - 0.14, Y - 0.20) < 0.070: c = hexc('#EFF7EE')
        if math.hypot(X + 0.18, Y - 0.16) < 0.052: c = hexc('#EFF7EE')
        return c
    return fn

TOP_S = [0.13, 0.26, 0.38, 0.50, 0.60, 0.69, 0.77, 0.84, 0.895, 0.935, 0.965, 0.988, 1.0]

def cushion(a, b, c, e=0.58, seg=56, lite=False, crown=0.16, edge=0.36,
            back_full=0.85, back_edge=None, belly=1.028, ear=0.0, asym=0.0,
            roll=0.66, pinch=0.055):
    """Continuous-profile cushion loft, local x/y = face plane (half a/b),
    z = thickness (half c), +z face crowned. Welded rings centre->edge,
    seam pinch, belly rim, flatter back. Returns verts, faces."""
    if back_edge is None: back_edge = edge
    top_s = TOP_S[::2] + [1.0] if lite else TOP_S
    if lite: seg = max(18, round(seg * 0.42))
    def ring(s, wfrac):
        pts = []
        for j in range(seg):
            th = 2 * math.pi * j / seg
            co, si = math.cos(th), math.sin(th)
            k = (2 * abs(co * si)) ** 6                      # 1 at corners
            ps = s * (1 + ear * k * s ** 3)                  # pointy ears
            ps *= 1 - 0.014 * math.exp(-((s - 0.965) / 0.02) ** 2)  # seam pinch
            pts.append((a * ps * spow(co, e), b * ps * spow(si, e), c * wfrac))
        return pts
    def wtop(s, th):
        co, si = math.cos(th), math.sin(th)
        k = (2 * abs(co * si)) ** 6
        p = 1 - crown * s * s - (1 - edge - crown) * sstep(roll, 1.0, s) ** 1.25
        p -= pinch * math.exp(-((s - 0.965) / 0.018) ** 2)
        if ear: p *= 1 - 0.52 * k * sstep(0.45, 1.0, s)      # corners pinch thin
        if asym:
            vn = spow(si, e) * s * (1 if asym > 0 else -1)
            p *= 1 - abs(asym) * sstep(0.05, 1.0, vn) * sstep(0.45, 1.0, s)
        return p
    verts = [(0, 0, c)]; starts = []
    for s in top_s:
        starts.append(len(verts))
        for j in range(seg):
            th = 2 * math.pi * j / seg
            co, si = math.cos(th), math.sin(th)
            k = (2 * abs(co * si)) ** 6
            ps = s * (1 + ear * k * s ** 3)
            ps *= 1 - 0.014 * math.exp(-((s - 0.965) / 0.02) ** 2)
            verts.append((a * ps * spow(co, e), b * ps * spow(si, e), c * wtop(s, th)))
    rim_w = [0.66, 0.0, -0.66] if lite else [0.72, 0.36, 0.0, -0.36, -0.72]
    for wf in rim_w:
        w = wf * (edge if wf > 0 else back_edge)
        starts.append(len(verts))
        verts.extend(ring(belly - (belly - 1) * (abs(wf)) ** 2, w))
    bot_s = [0.94, 0.80, 0.58, 0.34] if lite else [0.96, 0.88, 0.74, 0.55, 0.32]
    for s in bot_s:
        w = -(back_edge + (back_full - back_edge) * (1 - sstep(0.45, 1.0, s)))
        if ear: w *= 0.92
        starts.append(len(verts)); verts.extend(ring(s, w))
    bot = len(verts); verts.append((0, 0, -c * back_full))
    faces = []
    r0 = starts[0]
    for j in range(seg): faces.append((0, r0 + (j + 1) % seg, r0 + j))
    for ra, rb in zip(starts, starts[1:]):
        for j in range(seg):
            j1 = (j + 1) % seg
            faces.append((ra + j, rb + j1, rb + j)); faces.append((ra + j, ra + j1, rb + j1))
    rl = starts[-1]
    for j in range(seg): faces.append((bot, rl + j, rl + (j + 1) % seg))
    # deterministic winding guard: signed volume must be positive
    V = np.array(verts); F = np.array(faces)
    vol = np.einsum('ij,ij->i', V[F[:, 0]], np.cross(V[F[:, 1]], V[F[:, 2]])).sum()
    if vol < 0: faces = [(f[0], f[2], f[1]) for f in faces]
    return verts, faces

def throw(lite=False):
    """One draped cloth loft over the right arm: profile path inner hem ->
    over wood cap -> outer hem, extruded along z with fold waves, wavy
    hems, solid thickness. Colour fn uses local (t along path, z, side)
    packed into xyz before placement: x=t, y=z_norm, z=side(+1 top)."""
    path = [(0.566, 0.425), (0.562, 0.50), (0.575, 0.565), (0.615, 0.615),
            (0.685, 0.636), (0.755, 0.615), (0.788, 0.555), (0.794, 0.45),
            (0.792, 0.345), (0.786, 0.268)]
    prof = _catmull(path, 3 if lite else 5)
    nz = 14 if lite else 30
    zc, zh = 0.055, 0.175
    verts, faces, meta = [], [], []
    grids = []
    for side in (1, -1):
        grid = []
        for i, (px, py) in enumerate(prof):
            t = i / (len(prof) - 1)
            q = prof[min(i + 1, len(prof) - 1)]; o = prof[max(i - 1, 0)]
            tx, ty = q[0] - o[0], q[1] - o[1]; ln = math.hypot(tx, ty) or 1
            tx, ty = tx / ln, ty / ln
            nx, ny = -ty, tx                      # outward normal of drape
            if nx * (px - 0.685) + ny * (py - 0.45) < 0: nx, ny = -nx, -ny
            hang = sstep(0.60, 0.42, py)          # folds grow on hanging parts
            endf = max(sstep(0.16, 0.0, t), sstep(0.84, 1.0, t))
            row = []
            for j in range(nz + 1):
                zn = -1 + 2 * j / nz; z = zc + zn * zh
                fold = math.sin(zn * math.pi * 3.0 + 0.6)
                off = 0.0105 * side + hang * 0.004 * fold
                hem = endf * 0.008 * math.sin(zn * math.pi * 2.5 + 1.2)
                x = px + nx * off + tx * hem
                y = py + ny * off + ty * hem + (1 - hang) * 0.004 * math.sin(zn * 9.0)
                row.append(len(verts)); verts.append((x, y, z)); meta.append((t, zn, side, fold))
            grid.append(row)
        grids.append(grid)
    for gi, grid in enumerate(grids):
        for i in range(len(prof) - 1):
            for j in range(nz):
                a, b2, c2, d = grid[i][j], grid[i][j + 1], grid[i + 1][j + 1], grid[i + 1][j]
                faces += [(a, b2, c2), (a, c2, d)] if gi == 0 else [(a, c2, b2), (a, d, c2)]
    top, botg = grids
    for j in range(nz):                            # hem rims
        for i in (0, len(prof) - 1):
            faces += [(top[i][j], botg[i][j], botg[i][j + 1]), (top[i][j], botg[i][j + 1], top[i][j + 1])]
    for i in range(len(prof) - 1):                 # side rims
        for j in (0, nz):
            faces += [(top[i][j], top[i + 1][j], botg[i + 1][j]), (top[i][j], botg[i + 1][j], botg[i][j])]
    V = np.array(verts); F = np.array(faces)
    vol = np.einsum('ij,ij->i', V[F[:, 0]], np.cross(V[F[:, 1]], V[F[:, 2]])).sum()
    if vol < 0: faces = [(f[0], f[2], f[1]) for f in faces]
    def col(p, meta=meta, verts=verts):
        return None
    cols = []
    for t, zn, side, fold in meta:
        c = mix(MINT, MINT_L, 0.35 + 0.30 * fold)
        c = mix(c, TEAL_D, 0.22 * max(0.0, -fold))            # fold trough shading
        border = max(sstep(0.135, 0.085, t), sstep(0.865, 0.915, t), sstep(0.84, 0.92, abs(zn)))
        c = mix(c, CREAM_L, 0.92 * border)                  # cream border, painted
        if side < 0: c = mix(c, CREAM_L, 0.55)              # pale underside
        cols.append(c)
    return verts, faces, cols

class SofaMesh(Mesh):
    def add_cols(self, verts, faces, cols, off=(0, 0, 0)):
        base = len(self.pos)
        self.pos.extend([(v[0] + off[0], v[1] + off[1], v[2] + off[2]) for v in verts])
        self.col.extend(cols)
        for f in faces: self.idx.append(tuple(base + i for i in f))

def build(lite=False):
    m = SofaMesh()
    FLAT = rot(-math.pi / 2, 0, 0)      # cushion +z face -> +y (seat/base/caps)
    SIDE = rot(0, math.pi / 2, 0)       # cushion face plane -> ZY (arms)
    def C(a, b, c, col, off, R=None, **kw):
        m.add(*cushion(a, b, c, lite=lite, **kw), col, R, off)
    cream = lambda a, b, seam=0.30: fabric(CREAM, CREAM_D, CREAM_L, a, b, seam)
    # base plinth (puffy, seat sunk into it) + thin teal shadow line
    C(0.730, 0.345, 0.082, cream(0.730, 0.345, 0.10), (0, 0.166, -0.008), FLAT,
      e=0.46, seg=42, crown=0.07, edge=0.52, back_full=0.8)
    C(0.692, 0.326, 0.009, fabric(TEAL_D, TEAL_D, TEAL, 0.692, 0.326, 0.0), (0, 0.094, -0.008), FLAT,
      e=0.46, seg=38, crown=0.04, edge=0.55, pinch=0.0)
    # back shell + two thick back cushions tucked over seat rear
    C(0.700, 0.242, 0.102, cream(0.700, 0.242, 0.08), (0, 0.452, -0.304), rot(-0.05, 0, 0),
      e=0.46, seg=42, crown=0.12, edge=0.50, roll=0.72)
    for sx in (-1, 1):
        C(0.306, 0.236, 0.132, cream(0.306, 0.236), (sx * 0.296, 0.484, -0.166),
          rot(-0.10, sx * 0.02, sx * -0.012), e=0.44, seg=42, crown=0.16, edge=0.52, roll=0.74)
    # seat cushions: crowned, front waterfall, sunk into base, under arms
    for sx in (-1, 1):
        C(0.304, 0.296, 0.132, cream(0.304, 0.296), (sx * 0.290, 0.316, 0.074), FLAT,
          e=0.48, seg=44, crown=0.09, edge=0.56, roll=0.76, back_full=0.9)
    # arms: puffy both faces, teal trim + pale wood cap sunk into top
    for sx in (-1, 1):
        C(0.394, 0.242, 0.104, cream(0.394, 0.242, 0.12), (sx * 0.686, 0.334, -0.004), SIDE,
          e=0.48, seg=44, crown=0.15, edge=0.58, roll=0.72, belly=1.018)
        C(0.088, 0.326, 0.009, fabric(TEAL, TEAL_D, MINT, 0.088, 0.326, 0.0),
          (sx * 0.686, 0.566, -0.018), FLAT, e=0.48, seg=34, crown=0.04, edge=0.58, pinch=0.0)
        C(0.082, 0.315, 0.024, wood_col(0.082, 0.315), (sx * 0.686, 0.586, -0.018), FLAT,
          e=0.48, seg=38, crown=0.10, edge=0.52, pinch=0.0)
    # bun feet, bigger and tucked under base
    foot = [(0.001, 0.0), (0.044, 0.004), (0.062, 0.026), (0.064, 0.056), (0.052, 0.092), (0.046, 0.132)]
    for sx in (-1, 1):
        for sz in (-1, 1):
            m.add(*lathe(foot, 16 if lite else 30, 1.0, 4),
                  fabric(CREAM, CREAM_D, CREAM_L, 0.08, 0.08, 0.0), None, (sx * 0.602, 0, sz * 0.238))
    # pillows with pinched ears, nestled into seat/back
    C(0.180, 0.180, 0.082, fabric(TEAL, TEAL_D, MINT_L, 0.180, 0.180, 0.16),
      (-0.398, 0.528, -0.020), rot(-0.14, 0.05, 0.06),
      e=0.72, seg=42, crown=0.24, edge=0.17, back_full=0.92, back_edge=0.17, ear=0.26, roll=0.58)
    C(0.160, 0.160, 0.076, mushroom_pillow(0.160, 0.160),
      (0.414, 0.522, 0.002), rot(-0.15, -0.05, -0.08),
      e=0.72, seg=64, crown=0.24, edge=0.17, back_full=0.92, back_edge=0.17, ear=0.26, roll=0.58)
    # draped throw over right arm
    m.add_cols(*throw(lite))
    P, N, Col, I = m.build()
    # centre footprint on x/z, bottom pivot y=0 (deterministic placement)
    P = P.copy()
    P[:, 0] -= (P[:, 0].min() + P[:, 0].max()) / 2
    P[:, 2] -= (P[:, 2].min() + P[:, 2].max()) / 2
    P[:, 1] -= P[:, 1].min()
    span = P.max(0) - P.min(0)
    f = np.array([1.60, 0.72, 0.82]) / span
    assert np.all((f > 0.96) & (f < 1.04)), f   # design size, not a reshape
    P = P * f
    N = N / f; N = N / np.linalg.norm(N, axis=1)[:, None]
    return P, N, Col, I

def render_views(mesh, path):
    P, N, C, I = mesh; W, H = 2200, 680; pw = W // 4
    img = np.tile(np.array([246, 244, 240], dtype=np.float64), (H, W, 1))
    for i, (az, el) in enumerate([(0, 8), (90, 8), (180, 8), (-35, 20)]):
        _panel(img, [(P, N, C, I, 0)], (i * pw, 0, (i + 1) * pw, H), az, el, 290)
    d = Image.fromarray(img.astype(np.uint8)); dr = ImageDraw.Draw(d)
    for i, t in enumerate(['front', 'side', 'back', 'iso']):
        dr.text((i * pw + 18, 14), t, fill=(70, 90, 85))
    d.save(path)

def render_iso(mesh, path):
    P, N, C, I = mesh; W, H = 1100, 800
    img = np.tile(np.array([246, 244, 240], dtype=np.float64), (H, W, 1))
    _panel(img, [(P, N, C, I, 0)], (0, 0, W, H), -35, 20, 520)
    Image.fromarray(img.astype(np.uint8)).save(path)

if __name__ == '__main__':
    here = os.path.dirname(os.path.abspath(__file__)); stats = {}; std = None
    for lite, suffix in [(False, ''), (True, '-lite')]:
        P, N, C, I = build(lite); name = 'sofa' + suffix
        path = os.path.join(here, name + '.glb')
        size = write_glb(path, P, N, C, I, name)
        # fabric roughness 0.85 (write_glb defaults 0.5): patch JSON chunk
        d = open(path, 'rb').read(); jl = struct.unpack('<I', d[12:16])[0]
        g = json.loads(d[20:20 + jl])
        g['materials'][0]['pbrMetallicRoughness']['roughnessFactor'] = 0.85
        js = json.dumps(g, separators=(',', ':')).encode(); js += b' ' * ((4 - len(js) % 4) % 4)
        blob = d[20 + jl:]; total = 12 + 8 + len(js) + len(blob)
        open(path, 'wb').write(struct.pack('<III', 0x46546C67, 2, total)
                                + struct.pack('<II', len(js), 0x4E4F534A) + js + blob)
        size = total; v = validate(path)
        uniq = len(np.unique(np.round(P, 5), axis=0))
        stats[name] = dict(file=name + '.glb', bytes=size, triangles=int(len(I)),
            distinct_colors=int(len(np.unique(np.round(C * 255).astype(int), axis=0))),
            vertices=int(len(P)), unique_positions=int(uniq),
            dup_ratio=round(len(P) / uniq, 3), **v,
            sha256=hashlib.sha256(open(path, 'rb').read()).hexdigest())
        if not lite: std = (P, N, C, I)
    render_views(std, os.path.join(here, 'sofa-views.png'))
    render_iso(std, os.path.join(here, 'sofa-preview.png'))
    design = Image.open(os.path.expanduser(
        '~/workspace/imagine_media/media-generation-2d-design-sheet-cute-stylized-0-71c0972c-e450-434a-983b-3abb8a7f5008.webp')).convert('RGB')
    crop = design.crop((int(0.055 * design.width), int(0.155 * design.height),
                        int(0.432 * design.width), int(0.665 * design.height)))
    prev = Image.open(os.path.join(here, 'sofa-preview.png'))
    H = 760; crop = crop.resize((int(crop.width * H / crop.height), H))
    prev = prev.resize((int(prev.width * H / prev.height), H))
    sheet = Image.new('RGB', (crop.width + prev.width + 30, H + 50), (246, 244, 240))
    sheet.paste(crop, (0, 50)); sheet.paste(prev, (crop.width + 30, 50))
    d = ImageDraw.Draw(sheet)
    d.text((20, 16), '2D design', fill=(70, 90, 85))
    d.text((crop.width + 50, 16), 'GLB preview v2 puffy (not Live)', fill=(70, 90, 85))
    sheet.save(os.path.join(here, 'sofa-vs-design.png'))
    json.dump(stats, open(os.path.join(here, 'sofa-stats.json'), 'w'), indent=2)
    print(json.dumps(stats, indent=2))
