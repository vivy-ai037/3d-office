# Stage 5I — Vivy cinematic character trial (PR #26)

This builds on Stage 5H, scoped to the two opt-in Vivy GLBs. Both GLB binaries and server payloads are unchanged (5,170,872 / 1,854,604 bytes; 55,994 / 17,994 triangles). No office layout, seed, database, API contract, other avatar or default wardrobe choice is changed. Keep the PR draft and A/B locally.

## Implementation

- **vivyTrial.js:** easing in/out of wave and door-reach, more articulated gait/ankles and breathing, asymmetric wrist/finger pulses that respond to desk activity (typing, mouse, think). Existing seated IK and shoe marker correction remain.
- **vivyFace.js:** five model-specific runtime morph targets (smile, mouthOpen, mouthRound, browLift, blinkLids). Animated blink with timed close/hold/open; source face eye region is covered by a shaped eyelid/lash shader, while the mesh closes vertically. Lips deform and shade a small opening. Smiles/brow gestures respond to activity. Existing Vivy speech bubble starts/stops a text-driven viseme approximation; punctuation pauses, and rounded vowels are approximated. It does not generate new dialogue or TTS and is not audio-synchronized phoneme recognition. Model's eyes, teeth and lips are not separate authored meshes; expression range is correspondingly limited.
- **vivySurface.js:** preserves original glTF PBR maps and Three r160 lighting/shadow pipeline. Adds a warm wrapped-diffuse scattering approximation for skin (not true multilayer/transmission SSS), dual tangent-direction Kajiya–Kay-style hair highlight lobes from the posed surface/rest-height gradient, selectively calibrated roughness, and a restrained local key/fill/rim contribution keyed to daylight. No global lights, render passes, or extra texture downloads. Standard/lite/detail quality levels and reduced motion scale hair shading; scene adaptive quality also lowers detail. Position deformation is shared by main, custom depth and distance shaders, and the extra shadow materials are disposed when changing wardrobe.
- **vivyCloth.js:** existing Stage 5H damped spring skeleton provides inertial motion. Rest masks from secondary bone weights gate GPU per-vertex projection against eight moving body capsule proxies (thighs, core/neck, arms/forearms), plus a seated-plane/footprint constraint. Anchors fade, each collision correction is bounded, total correction limited to .045 native model units; normal approximation remains conventional skinned normals. No CPU per-vertex per-frame loop, no extra mesh draw call. This is a useful collision-aware approximation on the fused model, not a full independent fabric particle solver with self-collision, all furniture geometry or hair strand dynamics. Chair support proxy does not represent arbitrary chair meshes; hand-tuned separate garment/hair topology and authored collision meshes are needed to reach that goal reliably.
- Runtime morph arrays add ~2.50 MB standard / .99 MB lite raw CPU position arrays (5x3 float32 per vertex), plus mask and GPU morph storage. GLB download sizes and face counts unchanged.

## Verification

- Stage 5H rig test still passes on both unchanged assets.
- Expanded `node scripts/check-vivy-trial.mjs` verifies exact payload, normal poses, seat IK, spring constraints, all five morph targets, explicit blink and speech/stop/punctuation, collision masks and CPU reference projection, shader patch in color/depth passes, lite/reduced detail, and existing wardrobe scope.
- Rendered actual skinned GLBs using Three r160 + Mesa llvmpipe GLES 3.0 (not generated art); verified main/depth shader compiled and rendered with shadows. Three reports EXT_color_buffer_float unavailable in that software environment, but no shader compile/GL errors in final render log. Isolated preview rather than live office.
- Preview images: `assets/stage5f/vivy-expressions.jpg` (left to right neutral / blink / smile / open rounded mouth in lite), `vivy-cinematic-preview.jpg` (wave / walking / rear), `vivy-seat-collision-preview.jpg` (seated on simple proxy cushion, not actual office furniture).
- Full Bun build, browser on the target host, real office chairs and actual desktop/mobile FPS remain unverified. Chromium binary unavailable in test container. Do not treat software render timing as device benchmark.

## Deployment / local validation

On PR #26's trial branch, clean worktree first, pull --ff-only; run `bun run check:local` and `bun run build:local`. Restart backend/frontend as needed. Hard refresh, select new Vivy standard/lite. Test day/night, waving, walking turning, auto blink, say action, working, seat/stand, shadow caster and return to old look; inspect `window.__officeCharDebug()` and browser console. No DB import/reset. Roll back through wardrobe or previous commit.

## Remaining fidelity limits

Original supplied GLB is a fused, baked-texture, decimated mesh. Physically accurate SSS needs thickness/material separation; cinematic game-quality facial animation needs separately modeled eyelids, mouth interior, teeth/tongue and authored viseme rig; true cloth requires separated garment topology, constraints, body/furniture/self collision and tuning. Stage 5I improves these areas with scoped web-friendly implementations without claiming AAA parity. Keep the original source intact for future re-topology.
