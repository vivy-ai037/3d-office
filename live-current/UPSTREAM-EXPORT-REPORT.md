# Export report — live-current sync 2026-12-30

- Source: Leo-hosted Live `3d-office-live-leo`, v47 baseline source.
- Target: `vivy-ai037/3d-office`, branch `live-sync-20261230` from
  `main` @ `2d2183c`, PR into `main` (builder does not merge).
- Active scene: 11 公司辦公室v9香港凹凸 — **800 items**
  (800 visible, 12 lamps `v9-lamp-01..12`),
  exported via `getLayout`; people/tasks via `getState`.
- Files in snapshot: 77 (incl. this report, MANIFEST.json,
  SHA256SUMS.txt), 9,689,007 bytes before those three meta files.
- Binaries not pushed: see MANIFEST.json `binariesNotPushed`
  (CEO/COO GLBs already in repo identical; Vivy 1024 GLB bytes carried
  as gzip+base64 text; 28MB original deliberately excluded).
- Stale `coo-vroid-data.ts` overwritten with a tombstone (snapshot
  push cannot delete).
- No secrets/.env/tokens included; `app.db`, build output, audits and
  backups excluded. Branch `coo-models-20261229-0423` untouched.
- Queued/unverified items labelled in README.md (tex-v15, chair-click
  panel, desktop camera, compact sync panel: code present in this
  snapshot, real-device confirmation outstanding).
