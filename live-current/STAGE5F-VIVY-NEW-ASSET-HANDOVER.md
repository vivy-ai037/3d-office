# Stage 5F — new Vivy GLB, rig and texture optimization
Original: repository-root `20270102163801_46d74451.glb`, Git blob e461aec3dc841d90ca6ffd2faabc30c761a01a8e (64,148,200 bytes). The original and existing vivy/vivy1 appearances are unchanged.

## Assets
| | Original | Standard | Lite |
|---|---:|---:|---:|
| Triangles | 1,996,088 | 55,994 | 17,994 |
| Position vertices | 1,073,008 | 41,726 | 16,433 |
| File bytes | 64,148,200 | 3,859,108 | 1,393,884 |
| Skin joints | 0 | 23 | 23 |
| Base colour | 2048 WebP | 1536 JPEG | 768 JPEG |
| Metal/roughness | 2048 WebP | 1024 JPEG | 512 JPEG |
| Normal | 2048 WebP | 1024 PNG | 512 PNG |

Original atlas UVs retained; decimation, welded UV seam geometry (per-loop UVs retained), source downsampling, lossless PNG normals, embedded JPEG/PNG textures (no special WebP/KTX/Draco loader needed). Original PBR maps and silhouette preserved; decimation inevitably removes tiny details. 1 material, 1 skinned primitive, no embedded animation clips.

## Skeleton
Measured T-pose joint locations, canonical OfficeHumanoid names, +Z front and +Y up, character left +X (same as new staff rig), no bone scaling. 23 joints: hips/spine/chest/neck/head, shoulders/upper arms/forearms/hands/two finger groups and thighs/shins/feet. Smooth normalized max-4 influences, shared skeleton topology and bone locations across LODs. Separate long-hair and dress weighting with a continuous skirt transition. No cloth or strand physics. Rig was fitted algorithmically and is not a hand-sculpted corrective rig.

## Verification
`node scripts/check-vivy-new-rig.mjs` checks both real GLBs through the pinned Three.js GLTFLoader: all 23 mapped joints, float weights, PBR textures, valid seated contact, wrist error < 4 cm, no significant floor penetration. The preview JPG uses actual standard and lite models and the real office chair/workstation, with actual decoded image maps; it is an isolated render, not a production screenshot. The base model has more realistic proportions than the old chibi costumes. Extreme poses and all walk/wave/door actions have not been visually verified, and the full Bun build/live app was not tested.

## Runtime integration (separate step)
This PR adds only optimized asset files, preview, check and handover. It does NOT make this a selectable wardrobe entry or modify the database. Existing `rigVivySkeleton` is a mesh-only runtime rebinder with a different left/right convention: do not run it on the new, already-skinned GLB. Integrate through `bindHumanoidRig` and rest-pose-aware `createStaffSeatPose` (or a shared pose controller); use the same calibrated physical chair/workstation anchors as Stage 5E. Test idle hang, walk, wave, seated typing and door reach before registering the new appearance and decide on hero height (previous 1.60 m; staff 1.68 m). The preview used 1.68 m. Add lazy loading with standard/lite based on device budget. Keep old costumes as options. Preserve embedded PNG/JPEG maps and never discard normal or metal/roughness channels.
