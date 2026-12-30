// Deterministic wall-gap measurement for the ACTIVE saved scene.
//
// Usage:
//   node scripts/measure-wall-gaps.mjs <layout.json> [--json]
//
// <layout.json> is a getLayout payload ({"items":[...],"activeSceneId":10,
// "scenes":[...]}) or an action-tool wrapper around one ({"data":{...}}).
// Export it fresh from the getLayout action before each run; this script
// never reads or writes the database and never moves a wall.
//
// Method (reproduces the 2026-12-30 count of 18 on scene id 10):
//   structural pieces = visible wall/doorwall/glasswall/pillar (145).
//   A pair-gap is two structural footprints facing each other across
//   0 < gap <= 1.0m with overlapping projection, where the open gap
//   rectangle between them is not intersected by any structural piece
//   or door piece (49 facing pairs, 31 filled, 18 unfilled on id 10).
//   Footprints are axis-aligned catalogue rectangles (rot 0/90).
//
// 2026-12-30: the 14 seam gaps were fixed (fixWallSeams action:
// 11 pieces moved 0.25m, 14 catalogue pillars added); re-measure on
// the fixed scene reports 4 unfilled pair-gaps, all passage? at the
// g20/g23 north ends, deliberately untouched pending Vivy's intent.
// 2026-12-30 05:47 HKT CEO consensus (Vivy decision: not passages,
// seal them; three teams use the central main corridor): the last 4
// were sealed by sealTeamDividerGaps (4 catalogue pillars, 0 moved,
// 568 -> 572 items); re-measure on the sealed scene reports 0
// unfilled pair-gaps (facing pairs 70, filled 70).
//
// Classification is recorded human judgement keyed by the measured
// pair signature, with the evidence stated per group. If the layout
// changes and a new pair appears, it is reported UNCLASSIFIED and the
// script exits non-zero instead of guessing intent. Character diameter
// is 2*CHAR_R = 0.52m (scene.ts); A* runs on 0.5m cell centres with
// CHAR_R clearance, so a gap can be visually open yet unusable by
// characters — both facts are reported, neither is assumed intent.
import { readFileSync } from "node:fs";

const file = process.argv[2];
const asJson = process.argv.includes("--json");
if (!file) {
  console.error("usage: node scripts/measure-wall-gaps.mjs <layout.json> [--json]");
  process.exit(2);
}
const raw = JSON.parse(readFileSync(file, "utf8"));
const payload = raw.data && Array.isArray(raw.data.items) ? raw.data : raw;
const items = payload.items;
if (!Array.isArray(items)) { console.error("no items array in layout json"); process.exit(2); }
const active = (payload.scenes || []).find((s) => s.id === payload.activeSceneId);

const STRUCT = new Set(["wall", "doorwall", "glasswall", "pillar"]);
const BLOCKER = new Set([...STRUCT, "door"]);
const CHAR_DIAMETER = 0.52;

function rect(i) {
  const swap = ((i.rot || 0) % 180) === 90;
  const ew = swap ? i.d : i.w, ed = swap ? i.w : i.d;
  return { x0: i.x - ew / 2, x1: i.x + ew / 2, z0: i.z - ed / 2, z1: i.z + ed / 2 };
}
const visible = items.filter((i) => !i.hidden);
const structural = visible.filter((i) => STRUCT.has(i.kind));
const blockers = visible.filter((i) => BLOCKER.has(i.kind));
for (const i of visible) i._r = rect(i);

function intersects(a, b) {
  return Math.min(a.x1, b.x1) - Math.max(a.x0, b.x0) > 1e-9
    && Math.min(a.z1, b.z1) - Math.max(a.z0, b.z0) > 1e-9;
}

