# @hatch/space-sdk local stub

Platform-provided on Muse (not a public npm package). This stub is the local substitute so `bun install` works outside Muse: `three`/`@types/three` are pinned to registry `0.160.0` exact in `../../package.json`, and `@hatch/space-sdk` points here (`file:./stubs/space-sdk`, a relative path inside the repo). The stub covers the imported surface (`defineAction`, `z`, `Ctx`, `ActionsModule`, `createActionClient`, `spaceQueryClient`, `useSpaceViewer`) but provides no host DB/auth/action routing; do not ship it back into the Muse Space, where the real SDK is supplied.
