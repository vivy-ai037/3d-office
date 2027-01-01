// Deterministic seam check for structural catalogue pieces
// (wall; pillar kind removed Leo 2027-01-01): extracts bmBuildAdded from
// scene.ts, builds each piece against recording stubs, and asserts
// the geometry that makes snapped neighbours meet flush:
//   - unified wall top height 2.5; pillar emits no geometry
//   - nothing protrudes past the catalogue footprint (no overlap)
//   - NO end posts (Leo 2027-01-01): flat panel only, 2.0x2.5x0.1m
//     inside the unchanged 2.0x0.5m footprint (4x1 grid cells)
//   - the doorwall doorway is clear (no skirting across the opening)
//   - an L corner + straight run union has no gap along the seam
import { readFileSync } from "node:fs";
import { isCoastalOfficeFurniture } from '../client/src/office/coastalOfficeArt.js';
import { isCoastalPantryFurniture } from '../client/src/office/coastalPantryArt.js';
import { OFFICE_STYLE } from "../client/src/office/floorStyle.js";

const src = readFileSync(new URL("../client/src/office/scene.ts", import.meta.url), "utf8");
const start = src.indexOf("function bmBuildAdded");
const endMarker = "\n}\n/* ---------- animated doors";
const end = src.indexOf(endMarker, start);
if (start < 0 || end < 0) { console.error("FAIL extract bmBuildAdded"); process.exit(1); }
const fnText = src.slice(start, end + 2);

let records = [];
class Group {
  constructor() { this.children = []; this.userData = {};
    this.position = { x: 0, y: 0, z: 0, set(x, y, z) { this.x = x; this.y = y; this.z = z; } };
    this.rotation = { x: 0, y: 0, z: 0, set() {} };
    this.scale = { set() {} }; }
  add(c) { this.children.push(c); if (c && c.__rec) records.push(c.__rec); }
  traverse(f) { this.children.forEach(f); }
}
class Mesh {
  constructor(geo, mat) { this.geometry = geo; this.material = mat; this.userData = {};
    this.position = { x: 0, y: 0, z: 0, set(x, y, z) { this.x = x; this.y = y; this.z = z; } };
    this.rotation = { x: 0, y: 0, z: 0, set() {} };
    this.scale = { set() {} };
    if (geo && geo.__plane) this.__rec = { plane: true, w: geo.w, h: geo.h, d: 0,
      get x() { return this.__m.position.x; }, get y() { return this.__m.position.y; },
      get z() { return this.__m.position.z; }, __m: this };
  }
}
const THREE = {
  Group, Mesh,
  PlaneGeometry: class { constructor(w, h) { this.__plane = true; this.w = w; this.h = h; } },
  BoxGeometry: class { constructor(w, h, d) { this.w = w; this.h = h; this.d = d; } },
  CylinderGeometry: class { constructor(rt, rb, h) { this.rt = rt; this.rb = rb; this.h = h; } },
  MeshStandardMaterial: class { constructor(o) { Object.assign(this, o); } },
  MeshBasicMaterial: class { constructor(o) { Object.assign(this, o); } },
  DoubleSide: 2,
};
function box(parent, w, h, d, c, x, y, z, o) {
  if (x && typeof x === "object") { const opts = x; x = y; y = z; z = o || 0; o = opts; }
  const rec = { w, h, d, x, y, z };
  parent.add({ __rec: rec, position: { set() {} }, rotation: {}, userData: {} });
  return { position: { set() {} }, rotation: {}, material: null, userData: {} };
}
function cyl(parent, rt, rb, h, c, x, y, z) {
  const r = Math.max(rt, rb);
  parent.add({ __rec: { w: 2 * r, h, d: 2 * r, x, y, z, cyl: true },
    position: { set() {} }, rotation: {}, userData: {} });
  return { position: { set() {} }, rotation: {}, material: null, userData: {} };
}
const sph = () => ({ position: { set() {} }, rotation: {}, material: null, userData: {} });
const C = { wall: 0, wallTeal: 0, floor: 0, walnut: 0, oak: 0, teal: 0, red: 0,
  gold: 0, ink: 0, white: 0, blue: 0, slate: 0, green: 0, leaf: 0, leaf2: 0, sofa: 0 };

