# Local AI instructions — 3D Office

Read README-LOCAL.md first. You are editing locally on Leo's Omarchy (Arch) machine; Muse Space Live is deployed separately by Leo's Muse (COO) after merge to main.

- Work on a branch, PR into main. Never claim merged = live.
- Run `bun run check:local && bun run build:local` and test the local page before pushing.
- Scene data: `seed/scene-export.json` is the exact Live active scene (805 items). Export with `bun run db:export` only if you changed the scene. Never commit `local/office.db`, `.env`, tokens, quota/tasks/presence/visitor data.
- three is pinned 0.160.0 exact. Do not upgrade or add a second copy.
- Build rules: walls/glass/floors 0/90° only, grid-aligned, catalog size-lock, everything deletable. API is transport only.
- `local/` and `stubs/` are local-only; do not ship them as Muse host features.