// Facing pair-gaps: separated on one axis, overlapping on the other.
const gaps = [];
let facing = 0, filled = 0;
for (let a = 0; a < structural.length; a++) {
  for (let b = a + 1; b < structural.length; b++) {
    const A = structural[a], B = structural[b], ra = A._r, rb = B._r;
    const dx = Math.max(rb.x0 - ra.x1, ra.x0 - rb.x1);
    const dz = Math.max(rb.z0 - ra.z1, ra.z0 - rb.z1);
    const ox = Math.min(ra.x1, rb.x1) - Math.max(ra.x0, rb.x0);
    const oz = Math.min(ra.z1, rb.z1) - Math.max(ra.z0, rb.z0);
    let gap = null, axis = null, gapRect = null, overlap = 0;
    if (dx > 1e-9 && dx <= 1 && oz > 1e-9) {
      gap = dx; axis = "x"; overlap = oz;
      const x = ra.x1 < rb.x0 ? [ra.x1, rb.x0] : [rb.x1, ra.x0];
      gapRect = { x0: x[0], x1: x[1], z0: Math.max(ra.z0, rb.z0), z1: Math.min(ra.z1, rb.z1) };
    } else if (dz > 1e-9 && dz <= 1 && ox > 1e-9) {
      gap = dz; axis = "z"; overlap = ox;
      const z = ra.z1 < rb.z0 ? [ra.z1, rb.z0] : [rb.z1, ra.z0];
      gapRect = { x0: Math.max(ra.x0, rb.x0), x1: Math.min(ra.x1, rb.x1), z0: z[0], z1: z[1] };
    }
    if (gap === null) continue;
    facing++;
    const between = blockers.filter((c) => c !== A && c !== B && intersects(gapRect, c._r));
    if (between.length) { filled++; continue; }
    gaps.push({ a: A, b: B, gap, axis, overlap, gapRect });
  }
}
gaps.sort((p, q) => p.gap - q.gap
  || (p.gapRect.x0 + p.gapRect.z0) - (q.gapRect.x0 + q.gapRect.z0)
  || p.a.id.localeCompare(q.a.id));

