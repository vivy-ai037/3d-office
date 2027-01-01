# Phase 4 — Coastal art pass (4A)
 
This is a visual-only upgrade. Keep local/office.db, the scene selection and every layout item / ID / transform intact. Harbor HQ V2 is not a seed migration. Do not force seed or reset local storage.
 
## What's changed
- Coastal bookshelf (1.5 × 0.5, height 2.0): actual open shelves, books, drawers and storage baskets. Front remains +Z.
- Coastal flowerbed (2 × 1): wood frame, soil, stems, leaves and individually sculpted petals.
- Existing tree/cherry_tree geometry only: branch and crown variation. No trees or decorative objects are automatically added to the lawn.
- Reception counter gains wood accents and a journal/pen without changing any surface or existing sign.
- Deterministic seamless grass and water canvas textures, softer shoreline bands and a less harsh lapping wave. Existing reduced-motion and boat animation remain in force.
 
## Model pipeline
Run `python3 scripts/generate-stage4-furniture.py` from live-current. It uses only Python stdlib and regenerates the two stand-alone GLBs under assets/stage4, their gzip/base64 server payloads, and client stage4FurnitureData.js. Catalogue metadata in server/src/assets/furniture.ts must match the generated stage4Assets entries after regeneration (bytes and sha256). One indexed mesh, one vertex-colour PBR material, no external textures or animations per GLB. A single model works in standard and lite; each model is cached once. Exact locked footprints use GLB; custom-size items, thumbnails and ghosts use the same part descriptions through coastalArt.js. Bundled payloads load lazily (same strategy as toilet); if split-chunk loading fails, Muse Actions transport is used.
 
## Verification and rollout
1. Run `python3 scripts/check-stage4-art.py`. 
2. Restart Vite + local backend after git pull (server catalogue changed). No database migration.
3. Confirm build catalogue and ghost for bookshelf and flowerbed. On placed items, inspect `window.__officeAssetDebug?.()` if available; use the existing asset debug hook or browser console to check [office assets] errors. In both lite and standard, verify both load and rotate correctly.
4. Inspect Harbor HQ V2, switch scenes, reload, and verify item counts/IDs unchanged. Test at phone/tablet/desktop and compare frame time. Real WebGL screenshots, full Bun build and device FPS still need a local/Muse run; this pass does not claim final art quality.
 
Rollback via reverting this commit, not clearing the DB. No existing chair, sofa, desk, rig or seat anchor was changed.
