# Pending Live batch (2026-12-31)

Update 2026-12-31 evening: the first six items below entered Leo-hosted Live v68 in one batch (task-system only as offline MVP core, not connected to real data). The last two items (floor-select-block, sofa) are prepared locally and are NOT in Live; Leo asked to push them to GitHub first.

- build-camera-preserve/ — entering/leaving build mode no longer resets the camera. Patch + check (9/9 PASS locally).
- character-behaviour/ — desk-first rhythm (desk 66% + think 12%, pantry 9%, rest 8%, stand 5%), staggered departures, typing layers, seeded route jitter; no autonomous meeting-room trips. Patch + check (20/20 PASS locally).
- furniture-interaction/ — click furniture outside build mode for a card, send CEO/COO/Vivy to use it, chair ownership CEO/COO/Vivy/public saved with scene, lamp/door manual toggle. Patch + check (44/44 PASS locally). Cross-page sync and mushroom-lamp toggle not done.
- near-wall-distance-opacity/ — near-wall fade by camera distance: <=12m 20%, 20m 50%, >=32m 100%. Patch + check (11/11 PASS locally).
- task-system/ — Vivy's offline task-system MVP core (schema, state machine, WIP, dependency gate, evidence+reviewer for done, event log) with tests. Not connected to Live; needs real roster/permissions/coordinates/host DB data before integration.
- seat-anchor-fix/ — characters still overlapped chairs on Leo's device: old seatLift pushed down (-0.10) and calibration ignored Live 1.75m scaling. Per-character buttY calibration, lift up (CEO +0.31 / COO +0.23 / Vivy +0.50 on office chair), forward anchor so backs clear backrests. Patch + check (64 checks PASS locally) + render script. Compare render PNG is binary and not in this push; it stays in the local workspace.

- floor-select-block/ — build mode: clicking a floor tile covered by an item's footprint selects the item, not the floor (Alt+click still selects ground layer). Patch against Live v68 + check (25 PASS, pointer-routing 83 pass locally). NOT in Live, real-device unverified.
- sofa/ — sofa GLB v2 puffy redo (true cushion loft, gradient baked vertex colour, standard 39,812 tris / light 12,734 tris, 1.600x0.720x0.820m). Build script + stats + README in this push; GLB/PNG binaries cannot go through snapshot push and stay in the local workspace (regenerate with build_sofa.py, sha256 in sofa-stats.json). Preview awaiting Leo approval, NOT in Live.

Base: first six patches were prepared against the live-sync-20261231 snapshot and entered Live v68; floor-select-block patch is against v68. Rebase/recheck against current Live before applying. Real-device verification is Leo's refresh after entering Live; not claimed here.

Not included: sofa GLB/PNG binaries (see above), and Live v66/v67 contents (toilet-sign pivot, chair facing, wall GLBs) which are already in Live but not yet synced to GitHub.

Update 2026-12-31 night: six more items prepared, NOT in Live, pushed to GitHub first at Leo's request:

- public-seats/ — all seats public by default, exclusive main-workstation ownership removed, one-character-per-seat lock kept. Patch + check (20 PASS locally).
- no-chair-pull/ — chair pull-out animation on sit/stand removed, chair stays still. Patch + check (8 PASS locally).
- call-to-seat/ — calling a character to sit tries every candidate seat (live scan, no hardcoded count, 50-seat check) and 9 approach variants; failure toast states the reason. Patch + check (20 PASS locally).
- wall-system/ — one wall geometry (wood-slat base 2.0x2.5x0.1m), styles are texture swaps only; door/window openings are parametric panel cut-outs. Prototype + check (16 PASS locally), not wired to renderer.
- door-attach/ — LifeAfter-style doors: door/window attachments on an existing wall, wall auto-opens a hole, door leaf independent with existing animation; deleting the leaf restores the wall. Patch + check (27 PASS locally). Attachment render not yet GLB-textured.
- floor-system/ — one floor tile geometry (2x2m), 11 styles are texture/tint swaps, world-space UV, per-style InstancedMesh grouping, legacy floor_* migration map. Prototype + check (15 PASS locally), not wired to renderer.

Update 2026-12-31 late night: Live v69 (v68 + PR #14/#15 integration) is now synced into `live-current/` in this same PR, so the items above that entered Live are in `live-current/` code, not only patches. Two more items prepared, NOT in Live, merged to GitHub main first at Leo's request:

- catalog-style-cards/ — every wall style (3) and floor style (11) as its own build-catalog card, no style picker in the selection panel; old 15 floor/wall kinds deleted, legacy scenes migrate on read. Patch against Live v69 + check (25 PASS locally). NOT in Live, real-device unverified.
- intersects-frustum-fix/ — guard for Leo's local `A.intersectsFrustum is not a function` (mixed three versions; project pins three 0.160.0). Patch + check (9 PASS locally). NOT in Live. `live-current/package.json` now uses registry three/@types/three 0.160.0 exact and a local @hatch/space-sdk stub so `bun install` works outside Muse.