// Classification by pair signature (sorted ids). Zones are read from the
// item labels + neighbouring doors/furniture in the same layout; the
// basis is stated so CEO/Leo can overrule it before any repair.
const CLASS = {
  // North captain-room internal dividers stop 0.25m short of the north
  // wall; the doorwall segment below proves a closed divider with a
  // door was built, and 0.25m is far below character diameter.
  "g4|v3-1": ["seam", "CEO隊長房(west)|CEO休息角(east)", "divider+doorwall below; 0.25m unpassable"],
  "g10|v3-7": ["seam", "Vivy隊長房(west)|Vivy休息角(east)", "divider+doorwall below; 0.25m unpassable"],
  "g16|v3-16": ["seam", "COO隊長房(west)|COO休息角(east)", "divider+doorwall below; 0.25m unpassable"],
  // South exterior corners: side glass ends 0.25m before corner pillar.
  "x8|y5": ["seam", "西南休息區(inside)|outside", "exterior corner; 0.25m unpassable"],
  "x16|y6": ["seam", "東南休息區(inside)|outside", "exterior corner; 0.25m unpassable"],
  // Team divider north segment (g19/g22) south end: 0.5m slit against
  // the captain-room south wall, split into two pair-gaps at x=+-6.
  "g19|g32": ["seam", "CEO休息角|南牆外走廊", "0.5m < 0.52m character diameter; A* sealed"],
  "g19|g37": ["seam", "Vivy隊長房|南牆外走廊", "0.5m < 0.52m character diameter; A* sealed"],
  "g22|g40": ["seam", "Vivy休息角|南牆外走廊", "0.5m < 0.52m character diameter; A* sealed"],
  "g22|g45": ["seam", "COO隊長房|南牆外走廊", "0.5m < 0.52m character diameter; A* sealed"],
  // Pantry south-west corner: doorwall shifted west of the west wall
  // line leaves a 0.5m corner slit and a 0.5m slit in the south wall,
  // beside the real pantry door opening.
  "g71|z24": ["seam", "茶水間|大堂(entrance side)", "0.5m corner slit beside 茶水間門 doorwall"],
  "g72|z24": ["seam", "茶水間|大堂(south)", "0.5m slit in south wall beside doorwall"],
  // Team divider north segment north end: 0.75m visual slit into the
  // captain/rest rooms along the north wall. Asymmetric with the 0.5m
  // south end, bypasses the south doors, A* centres are blocked by
  // CHAR_R clearance + bookshelf/plant at the divider line.
  "g19|g6": ["seam", "CEO休息角|Vivy隊長房", "0.75m slit bypassing doors; A* sealed; asymmetric ends"],
  "g12|g22": ["seam", "Vivy休息角|COO隊長房", "0.75m slit bypassing doors; A* sealed; asymmetric ends"],
  // Team divider south segment (g20/g23) north end: symmetric 1.0m
  // corridor along the captain-room south wall between team work
  // areas; divider is partial (south end also open). Likely intended
  // visual passage — but A* cell centres sit within CHAR_R of both
  // sides, so characters cannot use it and route around the south end.
  "g20|g32": ["passage?", "CEO工作區|Vivy工作區 corridor", "1.0m symmetric corridor; partial divider; A* sealed"],
  "g20|g37": ["passage?", "CEO工作區|Vivy工作區 corridor", "1.0m symmetric corridor; partial divider; A* sealed"],
  "g23|g40": ["passage?", "Vivy工作區|COO工作區 corridor", "1.0m symmetric corridor; partial divider; A* sealed"],
  "g23|g45": ["passage?", "Vivy工作區|COO工作區 corridor", "1.0m symmetric corridor; partial divider; A* sealed"],
  // Pantry south-east: 1.0m collinear opening, no door/doorwall piece,
  // plant p9 partly blocks the inside, A* centres blocked, and the
  // mirrored meeting-room south wall is continuous. Likely a seam,
  // but width equals a door — confirm before closing.
  "g74|y18": ["seam", "茶水間|東南休息區", "1.0m but no door piece; plant blocks; A* sealed; mirror wall continuous"],
};
const FIX = {
  "g4|v3-1": "FIXED 2026-12-30: v3-1+v3-2 shifted north 0.25 (door moved 0.25 north)",
  "g10|v3-7": "FIXED 2026-12-30: v3-7+v3-8 shifted north 0.25 (door moved 0.25 north)",
  "g16|v3-16": "FIXED 2026-12-30: v3-16+coo-doorwall+coo-door shifted north 0.25",
  "x8|y5": "FIXED 2026-12-30: y5 moved south 0.25 + pillar seam-pillar-sw (-17.75,10.75)",
  "x16|y6": "FIXED 2026-12-30: y6 moved south 0.25 + pillar seam-pillar-se (17.75,10.75)",
  "g19|g32": "FIXED 2026-12-30: g19 shifted south 0.25 + two-pillar cap (-6.25,-8.25)+(-5.75,-8.25); single centred pillar would overlap 0.125m2 > 0.12 allowance (3.25m span)",
  "g19|g37": "FIXED 2026-12-30: same cap as g19|g32",
  "g22|g40": "FIXED 2026-12-30: g22 shifted south 0.25 + two-pillar cap (5.75,-8.25)+(6.25,-8.25)",
  "g22|g45": "FIXED 2026-12-30: same cap as g22|g40",
  "g71|z24": "FIXED 2026-12-30: pillar seam-pillar-pantry-sw (8.25,7.25)",
  "g72|z24": "FIXED 2026-12-30: pillar seam-pillar-pantry-s (9.75,7.75)",
  "g19|g6": "FIXED 2026-12-30: pillars (-6,-11)+(-6,-10.5) with g19 shifted south 0.25",
  "g12|g22": "FIXED 2026-12-30: pillars (6,-11)+(6,-10.5) with g22 shifted south 0.25",
  "g20|g32": "SEALED 2026-12-30: pillars seal-pillar-w-1 (-6,-7.25) + seal-pillar-w-2 (-6,-6.75) (Vivy: not a passage)",
  "g20|g37": "SEALED 2026-12-30: same opening/pillars as g20|g32",
  "g23|g40": "SEALED 2026-12-30: pillars seal-pillar-e-1 (6,-7.25) + seal-pillar-e-2 (6,-6.75) (Vivy: not a passage)",
  "g23|g45": "SEALED 2026-12-30: same opening/pillars as g23|g40",
  "g74|y18": "FIXED 2026-12-30: two pillars (16.25,7.75)+(16.75,7.75) close it (CEO consensus: seam, repair directly)",
};

