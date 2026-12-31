// Deterministic check for Vivy's 0.1m textured walls in Live
// (Leo 2026-12-31 入live): three buildable catalogue kinds
// (奶白牆 wall_cream_panel / 薄荷玻璃牆 wall_glass_mint /
// 木條牆 wall_wood_slat), each with standard+lite GLBs through
// the existing asset-library path. Asserts GLB sha/bytes, bounds
// exactly 2.0w x 2.5h x 0.1 thick (z -0.05..0.05, pivot bottom
// centre), single mesh/material with embedded texture, payload
// decode byte-identical, catalogue footprint 2.0x0.5 size-locked
// on client and server, structural rules (BM_FINE 0/90 + 0.25
// snap, floor-required) on both sides, and that no existing
// scene wall was swapped (kinds are additive only).
// Run: bun scripts/check-wall-glb-catalog.mjs
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { createHash } from "node:crypto";
import { gunzipSync } from "node:zlib";
import { BM_KINDS, BM_FINE, BM_FLOOR_REQ } from "../client/src/office/catalog.ts";
import { assetFits } from "../client/src/office/assetLibrary.js";

const read = (p) => readFileSync(new URL("../" + p, import.meta.url), "utf8");
let n = 0;
const ok = (c, m) => { assert(c, m); console.log("ok", m); n++; };

const WALLS = [
  { kind: "wall_cream_panel", label: "奶白牆", ids: ["wall-cream-panel", "wall-cream-panel-lite"] },
  { kind: "wall_glass_mint", label: "薄荷玻璃牆", ids: ["wall-glass-mint", "wall-glass-mint-lite"] },
  { kind: "wall_wood_slat", label: "木條牆", ids: ["wall-wood-slat", "wall-wood-slat-lite"] },
];
const C = JSON.parse(read("server/src/assets/furniture.ts")
  .match(/furnitureCatalog = (.*?) as const;/)[1]);
const actions = read("server/src/actions.ts");
const scene = read("client/src/office/scene.ts");
const app = read("client/src/App.tsx");

for (const { kind, label, ids } of WALLS) {
  const spec = BM_KINDS[kind];
  ok(spec && spec.label === label && spec.w === 2 && spec.d === 0.5
    && spec.cat === "結構", `${kind} catalogue ${label} 2.0x0.5 結構`);
  ok(BM_FINE[kind] === 1 && BM_FLOOR_REQ[kind] === 1,
    `${kind} client structural (0/90, 0.25 snap, floor-required)`);
  ok(actions.includes(`"${kind}"`), `${kind} server kind enum/catalogue`);
  ok(actions.includes(`${kind}: { w: 2, d: 0.5 }`),
    `${kind} server size-lock 2.0x0.5`);
  ok(app.includes(`"${kind}"`), `${kind} client layout kind union`);
  ok(scene.includes(`item.kind==='${kind}'`),
    `${kind} procedural preview/ghost builder in scene.ts`);
  const variants = C.filter((a) => a.kind === kind);
  ok(variants.length === 2
    && variants.map((a) => a.variant).sort().join() === "lite,standard",
    `${kind} standard+lite variants in asset catalogue`);
  for (const a of variants) {
    ok(ids.includes(a.id) && a.w === 2 && a.d === 0.5 && a.always === false
      && a.instanced === false, `${a.id} catalogue entry 2.0x0.5 texture-source (unified panel renders)`);
    const buf = readFileSync(new URL(
      "../client/src/assets/furniture/" + a.id + ".glb", import.meta.url));
    ok(buf.length === a.bytes
      && createHash("sha256").update(buf).digest("hex") === a.sha256,
      `${a.id} bytes=${a.bytes} sha256 match`);
    const payload = JSON.parse(read("server/src/assets/furniture/" + a.id + ".ts")
      .match(/payload = (.*);/)[1]);
    ok(gunzipSync(Buffer.from(payload.chunk, "base64")).equals(buf),
      `${a.id} Actions payload decodes byte-identical`);
    const j = JSON.parse(buf.subarray(20, 20 + buf.readUInt32LE(12)));
    ok(j.meshes.length === 1 && j.meshes[0].primitives.length === 1
      && j.materials.length === 1 && (j.images || []).length === 1,
      `${a.id} single mesh/material, embedded texture`);
    const attrs = j.meshes[0].primitives[0].attributes;
    ok(["POSITION", "NORMAL", "TEXCOORD_0"].every((k) => k in attrs),
      `${a.id} POSITION/NORMAL/TEXCOORD_0`);
    const pos = j.accessors[attrs.POSITION];
    const [x0, y0, z0] = pos.min, [x1, y1, z1] = pos.max;
    ok(Math.abs(x1 - x0 - 2.0) < 1e-6 && Math.abs(y1 - y0 - 2.5) < 1e-6
      && Math.abs(z1 - z0 - 0.1) < 1e-6
      && Math.abs(z0 + 0.05) < 1e-6 && Math.abs(z1 - 0.05) < 1e-6
      && Math.abs(y0) < 1e-6 && Math.abs(x0 + 1) < 1e-6,
      `${a.id} bounds 2.0x2.5x0.1 z[${z0.toFixed(2)},${z1.toFixed(2)}] pivot bottom centre`);
    ok(assetFits(a, { kind, w: 2, d: 0.5, label }, a.variant)
      && !assetFits(a, { kind, w: 2.5, d: 0.5, label }, a.variant),
      `${a.id} assetFits only at locked 2.0x0.5`);
  }
}
ok(Object.keys(BM_KINDS).length === 74,
  `catalogue 74 kinds (${Object.keys(BM_KINDS).length})`);
