# Phase 4C — Pantry and shared lounge furniture
 
This is an art-only release. Keep the database, scene selection, item IDs, footprint, transforms and interaction IDs. Harbor HQ V2 layout remains untouched. No force seed.
 
## Assets
Seven original vertex-coloured rounded GLBs: counter (2x1, top 1.04m), coffee_machine (1x0.5, cabinet included), microwave (1x0.5, cabinet included), fridge (1x1, top 1.9m), water_dispenser (0.5x0.5), armchair (1x1, seat 0.63m, front -Z), snack_rack (1.5x0.5). Existing kind/catalogue names and interactions remain; no duplicate furniture cards. Coffee cups and packaged snacks are integrated visual details, not new layout entities. Water bottle uses a frosted opaque PBR finish, not simulated fluid.
 
Each GLB has 2–3 material primitives, embedded roughness textures where applicable, no external textures, no animations. Runtime caches models and uses the same lightweight model for standard/lite. Generated part descriptions provide a matching offline/ghost/custom-size fallback. GLB loading follows the established bundled lazy import -> Muse Actions fallback. The microwave window uses the screen palette context.
 
Lamps are intentionally NOT GLBs: buildCoastalLamp in coastalPantryArt.js builds open tapered shades, trim rings, base/rod details, and exposes bulb/ shade material references to the existing switch and light registry. The original emitter heights (1.8/2.5), intensity (20/26), range and glow are preserved. No additional actual lights or per-frame geometry.
 
## Regeneration and QA
Run from live-current:
```sh
python3 scripts/generate-stage4c-furniture.py
python3 scripts/check-stage4c-art.py
node scripts/check-seat-system.mjs
```
The generator imports the 4B Python geometry/roughness pipeline. Sync SHA256/bytes in server/src/assets/furniture.ts when regenerating. Standalone GLBs and studio preview are in assets/stage4c. Preview is the actual models rendered in Blender before game lighting and cream remapping, not a screenshot of the office. Tests validate embedded meshes/payload/footprint, normals, surface/seat contacts and lamp registry constants.
 
After pull, restart backend and Vite. Verify all seven kinds from the build catalogue and mobile ghost, standard/lite, existing scene reload; test fridge/counter prop height, armchair sitting, coffee/drinking interactions, both lamps toggle plus day/night. Actual Three.js/Muse runtime and device FPS still require local verification. Rollback by reverting commit, never clearing DB.
