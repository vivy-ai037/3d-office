# Shared humanoid rig / seat anchors — 2027-01-01

## Deployment and compatibility
Use the existing PR branch. Do not import or reset the scene database. The changes affect rendering and motion only; all saved furniture IDs, positions, rotations, walls and seat locks are unchanged. Publish through Muse's normal build pipeline; merge does not deploy Live. Local Vite port 5174 proxies Actions to backend port 8788; restart the backend after server changes.

## Toilet
The two existing ceramic assets are shared with the client via lazy imports of the pure payload modules. The client manifest always prefers these IDs, even against an old or empty backend catalogue; the server Actions path remains a backup for hosts that cannot fetch a split chunk. The variants are parsed once and reused, including instancing, catalogue and ghost previews. No duplicate source GLB. Tests verify exact hashes, texture channels, dimensions and both variants without a backend. Note: if both the embedded import and the server transport fail, the prior procedural fallback is still shown; errors are logged and reported by the asset library stats. Local Vite emits two lazy chunks (~880 KB and 352 KB, only the selected variant is requested).

## Rig
`client/src/office/humanoidRig.js` is the canonical 23-slot contract. Existing CEO/COO GLBs' 21 actual joints keep their weights/inverse bind matrices and animation track names; two neutral shoulder intermediaries are inserted. Vivy/Vivy1's existing 19-joint runtime skin gains two neutral finger chains per hand. These added joints are compatibility placeholders, not newly painted finger weights. Existing mesh shapes, textures, clips and procedural motion are preserved. `updateHumanoid` selects movement for all actors; Vivy's procedural pose provider handles her proportions; native CEO/COO keep their authored clips. New static humanoids can opt into the existing T-pose fitter (17 core joints + six neutral slots); complex or unmapped rigs retain original skin and report unsupported rather than blindly deforming. Arbitrary GLBs, nonhumanoids, VRM aliases and full finger motion are not guaranteed. `window.__officeCharDebug()` reports valid mapping, joint count and seat contact.

## Seat anchors
Each avatar is sampled once in the full sit pose from deformed pelvis/upper thigh vertices, including the procedural root sink. The holder lift is recalculated from the target seat surface and current per-actor scale during the sit and stand transitions. Existing calibrated fallback remains for failed samples; no per-frame vertex scan. Sofa GLBs have real seat cushion height ~0.44m (prior 0.82m was above the entire 0.72m model) and face +Z in the source; rotate cached model 180 degrees to match the shared -Z seat-front convention. Saved rotations are not rewritten. Existing furniture placement and occupancy rules remain intact.

## Checks
- `node scripts/check-humanoid-rig.mjs`: real CEO, COO, Vivy, Vivy1 GLBs, 23 slots, unchanged rest pose and skin indices, native clips and mesh contact.
- `node scripts/check-toilet-glb.mjs`: both models renderable via GLTFLoader, matching textures/hashes, backend-independent and LOD cache.
- `bun scripts/check-seat-anchor-fix.mjs`, `bun scripts/check-seat-system.mjs`, `node scripts/check-asset-library.mjs`, `bun run check:local`, `bun run build:local`.
- After publishing, use the player catalogue and place a toilet, then command all three characters to sit on chair and sofa at desktop/mobile scales. Verify visually that seats face their tables, that each character contacts the cushion, and that no white texture or hover/sink regression remains. This last visual test is required on the actual updated live app.
