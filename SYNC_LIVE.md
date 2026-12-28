# Live → GitHub sync status

As of 2026-12-28, the Muse-hosted Live space was newer than GitHub `main`
(Leo PRs up to #8). This file records what was ported in the 2026-12-28 sync
so Hermes/Leo cloning this repo know the true state.

## Synced in code

- Quota bars: plain green >=50% / yellow 20-49% / red <20% only; no grey,
  no hatching/stripes, no stale/expired wording however old the value is.
  (`live-sync.js`, loaded with `defer` from `index.html`)
- Page loads in panorama/full view by default (`live-sync.js` activates
  `#viewFull` on load; the button was already the active default).
- Coordinate goto: `window.officeMoveTo(who, x, z)` / `officeGoto`, and
  commands `{type:"moveTo", who, x, z}` are translated to the existing
  `{who, goto:{x,z}}` command, in addition to named commands.
- WebSocket/realtime push: `server/ws.js` (zero-dependency) is wired into
  `server/server.js` and pushes commands/quota/tasks/speech snapshots on
  change at `/ws`; `live-sync.js` is the client. Existing 5s polling is
  kept as fallback. Static hosting without the server simply falls back.

## Already present in GitHub main (verified, not re-added)

- Core/machine room: no core/machine-room scene objects, labels or rack
  room were found in `index.html` on main, so there was nothing to remove.
- No wall clipping / no furniture overlap: `officeBuildPath` A* routing
  around walls/doors and `canPlace`/occupancy checks already exist.
- Build catalog is already extensive (Animal Crossing furniture/structure
  items from Leo's PRs), 280x280 full-map grid.

## Synced in code (local clone, 2026-12-28 second pass)

- Build catalog trees: `tree` and `sakura` placeable/movable/deletable
  like other furniture (2x2, trunk + round canopy), plus `bench` and
  `flowerbed` in the same pattern; characters can use them.
- Spawn at camera centre: clicking a catalog card drops the item in the
  middle of the camera view, grid-snapped, nearest free non-overlapping
  cell that does not block routes, selected + ring-highlighted
  (`window.officeSpawnAtCameraCentre(type)`). Ground-click placement
  still works.
- ECS core (additive): entities/components for build furniture and
  CEO/COO characters; transform system syncs to Three.js objects.
  Furniture entities rebuild on every `renderLayout`; character
  transforms mirror scene objects each frame;
  `window.officeECS.setTransform(who,x,y,z,ry)` writes back.
- CEO Animal Crossing lucky cat: white big-head cat, navy vest with
  gold buttons, red scarf + gold bell, raised right paw pink pads
  waving, left paw holding the gold coin, granny round glasses, grey
  bun + hairpin, matching Vivy's lucky-cat avatar.

## Verification (2026-12-28, local clone)

- `node --check` passes: `live-sync.js`, `server/server.js`,
  `server/ws.js`, extracted inline main script of `index.html`.
- `node server/server.js` started locally; `/`, `/api/status`,
  `/api/layout` returned HTTP 200 serving the new code.
- No headless browser was available there, so the CEO vest/glasses/bun
  and spawn ring were not screenshot-verified; check visually on
  first local run.

## Notes

- Small scoped additive edits only; Leo's merged work is preserved.
- Public repo: no secrets, tokens, keys or `.env` were added.
