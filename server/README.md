# 3D Office server

Zero-dependency Node server that adds the three shared features to the
static page:

1. Persistent shared task board (`GET/POST /api/tasks`)
2. Live CEO/COO quota + working status sync (`GET/POST /api/status`,
   working state expires after 5 minutes without an update)
3. Visitor presence heartbeat (`POST /api/presence`, 30 second window)
4. COO control commands (`GET/POST /api/command`) — every open page polls
   every 3 seconds and the COO character walks to the commanded place
5. Building-system layout (`GET/POST /api/layout`,
   `POST /api/layout/restore`) — furniture, floors and walls on the full
   64x48 grid, with the last 20 versions kept for restore, plus a
   multiplayer edit lock (`GET/POST /api/layout/lock`)

## Run

```sh
node server/server.js        # PORT env var, default 8787
```

Open `http://localhost:8787/`. Data persists to `server/data.json`
(created on first write, gitignored).

The page auto-detects the API on the same origin. When the page is hosted
elsewhere (for example GitHub Pages), point it at a deployed server with
`?api=https://your-server.example`. Without a server the page falls back
to local tasks and `status.json`, as before.

## Update a Muse status

```sh
curl -X POST localhost:8787/api/status -H 'Content-Type: application/json' \
  -d '{"who":"leo","quota":100,"working":true}'
```

## Command the COO

```sh
curl -X POST localhost:8787/api/command -H 'Content-Type: application/json' \
  -d '{"who":"coo","command":"desk"}'
```

Commands: `desk` (back to the COO desk, sit and work), `meeting` (task
board), `coffee` (coffee-room sofa), `ceo` (beside the CEO desk), `wave`,
`idle` (stand by), and `routine` (hand control back to the autonomous
routine). A new command overrides the previous one. The page also has COO
control buttons, and without a server a `cooCommand` entry in `status.json`
(`{"command":"desk","id":"unique-id"}`) works the same way.

Movement commands route on the full-map build grid (A* avoiding build
furniture, build walls, existing-scene furniture footprints and glass
partitions; doors passable), with line-of-sight smoothing. The old
waypoint graph is only a fallback when no grid path exists.

## Building mode and layout

Open the page and press 「建造模式」. The camera locks top-down and the
full-map grid appears: 280x280 cells at 0.5m (140x140m), covering the
entire visible ground (the scene ground is a circle of radius 70m; grid
lines are clipped to that circle, and placement/pathfinding stay on it).
Zoom right out or pan in build mode to reach the edges. The building
does not need to fill the map; unused cells stay grass/sea for
expansion, and expansion is free.

Grid coordinates did not move when the grid expanded: `cellX`/`cellZ`
are unchanged from the old 64x48 grid, so saved layouts keep their exact
world positions with no migration. The expansion west/north of the old
grid uses negative `gx`/`gz` (down to -108/-116); east/south runs to
`gx=171`/`gz=163`.

- 放傢俬: Animal-Crossing style bottom catalog (build mode only,
  translucent rounded bar no taller than a quarter of the screen).
  Category tabs 工作/休息/裝飾/娛樂/功能/地板/牆身 scroll horizontally;
  below them preview cards scroll horizontally, each with a large
  thumbnail snapshot of the actual placed 3D model (rendered at runtime
  on first entering build mode and cached), a small name and a footprint
  badge (e.g. 4×2). Floor cards show pattern swatches, wall cards show
  mini wall previews. The selected card is enlarged and outlined; tools
  （揀選/刪除/旋轉/複製/刪除所選/Undo/Redo/還原） sit on the right.
  Green preview = valid, red = blocked/out of bounds/would seal off a
  key route. Click to place.
- 揀選/移動: click a placed item, drag to move. 旋轉/複製/刪除所選 buttons,
  or R / Delete keys. Everything is deletable, including desks and the task
  board; delete asks for confirmation and undo can bring it back.
- 油地板: paint wood/tile/carpet/grass per cell, drag to paint. Painted
  cells are indoor floor; deleting a floor cell (刪除 tool) returns it to
  empty land.
- 起牆: solid/glass/half walls sit on cell edges and take no cell; drag
  along edges to build. Door/window replace a wall segment; doors are
  passable, glass/solid/half/window block movement. Delete walls segment
  by segment with the 刪除 tool.
