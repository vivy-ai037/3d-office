# Stage 6A–E — Office lighting and material upgrade

## Deployment
Only `live-current/` source and tests changed. Keep existing local/Muse database,
active scene, furniture IDs, actor assets and action API unchanged. Do not
force-import the scene seed. Use `bun run check:local`, `bun run build:local`
and restart the existing frontend/backend as appropriate. No new dependency:
uses the existing Three.js r160 installation. Do not start duplicate servers.

## Implemented
- A — GTAO via Three.js GTAOPass (screen-space geometry, denoised), existing
  adaptive directional shadows (cinema up to 4096 subject to GPU limit),
  generated linear HDR sky/ground + PMREM IBL, day/dusk/night cache.
  Earlier floor/contact AO and light tint remain.
- B — Shared 128² repeatable RGB micro-detail atlas; wood, cloth, plaster,
  metal, ceramic, stone and mixed PBR presets. Existing base color, map,
  vertex color and earlier finish hooks preserved. Material detail is uniform
  driven; no additional image downloads or modified GLBs.
- C — Schlick-like Fresnel, thin-pane absorption tint approximation, HDR
  reflection for standard materials, six pooled window ray volumes at most.
  Window placement follows saved wall attachments/glass styles and sun direction.
  Transparent objects excluded from GTAO / DOF depth renders.
- D — Three.js bloom, subtle time-dependent linear grading, close-up Bokeh DOF
  (cinema only), OutputPass tone mapping and FXAA. Regular orbit/build mode
  avoids DOF; building mode bypasses the whole optional post pipeline.
- E — Auto/refined/cinema/balanced/efficient/classic persisted device preference.
  Existing frame monitor can reduce cinema/refined to balanced then efficient.
  Post resolution capped at 1.8M pixels cinema / 1.25M refined; no optional
  composer in balanced/efficient/classic or build mode. Capability check and
  exception fallback to direct render. HDR generation is lazy, cached by band.
  Classic disables the new optional material contribution and post.

## Modules / ownership
- `client/src/office/cinematicQuality.js`: composer, HDR/PMREM, profile budget.
- `materialLibrary.js`: shared surface presets and shader hooks.
- `sunShafts.js`: window sources and pooled lightweight ray volumes.
- `renderQuality.js`: profile and adaptive shadow framing.
- `finishLighting.js`: existing structural finishes and transparent glass.
- `scene.ts`: wires the modules to build sync, render loop and debug stats.
- `assetLibrary.js`: optional decorator for deferred model loads.
- `dashboard.js`: mode picker and performance debug readout.

## Testing and limits
`bun run check:local` includes render-profile and stage6 checks as well as
existing staff/Vivy/transport regressions. Full local production build tested.
A headless Chrome WebGL smoke attempt was blocked by the environment's socket
restriction; actual GPU shader validation, screenshot comparisons, and FPS
benchmarks remain necessary on the user's desktop/tablet/phone.
After activating Cinema in Settings, inspect `window.__officeQualityDebug()`
in the browser console: tier, postEffects, postAo, postDof, postSize,
hdrEnvironment, environmentBand, windowSources, sunShafts, postError.
Check daytime and night, zoom, rotate, enter/exit construction, change mode,
load existing GLBs, change scene, CPU/GPU performance and visual stability.
Classic is the fast reversible baseline.
This is real-time rasterized rendering, not ray-traced GI, scene-space glass
refraction, physical volumetric shadow marching or complete SSR. Window rays
are bounded translucent approximations and can be imperfect around occluders;
HDR lighting is generated from sky/ground, not a captured room panorama.
No claims of measured FPS or exact AAA look until device tests.