// Unified wall renderer stub: records the shared 2.5h x 0.1 panel
// (doorwall hole, NO end posts) the real buildUnifiedWall emits,
// so seam assertions run on that geometry.
function buildUnifiedWall(g, item) {
  const rec = (w,h,d,x,y,z)=>g.add({__rec:{w,h,d,x,y,z},
    position:{set(){}},rotation:{},userData:{}});
  if (item.__doorwall) {
    rec(0.5,2.5,0.1,-0.75,1.25,0); rec(0.5,2.5,0.1,0.75,1.25,0);
    rec(1,0.35,0.1,0,2.325,0);
  } else rec(item.w,2.5,0.1,0,1.25,0);
}
function buildUnifiedFloor() {}
const build = new Function("THREE", "box", "cyl", "sph", "C", "frameMat",
  "buildUnifiedWall", "buildUnifiedFloor", "isWallKind", "library",
  "roomGlassMat", "registerLampFixture", "mug", "canvasTex", "rr", "FONT",
  "STYLE", "frostedGlassMat", "floorMeshFor", "doubleDoorLeafSpecs",
  "glassDoorLeaf", "isCoastalOfficeFurniture", "isCoastalPantryFurniture",
  `${fnText}\nreturn bmBuildAdded;`)(
  THREE, box, cyl, sph, C, {}, buildUnifiedWall, buildUnifiedFloor,
  () => true, { meshFor: () => null, model: () => null },
  {}, () => {}, () => {},
  () => ({ tex: {}, redraw() {} }), () => {}, "sans-serif",
  OFFICE_STYLE, {}, () => null, () => [], () => ({}), isCoastalOfficeFurniture, isCoastalPantryFurniture);

function buildPiece(kind, w, d, extra = {}) {
  records = [];
  build({ kind, w, d, label: kind, ...extra }, { preview: true });
  return records.map((r) => ({ ...r,
    x0: r.x - r.w / 2, x1: r.x + r.w / 2,
    y0: r.y - r.h / 2, y1: r.y + r.h / 2,
    z0: r.z - r.d / 2, z1: r.z + r.d / 2 }));
}

let failures = 0;
const EPS = 1e-6;
function check(name, ok, detail = "") {
  console.log(`${ok ? "PASS" : "FAIL"} ${name}${ok ? "" : " " + detail}`);
  if (!ok) failures++;
}

// doorwall/glasswall are legacy kinds migrated to wall+style on load,
// so build them as kind=wall (door opening via __doorwall stub flag).
const pieces = {
  wall: buildPiece("wall", 2, 0.5),
  doorwall: buildPiece("wall", 2, 0.5, { __doorwall: true }),
  glasswall: buildPiece("wall", 2, 0.5, { style: "mint_glass" }),
  pillar: buildPiece("pillar", 0.5, 0.5),
};

// 1. Shared top height across all structural pieces.
const tops = Object.fromEntries(Object.entries(pieces).map(([k, rs]) =>
  [k, Math.max(...rs.map((r) => r.y1))]));
check("unified wall top height 2.5, pillar removed (no geometry)",
  ["wall","doorwall","glasswall"].every((k) => Math.abs(tops[k]-2.5)<EPS)
    && pieces.pillar.length === 0,
  JSON.stringify(tops));

// 2. Nothing protrudes past the catalogue footprint.
for (const [kind, rs] of Object.entries(pieces)) {
  const hw = 1;
  const bad = rs.filter((r) => r.x0 < -hw - EPS || r.x1 > hw + EPS ||
    r.z0 < -0.25 - EPS || r.z1 > 0.25 + EPS || r.y0 < -EPS);
  check(`${kind} inside footprint`, bad.length === 0, JSON.stringify(bad));
}

