// Deterministic check for Vivy's 0.1m textured walls in Live
// (Leo 2026-12-31 入live; style-cards round): three wall styles
// on the unified wall kind (奶白牆 cream_panel / 薄荷玻璃牆
// mint_glass / 木條牆 wood_slat) as catalogue cards, each with
// standard+lite texture-source GLBs through
// the existing asset-library path. Asserts GLB sha/bytes, bounds
// exactly 2.0w x 2.5h x 0.1 thick (z -0.05..0.05, pivot bottom
// centre), single mesh/material with embedded texture, payload
// decode byte-identical, catalogue footprint 2.0x0.5 size-locked
// on client and server, structural rules (BM_FINE 0/90 + 0.25
// snap, floor-required) on both sides, and that no existing
// scene wall was swapped (kinds are additive only).
// Leo 2027-01-01: 7 added office texture styles -> 10 total; the
// three GLB-sourced styles above stay registered unchanged.
// Run: bun scripts/check-wall-glb-catalog.mjs
import assert from "node:assert/strict";
import { readFileSync, existsSync } from "node:fs";
import { createHash } from "node:crypto";
import { gunzipSync } from "node:zlib";
import { BM_KINDS, BM_FINE, BM_FLOOR_REQ } from "../client/src/office/catalog.ts";
import { assetFits } from "../client/src/office/assetLibrary.js";

const read = (p) => readFileSync(new URL("../" + p, import.meta.url), "utf8");
let n = 0;
const ok = (c, m) => { assert(c, m); console.log("ok", m); n++; };

const WALLS = [
  { style: "cream_panel", texKind: "wall_cream_panel", label: "奶白牆", ids: ["wall-cream-panel", "wall-cream-panel-lite"] },
  { style: "mint_glass", texKind: "wall_glass_mint", label: "薄荷玻璃牆", ids: ["wall-glass-mint", "wall-glass-mint-lite"] },
  { style: "wood_slat", texKind: "wall_wood_slat", label: "木條牆", ids: ["wall-wood-slat", "wall-wood-slat-lite"] },
];
const wallSystem = read("client/src/office/wallSystem.js");
const C = JSON.parse(read("server/src/assets/furniture.ts")
  .match(/furnitureCatalog = (.*?) as const;/)[1]);
const actions = read("server/src/actions.ts");
const scene = read("client/src/office/scene.ts");
const app = read("client/src/App.tsx");

for (const { style, texKind, label, ids } of WALLS) {
  const spec = BM_KINDS.wall;
  ok(spec && spec.w === 2 && spec.d === 0.5 && spec.cat === "結構"
    && !BM_KINDS[texKind],
    `${style} unified wall catalogue 2.0x0.5 結構, no legacy kind`);
  // Texture keys are hyphenated ('wall-cream-panel'); the underscore
  // legacy kind name silently missed WALL_TEXTURE_DATA (2027-01-01).
  const texKey = texKind.replaceAll('_', '-');
  ok(wallSystem.includes(`${style}:`) && wallSystem.includes(`texture: '${texKey}'`),
    `${style} registered in WALL_STYLES with ${texKey} texture`);
  ok(BM_FINE.wall === 1 && BM_FLOOR_REQ.wall === 1,
    `${style} client structural (0/90, 0.25 snap, floor-required)`);
  ok(actions.includes(`wall: { w: 2, d: 0.5 }`),
    `${style} server size-lock 2.0x0.5 on unified wall`);
  ok(app.includes(`"wall"`) && !app.includes(`"${texKind}"`),
    `${style} client layout union has wall, not legacy kind`);
  ok(scene.includes("item.kind==='wall'"),
    `${style} procedural preview/ghost builder in scene.ts`);
  const variants = C.filter((a) => a.kind === texKind);
  ok(variants.length === 2
    && variants.map((a) => a.variant).sort().join() === "lite,standard",
    `${style} standard+lite variants in asset catalogue`);
  for (const a of variants) {
    ok(ids.includes(a.id) && a.w === 2 && a.d === 0.5 && a.always === false
      && a.instanced === false, `${a.id} catalogue entry 2.0x0.5 texture-source (unified panel renders)`);
    const payload = JSON.parse(read("server/src/assets/furniture/" + a.id + ".ts")
      .match(/payload = (.*);/)[1]);
    const buf=gunzipSync(Buffer.from(payload.chunk,"base64"));
    ok(buf.length === a.bytes && payload.bytes === a.bytes
      && createHash("sha256").update(buf).digest("hex") === a.sha256,
      `${a.id} Actions payload bytes/sha256 match`);
    const source=new URL("../client/src/assets/furniture/" + a.id + ".glb",import.meta.url);
    if(existsSync(source))ok(readFileSync(source).equals(buf),`${a.id} source matches`);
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
    ok(assetFits(a, { kind: texKind, w: 2, d: 0.5, label }, a.variant)
      && !assetFits(a, { kind: texKind, w: 2.5, d: 0.5, label }, a.variant),
      `${a.id} assetFits only at locked 2.0x0.5`);
  }
}
ok(Object.keys(BM_KINDS).length === 58,
  `catalogue 58 kinds (${Object.keys(BM_KINDS).length})`);
ok(C.length === 33, `asset catalogue 33 GLBs (${C.length})`);
// Unified model only: legacy wall kinds gone from catalogue.
ok(BM_KINDS.wall.w === 2 && !BM_KINDS.glasswall && !BM_KINDS.doorwall
  && scene.includes("item.kind==='wall'"),
  "unified wall only (legacy wall kinds deleted, scenes migrate)");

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
const floor = { id: "f1", kind: "floor", style: "oak", label: "地板", x: 0, z: 0,
  w: 2, d: 2, rot: 0, exist: null, hidden: false };
for (const { style, label } of WALLS) {
  const wall = { id: "w1", kind: "wall", style, label, x: 0, z: -0.75, w: 2, d: 0.5,
    rot: 0, exist: null, hidden: false };
  ok(buildRuleViolations([floor, wall], [floor]).length === 0,
    `${style} new wall 2.0x0.5 rot0 on floor saves clean`);
  ok(buildRuleViolations([floor, { ...wall, rot: 90, x: -0.75, z: 0 }],
    [floor]).length === 0, `${style} rot90 saves clean`);
  ok(buildRuleViolations([floor, { ...wall, w: 2.5 }], [floor])
    .some((v) => v.includes("大小已鎖死")),
    `${style} resized wall rejected by size lock`);
  ok(buildRuleViolations([floor, { ...wall, rot: 45 }], [floor])
    .some((v) => v.includes("0/90")),
    `${style} 45-degree wall rejected (structural 0/90 only)`);
}

console.log(`\nall ${n} wall GLB catalogue checks passed`);
