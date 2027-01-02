# Stage 5B — wardrobe shortcut, NPC routines and multi-character rendering
Based on b926eb6; same development branch, no DB/scene/seed changes. Existing roster IDs and positions remain.

## Vivy wardrobe
Office > 選單 > 模型 > Vivy 快速換造型. Two buttons select existing Vivy and Vivy 1 asset IDs, preserving the actor ID and name, and retain the preference in the same browser-local wardrobe storage. Existing general role/model selector preserved. Alternate Vivy GLB still lazy-loads, decoded bytes cached for repeated switches. Other optional looks load on selection. This is per-browser appearance, not shared server-side wardrobe ownership.

## NPC routines
New and existing NPC employees start a trip after 1.5–7 seconds (staggered by ID and a global planner gate). Rotated catalogue furniture footprints determine unobstructed standing areas near workstation, pantry or rest furniture, with safe 3m walking candidates in empty scenes. A* from current scene; max 4 path attempts per plan, max 1 NPC planner every 700ms per client, retry blocked routes, avoid another staff destination. Work visits last 45–90s; other visits 18–36s; status appears in name labels and roster. Explicit move overrides autonomous travel for 30s; AI Bot and player do not autonomously move. Mode and destination persist; autonomous trips are client-local (no DB writes, timelines may differ by client). Staff remain standing at work/coffee/rest spots: chair reservation/sit/typing/door-leaf choreography still require calibrated animation integration. Staff can pass each other along walking paths (only destination overlap is avoided).

## Measured character assets
Raw GLB payload size and total triangles read from actual gzip GLB JSON/accessors (not source repository size):
| model | bytes | triangles |
| --- | ---: | ---: |
| CEO | 3305692 | 50000 |
| COO | 3311340 | 49832 |
| Vivy | 1822340 | 50014 |
| Vivy 1 | 2256216 | 49996 |
| F Staff std | 2272272 | 31944 |
| M Staff std | 1558608 | 31994 |
| F Staff lite | 1503524 | 24000 |
| M Staff lite | 592664 | 10000 |

CEO/COO have existing 4 animation clips and skin; both Vivy GLBs are static at source and use existing runtime rig fitting. Preserve the four primary looks for now, already ~50k triangles, 1.8–3.3 MB, three image textures. Do not downgrade hero textures/geometry without quality verification. Staff light models have 512px textures, three images and same 23 canonical joints, independently normalized to 1.68m. More aggressive F decimation failed visual QC; conservative 24k version only at further distance. Tiny speckles/skirt artifacts remain possible in far model; standard version close up. M lite 10k triangles. Original files and standard variants intact.

## Rendering budgets
- getOfficeStaffLite new action returns base64 gzip, bytes and SHA256; only requested when a distance/quality threshold needs the light asset. Embedded standard versions remain fallback if API unavailable. No DB migration; local server restart required for new action. No new hosting service or direct file fetch.
- Cache one parsed template per model + LOD, share geometry/material/textures; clone private skeleton per person.
- Distance and adaptive quality select standard/lite with hysteresis; F threshold 5 metres further than M. Screen frustum culls offscreen models/labels; movement still runs, but bone pose updates only on visible staff at 30/15/6 Hz. Only nearest 3/6/10 visible employees cast real shadow (efficient/balanced/refined). Render stats show staff count, lite count and visible staff triangle cost. No actual phone/desktop FPS claims without measurement.
- Example theoretical 20 F + 20 M staff all standard: 1,278,760 triangles; all light: 680,000 triangles (47% lower), excluding core characters/furniture, shadows and culling. Not a measured frame rate.

## Validation
- scripts/check-staff-routine.mjs verifies stagger, target selection, blocked targets, planner attempt cap, LOD hysteresis, actual server payload hash, triangle count, 23 joints, GLTFLoader parse and normalized foot placement for both lite variants.
- Real Three r160 textured four-view/pose preview: assets/stage5b/staff-lite-preview.jpg; F deliberately uses conservative variant. Existing check-office-staff and check-staff-placement remain.
- Syntax checks on modified JavaScript and scene source passed; Bun full check/build, actual UI, path/camera in Leo's office and device FPS not verified in current executor. Before merging PR, test locally with multiple NPCs, 3 main characters, manual move, mode changes, camera zoom, both Vivy buttons and weak mobile settings. No seed import/DB reset.
