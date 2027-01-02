# Phase 4E — GLB structural modules

> Texture artwork and floor resolution were subsequently updated in [Phase 4F](STAGE4F-TEXTURE-HANDOVER.md). The structural contract below still applies.
All 7 build-catalogue wall styles and 11 floor styles now use self-contained GLB bases. Existing style IDs, footprint, item IDs, layout and interaction data are unchanged. No seed, database, API, server asset registry or character changes.

![All eighteen actual GLB models, rendered with Three.js r160](assets/stage4e/preview.jpg)

## Asset contract

- Wall: 2.0 × 2.5 × 0.1 m physical panel, 2 × 0.5 m build footprint.
- Floor: 2 × 0.05 × 2 m tile. Top is 0.05 m above the bottom.
- Each standalone GLB is bottom-pivoted through its node translation. The mesh's local centre is the origin. All have 24 vertices and 12 triangles, with embedded JPEG texture and PBR roughness.
- Wall textures are the original cream-remapped 512 × 640 images baked into the assets. Floors preserve the 256 × 256 existing patterns. Mint glass preserves transparent material. Phase 4D shadows, AO, grain and glass continue to work.
- `assets/stage4e/*.glb` are the portable files. `structureGlbPart*.js` contain identical bytes for Muse's bundling and offline operation, with no external fetch/decode dependency. `structureGlbData.js` is the manifest.

## Runtime

`structureGlbs.js` reads the deliberately restricted generated GLB format synchronously and caches shared geometry, texture URI and PBR properties by style. It is not a replacement for GLTFLoader for general models. Registered custom styles without generated files keep the existing fallback.

`scene.ts` renders wall panels using the GLB mesh scaled to the existing wallPanels solid segments. Windows, door frames, leaves, hinges and pathfinding remain dynamic; an opening is not a separate saved model. UV offsets keep the original wall texture continuous on cut panels. The fixed-size canvas / mipmap path avoids resizing uploaded textures. Baked wall colors are not remapped again. The pre-4E wall JPEG source is retained for fallback and regeneration. Floor textures start with the matching drawn pattern while the GLB JPEG decodes.

Floor GLB transforms go directly into existing spatial instancing bins. Geometry is shared and marked officeShared so catalogue thumbnail cleanup cannot dispose it. The fixed environmental shell and island, dynamic openings and collision logic remain procedural. No separate GLB catalogue entries are introduced.

## Maintenance

From live-current with project dependencies and authoring-only sharp and @napi-rs/canvas installed:

```sh
node scripts/generate-structure-glbs.mjs
node scripts/check-structure-glbs.mjs
node scripts/check-wall-seams.mjs
node scripts/check-render-quality.mjs
node scripts/check-stage4d.mjs
node scripts/check-pixel-ratio.mjs
bun scripts/check-wall-textures.mjs
```

The generator uses the existing wall texture source, cream mapping, THREE.BoxGeometry and shared floorPatterns.js; regenerate standalone GLBs AND bundled parts together. No new runtime dependency. To revise a floor pattern edit floorPatterns.js then regenerate. For changing texture styles continue to use stable style keys; keep generated geometry centered with a bottom-pivot node translation.

All 18 payloads verified equal their standalone files. The Node checks for dimensions, indices, UV, PBR material parameters, door openings, floor instancing, seam, lighting and pixel ratio passed. Wall-texture tests passed with a substitute decoder in this environment (108 checks). The preview is a real offscreen Three.js r160 GLTFLoader render of all 18 models. Real Muse and physical device testing remain to be done.

## Deploy

Pull the existing build-ux-continuous-ghost-20270101 branch, rebuild client if Muse serves a bundle, and reload. No backend restart or DB reset is needed. Test all wall/floor cards, preview ghosts, wall-mounted doors/windows, floor tile joining, batching toggle, camera near-wall fade, and original/精緻 quality including night.

Use window.__officeWallFloorDebug() to see cached structureModels and layout wall/floor counts. Keep existing database selection. To rollback, revert this commit while preserving the database.
