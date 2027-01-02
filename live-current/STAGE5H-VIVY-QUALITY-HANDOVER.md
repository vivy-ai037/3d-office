# Stage 5H — Vivy high-detail trial (PR #26)

Scope: Vivy New look only, both standard and lite. Existing Q-style avatars, wardrobe choices, office database, scene export and saved layouts are unchanged. No merge into the production branch. The new GLBs replace only the experiment's Stage 5F binaries at the same asset identifiers; earlier binaries remain in Git history.

## Assets and budgets

| Variant | GLB bytes | Triangles | Vertices | Base color | Normal / roughness |
| --- | ---: | ---: | ---: | --- | --- |
| Standard | 5,170,872 | 55,994 | 41,726 | 2048 | 1536 |
| Lite | 1,854,604 | 17,994 | 16,433 | 1024 | 768 |

The new textures are derived from the provided source images, not hallucinated 4K detail. Base color retains source detail with mild sharpening, normal maps remain lossless and are renormalized after resizing, hair-region roughness gets a selective adjustment while metalness stays intact. Mesh topology/triangle budgets are unchanged. The embedded server payloads match the GLB bytes exactly. Asset loading remains on demand; select standard for closeups and lite for mobile/many actors.

## Rig and runtime

23 core joints plus nine secondary joints: hairHead, hairUpper, hairLower, hairSide_L/R, skirtFront/Back, skirtThigh_L/R. Each receives normalized, bounded four-influence weights transferred from the original donor joints. These are model-specific weights, not an automatic rigging solution for arbitrary future meshes.

vivySecondary.js uses damped rotational springs: character movement, acceleration, turning and movement phase drive the hair and skirt; small frame substeps, angle limits, reduced-motion mode, and reset on teleport or long frame protect stability. Skirt motion settles towards neutral during sitting. This is secondary skeletal simulation, not per-strand or collision-aware cloth simulation.

vivyTrial.js adds smoother gait transitions, alternating knee/foot motion, torso/head counter-motion, breathing, finger/wrist motion, wave and door reach refinements. Approximate skinned sole contact correction reduces walking floor penetration, not full foot-lock or collision IK. Existing seated IK and typing reach remain; seat and desk positions stay governed by the existing runtime.

## Verification / rollout

- `node scripts/check-vivy-new-rig.mjs`: both GLBs' rig and weights, texture slots, seat solver.
- `node scripts/check-vivy-trial.mjs`: exact payloads, idle, gait, wave, door reach, seated typing, standing, spring limits/decay/long frame reset, seated skirt neutral, wardrobe scope/persistence/reset.
- Actual offline model renders: assets/stage5f/vivy-quality-comparison.jpg (left old / right new, same lighting), vivy-secondary-preview.jpg (wave and stepping poses from trial). These are actual mesh renders, not target concept art.
- Both checks passed. JS syntax checked. Full Bun build and actual office/browser/mobile FPS were NOT available in this environment; perform locally before merging.
- On the trial branch, with clean Git status, pull --ff-only, run bun run check:local and bun run build:local, restart the backend and front end (assets are embedded in server modules); hard-refresh and select Vivy New in the wardrobe. Verify head/hem movement during walk/turn, settle on stop, seat alignment/typing, and lite on mobile. Do not reseed DB or reset scenes.

## Rebuild

scripts/vivy-quality/build_quality.py takes original source GLB, the two Stage 5F decimated *unskinned* normalized T-pose input GLBs (same mesh and UV layout), and an output directory; Python requires numpy and Pillow. It is specialized to these measured Vivy proportions and source image slots. Keep the original safe. Re-embed both outputs as gzip/base64 payloads, then run both checks. Use the committed GLBs for normal deployments; regeneration is optional.

High-end stylized game rendering is a direction, not production AAA parity. Authored facial blend shapes, anisotropic hair shading, true cloth/strand collision, further material separation and animation authoring are separate future work.