ok(C.length === 31, `asset catalogue 31 GLBs (${C.length})`);
// Additive only: existing wall kinds keep their builders/footprints.
ok(BM_KINDS.wall.w === 2 && BM_KINDS.glasswall.label === "玻璃牆"
  && scene.includes("item.kind==='wall'") && scene.includes("item.kind==='glasswall'"),
  "existing wall/glasswall untouched (no scene wall swap)");

// Save round-trip rules: run the REAL server buildRuleViolations
// (extracted from actions.ts, same technique as
// check-save-merged-defaults) — a new wall at catalogue size on
// floor at 0/90 saves clean; resized or 45° walls are rejected.
const segStart = actions.indexOf("const BM_FINE =");
const segEnd = actions.indexOf("function assertBuildRules(");
let seg = actions.slice(segStart, segEnd)
  .replace(/: Record<string, \{ w: number; d: number \}>/, "")
  .replace(/: \[number, number\]\[\]/g, "")
  .replace(/ as \[number, number\]/g, "")
  .replace(/ as const/g, "")
  .replace(/new (Set|Map)<[^>]+>\(\)/g, "new $1()")
  .replace(/: (LayoutItems|LayoutItem|boolean|string\[\]|number)/g, "");
const { buildRuleViolations } = new Function(
  `${seg}\nreturn { buildRuleViolations };`)();
const floor = { id: "f1", kind: "floor_oak", label: "地板", x: 0, z: 0,
  w: 2, d: 2, rot: 0, exist: null, hidden: false };
for (const { kind, label } of WALLS) {
  const wall = { id: "w1", kind, label, x: 0, z: -0.75, w: 2, d: 0.5,
    rot: 0, exist: null, hidden: false };
  ok(buildRuleViolations([floor, wall], [floor]).length === 0,
    `${kind} new wall 2.0x0.5 rot0 on floor saves clean`);
  ok(buildRuleViolations([floor, { ...wall, rot: 90, x: -0.75, z: 0 }],
    [floor]).length === 0, `${kind} rot90 saves clean`);
  ok(buildRuleViolations([floor, { ...wall, w: 2.5 }], [floor])
    .some((v) => v.includes("大小已鎖死")),
    `${kind} resized wall rejected by size lock`);
  ok(buildRuleViolations([floor, { ...wall, rot: 45 }], [floor])
    .some((v) => v.includes("0/90")),
    `${kind} 45-degree wall rejected (structural 0/90 only)`);
}

console.log(`\nall ${n} wall GLB catalogue checks passed`);
