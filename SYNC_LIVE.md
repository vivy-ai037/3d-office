# Live → GitHub sync status

As of 2026-12-28, the Muse-hosted Live space was newer than GitHub `main`
(Leo PRs up to #8). This file records what was ported in the 2026-12-28 sync
so Hermes/Leo cloning this repo know the true state. Do not treat
"documented only" items below as synced.

## Synced in code in this change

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
  items from Leo's PRs).

## Still Live-only / documented only (NOT synced in code)

- Trees in the build catalog (add/delete tree type) and any further
  Live-only catalog items: not ported. The catalog/scene live inside the
  module scope of the large single-file `index.html`; adding a new 3D
  item type safely needs a local checkout + visual test, not a web-editor
  patch.
- New furniture spawning exactly at camera centre, highlighted/selected:
  not verified/ported for the same module-scope reason. Existing spawn
  behaviour is unchanged.
- ECS core for build furniture + CEO/COO transforms: not ported; too
  large/risky to do blind in the web editor without breaking the scene.
  Needs a local refactor with tests.
- CEO Animal Crossing lucky-cat character improvements: not ported;
  needs the Live asset/scene code and visual checking.

## Notes

- Small scoped additive edits only; Leo's merged work is preserved.
- Public repo: no secrets, tokens, keys or `.env` were added.
