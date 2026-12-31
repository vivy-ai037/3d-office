# Pending Live batch (2026-12-31)

These items are prepared and checked locally but are NOT in the Leo-hosted Live (3d-office-live-leo, v67 at time of writing). Leo asked to push them to GitHub first and enter Live later in one batch update. (The first five items reached main via PR #12 merge c1cd422; that merge did not enter Live.)

- build-camera-preserve/ — entering/leaving build mode no longer resets the camera. Patch + check (9/9 PASS locally).
- character-behaviour/ — desk-first rhythm (desk 66% + think 12%, pantry 9%, rest 8%, stand 5%), staggered departures, typing layers, seeded route jitter; no autonomous meeting-room trips. Patch + check (20/20 PASS locally).
- furniture-interaction/ — click furniture outside build mode for a card, send CEO/COO/Vivy to use it, chair ownership CEO/COO/Vivy/public saved with scene, lamp/door manual toggle. Patch + check (44/44 PASS locally). Cross-page sync and mushroom-lamp toggle not done.
- near-wall-distance-opacity/ — near-wall fade by camera distance: <=12m 20%, 20m 50%, >=32m 100%. Patch + check (11/11 PASS locally).
- task-system/ — Vivy's offline task-system MVP core (schema, state machine, WIP, dependency gate, evidence+reviewer for done, event log) with tests. Not connected to Live; needs real roster/permissions/coordinates/host DB data before integration.
- seat-anchor-fix/ — characters still overlapped chairs on Leo's device: old seatLift pushed down (-0.10) and calibration ignored Live 1.75m scaling. Per-character buttY calibration, lift up (CEO +0.31 / COO +0.23 / Vivy +0.50 on office chair), forward anchor so backs clear backrests. Patch + check (64 checks PASS locally) + render script. Compare render PNG is binary and not in this push; it stays in the local workspace.

Base: patches were prepared against the live-sync-20261231 snapshot. Rebase/recheck against current Live before applying. Real-device verification is Leo's refresh after the batch enters Live; not claimed here.

Not included: sofa 2D design (awaiting Leo approval, binary image), and Live v66/v67 contents (toilet-sign pivot, chair facing, wall GLBs) which are already in Live but not yet synced to GitHub.