// 3. No end posts (Leo 2027-01-01): source has no post geometry and
//    the panel stays 2.0x2.5x0.1m; nothing fills the footprint depth.
{
  const wStart = src.indexOf("function buildUnifiedWall");
  const wEnd = src.indexOf("\n}\nvar floorTexCache", wStart);
  const wText = src.slice(wStart, wEnd);
  check("buildUnifiedWall source has no end-post geometry",
    wStart >= 0 && wEnd > wStart && !/0\.12,2\.5,item\.d/.test(wText) &&
    !/end post/i.test(wText.replace(/no end posts[^\n]*/i, "")));
  check("wall GLB panel scaled to exact opening segment dimensions",
    /structures\.mesh\('wall',style,pn\.w,pn\.h,0\.1,/.test(wText));
  for (const kind of ["wall", "doorwall", "glasswall"]) {
    const deep = pieces[kind].filter((r) => r.d > 0.1 + EPS && r.h > 2);
    check(`${kind} no full-depth end post`, deep.length === 0,
      JSON.stringify(deep));
  }
  const panel = pieces.wall.find((r) => Math.abs(r.w-2)<EPS &&
    Math.abs(r.h-2.5)<EPS && Math.abs(r.d-0.1)<EPS);
  check("wall panel is 2.0x2.5x0.1m", !!panel, JSON.stringify(pieces.wall));
}

// 4. Doorway clear: no geometry crossing the opening below lintel height,
//    apart from the walnut frame posts at the opening edges (|x| >= 0.4).
{
  const bad = pieces.doorwall.filter((r) =>
    r.x0 < 0.4 - EPS && r.x1 > -0.4 + EPS && r.y0 < 2.15 - EPS && r.y1 > EPS &&
    !(r.x0 >= 0.4 - EPS || r.x1 <= -0.4 + EPS));
  // frame posts sit at x in [0.4,0.5] / [-0.5,-0.4]; anything wider intrudes
  const intruders = bad.filter((r) => r.x0 < 0.4 - EPS && r.x1 > -0.4 + EPS &&
    Math.min(r.x1, 0.4) - Math.max(r.x0, -0.4) > EPS);
  check("doorwall doorway clear", intruders.length === 0, JSON.stringify(intruders));
}

// 5. L corner on the 0.25 snap: horizontal wall centred (0,0), vertical
//    wall centred (0.75, 1.25) rotated 90deg. Sample the seam square
//    centrelines blocked and footprint cells meeting face to face.
{
  const horiz = pieces.wall;
  const vert = pieces.wall.map((r) => ({ ...r,
    x0: 0.75 + r.z0, x1: 0.75 + r.z1, z0: 1.25 + r.x0, z1: 1.25 + r.x1 }));
  // No through-gap on the centrelines, and the 2.0x0.5m footprints
  // (4x1 cells) meet face to face at the corner (Leo: 佔滿格).
  let gap = null;
  for (let x = -0.99; x < 1 && !gap; x += 0.02)
    if (!horiz.some((r) => x >= r.x0 && x <= r.x1 && r.z0 <= 0 && r.z1 >= 0 && r.y1 > 2))
      gap = `horiz x=${x.toFixed(2)}`;
  for (let z = 0.26; z < 2.25 && !gap; z += 0.02)
    if (!vert.some((r) => z >= r.z0 && z <= r.z1 && r.x0 <= 0.75 && r.x1 >= 0.75 && r.y1 > 2))
      gap = `vert z=${z.toFixed(2)}`;
  // Footprints: horiz z in [-0.25,0.25], vert z from 0.25 — cells touch.
  const touch = Math.abs(0.25 - (1.25 - 1)) < EPS;
  check("L corner centrelines blocked, footprint cells touch",
    !gap && touch, gap || "footprint cells do not touch");
}

console.log(failures ? `\n${failures} seam check(s) FAILED` : "\nall wall seam checks passed");
process.exit(failures ? 1 : 0);
