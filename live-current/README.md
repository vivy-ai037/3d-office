> **R3 資源庫及渲染版** 見 [R3-HANDOVER.md](R3-HANDOVER.md)。以 R2 4915c50 為基準。

> **Leo 擴充版** 請先看 [HANDOVER.md](HANDOVER.md) 和 [CHANGES.md](CHANGES.md)。下文為上游歷史快照，原有清單及報告已加 UPSTREAM- 前綴。此版另加 0011，勿向 Live 匯入 seed。

# 3D Office Live — current source (live-current)

Snapshot of the Leo-hosted Live Space **3D Office Live Leo**
(`3d-office-live-leo`), synced 2026-12-30 on branch `live-sync-20261230`
for review/merge into `main`. This replaces the 2026-12-29 package that
was previously in `live-current/`. The Live Space itself is the running
copy; this tree is its source + seed export, not a separate deployment.

## What's here

- `client/` — React client; the 3D office lives in `client/src/office/`
  (`scene.ts`, `catalog.ts`, `seats.ts`, `actors.ts`, `markup.ts`,
  `office.css`). CEO/COO GLBs ship embedded as gzip+base64 text in
  `client/src/assets/{ceo,coo}-rigged-data.ts`; dock avatars as data URIs
  in `avatars-data.ts`.
- `server/` — typed actions + schema. Vivy's GLB (1024-texture version,
  1,822,340 bytes) ships as gzip+base64 text in
  `server/src/assets/vivy-data-0.ts` and reaches the page via the
  `getVivyGlbChunk` action.
- `drizzle/` — migrations 0001–0010.
- `scripts/` — deterministic check scripts (`check-*.mjs`,
  `measure-wall-gaps.mjs`, `convert-vivy-textures-1024.py`).
- `seed/` — exported data snapshot: `seed.json` / `seed.sql` /
  `active-scene-11.json`. Active scene **11 公司辦公室v9香港凹凸,
  800 items** (787 + 12 lamps `v9-lamp-01..12` + 1 sealing pillar,
  wall unfilled 0), summaries for all 10 saved scenes, people/tasks
  snapshot. Non-active scene snapshots remain in the Live database —
  only their summaries are exported here. Quota values are
  last-written snapshots, not live readings.
- `DATA-PLAN.md` — provenance/change log for every Live edit round.
- `EXPORT-REPORT.md`, `MANIFEST.json`, `SHA256SUMS.txt` — this sync's
  file list and hashes.

## Characters / binaries

- CEO `ceo-rigged.glb` (3,305,692 B, sha256 `aa35b748…79cd7`) and COO
  `coo-rigged.glb` (3,311,340 B, sha256 `da926ed4…62da`) binaries are
  already in this repo at `live-current/client/src/assets/` (commit
  `2d2183c`) and identical to Live — not re-pushed.
- Vivy `vivy.glb` 1024 version (1,822,340 B, sha256 `2160856b…b689`)
  binary is **not** in this push (snapshot push is UTF-8 text only);
  the identical bytes are recoverable from
  `server/src/assets/vivy-data-0.ts` (gzip+base64). The 28MB
  4096-texture original stays in Live's local `backups/` and is
  deliberately not committed.
- Avatar jpg/webp originals are not pushed; `avatars-data.ts` carries
  them as data URIs. Stale `vivy-part-*.glb` transport parts, `app.db`,
  build output and audit captures are excluded.
- `client/src/office/coo-vroid-data.ts` is a tombstone: the VRoid data
  was deleted from Live on 2026-12-29 and the snapshot push cannot
  delete the stale repo copy, so it is overwritten with a note.

## Status / honest labels

- Chair system (seat ownership, sit animation, main-workstation
  exclusivity), door animation, size lock, real-event emoji/speech,
  quota health bars and the sync panel are in this source as running
  in Live.
- Present in this source snapshot but **real-device confirmation
  outstanding**: tex-v15 character-texture upload hardening,
  click-a-chair interaction panel, desktop pan/rotate/wheel camera,
  and the compact sync panel (person rows + one-line quota rule,
  replacing the verbose panel in Leo's 2026-12-30 screenshot).
  Do not read their presence here as device-verified.
- Untouched by this sync: branch `coo-models-20261229-0423` (pending
  Leo/Vivy decision), Live layout/behaviour (export only).
