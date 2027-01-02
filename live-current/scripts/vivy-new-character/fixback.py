# 2027-01-02 real-device back view fix (GAME screenshot):
# back was one black mass (hair/dress/skirt texels 8-18/255),
# hands near-white (242,208,194 vs face 223,176,157).
# Region-masked shadow lift + tint separation in UV space:
# hair blue-black, dress warm charcoal, skirt lifted most with
# pleat detail boost, stockings stay darkest, sleeves warm lace.
# Hand skin pulled down to face tone. Geometry/UV untouched.
import numpy as np
from PIL import Image, ImageDraw, ImageFilter

d = np.load('merged.npz')
pos = d['pos'].astype(float); uv = d['uv'].astype(float)
idx = d['idx'].reshape(-1, 3)
tex = np.asarray(Image.open('base-fixed.png').convert('RGB')).astype(float)
H, W = tex.shape[:2]
x, y, z = pos[:, 0], pos[:, 1], pos[:, 2]

# per-vertex region id by bind position
# 0 other, 1 hair, 2 dress, 3 skirt, 4 stocking, 5 sleeve, 6 hand
reg = np.zeros(len(pos), int)
reg[(y > 0.50) & (y < 0.90) & (np.abs(x) < 0.20)] = 2          # dress torso
reg[(y >= 0.36) & (y < 0.64) & (np.abs(x) < 0.20)] = 3          # skirt
reg[(y < 0.52) & (np.abs(x) < 0.095) & (np.abs(z) < 0.07)] = 4  # stockings/legs
reg[(np.abs(x) >= 0.15) & (np.abs(x) < 0.40) & (y > 0.72)] = 5  # lace sleeves
reg[(z < -0.055) & (y > 0.48) & (np.abs(x) < 0.15)] = 1         # back hair over dress/skirt
reg[(y > 0.94) & (np.abs(x) < 0.13)] = 1                        # head hair/fringe
reg[np.abs(x) >= 0.395] = 6                                     # hands/fingers

# rasterize triangle masks (majority region), dilate + feather
masks = {}
tri_reg = np.array([np.bincount(reg[t], minlength=7).argmax() for t in idx])
for r in range(1, 7):
    img = Image.new('L', (W, H), 0)
    dr = ImageDraw.Draw(img)
    for t in idx[tri_reg == r]:
        dr.polygon([(uv[i, 0] * W, uv[i, 1] * H) for i in t], fill=255)
    img = img.filter(ImageFilter.MaxFilter(7)).filter(ImageFilter.GaussianBlur(2.5))
    masks[r] = np.asarray(img).astype(float) / 255.0
    print('region', r, 'tris', int((tri_reg == r).sum()), 'mask px', int((masks[r] > 0.5).sum()))

lum = tex.mean(2)
blur = np.asarray(Image.fromarray(lum.astype(np.uint8)).filter(ImageFilter.GaussianBlur(3))).astype(float)
detail = lum - blur  # pleats / hair strands / lace

# (lift amplitude, tint rgb, detail boost)
PARAMS = {
    1: (34, (0.90, 0.97, 1.14), 0.9),   # hair: blue-black, strand detail
    2: (26, (1.10, 1.00, 0.90), 0.5),   # dress: warm charcoal
    3: (40, (1.00, 1.00, 1.08), 1.1),   # skirt: lifted most, pleats pop
    4: (12, (0.98, 0.98, 1.02), 0.3),   # stockings: stay darkest
    5: (16, (1.08, 1.00, 0.92), 0.6),   # lace sleeves
}
out = tex.copy()
shadow = np.clip(1 - lum / 85.0, 0, 1) ** 1.4
for r, (amp, tint, dboost) in PARAMS.items():
    m = masks[r] * shadow
    for c in range(3):
        out[:, :, c] += m * amp * tint[c]
    out += (masks[r] * shadow * dboost * detail)[:, :, None]
# any remaining near-black (shoes/headphones/other): gentle neutral lift
covered = np.clip(sum(masks[r] for r in PARAMS), 0, 1)
out += ((1 - covered) * shadow * 14)[:, :, None]

# hands: bright skin only, pull to face tone (223,176,157)
skin = ((tex[:, :, 0] > 165) & (tex[:, :, 0] > tex[:, :, 2] + 18)).astype(float)
hm = masks[6] * skin
for c, f in enumerate((0.905, 0.835, 0.80)):
    out[:, :, c] = out[:, :, c] * (1 - hm) + tex[:, :, c] * f * hm

out = np.clip(out, 0, 255)
Image.fromarray(out.astype(np.uint8)).save('base-fixed2.png')
print('saved base-fixed2.png')

# verify sampled regions like the diagnosis
def sample(mask, name, img):
    u = uv[mask]; th, tw = img.shape[:2]
    step = max(1, len(u) // 4000)
    cols = np.array([img[min(th - 1, int(v * th)), min(tw - 1, int(uu * tw))] for uu, v in u[::step]])
    print(name, 'median', np.median(cols, 0).round(0), 'mean', cols.mean(0).round(1))

for name, m in [('back hair', (np.abs(x) < 0.10) & (y > 0.70) & (y < 1.05) & (z < -0.06)),
                ('back torso', (np.abs(x) < 0.10) & (y > 0.55) & (y < 0.75) & (z < -0.05)),
                ('skirt back', (np.abs(x) < 0.14) & (y > 0.38) & (y < 0.58) & (z < -0.03)),
                ('stockings', (np.abs(x) < 0.07) & (y > 0.15) & (y < 0.40)),
                ('hands', np.abs(x) > 0.42),
                ('face skin ref', (tex[:, :, 0][np.minimum(H-1,(uv[:,1]*H).astype(int)), np.minimum(W-1,(uv[:,0]*W).astype(int))] > 180) & (y > 0.92) & (np.abs(x) < 0.09) & (z > 0))]:
    sample(m, name + ' before', tex)
    sample(m, name + ' after ', out)