const rows = gaps.map((g, idx) => {
  const key = [g.a.id, g.b.id].sort().join("|");
  const cls = CLASS[key] || ["UNCLASSIFIED", "?", "new pair — classify before repair"];
  const cx = (g.gapRect.x0 + g.gapRect.x1) / 2;
  const cz = (g.gapRect.z0 + g.gapRect.z1) / 2;
  return {
    n: idx + 1, key, gap: +g.gap.toFixed(2), axis: g.axis,
    centre: [+cx.toFixed(2), +cz.toFixed(2)],
    gapRect: [g.gapRect.x0, g.gapRect.x1, g.gapRect.z0, g.gapRect.z1].map((v) => +v.toFixed(2)),
    overlap: +g.overlap.toFixed(2),
    a: { id: g.a.id, kind: g.a.kind, label: g.a.label, x: g.a.x, z: g.a.z, rot: g.a.rot },
    b: { id: g.b.id, kind: g.b.kind, label: g.b.label, x: g.b.x, z: g.b.z, rot: g.b.rot },
    physicallyPassable: g.gap > CHAR_DIAMETER,
    classification: cls[0], zones: cls[1], basis: cls[2],
    suggestedFix: FIX[key] || "—",
  };
});

const summary = {
  activeSceneId: payload.activeSceneId ?? null,
  activeSceneName: active ? active.name : null,
  layoutUpdatedAt: payload.updatedAt ?? null,
  visibleItems: visible.length,
  structuralPieces: structural.length,
  facingPairsLE1m: facing,
  filledPairs: filled,
  unfilledPairGaps: rows.length,
  seam: rows.filter((r) => r.classification === "seam").length,
  passageLikely: rows.filter((r) => r.classification === "passage?").length,
  unclassified: rows.filter((r) => r.classification === "UNCLASSIFIED").length,
};

if (asJson) {
  console.log(JSON.stringify({ summary, gaps: rows }, null, 2));
} else {
  console.log(`active scene id=${summary.activeSceneId} "${summary.activeSceneName}"`
    + ` updatedAt=${summary.layoutUpdatedAt} visible=${summary.visibleItems}`
    + ` structural=${summary.structuralPieces}`);
  console.log(`facing pairs <=1m: ${facing}, filled by piece/door: ${filled},`
    + ` unfilled pair-gaps: ${rows.length}`
    + ` (seam ${summary.seam}, passage? ${summary.passageLikely},`
    + ` unclassified ${summary.unclassified})`);
  for (const r of rows) {
    console.log(`#${r.n} gap=${r.gap.toFixed(2)}m axis=${r.axis} centre=(${r.centre[0]},${r.centre[1]})`
      + ` rect x[${r.gapRect[0]}..${r.gapRect[1]}] z[${r.gapRect[2]}..${r.gapRect[3]}]`
      + ` overlap=${r.overlap.toFixed(2)} passable>${CHAR_DIAMETER}:${r.physicallyPassable ? "yes" : "no"}`);
    console.log(`   ${r.a.id} ${r.a.kind} "${r.a.label}" (${r.a.x},${r.a.z},rot${r.a.rot})`
      + ` <-> ${r.b.id} ${r.b.kind} "${r.b.label}" (${r.b.x},${r.b.z},rot${r.b.rot})`);
    console.log(`   [${r.classification}] ${r.zones} — ${r.basis}`);
    console.log(`   fix(not applied): ${r.suggestedFix}`);
  }
}
process.exit(summary.unclassified ? 1 : 0);
