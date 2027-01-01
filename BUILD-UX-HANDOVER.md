# 3D Office — 建造 UX / Continuous Ghost Handover
Base: GitHub main 5a3aa2ff02252ca3132ffd49a805ccd5a7132468 (live-current only).

## Scope
- Continuous ghost (default): desktop click/E/Enter places one piece; ghost follows cursor for another. Touch confirms one piece then previews nearby valid cell, or remains pending if none found. Toggle 「連續 ✓ / 單次」; Escape/right click/tap Cancel ends preview. Switching catalogue replaces it. Same-position duplicate prevention; no automatic commitment or API request.
- Duplicate now opens ghost with source size/rotation/style and label, never copies seat ownership or wall attachments. Undo/redo one step per confirmed edit.
- Catalogue: search by name/type/style, no reset of scroll on each placement, readable card names and stable save status. On small landscape phones search lives inside expanded drawer.
- Mouse direct drag for non-ground furniture; touch long press (320ms) or selected-piece drag. Empty/ground drag still controls camera; right/middle/Shift-left pan; two fingers pan/pinch. T plan, R/Q rotate, Ctrl+D preview duplicate, Ctrl+Z/Y undo/redo.
- Single-object magnetic alignment with nearby same-kind furniture, existing wall anchors and 0.5m grid; no multi-select, batch move, furniture presets.
- Move ordinary non-batched, non-structure furniture visually during drag and rebuild layout on release. Batched props, ground/room/structure retain existing safe refresh path. Skip unchanged grid moves. No new server writes.
- Route check on selected interactable furniture: current positions of CEO/COO/Vivy, existing A* grid to approach point, colored dashed route overlays, warnings when unreachable. This is a grid estimate, not a guarantee of animation or dynamically moving actors; overlays clear on scene edits.

## Integration
This branch touches only client scene/camera/CSS and test/handover files, no live DB, seed, actors, assets, or server actions.
Review PR against main, resolve conflicts with any newer Muse sync; run native builder after merge. Do not use older R3 exports or replace live scene data. This source change is not a deployed Muse build.

## Acceptance
1. On desktop pick a chair, place 5 separated chairs without selecting catalogue again, rotate before next placement, confirm counts increment one per click, undo/redo one step, Escape cancels ghost only.
2. On phone/tablet repeat using Confirm; drag preview, pinch/rotate view, cancel, test single mode and invalid overlap. Confirm on a blocked cell never adds object.
3. Test doors/windows on separate walls and failure cases; ensure duplicate does not clone opening attachments.
4. Search labels/category (clear search), switch tab, inspect cards at 375x667/390x844/768x1024/1659x1195. Confirm no obstruction or missing name.
5. Long press and move unselected furniture on touch; pan using empty floor and 2 fingers. Direct drag desktop and Shift/right pan. Compare before/after frame cost on dense office; ensure batched assets and lamps, shadows, chairs, doors still reconcile after release.
6. Route check open vs enclosed seat; colored lines should disappear on selection/layout change.
7. Save/exit with ghost active, refresh, verify only already-confirmed furniture is persisted. Use a copy of office for QA.

## Local checks
Syntax checked scene and camera with Node. check-build-ux.mjs isolated preview/routing and wiring asserts, no WebGL/Muse available to this checkout. Full real-device acceptance and native Muse build still required.
Server-side shared editor revision checking and region locking are deliberately not changed by this client patch; those need separate API/schema design with Muse (concurrent edits can otherwise cause silent overwrites).
