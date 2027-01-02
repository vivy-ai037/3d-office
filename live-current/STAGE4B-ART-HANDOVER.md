# Phase 4B — Executive desk, meeting table, lounge sofa

Visual-only replacement. Do not reset the DB, apply a seed, or change scene IDs, item IDs, transforms, seat anchors, or interactions. Applies to saved layouts on reload, including Harbor HQ V2. Stage 4A art stays in place.

| Kind | Locked footprint | Contact | New asset |
|---|---|---|---|
| desk | 2 × 1 | desktop 0.87m, +Z front | coastal-executive-desk-v1 |
| table | 1.5 × 1 | clear tabletop 0.845m | coastal-meeting-table-v1 |
| sofa | 2.5 × 1 | two seats 0.44m; slot centres ±0.475 | coastal-lounge-sofa-v1 |

The sofa body grows visually from 1.6m to 1.9m wide **inside the same 2.5m grid**, to align the twin cushions with the existing seat slots. The authored front is +Z; assetLibrary rotates it once as before, and fallback uses the same transform. Custom-sized sofas repeat cushion elements for seat slot counts. No chair / workstation / character changes. Desk props and monitor are built in, like before; meeting-table top remains clear for user props.

## Art and transport
The three GLBs contain original rounded geometry, vertex colours, physically-based finish groups and small embedded roughness PNGs (wood grain / fabric weave). No external texture URLs. Screen primitive preserves screen colour via the established cream remap context. Standard/lite share the compact model; each is cached by ID. Catalogue shows new kinds under existing furniture labels, not duplicate cards. Legacy server payloads are kept for old deployments but no longer listed. 
Fallback descriptor is generated from the source model and renders the same silhouette without asset transport; actual cached GLB is preferred for previews. Custom size fallback scales parts. Geometry and payloads can be regenerated offline:

```sh
python3 scripts/generate-stage4b-furniture.py
python3 scripts/check-stage4b-art.py
```

After changing the generator, sync generated metadata (bytes and SHA256) in server/src/assets/furniture.ts. Standalone GLBs are in assets/stage4b. Studio preview.jpg is a Blender render of these actual GLBs before the game lighting and cream remapping, not a screenshot of Harbor HQ.

## Release QA
- Pull the commit, then restart backend and Vite. No migration.
- Verify new assets in window.__officeAssetDebug?.(), standard/lite, preview and build placement.
- Sit on both sofa slots; verify facing and contact, desk prop placement, table prop placement, reload scene.
- Run the existing seat and asset checks. Offline GLB checks and Blender import/render passed here; full Bun/Three.js device performance and actual Muse UI still need live verification.
- Rollback with git revert, never by resetting the database.
