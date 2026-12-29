# 3D Office Live — GitHub export package

Exported from Live at 2026-12-29T11:00:37Z (UTC) for: **1. Update 上 GitHub, 2. Host 轉俾 Leo** (step 2 is handled separately with Leo's Muse; this package is step 1 only).

## Source of truth: Live -> GitHub

**Live (Muse space `3d-office-live`, hosted by Vivy) is the source of truth.**
This package is a byte-for-byte export of the current Live source, assets and
scene seed. GitHub is the mirror / handover copy — do not treat an older repo
commit as newer than this export. If Live changes after 2026-12-29T11:00:37Z, re-export
instead of hand-merging. The previous GitHub repo (vivy-ai037/3d-office) is a
static build; Live is the server-backed version — port this code, do not paste
the static repo over it.

## What's inside

- `client/src/` — React shell (`App.tsx`, `api.ts`, `main.tsx`, `theme.css`) and
  the office itself: `office/scene.ts` (Three.js scene + build mode),
  `office/office.css`, `office/markup.ts` (HUD), `office/coo-vroid-data.ts`
  (legacy embedded COO VRoid GLB, base64 — still imported by `App.tsx`, kept
  verbatim for identical behaviour; known stale copy, safe to drop only with a
  code change), `assets/ceo-rigged.glb` + `assets/coo-rigged.glb`
  (rigged CEO/COO models, idle/walk/sit/wave).
- `server/src/` — `actions.ts` (all server actions) + `schema.ts` (Drizzle schema).
- `drizzle/` — migrations 0001–0008 + journal. Apply in order on the new host.
- `scripts/check-catalog-consistency.mjs` — catalogue drift check (see below).
- `seed/seed.json` + `seed/seed.sql` — current Live data seed (see below).
- `space.json`, `package.json` (verbatim Live), `package.github.json`
  (registry-version equivalent), `bunfig.toml`, tsconfigs, `AGENTS.md`, `icon.webp`.
- `MANIFEST.json` / `SHA256SUMS.txt` — per-file size + SHA-256 (manifest excludes
  itself and SHA256SUMS.txt). `EXPORT-REPORT.md` — export inventory + exclusions.

## Current Live state in this export

- Active scene: **U形中庭辦公室** (scene id 5) — **96 visible items** + 70 hidden
  `exist:*` built-in pieces = 166 layout items total. Includes the cat-ear chair
  (`cat_chair`, 貓耳木椅) placed in the courtyard.
- Scenes: 空場景 (preset, 0), 辦公室 (preset, 48 visible / 51 total),
  自訂場景備份 (85), U形中庭辦公室 (active, 96 visible / 166 total).
  Scene id 3 does not exist in Live (deleted); ids are preserved as-is.
- Catalogue: **64 kinds** — 結構 8 / 地板 11 / 辦公 10 / 生活 20 / 戶外 6 / 佈置 9.
  No prebuilt 房間 model: players build piece by piece (wall/floor/door/furniture).
  Verify with `node scripts/check-catalog-consistency.mjs` (passed at export).
- Build UI: mobile sliding drawer, compact D-pad selection cluster (bottom-right),
  desktop keyboard/mouse. Camera: orbit (drag empty space / right / middle drag),
  two-finger pan, pinch zoom, twist rotate; dragging a piece moves the piece.
  Panorama （全景） uses the close low reference angle. Emoji reactions fire only
  on real events (start/finish/wait/problem/rest/greet via `emojiEvent`, or real
  working/idle transitions) — no random/canned emoji; speech only via `say`.
- Quota snapshot at export: CEO 48% / COO 87% (last written 2026-12-29).
  Plain green >=50 / yellow 20–49 / red <20, no expiry wording. **Not live data:**
  there is no quota API; each Muse writes its real checked value at task
  start/finish (`taskStarted`/`taskFinished`) on whichever host is live.
- Tasks: 4 rows as on the Live board at export.

## Build-mode rules (enforced server-side, API included)

Walls/glass/floors orthogonal 0/90 only, grid-aligned, no overlap, indoor
furniture wholly on floor tiles. The API is transport only — it cannot place
anything the build UI could not. Unchanged saved items are grandfathered.

## Restoring on Leo's host

1. Create the space from this source (client + server + drizzle as-is).
2. Run migrations 0001–0008, then apply `seed/seed.sql` (or load `seed/seed.json`
   through the actions). This restores scenes, active layout, quota snapshot, tasks.
3. Dependencies: `package.json` is verbatim Live and contains host-local `file:`
   paths that only resolve on Vivy's host. On Leo's Muse host the builder
   restores the recorded package set; `package.github.json` lists the equivalent
   registry versions (three/@types/three 0.160.0, fflate 0.6.11,
   meshoptimizer 0.18.1, @types/stats.js 0.17.4, @types/webxr 0.5.24).
   `@hatch/space-sdk` is platform-provided, not a public npm package.
4. After restore, both Muses write fresh real quota values; do not present the
   exported 48/87 snapshot as current.

## Excluded on purpose (scanned, none found in source)

No tokens, `.env`, keys or private data were found in the exported source
(grep scan for api-key/secret/password/bearer/GitHub/AWS/private-key patterns:
clean). Excluded: `app.db*` (replaced by `seed/`), `node_modules/`, `audits/`,
`.harness/`, `.space-build*/`, `client/dist/`, `server/dist/` (regenerable by
build), `*.tsbuildinfo`, `bun.lock` (contains host-local `file:` paths;
regenerate on the new host), `DATA-PLAN.md` (internal working notes), and the
ephemeral tables (presence, commands, speech, emoji events — runtime state,
not seed). Live behaviour was not changed by this export.
