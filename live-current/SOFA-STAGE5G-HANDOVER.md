# Stage 5G — new cream lounge sofa (built with the Stage 5H Vivy method)

## Method (reverse-engineered from the new Vivy GLB, Stage 5H)
`assets/stage5f/vivy-new-standard.glb` / `-lite.glb` shape:
- one mesh / one primitive / one material (`Material_0`)
- 3 embedded PBR maps: baseColor JPEG, normal PNG, metallicRoughness JPEG
- same geometry rebuilt at two LODs (standard 55,994 tris / lite 17,994 tris) with
  texture sizes stepped down 2:1 (base 2048 → 1024, normal/rough 1536 → 768)
- served as gzip+base64 TS payload with sha256 + bytes in the catalogue

Generator: `scripts/vivy-quality/build_quality.py` (source GLB → decimate → rig →
texture resize/sharpen → GLB). Sofa analogue: `scripts/sofa-quality/build_sofa.py`
(procedural superellipsoid cushions → merge → 3-map atlas → standard/lite GLB).

## Assets
| Variant | Bytes | Tris | Verts | Base | Normal | MetalRough |
| --- | ---: | ---: | ---: | ---: | ---: | ---: |
| standard | 1,032,896 | 19,184 | 10,080 | 1024 JPEG | 1024 PNG | 1024 JPEG |
| lite | 378,412 | 6,208 | 3,600 | 512 JPEG | 512 PNG | 512 JPEG |

Footprint 2.50 × 0.96 × 0.94 m (sofa size lock 2.5 × 1.0), min y = 0, seat top 0.4398
at x = ±0.475, z = 0.08 (matches SEAT_KIND_SPECS.sofa seatTop 0.44 anchors).
Palette = cream style (cream #FFF9E8, oat #F2E6D3, sage #B8C9A7, wood #D9B98F); every
colour is a fixed point of `creamRemapRgb({context:'fabric'})`, so the client remap
at load does not shift the look.

## Verification
- `bun scripts/check-sofa-quality.mjs` → standard/lite PASS (real GLTFLoader parse,
  single material with map/normalMap/roughnessMap, bounds, static).
- `scripts/sofa-quality/render_sofa.py` z-buffer 4-view sheet → `assets/stage5g/_sofa_sheet.png`;
  side-by-side with Leo's 2D design → `assets/stage5g/sofa-new-preview.jpg`.

## Not done (needs Leo's approval first)
- Catalogue wiring (payload TS, `furnitureCatalog` entries, `bundledPayload` sofa
  import) — replaces `coastal-lounge-sofa-v1`.
