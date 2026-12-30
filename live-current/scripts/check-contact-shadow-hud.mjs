// Deterministic check for the 2026-12-30 readability polish:
// 1) soft contact (blob) shadows under placed furniture — one shared
//    geometry/material/texture, capped pool, structural/flat kinds
//    excluded, footprint-proportional size, no per-item lights;
// 2) character nameplate/quota HUD distance scale clamp — bounded
//    factor, ~1 at the default framing, display scale only.
import { readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const root = join(dirname(fileURLToPath(import.meta.url)), "..");
const scene = readFileSync(join(root, "client/src/office/scene.ts"), "utf8");

let failures = 0;
function ok(cond, label) {
  console.log(`${cond ? "ok" : "FAIL"} ${label}`);
  if (!cond) failures++;
}

// --- HUD distance factor: run the real function ---
const hudStart = scene.indexOf("function hudDistanceFactor(");
ok(hudStart >= 0, "hudDistanceFactor exists");
const hudFn = new Function(
  "var HUD_DIST_REF=22,HUD_DIST_MIN=0.62,HUD_DIST_MAX=1.55;\n" +
    scene.slice(hudStart, scene.indexOf("\n}", hudStart) + 2) +
    "\nreturn hudDistanceFactor;",
)();
ok(Math.abs(hudFn(22) - 1) < 1e-9, "factor = 1 at default framing (22m)");
ok(hudFn(4.5) === 0.62, "close zoom clamps at 0.62 (no ballooning)");
ok(hudFn(80) === 1.55, "far panorama clamps at 1.55 (still legible)");
ok(hudFn(10) > 0.62 && hudFn(10) < 1, "near view shrinks partially");
ok(hudFn(45) > 1 && hudFn(45) < 1.55, "far view grows partially");
ok(scene.includes("sp.scale.set(h.baseScale.x*distFactor*fit"),
  "clampCharacterHud applies distance factor with viewport fit");
ok(!scene.includes("sp.scale.copy(h.baseScale);\n    var ndc"),
  "old fixed-scale HUD path is gone");
ok(scene.includes("not added to scene") &&
   !/office\.add\(ceoSign\)|office\.add\(leoSign\)|Root\.add\(ceoSign\)|Root\.add\(leoSign\)/.test(scene) &&
   !scene.includes("vivySign"),
  "ceoSign/leoSign stay removed and Vivy pink nameplate deleted (owner 2026-12-30)");

// --- contact shadows: shared resources + cap + exclusions ---
ok(scene.includes("var CONTACT_SHADOW_CAP=220"), "pool cap is 220");
ok(scene.includes("CONTACT_SHADOW_OPACITY=0.2"), "opacity 0.2");
ok((scene.match(/new THREE\.PlaneGeometry\(1,1\)/g) || []).length >= 1 &&
   scene.includes("var m=new THREE.Mesh(geo,material)"),
  "all blobs share one unit plane geometry + one material");
const poolBlock = scene.slice(scene.indexOf("buildContactShadowPool"),
  scene.indexOf("function bmSyncContactShadows"));
ok(!/Light|castShadow=true/.test(poolBlock),
  "no per-item lights / shadow casting in the pool");
for (const kind of ["room", "wall", "doorwall", "glasswall", "door",
  "rug", "pendant_light", "painting", "mirror", "clock", "sign"])
  ok(new RegExp(`CONTACT_SHADOW_SKIP=\\{[^}]*\\b${kind}:1`).test(scene),
    `structural/flat kind excluded: ${kind}`);
ok(scene.includes("bmIsFloorKind(item.kind)"),
  "floor tiles excluded via bmIsFloorKind");
ok(scene.includes("item.hidden||CONTACT_SHADOW_SKIP"),
  "hidden pieces get no blob");
ok(scene.includes("m.scale.set(item.w*1.12+0.18,item.d*1.12+0.18,1)"),
  "blob size is footprint-proportional only (1.12x + 0.18m)");
ok(scene.includes("m.raycast=function(){}"),
  "blobs never intercept build-mode picks");
ok(scene.includes("bmSyncContactShadows();\n  bmSyncHitPlanes"),
  "sync runs inside bmApplyToScene (layout/drag path, not per frame)");

if (failures) { console.error(`${failures} failure(s)`); process.exit(1); }
console.log("all contact-shadow/HUD checks passed");
