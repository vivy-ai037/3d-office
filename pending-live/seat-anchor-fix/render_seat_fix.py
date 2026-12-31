import sys, os
sys.path.insert(0, os.path.expanduser("~/workspace/3d-office/seat-anchor"))
from pose import *
import numpy as np
from PIL import Image, ImageDraw, ImageFont

HOME = os.path.expanduser("~")
cpos, cnrm, cidx, ccol = chair(f"{HOME}/workspace/3d-office/office-chair/office-chair-teal.glb")
SEAT_TOP = 0.54
# measured buttY at Live scale (height normalised to 1.75m), sit pose, lift 0
CAL = {"ceo": (0.23, 0.12), "coo": (0.31, 0.12)}  # buttY, forward
OLD_LIFT = -0.10  # clamp(seatTop-0.66) for chair

def char(name, lift, hips_z):
    j, buf = load(f"{HOME}/workspace/3d-office/glb-latest/{name}-rigged.glb")
    pos, nrm, idx, col, jw = skinned(j, buf, sit_pose(j, buf))
    prim = j['meshes'][0]['primitives'][0]
    bind = acc(j, buf, prim['attributes']['POSITION'])
    scale = 1.75 / (bind[:, 1].max() - bind[:, 1].min())  # Live wrapper scale
    pos = pos * scale + np.array([0, lift, hips_z])
    return pos, nrm, idx, col

panels = []
for name in ["ceo", "coo"]:
    butt_y, fwd = CAL[name]
    # chair GLB front is +z; scene anchorZ -0.02 (old) / -0.02-fwd (fixed)
    # maps to GLB hips z +0.02 / +0.02+fwd
    panels.append((f"{name.upper()} 而家：lift {OLD_LIFT:+.2f} 沉入座墊",
                   char(name, OLD_LIFT, 0.02), True))
    lift = SEAT_TOP - butt_y
    panels.append((f"{name.upper()} 修正：lift {lift:+.2f} 掂座面",
                   char(name, lift, 0.02 + fwd), False))

W, H = 2400, 1250
img = Image.new('RGB', (W, H), (246, 244, 239)); dr = ImageDraw.Draw(img, 'RGBA')
FONT = "/usr/share/fonts/opentype/noto/NotoSerifCJK-Bold.ttc"
def font(sz):
    try: return ImageFont.truetype(FONT, sz, index=3)
    except Exception: return ImageFont.truetype(FONT, sz)
dr.text((60, 36), "坐櫈重疊修正 — 真 CEO/COO 模型（Live 1.75m 縮放）+ 青綠辦公椅 GLB，側面",
        font=font(46), fill=(30, 40, 45))
dr.text((60, 100), "舊公式 seatTop-0.66 將角色向下推；修正用逐角色量度臀部接觸點，lift = 座面高 - 臀部高。",
        font=font(32), fill=(90, 100, 105))

pw, ph = 560, 950
for i, (title, mesh, bad) in enumerate(panels):
    x0, y0 = 40 + i * (pw + 24), 170
    dr.rounded_rectangle([x0, y0, x0 + pw, y0 + ph], 24, fill=(255, 255, 255),
                         outline=(215, 212, 205), width=2)
    scale = ph / 1.95; cx, cy = x0 + pw / 2, y0 + ph - 60
    def to_px(pts):  # side view: x = z, y = y
        return np.c_[cx + pts[:, 2] * scale, cy - pts[:, 1] * scale]
    tris = []
    light = np.array([0.45, 0.8, 0.55]); light /= np.linalg.norm(light)
    for pos, nrm, idx, col in [(cpos, cnrm, cidx, ccol), mesh]:
        px = to_px(pos)
        fcol = col[idx].mean(1); fn = nrm[idx].mean(1)
        fn /= np.maximum(np.linalg.norm(fn, axis=1, keepdims=True), 1e-9)
        shade = 0.55 + 0.5 * np.clip(fn @ light, 0, 1)
        shade = np.where(fn[:, 0] < -0.15, shade * 0.82, shade)
        rgb = np.clip(fcol * shade[:, None] * 255, 0, 255).astype(int)
        tris.append((px[idx], pos[idx][:, :, 0].mean(1), rgb))
    P = np.concatenate([t[0] for t in tris]); D = np.concatenate([t[1] for t in tris])
    C = np.concatenate([t[2] for t in tris])
    for k in np.argsort(D):
        p = P[k]
        if p[:, 0].max() < x0 or p[:, 0].min() > x0 + pw or p[:, 1].max() < y0 or p[:, 1].min() > y0 + ph:
            continue
        dr.polygon([tuple(p[0]), tuple(p[1]), tuple(p[2])], fill=tuple(C[k]))
    # seat-top line
    sy = cy - SEAT_TOP * scale; xx = x0 + 30
    while xx < x0 + pw - 30:
        dr.line([xx, sy, min(xx + 20, x0 + pw - 30), sy], fill=(230, 90, 70), width=4); xx += 34
    dr.text((x0 + pw - 190, sy - 44), "座面 0.54m", font=font(28), fill=(220, 70, 50))
    dr.text((x0 + 24, y0 + 20), title, font=font(30),
            fill=(200, 60, 45) if bad else (20, 130, 110))

dr.text((60, 1160), "Vivy（程序骨架，裙腳接觸點 0.04m）：舊 lift -0.10 臀部低過座面 0.60m；修正 lift +0.50 掂座面。腳吊住係 Q 版腿短，唔拉低個人。",
        font=font(30), fill=(60, 70, 75))
out = f"{HOME}/workspace/3d-office/pending-live/seat-anchor-fix/seat-anchor-fix-compare.png"
img.save(out); print(out, img.size)
