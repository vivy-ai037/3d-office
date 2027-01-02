# Stage 5A — shared staff roster / optimized staff GLB
Branch: build-ux-continuous-ghost-20270101. Sources: F_Staff.glb and M_Staff.glb supplied by Leo, already on branch at 5c7451c under client/src/assets. Original files retained unchanged. No layout, scene seed, or local DB committed/modified.

## Model pipeline
Original F: 59,304,316 bytes / 1,938,694 triangles; M: 59,008,436 bytes / 1,997,380 triangles. Both were single textured meshes with no skin or animations. Weld near-duplicate vertices before quadric decimation, preserve UVs, normals and three embedded textures, scale textures to <=1024, export a per-model rest pose with 23 canonical bones matching HUMANOID_BONES, normalized <=4 influences. F and M have 31,944 and 31,994 triangles, and rigged GLB sizes 2,272,272 and 1,558,608 bytes respectively. The original static geometry is not downloaded at runtime. The new GLBs are embedded as gzip/base64 split modules to support Muse blob iframes without asset fetches. Each template parses only on demand, uses shared geometry/materials/textures, cloned skeletons, with independent animation.
- Recreate standalone optimized GLB from embedded chunks: `node scripts/check-office-staff.mjs --extract`. Do not commit the extracted duplicates.
- Preview: assets/stage5a/staff-preview.jpg (actual Three loader + CPU-evaluated skin, not a live screenshot; walking test exaggerates stride).
- This is an A-pose-specific fit; joint positions/weights are tuned to these two models. Not an arbitrary-mesh automated rigging guarantee. Dense geometry of skirts and hair can show residual deformation/artifacts under large joint rotations. Female walk uses reduced stride. Sitting, seated typing, exact shared motion retargeting, facial animation and LODs are follow-up calibration work.

## Using the roster
Office > 選單 > 員工. Enter name, department, model (F_Staff / M_Staff), control classification (NPC / AI Bot / player), then 新增員工 · 選擺位, click a free spot. Edit or delete via list. Move selects a new destination on the floor. Esc cancels placement. Staff use existing floor-level and collider/A* helpers; invalid destinations are refused on the client. New staff are hidden in build mode and visible in the normal office. Staff have their own IDs, name labels, and standing/walking skeletal poses. Existing CEO/COO/Vivy remain untouched. Staff are global across scenes; if a layout makes a position blocked the local view finds a nearby free point. Saving scene/furniture never changes roster.

## API / persistence
New SQLite table office_staff, additive migration drizzle/0013_office_staff.sql + journal. No destructive migration. Local server applies new migrations on restart; Muse host needs normal SDK migration/deployment. Separate names / model enum / mode / x,z / updatedAt. In trusted collaborative space any authorized action caller can use:
- listOfficeStaff {} -> {staff:[...]}
- createOfficeStaff {name,department,model:"female"|"male",mode:"npc"|"bot"|"player",x,z} -> staff record with UUID
- editOfficeStaff {id,name,department,model,mode} -> {ok}
- moveOfficeStaff {id,x,z} -> {ok}
- removeOfficeStaff {id} -> {ok}
Coordinates are world metres -40..40. The 64-record guard is an initial limit, not a measured mobile performance guarantee (concurrent inserts may race). Client polls every 5s, server invalidates office-staff query. API stores desired destination, not per-frame physical simulation; no server collision guarantee and no exact cross-client timing. Mode is classification only — NPC autonomous routines, bot authentication/agent-specific permissions, seat reservation and door-opening integration are not yet wired. External integrations may call these actions; do not assume a bot is authenticated merely because mode=bot.
 
## Validation / deployment
- Node syntax checks passed for staffLayer, dashboard, scene integration.
- `node scripts/check-office-staff.mjs`: both actual embedded GLBs, payload SHA-256, 23 canonical rig joints, 3 textures, triangle budget, all exported vertex skin weight sums passed.
- Real Three r160 GLTFLoader parsed both, CPU skin sampling and textured rest/walk render generated preview.
- SQLite isolated migration test passed twice, fixture layout unchanged.
- This environment lacks Bun/complete dependencies and user local runtime; did NOT run `bun run check:local && bun run build:local` or test end-to-end Muse/local UI. Before deploying: pull branch, backup local DB, rebuild and restart local server (no force seed), verify adding, renaming, changing model, deleting, reloading and moving two employees on phone & desktop. Test a block/doorway and check layout persistence. Do not claim branch push = merge = deployed.
