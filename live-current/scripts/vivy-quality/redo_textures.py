"""Re-export Vivy's textures at full source resolution (2048) from the original GLB.

The stage5f / stage6f builds resized the source maps (normal 2048 -> 1536 PNG,
base 2048 -> JPEG, metal-rough 2048 -> 1536 JPEG). This script re-extracts the three
2048 maps from the untouched 62 MB source GLB, re-normalises the normal map, and
re-embeds them losslessly (PNG) into the given GLB, repacking the binary chunk so
no orphaned data remains.

  python3 redo_textures.py --source 20270102163801_46d74451.glb \
                           --glb assets/stage6f/vivy-new-standard.glb \
                           --out assets/stage6f/vivy-new-standard.glb
"""
import argparse, io, json, struct
from pathlib import Path
import numpy as np
from PIL import Image

SOURCE_ORDER = {'base': 0, 'metallicRoughness': 1, 'normal': 2}
TARGET_ORDER = ['normal', 'base', 'metallicRoughness']     # stage5f/6f image order: Image_2(png) / Image_0 / Image_1


def read_glb(path):
    b = Path(path).read_bytes()
    n = struct.unpack_from('<I', b, 12)[0]
    j = json.loads(b[20:20 + n])
    total = struct.unpack_from('<I', b, 8)[0]
    return j, b[28 + n:total]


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


def view_bytes(j, blob, vi):
    v = j['bufferViews'][vi]
    o = v.get('byteOffset', 0)
    return blob[o:o + v['byteLength']]


def renormalize(img):
    a = np.asarray(img.convert('RGB'), dtype=np.float32) / 127.5 - 1.0
    a /= np.maximum(np.linalg.norm(a, axis=-1, keepdims=True), 1e-6)
    return Image.fromarray(np.uint8(np.clip(a * 127.5 + 127.5, 0, 255)))


def png_bytes(img):
    buf = io.BytesIO()
    img.save(buf, format='PNG', compress_level=9)
    return buf.getvalue()


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument('--source', type=Path, required=True)
    ap.add_argument('--glb', type=Path, required=True)
    ap.add_argument('--out', type=Path, default=None)
    ap.add_argument('--max-size', type=int, default=2048)
    a = ap.parse_args()
    out_path = a.out or a.glb

    sj, sblob = read_glb(a.source)
    src = {}
    for key, si in SOURCE_ORDER.items():
        raw = view_bytes(sj, sblob, sj['images'][si]['bufferView'])
        src[key] = Image.open(io.BytesIO(raw)).convert('RGB')

    j, blob = read_glb(a.glb)
    if len(j['images']) != 3:
        raise SystemExit('expected 3 images in target glb, got %d' % len(j['images']))
    # target slot order is resolved by the image NAME (Image_0=base, Image_1=MR, Image_2=normal),
    # so it works for both the stage5f order (normal, base, MR) and the stage6h order (base, MR, normal)
    NAME_KEY = {'Image_0': 'base', 'Image_1': 'metallicRoughness', 'Image_2': 'normal'}
    new_data = {}
    for slot, im in enumerate(j['images']):
        key = NAME_KEY[im.get('name')]
        img = src[key]
        if max(img.size) > a.max_size:
            img = img.resize((a.max_size, a.max_size), Image.Resampling.LANCZOS)
        if key == 'normal':
            img = renormalize(img)
        data = png_bytes(img)
        new_data[slot] = data
        print('slot %d %-18s %s -> %d KB png' % (slot, key, img.size, len(data) // 1024))

    # ---- repack the binary chunk: keep accessor-referenced views + new image views
    new_blob = bytearray()
    new_views = []
    cache = {}

    def append(data, target=None):
        while len(new_blob) % 4:
            new_blob.append(0)
        v = {'buffer': 0, 'byteOffset': len(new_blob), 'byteLength': len(data)}
        if target:
            v['target'] = target
        new_views.append(v)
        new_blob.extend(data)
        return len(new_views) - 1

    def keep(old_idx):
        if old_idx in cache:
            return cache[old_idx]
        old = j['bufferViews'][old_idx]
        ni = append(view_bytes(j, blob, old_idx), old.get('target'))
        cache[old_idx] = ni
        return ni

    for acc in j['accessors']:
        acc['bufferView'] = keep(acc['bufferView'])
    for slot, im in enumerate(j['images']):
        im['bufferView'] = append(new_data[slot])
        im['mimeType'] = 'image/png'
    j['bufferViews'] = new_views
    j['buffers'][0]['byteLength'] = len(new_blob)
    j.setdefault('asset', {}).setdefault('extras', {})['textures'] = 'source 2048 PNG (base/normal/MR), lossless'
    write_glb(j, bytes(new_blob), out_path)
    print('wrote', out_path, Path(out_path).stat().st_size, 'bytes')


if __name__ == '__main__':
    main()
