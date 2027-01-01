# Phase 4F — Coastal materials redesign

This update replaces the artwork inside all 18 existing GLB structure files. It uses the same paths and style IDs as Phase 4E, so saved walls, floors, doors and scene transforms remain unchanged. No database or API change. No new catalogue entries.

## Visual references

[Catalogue overview](assets/stage4e/preview.jpg) · [Day test room](assets/stage4e/room-day.jpg) · [Night test room](assets/stage4e/room-night.jpg)

All three images are actual Three.js r160 offscreen renders. The small room uses project GLB furniture and the new wall and floor materials with Phase 4D lighting; it is a test scene, not the saved Harbor HQ V2 layout. No preview image is loaded by the game.

## Art direction

| Existing style | New material |
| --- | --- |
| cream_panel | Cream painted plaster with framed wainscot and a continuous chair rail |
| mint_glass | Warm anodised frame, translucent upper panes, frosted lower band |
| wood_slat | Fluted honey-oak vertical slats |
| cream_padded | Rounded linen upholstery panels |
| cream_brick | Staggered ivory limestone brick |
| oak_plank | Warm horizontal staggered planks |
| grey_microcement | Greige trowelled microcement and subtle skirting |
| oak | Light staggered oak |
| dark | Walnut planks |
| white | Ivory terrazzo-style tiles |
| marble | Cream marble slabs and thin veins |
| tatami | Woven straw with sage edging |
| stone | Pale stone tiles |
| grass | Soft green irregular clusters |
| sand | Fine sand ripples |
| concrete | Warm polished concrete |
| carpet | Woven oat tiles and muted sage accents |
| plain | Pale ash basketweave parquet |

Relief is illustrated in the color artwork, not additional mesh topology or normal maps. No new render passes. Existing PBR roughness and Phase 4D shaders remain.

## Runtime and performance

- Wall art stays 512 × 640. Floor art increases from 256 × 256 to 512 × 512. Total standalone GLB bytes fall from 843,388 to 464,948. The higher floor resolution increases decoded GPU texture memory if all floor styles are in use.
- Every module still contains twelve triangles, shared geometry and embedded textures. All existing floor batching, ghost selection, UV transforms, attachment geometry, collision and seat rules remain.
- Mint glass now contains a PNG with per-pixel alpha. The runtime clears the already-sized canvas before drawing this image so the placeholder does not fill transparent pixels. Glass uses depthWrite=false and no solid wall shadow. The solid frame/window attachment geometry is unchanged.
- Existing fallback wall JPEGs and the lightweight floor painter remain available in case of missing/corrupt embedded data. Floor fallback may appear briefly before the new GLB image decodes.
- These are new original procedurally illustrated materials. No outside images or downloads are required.

## Authoring

Run from live-current with project dependencies and authoring-only sharp installed.

```sh
node scripts/generate-structure-glbs.mjs
node scripts/check-structure-glbs.mjs
node scripts/check-structure-art.mjs
node scripts/check-wall-seams.mjs
node scripts/check-stage4d.mjs
node scripts/check-render-quality.mjs
node scripts/check-pixel-ratio.mjs
```

The new source is scripts/structure-texture-art.mjs. The generator writes the same standalone files and client-side bundles as 4E. Commit both together. The previous original wall texture module is kept for fallback. Keep the floor canvas at the new final 512 × 512 size, including before decode.

All 18 files passed the independent GLB loader and texture decode checks, including alpha, exact geometry, floor instancing, door opening and existing shader tests. The 18-model preview and day/night room rendered without GLES errors. The room used 44 draw calls in both lighting conditions. This is an isolated fixture, not a production FPS measurement. Full Muse and physical device tests remain necessary.

## Deploy

Pull the existing build-ux-continuous-ghost-20270101 branch and reload the client (rebuild if serving a bundle). Do not reset or seed the database. No backend or API restart is needed for the client-only update. Verify all existing cards, transparent wall/near-wall fade, door holes, repeated floors with batching, and day/night lighting. Revert this commit to restore 4E art.
