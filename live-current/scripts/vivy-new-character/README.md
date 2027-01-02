# Vivy new character GLB (2027-01-02)

Compressed + rigged Vivy character, processed from the 62MB source
`20270102163801_46d74451.glb` at repo root (main 0c310bc,
64,148,200 bytes, 1,996,088 tris, 0 bones).

## Result

- GLB: 2,537,876 bytes
- sha256: add684563e529ebb60129132cc422506adec7207e1f9f5616aaf73e1ead2ea78
- 49,978 tris / 43,016 verts (region-weighted decimation; head,
  hands and skirt preserved)
- 96-bone skin (core / fingers / hair / skirt / face / toes / breasts)
- Clips: stand_idle / walk / sit_type / wave
- 2048x2048 WebP base+normal textures with 1024x1024 JPEG fallbacks
  (EXT_texture_webp primary, textures[i].source fallback)
- Brown legs recoloured to black stockings (no band); back-view
  shadow lift so hair / skirt / stockings read as separate layers

## Where the GLB lives in this repo

The binary `.glb` is not committed directly: the Muse GitHub
connector snapshot push only carries UTF-8 text. The exact GLB bytes
ship losslessly as gzip+base64 text in
`live-current/server/src/assets/vivy-data-0.ts`
(export `VIVY_DATA_GZIP_B64_0`, same name the existing
`server/src/actions.ts` already imports and serves via
`getVivyGlbChunk`). Decoding that file reproduces the GLB
byte-for-byte (verify against the sha256 above).

Decode to a standalone GLB:

```python
import re, base64, gzip, hashlib
s = open("live-current/server/src/assets/vivy-data-0.ts").read()
raw = gzip.decompress(base64.b64decode("".join(re.findall(r'"([A-Za-z0-9+/=]+)"', s))))
open("vivy-new.glb", "wb").write(raw)
print(len(raw), hashlib.sha256(raw).hexdigest())
```

Note: live `actions.ts` records `vivy: { bytes: 2_537_876 }` for the
chunk channel; update that constant if the GLB is ever re-exported.

## Processing scripts

The `.py` files in this folder are the pipeline that produced the
GLB from the source model: decimation/splitting (`split.py`,
`glbutil.py`), leg recolour (`fixlegs.py`), rig + skin weights
(`rig.py`), pose clips (`poses.py`), GLB assembly (`build_glb.py`),
JPEG texture fallback (`add_jpeg_fallback.py`), back-view texture
fix (`fixback.py`) and the software renders used to check poses
(`render*.py`).
