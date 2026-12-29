# Export report — 3D Office Live -> GitHub package

Exported 2026-12-29T11:00:37Z UTC from Live space `3d-office-live`. Live behaviour unchanged (read-only export).

## Seed counts

- Active scene U形中庭辦公室 (id 5): 96 visible + 70 hidden = 166 items
- Scene 空場景 (id 1, preset): 0 visible / 0 total
- Scene 辦公室 (id 2, preset): 48 visible / 51 total
- Scene 自訂場景備份 (id 4): 85 visible / 85 total
- Scene U形中庭辦公室 (id 5): 96 visible / 166 total
- People/quota snapshot: ceo 48% working=True updated 2026-12-29T07:04:59.298Z, coo 87% working=True updated 2026-12-29T07:05:39.463Z
- Tasks: 4 rows

## Cannot export / not portable

- `@hatch/space-sdk` (0.21.1): platform-provided by the Muse space host, not a public npm package.
- `package.json` `file:` dependency paths (three/@types/three/fflate/meshoptimizer/@types/* tarballs under the current host): verbatim for fidelity; use `package.github.json` registry versions or the new host's recorded package set.
- `bun.lock`: excluded (host-local paths); regenerate on the new host.
- Live quota: no live API exists; seed carries the last written snapshot only (CEO 48 / COO 87).
- Ephemeral runtime state (presence, command/speech/emoji history): excluded by design, not seed.
- `icon.webp` is included as a file, but the shell owns icon selection on each host.
- Built bundles (`client/dist`, `server/dist`): excluded, regenerable from source by the host build.

## Files (path, bytes, sha256)

- `.gitignore` — 142 bytes — `44de679d6e708149fc0bf0048f14700368b6f23a241b8250188f8f1ef5e66063`
- `AGENTS.md` — 1068 bytes — `91dcc9f60559d38057b72738fa0e666e8a43f96b522bc50c21065813b32fd194`
- `README.md` — 5302 bytes — `8521e42134c54b4e11ba1d5c08fa065af54ab3e3b885332fec9c880238dec27b`
- `bunfig.toml` — 497 bytes — `77c99038fe2cbbdb274e3b324fc20cd0a02a3d3c1db2674d8703e0d2c8b7145e`
- `client/build.mjs` — 361 bytes — `e828666e5d505cbc481c7ddddd0d16000832fc26faf4177f3e312db2fdf1c4cc`
- `client/index.html` — 600 bytes — `241a08924f2ea79533897fe0c4ddec5491fa686fe3cb9b8d1eb279d4fe3ba88d`
- `client/src/App.tsx` — 11508 bytes — `236814b7a99bbc02971af1844591e66069f9b97e3977b894fed8ae4906821537`
- `client/src/api.ts` — 935 bytes — `b37eff4d0ae161ae983d7fe49eab48f352dd64b832deb93d6298d7e689885f69`
- `client/src/assets/ceo-rigged.glb` — 3305692 bytes — `aa35b7481dbf589d15f9891ad7f958d9311518ddda0a061eca33f4e6fad79cd7`
- `client/src/assets/coo-rigged.glb` — 3311340 bytes — `da926ed447bc36184b5553a7b99aed675831b56237c9a1d80cab3c37989362da`
- `client/src/globals.d.ts` — 94 bytes — `19739695db8dc476ccf1c771aa8737ed0545d7e7b215b95e958af23d866c33cb`
- `client/src/main.tsx` — 1151 bytes — `300d8cb852036ce595743f0941fe91a34f16714730d40718ff6712e6d9253b2a`
- `client/src/office/coo-vroid-data.ts` — 3466537 bytes — `47892cba02a3e6b65b043f3422ff1f5dcd01da13f2ffae2b5d1c437ef24c963b`
- `client/src/office/markup.ts` — 13663 bytes — `b3475435f5ac68b44a93e08319f832559d31debaa1ea16b42a87d0b861c36ae2`
- `client/src/office/office.css` — 62316 bytes — `4c40dd659a15195288cf63b145aa650ba7ec8f5702b6fca0c97068431410b87c`
- `client/src/office/scene.ts` — 349964 bytes — `e5ba30a0dbb72d8859939c65032c8af03708954fd51076e40ed420d9a25b7ea0`
- `client/src/theme.css` — 1750 bytes — `6c2188d7ad6e2a67350cdd779e1df30e703ed1a97673ce4c526de2275b1c84d4`
- `client/tsconfig.json` — 430 bytes — `d9cc6609a832013b9cdb0d81c0c997a426e20b94c93fee3fa1472916bb42c971`
- `drizzle/0001_initial.sql` — 265 bytes — `9d0ce3a4104592ad945fa542a9a987544fd27f214e2214f15af1b9d1c38ea8f4`
- `drizzle/0002_office_server_state.sql` — 585 bytes — `4d29ff0db230304f9079407a8405dea68e70776531ff6ccc631968b2d9d397eb`
- `drizzle/0003_add_layout_table.sql` — 103 bytes — `943c9e088bf92dc79c9a9f8eabd2327a5adc80e1606ecaa1649dee003db0bba7`
- `drizzle/0004_add_coo_command_table.sql` — 140 bytes — `6d436fb3fe8d41d050347a8f4ab72cfdb86dbed52663dcf238088519e5bc7d05`
- `drizzle/0005_char_commands_and_speech.sql` — 319 bytes — `363752a6600f4b41b28b41dd9127e14ab9f397e05f6f3eb8449a38b2df1368cb`
- `drizzle/0006_char_command_coordinates.sql` — 115 bytes — `93d6e73835cca313a24acf54becddd4ba15ec4599729ff543390bf70628a43b6`
- `drizzle/0007_add_scenes_table.sql` — 316 bytes — `e584cc77f9e37715ddbdfba9038c0783c790d7a3c0ce41e708567e565c9cf639`
- `drizzle/0008_add_emoji_events_table.sql` — 145 bytes — `a2e5ff02e4b25b6479a9c4f4a999c2816e5efbfe6ab03f5c8e0f865600dc1386`
- `drizzle/meta/_journal.json` — 1236 bytes — `a51946558acb11251ed5badb139aebf34ab483094a6644c2f1ba4690c520a323`
- `icon.webp` — 24952 bytes — `f6136882d4f0c6beca8d822b55adc8b515a96cf084259eed1858b85682b134f8`
- `package.github.json` — 1201 bytes — `e84c55ca3b265f2ea69f773445895046919310f45945aeb7e49f89c9ccd4c93d`
- `package.json` — 2214 bytes — `29322924fe43ea52675e13c0183293bedf057159d2de0345a74c5f2d795af709`
- `scripts/check-catalog-consistency.mjs` — 3554 bytes — `647c7fd20259999090090cf1bad89f8e60373e29a1d916a55504269b864c75d9`
- `seed/seed.json` — 121657 bytes — `61736739cb75184a878d3702d7dc7b5dcafe48eb7970afa67f262f31c0eef9e0`
- `seed/seed.sql` — 69367 bytes — `b9d3a02e7218a560b6d320efd90bf8188a51ba54ac01d91ffd7b9dacfc2becce`
- `server/src/actions.ts` — 62512 bytes — `8846ab7740a06c0ef8a8b4e33960dfe6a91b63849b8148f7f7711505104c87c5`
- `server/src/schema.ts` — 5210 bytes — `eee8f408f15adaa04135c583c8f2095704ded293e6f9b4ec2934aa7cb1bb9dab`
- `server/tsconfig.json` — 343 bytes — `5698f6c130a85287640ab69e8ea859d49aba21266333a68494afc52e92c335a5`
- `space.json` — 233 bytes — `254d43551e3b758e32a007113fbc0a7f2ed9cef3e94e42fccff3047aeb20c086`
- `tsconfig.base.json` — 635 bytes — `1000b5fb48cee172a53a1ad37c821330b3f48b227f4fc580070b393e1d80ba1f`

`MANIFEST.json`, `SHA256SUMS.txt` and this report's own hash are listed in MANIFEST.json (a file cannot hash itself).
