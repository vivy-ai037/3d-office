#!/usr/bin/env python3
"""Generate the 7 added office wall textures (Leo 2027-01-01: 10 wall
styles total; wood_slat/cream_panel/mint_glass keep their GLB-extracted
textures). Office palette only — cream / mint / teal / light oak, cute
stylized workstation look, no home-wallpaper patterns. Output: PNG data
URIs merged into client/src/assets/wall-textures-data.ts (hyphenated
keys, matching WALL_STYLES texture values exactly). Deterministic."""
import base64, io, math, random, re
from PIL import Image, ImageDraw

W, H = 480, 600  # 2.0 x 2.5 m wall face
CREAM = (250, 246, 236); CREAM_D = (238, 230, 212)
MINT = (168, 216, 196); MINT_D = (126, 190, 168)
TEAL = (46, 138, 134); TEAL_D = (34, 112, 110); TEAL_L = (92, 172, 166)
OAK = (222, 190, 148); OAK_D = (196, 160, 112); OAK_L = (238, 212, 172)

def lerp(a, b, t): return tuple(int(a[i] + (b[i] - a[i]) * t) for i in range(3))

def vgrad(img, top, bottom):
    d = ImageDraw.Draw(img)
    for y in range(H): d.line([(0, y), (W, y)], fill=lerp(top, bottom, y / H))

def skirting(d, color=(255, 252, 244), shadow=(0, 0, 0, 40)):
    d.rectangle([0, H - 34, W, H], fill=color)
    d.rectangle([0, H - 38, W, H - 34], fill=lerp(color, (120, 110, 90), 0.25))

def grain(d, rng, n, color, vertical=True, alpha=26):
    ov = Image.new("RGBA", (W, H), (0, 0, 0, 0)); od = ImageDraw.Draw(ov)
    for _ in range(n):
        if vertical:
            x = rng.uniform(0, W); od.line([(x, 0), (x + rng.uniform(-6, 6), H)],
                                           fill=color + (alpha,), width=1)
        else:
            y = rng.uniform(0, H); od.line([(0, y), (W, y + rng.uniform(-4, 4))],
                                           fill=color + (alpha,), width=1)
    return ov

def finish(img, ov=None):
    if ov: img = Image.alpha_composite(img.convert("RGBA"), ov).convert("RGB")
    return img

