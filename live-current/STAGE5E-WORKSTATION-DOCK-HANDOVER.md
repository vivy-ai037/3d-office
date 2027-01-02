# Stage 5E — temporary workstation docking
Parent: Stage 5D (80cee21). This applies to dynamic NPC employees (F_Staff / M_Staff, standard and lite), not the existing CEO/COO/Vivy animation controllers.

## Behaviour
- Reserve real chair and served desk, walk to the chair approach, sit, slide chair and actor together towards the calibrated keyboard, type with reach-aware arm IK and small forward lean, slide back, stand and release.
- Motion is runtime-only: `bmItemGroup(item).position` is updated relative to the saved item position; never mutate `bmItems`, scene exports, database, or API. Build mode, scene edits, seat removal, and actor removal release reservations and restore the original visual transform. A blocked or unreachable keyboard uses the existing seated reading fallback.
- Conservative swept-rectangle collision check against other furniture and temporary reservations. The original chair collider remains reserved for the exit. Reservations include the desk lock, shared with existing characters; they are local to this client simulation, not distributed locks.
- Slide ~0.85 s each way (reduced motion ~0.25 s). Existing 350 ms collider cache, staggered planning and LOD budgets retained. No additional runtime GLB downloads.
- `workstationAnchors.js` stores measured desk-local keyboard and monitor anchors and parking offsets for workstation, PC desk and executive desk. Coordinates are metres, desk +Z toward chair. Monitor anchor is metadata for future gaze work, not an eye-tracking solver. Only standard builder office-chair assets dock. Built-in/procedural chairs/desks and lounges do not.

## Validation
- Actual production GLB vertex bounds: chair seat approximately 0.549 m; armrest extends 0.229 m toward desk; desktop fronts 0.46/0.46/0.50 m. Calibrated near-key rows and wrist clearance, not arbitrary reach.
- Four actual employee model variants (female/male, standard/lite), three desk types each: 12 typing target checks passed, wrist target error < 0.04 m. Contact, floor penetration, unreachable target, two-actor lifecycle, reverse slide before manual move, deleted-seat cleanup, hero lock, and visual-only restoration checks passed.
- Read-only 616-item Harbor HQ V2 seed: 13/13 work seats individually reachable and dockable from [3,0]; 10 simultaneous reservations in tested order due to conservative collision/lock rules. Typical keyboard target goes from 1.165 m to 0.385 m forward of avatar root.
- Preview uses actual workstation, chair and employee GLBs in an isolated Three.js scene. Feet can remain slightly above floor at the calibrated cushion height (short stylized legs); no bone scaling. The preview is not a screenshot of the production app. Full Bun build/browser integration must still be verified on the deployment.
- No seed, database, or GLB binary changes.

## Muse/local rollout
Pull the existing integration branch. Preserve local scene-export changes and office.db; do not force seed import. Run `bun run check:local` and `bun run build:local`. Restart existing local processes if required (do not launch duplicate listeners). In the Office, add NPC employees and watch them enter/leave a work seat. Check that build mode shows saved furniture positions again. Test custom dense layouts for blocked docks; adjust anchors only after measuring the actual GLB variants. Do not animate saved coordinates.
