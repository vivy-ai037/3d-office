# Phase 4D · Office lighting and surface detail

## Update in Muse or locally

Use the `live-current/` directory on `build-ux-continuous-ghost-20270101`. Include the two new sibling imports `ambientField.js` and `finishLighting.js` with the existing client files. No dependency, backend, asset manifest or database migration is required. Leave the active scene, Harbor HQ V2, saved items, players, seat anchors and GLB files alone. Never force a seed for this update.

For a clean checkout already on this branch, run the following and reload the client. Redeploy the client bundle if Muse serves a built copy.

```sh
cd ~/3d-office-live-local/live-current
git pull --no-rebase --ff-only
git log -1 --oneline
```

Open **選單 → 設定 → 模型及效能 → 畫面質素**. New devices start on 自動. A previous choice in `office.visualQuality` stays selected, including 原有畫質. Select 自動 to opt back in. 預覽 CEO 辦公區 selects 精緻 when a target exists. Switch back after previewing. Furniture quality and floor batching remain separate.

| Choice | Solar shadow map at normal load | Surface effects |
| --- | --- | --- |
| 自動 | Picks an initial tier from screen size, touch, available CPU/memory hints and GPU texture limit | Uses the active tier below |
| 精緻 | 2048 | Full detail |
| 均衡 | 1024 | Reduced grain, AO and glass |
| 流暢 | 512 | Sky lighting and lightweight contact shadows |
| 原有畫質 | 1024 | Original lighting and contact shadow strength |

Texture limits cap the map size. At sustained load the existing frame monitor reduces 精緻 to 均衡 at step 1 and all enhanced modes to 流暢 at step 2. It recovers without rewriting the preference. The existing software renderer safeguard can disable sun shadows. 查看渲染統計 displays the effective tier. FPS and CPU time depend on the device and layout.

## Implementation

- `renderQuality.js` controls PCF shadow framing, radius, bias, contact strength and sky relighting. The Hong Kong solar clock and weather still drive the scene. Each frame starts with fresh sky values. The lighting uses hemisphere and fill colours to approximate bounce, including warmer sunrise and sunset light.
- `ambientField.js` derives a 384 × 384 horizontal occlusion field from solid wall intervals and selected furniture footprints. Separate wall axes preserve corners without double-darkening neighbouring panels. Door openings use the same segmentation as walking. Window sills still block ground light. Hidden items are ignored. This approximation does not calculate occlusion on characters or upper shelves.
- `finishLighting.js` uses Three.js r160 shader chunks, a shared 256 × 256 mipmapped surface texture, and a shared field. Floors use world coordinates including instance transforms. Wall shading uses height within the full panel. Glass uses a view-dependent Fresnel sky, ground and sun approximation. It does not mirror individual objects. There is no additional scene rendering pass.
- `scene.ts` queues the latest layout at build sync. A drag defers the field rebuild until release. Unchanged footprints, camera moves and time changes reuse the field. Keep the custom material clone helper for near-wall fading. Three.js material cloning omits the compile hook. Recheck shader chunks when changing Three.js versions.
- `dashboard.js` exposes the local preference and effective tier. `check-wall-seams.mjs` now supplies the 4B and 4C furniture predicates to its isolated builder.

## Visual reference

Same camera, project GLBs and wall/floor patterns in a small Three.js r160 offscreen test room. The room uses a test backdrop, camera and lamp setup. These images demonstrate lighting and materials only. They do not show the saved Harbor HQ V2 layout or a live Muse session. The app does not load these JPEGs.

| Original daylight | 4D daylight |
| --- | --- |
| ![Classic](assets/stage4d/classic.jpg) | ![Day](assets/stage4d/day.jpg) |
| **4D dusk** | **4D night** |
| ![Dusk](assets/stage4d/dusk.jpg) | ![Night](assets/stage4d/night.jpg) |

## Verification

Run from `live-current/` with the project dependencies installed.

```sh
node scripts/check-stage4d.mjs
node scripts/check-render-quality.mjs
node scripts/check-pixel-ratio.mjs
node scripts/check-wall-seams.mjs
bun scripts/check-wall-textures.mjs
```

The four Node checks passed. The wall texture checks passed with a local canvas decoder substituted for Bun.Image. An offscreen Mesa GLES test rendered the room in all four tiers, including dusk and night in 精緻. Each frame took 44 draw calls in that fixture. The final original-quality frame matched the first pixel for pixel. The fixture does not measure production performance. Full Bun/Vite, Muse and physical mobile devices still need runtime checks.

1. Open the same scene on a phone, tablet and desktop. Check automatic choice, manual choice, rotation, pinch zoom, near-wall fade, and a reload. Inspect `window.__officeQualityDebug()` for mode, deviceTier, effectiveTier, shadowSize, ambientRevision and frame statistics.
2. Select 精緻. Compare the same camera with `?skyElev=45`, `?skyElev=3` and `?skyElev=-10`. To restore the normal clock use `window.__officeSkyDebug.setElev(null)` and remove the query parameter before reloading.
3. In a disposable scene move a chair, rotate a wall with a door and toggle floor batching. Check the floor under each item. The revision should stay steady while orbiting and change after a placement that affects the field. Return to 原有畫質 for immediate visual rollback. No scene restore is needed.