def teal_panel():
    img = Image.new("RGB", (W, H)); vgrad(img, TEAL_L, TEAL); d = ImageDraw.Draw(img)
    for i in range(5):  # vertical panels, cream grooves
        x = i * W // 5
        d.rectangle([x, 0, x + W // 5 - 6, H], fill=lerp(TEAL, TEAL_L, 0.25 + 0.1 * (i % 2)))
        d.rectangle([x + W // 5 - 6, 0, x + W // 5, H], fill=CREAM)
        d.rectangle([x + 8, 26, x + W // 5 - 14, H - 64], outline=lerp(TEAL, CREAM, 0.35), width=3)
    skirting(d); return finish(img, grain(d, random.Random(11), 90, TEAL_D))

def mint_stripe():
    img = Image.new("RGB", (W, H)); vgrad(img, CREAM, CREAM_D); d = ImageDraw.Draw(img)
    for i in range(6):
        x = i * 80 + 18
        d.rounded_rectangle([x, -20, x + 44, H + 20], radius=22,
                            fill=lerp(MINT, CREAM, 0.15 if i % 2 else 0.45))
    skirting(d, (255, 252, 244)); return img

def oak_panel():
    img = Image.new("RGB", (W, H)); vgrad(img, OAK_L, OAK); d = ImageDraw.Draw(img)
    rng = random.Random(23)
    for r in range(6):  # horizontal planks
        y = r * H // 6
        d.rectangle([0, y, W, y + H // 6 - 5], fill=lerp(OAK, OAK_L, rng.uniform(0, 0.6)))
        d.rectangle([0, y + H // 6 - 5, W, y + H // 6], fill=OAK_D)
        d.rectangle([(r % 2) * W // 2, y, (r % 2) * W // 2 + 5, y + H // 6 - 5], fill=OAK_D)
    skirting(d); return finish(img, grain(d, rng, 140, OAK_D, vertical=False, alpha=30))

def pegboard():
    img = Image.new("RGB", (W, H)); vgrad(img, (244, 240, 228), CREAM_D); d = ImageDraw.Draw(img)
    d.rectangle([14, 14, W - 14, H - 48], fill=lerp(MINT, CREAM, 0.55),
                outline=OAK_D, width=10)
    for gy in range(9):
        for gx in range(7):
            cx, cy = 56 + gx * 62, 58 + gy * 56
            d.ellipse([cx - 7, cy - 7, cx + 7, cy + 7], fill=TEAL_D)
            d.ellipse([cx - 7, cy - 7, cx + 3, cy + 3], fill=lerp(TEAL_D, CREAM, 0.35))
    skirting(d); return img

def teal_glass():
    img = Image.new("RGB", (W, H)); vgrad(img, lerp(TEAL_L, CREAM, 0.45), lerp(TEAL, CREAM, 0.3))
    d = ImageDraw.Draw(img)
    for i in range(1, 3): d.rectangle([i * W // 3 - 5, 0, i * W // 3 + 5, H], fill=CREAM)
    d.rectangle([0, H // 2 - 5, W, H // 2 + 5], fill=CREAM)
    ov = Image.new("RGBA", (W, H), (0, 0, 0, 0)); od = ImageDraw.Draw(ov)
    od.polygon([(40, H), (200, 0), (300, 0), (140, H)], fill=(255, 255, 255, 52))
    od.polygon([(330, H), (450, 0), (490, 0), (370, H)], fill=(255, 255, 255, 36))
    skirting(d); return finish(img, ov)

def mint_wave():
    img = Image.new("RGB", (W, H)); vgrad(img, CREAM, lerp(CREAM, MINT, 0.25))
    d = ImageDraw.Draw(img)
    for band, (base, col) in enumerate([(H - 150, MINT), (H - 105, MINT_D), (H - 62, TEAL)]):
        pts = [(x, base + 26 * math.sin(x / W * math.pi * 2 + band)) for x in range(0, W + 8, 8)]
        d.polygon(pts + [(W, H), (0, H)], fill=col)
    rng = random.Random(7)  # cute dots above the wave
    for _ in range(26):
        cx, cy, r = rng.uniform(16, W - 16), rng.uniform(30, H - 210), rng.uniform(4, 9)
        d.ellipse([cx - r, cy - r, cx + r, cy + r], fill=lerp(MINT, CREAM, rng.uniform(0, 0.5)))
    skirting(d); return img

def wood_frame():
    img = Image.new("RGB", (W, H)); vgrad(img, CREAM, CREAM_D); d = ImageDraw.Draw(img)
    d.rectangle([0, 0, W, H], outline=OAK, width=26)
    d.rectangle([26, 26, W - 26, H - 26], outline=OAK_D, width=4)
    for i in range(2):
        for j in range(3):
            x0, y0 = 52 + i * (W // 2 - 40), 52 + j * (H // 3 - 30)
            d.rounded_rectangle([x0, y0, x0 + W // 2 - 84, y0 + H // 3 - 74], radius=14,
                                fill=lerp(CREAM, MINT, 0.12), outline=lerp(OAK, CREAM, 0.3), width=4)
    skirting(d); return finish(img, grain(d, random.Random(31), 60, OAK_D, alpha=18))

NEW = {
    "wall-teal-panel": teal_panel, "wall-mint-stripe": mint_stripe,
    "wall-oak-panel": oak_panel, "wall-pegboard": pegboard,
    "wall-glass-teal": teal_glass, "wall-mint-wave": mint_wave,
    "wall-wood-frame": wood_frame,
}

if __name__ == "__main__":
    path = "client/src/assets/wall-textures-data.ts"
    src = open(path).read()
    entries = dict(re.findall(r'"([^"]+)":\s*"(data:image/[^"]*)"', src))
    for key, fn in NEW.items():
        buf = io.BytesIO(); fn().save(buf, "PNG", optimize=True)
        entries[key] = "data:image/png;base64," + base64.b64encode(buf.getvalue()).decode()
        print(key, len(buf.getvalue()), "bytes")
    order = ["wall-wood-slat", "wall-cream-panel", "wall-glass-mint"] + list(NEW)
    body = ",\n".join(f'"{k}": "{entries[k]}"' for k in order)
    header = src[:src.index("export const WALL_TEXTURE_DATA")]
    header = re.sub(r"// Wall style textures.*?texture/material\.\n",
        "// Wall style textures embedded as data URIs (the sandboxed blob\n"
        "// iframe cannot fetch ./assets): wood-slat / cream-panel /\n"
        "// glass-mint extracted byte-for-byte from the wall GLBs; the 7\n"
        "// added office styles (Leo 2027-01-01, 10 total) generated by\n"
        "// scripts/make-wall-textures.py. Unified wall renderer\n"
        "// (wallSystem.js styles) maps these onto the shared 2.0x2.5x0.1\n"
        "// panel geometry; style swap changes only the texture/material.\n",
        header, flags=re.S)
    open(path, "w").write(header +
        "export const WALL_TEXTURE_DATA: Record<string,string> = {\n" + body + "};\n")
    print("wrote", path, len(order), "textures")
