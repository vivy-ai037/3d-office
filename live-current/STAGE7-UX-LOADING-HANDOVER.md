# Stage 7 — life-sim HUD and streaming
Base: PR32 / 3606e3c. Existing scene and server data untouched.

## HUD
- Bottom navigation: 任務 (board / commands), 人物 (status / staff / wardrobe), 建造, 場景, 更多 (settings / guide).
- Ivory solid surfaces, rounded resident cards and existing genuine model portraits / furniture thumbnails. Avoid backdrop compositing over the continuously rendered canvas.
- Desktop side drawer; phone/tablet bottom drawer, compact landscape side drawer, touch targets and safe-area spacing. Retain original scene IDs, gesture handlers, building catalogue and camera controls.
- This is the first integrated UX pass, not a claim of completed device user testing.

## Rendering
- Preserve PR32 spherical lamp halo and transparent overlay/depth separation.
- Fade subpixel procedural grain and bump based on world-space pixel footprint. No new postprocessing pass; adaptive quality stays enabled.
- Visual evaluation still needed on actual GPUs.

## Startup and furniture
- Default CEO/COO models now use getOfficeLook Actions, like other looks. Server imports the exact original compressed assets. No browser asset URL dependency. Cached verified decoded buffers; failed loads can retry.
- Deploy **client and server together**: previous server does not recognize CEO/COO look IDs. Vivy transport and other wardrobe IDs unchanged.
- Local build measured entry JS 11,529.58 kB (7,936.40 gzip) before streaming, 5,349.53 kB (3,285.07 gzip) after streaming. This is bundle size, not an FPS or wall-clock measurement; total character bytes still need retrieval.
- Furniture jobs run through a single queue with at most two active loads; per-vertex/pixel cream remap yields during long slices. Refresh notifications coalesce for 180ms, final variant selection publishes once.
- Next optimization: move remaining large startup assets from entry bundle to a verified streaming/cache pipeline; profile first interactive frame, long tasks and actual shader compilation on phone/tablet/desktop.

## Verification
- `bun run check:local` passes, including original GLB SHA-256 and new furniture queue success/failure test.
- `node scripts/check-asset-library.mjs` passes.
- `bun run build:local` passes.
- Local server smoke test attempted; sandbox returned EPERM on listen 127.0.0.1:8791. Browser/device visual checks remain pending. Do not equate GitHub main with Muse deployment.
- Muse QA: open new client+server together, verify CEO/COO/Vivy exact looks, click every primary tab, use build catalogue/furniture drag + save, camera/zone navigation, lamp halo at varied angles, and monitor FPS/long tasks during model loading. On mobile check portrait/landscape and safe-area touch targets.