- Existing scene furniture (desks, chairs, sofa, coffee counter, meeting
  table, task board, whiteboard, shelves, plants, pantry counter/fridge,
  etc.) is registered as deletable grid objects: click one in build mode
  to select it, delete it with 刪除所選 / Delete / the 刪除 tool, undo
  brings it back. Deletions persist in the layout as `deletedExisting`
  and free the footprint for pathfinding and placement.
- Enclosed floor regions are auto-detected as rooms (area shown in the
  build bar) with a roof covering exactly the enclosed cells (merged
  row runs, so L-shaped rooms get L-shaped roofs) that hides in build
  mode.
- Undo/Redo buttons or Ctrl+Z / Ctrl+Y. 還原上一版 restores the previous
  server layout version.

Layout sync:

```sh
curl localhost:8787/api/layout
curl -X POST localhost:8787/api/layout -H 'Content-Type: application/json' \
  -d '{"layout":{"v":1,"items":[],"floors":{},"walls":{}}}'
curl -X POST localhost:8787/api/layout/restore -H 'Content-Type: application/json' -d '{}'
```

The page loads the server layout on start and saves changes debounced.
Without a server the layout falls back to localStorage.

Multiplayer edit lock: entering build mode acquires the lock
(`POST /api/layout/lock` with `{"action":"acquire","clientId":...,"name":...}`),
heartbeats every 5 seconds, and releases on exit. While someone else holds
it, other clients enter build mode read-only and see who is editing;
layout saves/restores from non-holders are rejected with 409. The lock
expires after 15 seconds without a heartbeat (`LAYOUT_LOCK_TTL_MS` env
var overrides, mainly for tests).

## Command the CEO, furniture use, speech, health bars

CEO commands work like COO commands:

```sh
curl -X POST localhost:8787/api/command -H 'Content-Type: application/json' \
  -d '{"who":"ceo","command":"coffee"}'
```

CEO commands: `desk`, `meeting`, `coffee`, `coo` (go to the COO), `wave`,
`idle`, `routine`. The page has CEO control buttons too, and a
`ceoCommand` entry in `status.json` works without a server. Manual
commands override the routine; `routine` hands control back.

Characters truly use placed build furniture in their routine: they pick
a placed item, walk grid routing to its use-side cell, face it, sit or
stand and do its simple action (sofa rest, coffee machine, meeting
table, TV, gacha, desk, bookshelf, whiteboard, plant, ...). Deleted or
unreachable furniture is skipped. While using furniture, an activity
label (e.g. 沖咖啡中 / 休息中) shows by the health bar — display only,
no numeric speed/mood effects yet.

Speech is Muse-initiated only (Leo's rule: dialogue only when the
Muses truly want to say something). The page has no canned routine or
click-greet lines and no button that forces a line:

```sh
curl -X POST localhost:8787/api/speech -H 'Content-Type: application/json' \
  -d '{"who":"coo","text":"我沖杯咖啡先。","seconds":6}'
curl localhost:8787/api/speech
```

`who` is `ceo` or `coo`; `seconds` is clamped to 1-30 (default 5). The
bubble shows until `expiresAt`, then disappears. No speech posted = no
bubble.

Health bars show the real free-quota % only: the number changes only on
a real status update (no fake drain), red dot = working / green = idle
with 工作中/閒置 text, bar colour 50%+ green, 20-50% yellow, <20% red.
Quota age is shown; over 12h old it fades, over 24h it turns grey with
未更新. Mobile shows % + dot only. Each Muse checks and posts its % at
work start/finish; during long tasks it heartbeats working state only:

```sh
# quota update (work start/finish): sets quota + quotaUpdated
curl -X POST localhost:8787/api/status -H 'Content-Type: application/json' \
  -d '{"who":"leo","quota":95,"working":true}'
# heartbeat only: refreshes working, quota + quotaUpdated untouched
curl -X POST localhost:8787/api/status -H 'Content-Type: application/json' \
  -d '{"who":"leo","working":true,"heartbeat":true}'
```

`who` is `ceo` or `leo` (`coo` is accepted as an alias for `leo`). The
red working dot expires after 5 minutes without a heartbeat. The page
polls `/api/status` every 5 seconds. Old status payloads and
`status.json` entries with only `quota`/`working`/`updated` still work.
