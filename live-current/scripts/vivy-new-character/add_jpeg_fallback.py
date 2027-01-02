# Append 1024 JPEG fallbacks as textures[i].source (EXT_texture_webp
# stays primary) — real-device WebP decode failure fix, 2027-01-02.
import json, struct, io, hashlib, gzip, base64
from PIL import Image
from glbutil import read_glb
g, buf = read_glb('vivy-new.glb')
blob = bytearray(buf[:g['buffers'][0]['byteLength']])
def add_buffer(data):
    while len(blob) % 4: blob.append(0)
    off = len(blob); blob.extend(data)
    g['bufferViews'].append({'buffer':0,'byteOffset':off,'byteLength':len(data)})
    return len(g['bufferViews']) - 1
def src_image(i):
    bv = g['bufferViews'][g['images'][i]['bufferView']]
    return Image.open(io.BytesIO(bytes(buf[bv.get('byteOffset',0):bv.get('byteOffset',0)+bv['byteLength']]))).convert('RGB')
for tex_i, img_i, name in [(0,0,'baseColor1024jpg'),(1,1,'normal1024jpg')]:
    im = src_image(img_i).resize((1024,1024), Image.LANCZOS)
    b = io.BytesIO(); im.save(b,'JPEG',quality=82)
    bv = add_buffer(b.getvalue())
    g['images'].append({'mimeType':'image/jpeg','bufferView':bv,'name':name})
    g['textures'][tex_i]['source'] = len(g['images']) - 1
    print(name, len(b.getvalue()))
g['buffers'][0]['byteLength'] = len(blob)
js = json.dumps(g).encode(); js += b' ' * ((4 - len(js) % 4) % 4)
blob = bytes(blob); blob += b'\0' * ((4 - len(blob) % 4) % 4)
out = struct.pack('<III',0x46546C67,2,12+8+len(js)+8+len(blob)) + struct.pack('<II',len(js),0x4E4F534A) + js + struct.pack('<II',len(blob),0x004E4942) + blob
open('vivy-new.glb','wb').write(out)
gz = gzip.compress(out, compresslevel=9)
print('glb bytes', len(out), 'sha256', hashlib.sha256(out).hexdigest())
print('gzip', len(gz), 'b64 chars', len(base64.b64encode(gz)))
