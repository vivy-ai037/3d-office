// Pure seat-system data + rules for the 3D Office: every sittable
// kind's calibrated seat anchor / seat-top height / slot layout,
// preferred-workstation identity and public-seat scoring. Leo
// 2026-12-31: ALL seats are public — no main-workstation or
// private-zone exclusivity; owner identity below is only a
// destination preference (who usually works where), never a
// permission. One character per seat slot is enforced by the
// engine's seat locks in scene.ts, not by ownership. No engine, Three.js
// or DOM imports — scene.ts (the engine) imports this and owns the
// live locks, paths and animation. Adding a new chair kind = one
// SEAT_KIND_SPECS row (+ its builder in scene.ts); adding a future
// team member = one MAIN_WORKSTATIONS row. Nothing here reads or
// writes the saved layout: footprints and coordinates never change.

export interface SeatItemLike {
  id: string;
  kind: string;
  label?: string | null;
  x: number;
  z: number;
  w: number;
  d: number;
  rot?: number | null;
  exist?: string | null;
  hidden?: boolean;
  /** Legacy player-set owner from before all-public seats. Kept
   *  for saved-scene compatibility only: it no longer restricts
   *  who may sit (canSitOn ignores it). assignSeatOwner now always
   *  writes 'public'. */
  seatOwner?: SeatOwnerSetting | null;
}

export type SeatOwnerSetting = "ceo" | "coo" | "vivy" | "public";

/** The player's explicit setting, or undefined when unset/invalid
 *  (old scenes, hand-edited JSON) — inference then applies. */
export function playerSeatOwner(
  item: SeatItemLike,
): SeatOwnerSetting | undefined {
  const v = item.seatOwner;
  return v === "ceo" || v === "coo" || v === "vivy" || v === "public"
    ? v
    : undefined;
}

/** Display label for an owner id (card badge / grey-out reason). */
export function seatOwnerLabel(owner: string | null): string {
  if (!owner) return "公共";
  if (owner === "ceo") return "CEO";
  if (owner === "coo") return "COO";
  if (owner === "vivy") return "Vivy";
  const m = /^future:[a-z]+-ai(\d+)$/.exec(owner);
  return m ? `AI${m[1]}` : owner;
}

export type SeatStyle = "work" | "meeting" | "leisure";
export type SeatPose = "desk" | "meeting" | "leisure";

export interface SeatKindSpec {
  /** Visual family: work / meeting / leisure chair. */
  style: SeatStyle;
  /** Cushion-top height in metres (builder must match exactly). */
  seatTop: number;
  /** Hips anchor height when seated: seatTop + 0.09 (Leo批
   *  2026-12-31 每款櫈 seatAnchor，hips=座面+0.09). */
  seatAnchor: number;
  /** Seat anchor offset along local z (backrest is local +z). */
  anchorZ: number;
  /** Approach/exit point distance beyond the front edge (local -z). */
  approachGap: number;
  /** Metres of width per seat slot (sofa/bench); 0 = single seat. */
  slotWidth: number;
  /** Width eaten by armrests/ends before slots are counted. */
  endWidth: number;
  /** May visually turn 180° to face its desk/table when the layout
   *  placed the backrest toward it (v9 convention). The turn is a
   *  permanent visual yaw (seatVisualYaw), empty or occupied — Leo
   *  2026-12-31: 空櫈唔好背住張枱. Saved rot never changes. */
  turnable: boolean;
}

/* Calibrated per kind. seatTop is the cushion top the builder
   draws; seatAnchor = seatTop + 0.09 stays as spec data. The
   sitter's butt contact point is calibrated per character below
   (CHAR_SEAT_CALIBRATION) — the old seatTop/seatAnchor-0.66 lift
   assumed hips tuned to a 0.66m seat, which no character has:
   measured on the real GLBs at Live scale (wrapper normalises
   height to 1.75m), the sit pose puts the butt at CEO 0.23m /
   COO 0.31m / Vivy 0.04m, so the old formula pushed everyone
   DOWN into the cushion. Feet dangle: chibi legs cannot reach
   the floor from a 0.54m seat and must not pull the body down. */
export const SEAT_KIND_SPECS: Record<string, SeatKindSpec> = {
  chair:     { style: "work",    seatTop: 0.54, seatAnchor: 0.63, anchorZ: -0.02, approachGap: 0.38, slotWidth: 0, endWidth: 0,    turnable: true },
  cat_chair: { style: "leisure", seatTop: 0.57, seatAnchor: 0.66, anchorZ: -0.02, approachGap: 0.38, slotWidth: 0, endWidth: 0,    turnable: true },
  armchair:  { style: "leisure", seatTop: 0.63, seatAnchor: 0.72, anchorZ: -0.04, approachGap: 0.40, slotWidth: 0, endWidth: 0,    turnable: true },
  sofa:      { style: "leisure", seatTop: 0.44, seatAnchor: 0.53, anchorZ: -0.08, approachGap: 0.42, slotWidth: 0.95, endWidth: 0.64, turnable: true },
  bench:     { style: "leisure", seatTop: 0.50, seatAnchor: 0.59, anchorZ: -0.02, approachGap: 0.40, slotWidth: 0.95, endWidth: 0.3, turnable: true },
  bed:       { style: "leisure", seatTop: 0.61, seatAnchor: 0.70, anchorZ: 0,     approachGap: 0.45, slotWidth: 0, endWidth: 0,    turnable: false },
  smallbed:  { style: "leisure", seatTop: 0.55, seatAnchor: 0.64, anchorZ: 0,     approachGap: 0.45, slotWidth: 0, endWidth: 0,    turnable: false },
  /* A desk/workstation seat is the sitter's place behind it; when a
     real chair stands beside the desk the engine prefers that
     chair's spot (same owner) so the character sits ON the chair. */
  desk:        { style: "work", seatTop: 0.57, seatAnchor: 0.66, anchorZ: 0, approachGap: 0.55, slotWidth: 0, endWidth: 0, turnable: false },
  workstation: { style: "work", seatTop: 0.54, seatAnchor: 0.63, anchorZ: 0, approachGap: 0.55, slotWidth: 0, endWidth: 0, turnable: false },
};

/* Per-character seat calibration, measured 2026-12-31 on the
   real models at Live scale (height normalised to 1.75m):
   buttY = world y of the butt/skirt contact point in the full
   sit pose with seatLift 0 (CEO/COO sit clip skinned vertices,
   |x|<0.18m centre band; Vivy skirt hem 0.438m + pose rootY
   base sink -0.40m). forward = extra shift toward the seat
   front (local -z) so the back/hair (back extent CEO 0.33m /
   COO 0.32m / Vivy 0.37m behind the hips) clears the backrest
   inner face instead of penetrating it ~0.12m. */
export interface CharSeatCalibration { buttY: number; forward: number }
export const CHAR_SEAT_CALIBRATION: Record<string, CharSeatCalibration> = {
  ceo:  { buttY: 0.23, forward: 0.12 },
  coo:  { buttY: 0.31, forward: 0.12 },
  vivy: { buttY: 0.04, forward: 0.16 },
};

/** Holder-local lift so the butt contact point rests exactly on
 *  seatTop. rootScale is the character root scale (1 desktop,
 *  1.22 on phones): the holder lives inside the scaled root, so
 *  the seat height is divided by it while buttY (already in
 *  holder-local sit-pose units) is not. No clamp: clamping to
 *  [-0.1, 0.25] was part of the sinking bug. */
export function seatLiftFor(
  who: string | null | undefined,
  seatTop: number,
  rootScale = 1,
  measured?: CharSeatCalibration | null,
): number {
  const cal = measured || (who && CHAR_SEAT_CALIBRATION[who]) || { buttY: 0.31, forward: 0.12 };
  return seatTop / (rootScale || 1) - cal.buttY;
}

/** Extra forward shift (local -z) for backrest kinds; bench/bed/
 *  desk spots keep their authored anchor. */
export function seatForwardFor(
  who: string | null | undefined,
  kind: string,
  measured?: CharSeatCalibration | null,
): number {
  if (!["chair", "cat_chair", "armchair", "sofa"].includes(kind)) return 0;
  const cal = measured || (who && CHAR_SEAT_CALIBRATION[who]) || { buttY: 0.31, forward: 0.12 };
  return cal.forward;
}

export function isSeatKind(kind: string): boolean {
  return kind in SEAT_KIND_SPECS;
}

/** Seat slots for one piece: sofa/bench get one lockable slot per
 *  ~0.95m of usable width (armrests excluded), everything else 1. */
export function seatSlotCount(item: SeatItemLike): number {
  const spec = SEAT_KIND_SPECS[item.kind];
  if (!spec || !spec.slotWidth) return 1;
  const usable = item.w - spec.endWidth;
  return Math.max(1, Math.floor(usable / spec.slotWidth) + (usable % spec.slotWidth > 0.55 ? 1 : 0));
}

/** Local-x centre of slot i (slots spread evenly, never overlap). */
export function seatSlotX(item: SeatItemLike, slot: number): number {
  const n = seatSlotCount(item);
  if (n <= 1) return 0;
  const spec = SEAT_KIND_SPECS[item.kind];
  const span = Math.min(item.w - (spec ? spec.endWidth : 0) - 0.35, (n - 1) * 0.95);
  return -span / 2 + (span * slot) / (n - 1);
}

/* ---- preferred workstations: identity, not permission ----
   Leo 2026-12-31: every seat is public. These rows only say whose
   usual desk a piece is, so behaviour can prefer it (deskSpot /
   isMain pose) while anyone may sit there when it is free.
   Future-team labels likewise only name a usual place. */
export interface MainWorkstation {
  who: string;
  /** Built-in registry ids (辦公室 preset). */
  exist: string[];
  /** Label patterns for saved-layout pieces (v9 names). */
  label: RegExp;
}

export const MAIN_WORKSTATIONS: MainWorkstation[] = [
  { who: "ceo",  exist: ["ceoDesk"],  label: /^CEO(椅|主椅|房枱|書枱|工位)/ },
  { who: "coo",  exist: ["leoDesk"],  label: /^COO(主椅|隊長|書枱|工位)/ },
  { who: "vivy", exist: ["vivyDesk"], label: /^(CCO隊長|Vivy(椅|主椅|書枱|工位))/ },
];

/* Future team seats named in the layout (CEO隊 AI1–AI5 etc.):
   identity derived from the label for preference only. */
const FUTURE_SEAT_LABEL = /^(CEO|CCO|COO)隊(組長)?\s*AI(\d)/;

export function futureSeatOwner(label: string): string | null {
  const m = FUTURE_SEAT_LABEL.exec(label || "");
  if (!m) return null;
  return `future:${(m[1] ?? "").toLowerCase()}-ai${m[3] ?? ""}`;
}

/** Preferred-workstation identity by exist id / label, or null.
 *  Never a sitting permission (all seats are public). */
export function namedSeatOwner(item: SeatItemLike): string | null {
  for (const ws of MAIN_WORKSTATIONS) {
    if (item.exist && ws.exist.includes(item.exist)) return ws.who;
    if (ws.label.test(item.label || "")) return ws.who;
  }
  return futureSeatOwner(item.label || "");
}

const DESK_KINDS = new Set(["desk", "workstation"]);
const CHAIR_KINDS = new Set(["chair", "cat_chair", "armchair"]);

/** Full identity resolution for preference: a chair beside a named
 *  desk (or vice versa) inherits that identity. Legacy player
 *  settings still steer preference; 'public' clears it. Sitting
 *  permission is canSitOn, which is always true. */
export function seatOwnerOf(
  item: SeatItemLike,
  items: readonly SeatItemLike[],
): string | null {
  /* Legacy player setting steers preference only. */
  const setting = playerSeatOwner(item);
  if (setting) return setting === "public" ? null : setting;
  const named = namedSeatOwner(item);
  if (named) return named;
  if (!CHAIR_KINDS.has(item.kind) && !DESK_KINDS.has(item.kind)) return null;
  for (const other of items) {
    if (other === item || other.hidden) continue;
    const pair =
      (CHAIR_KINDS.has(item.kind) && DESK_KINDS.has(other.kind)) ||
      (DESK_KINDS.has(item.kind) && CHAIR_KINDS.has(other.kind));
    if (!pair) continue;
    if (Math.hypot(other.x - item.x, other.z - item.z) > 1.7) continue;
    /* A public neighbour lends no identity. */
    const otherSetting = playerSeatOwner(other);
    if (otherSetting === "public") continue;
    const owner = otherSetting ?? namedSeatOwner(other);
    if (owner) return owner;
  }
  return null;
}

/** Former private-zone identity. All seats are public now, so
 *  there is no zone owner; kept as an API returning null so old
 *  callers/badges read 公共 instead of a stale exclusive label. */
export function seatZoneOwner(_item: SeatItemLike): string | null {
  return null;
}

/** May `who` sit on this piece? Leo 2026-12-31: yes — every
 *  chair/sofa/bench/bed/desk seat is public, including former
 *  CEO/COO/Vivy main workstations, rest zones, future-team seats
 *  and pieces with a legacy seatOwner setting. Occupancy is the
 *  engine seat lock's job (one character per slot), not this. */
export function canSitOn(
  who: string,
  item: SeatItemLike,
  _items: readonly SeatItemLike[],
): boolean {
  const setting = playerSeatOwner(item);
  return !setting || setting === "public" || setting === who;
}

/** Is this piece `who`'s preferred workstation (preference only)? */
export function isMainWorkstationOf(
  who: string,
  item: SeatItemLike,
  items: readonly SeatItemLike[],
): boolean {
  return seatOwnerOf(item, items) === who;
}

/** Public zone keyword of a label, for same-zone preference. */
export function seatZoneName(item: SeatItemLike): string {
  const label = item.label || "";
  for (const zone of ["會議", "茶水", "等候", "大堂", "走廊", "露台", "影印", "休息"]) {
    if (label.includes(zone)) return zone;
  }
  return "";
}

export interface SeatCandidate {
  dist: number;
  zone: string;
  /** Small deterministic jitter so two characters don't always
   *  converge on the identical nearest chair. */
  jitter: number;
}

/** Public-seat score: nearer wins, same zone as the character's
 *  current area gets a bonus. Lower is better. */
export function seatScore(c: SeatCandidate, currentZone: string): number {
  return c.dist - (c.zone && c.zone === currentZone ? 2.5 : 0) + c.jitter;
}

/** Pose family for a seat in context: own desk = typing, meeting
 *  chairs = meeting, sofa/bench/armchair rest = leisure. */
export function seatPoseFor(
  item: SeatItemLike,
  opts: { isMain: boolean; nearDesk: boolean; nearTable: boolean },
): SeatPose {
  if (opts.isMain || DESK_KINDS.has(item.kind) || opts.nearDesk) return "desk";
  if ((item.label || "").includes("會議") || opts.nearTable) return "meeting";
  return "leisure";
}

/* ---- chair facing (Leo 2026-12-31: 把所有櫈轉返向枱) ----
   Builders draw the backrest at local +z and the sitter facing
   local -z. The v9 layout placed most desk/table seats with the
   served furniture on the backrest side (labels say 面向枱, but
   the saved rot has the backrest toward the desk), and the old
   engine only turned the chair visually while somebody sat on
   it — empty chairs sat with their backs to their desks.

   The fix is one permanent visual yaw, computed here and used by
   every render path (ECS group transform for GLB + procedural
   pieces, the occupied seat visual, the build-mode ghost): a
   seat that serves a desk/workstation/pc_desk/table within
   SEAT_SERVE_MAX_DIST with that furniture on its backrest side
   (dot > 0.45) renders turned 180°, empty or occupied, so there
   is no occupied-only flip and no double-flip. Seats already
   facing their furniture (dot < -0.45), seats facing sideways,
   and seats serving nothing (corridor/terrace benches, lobby
   sofas) keep yaw 0. Saved layout rot/coordinates never change,
   so approach/exit stay on the open side away from the desk.

   2.3m: the rest armchairs sit 2.0m from their tea tables and
   must not be missed (the old 1.9m neighbour scan missed them);
   the nearest non-serving seat in the v9 scene is 3.54m from
   any table, so 2.3 separates serving from non-serving cleanly. */
export const SEAT_FACE_KINDS = new Set([
  "chair", "cat_chair", "armchair", "sofa", "bench",
]);
export const SEAT_SERVE_KINDS = new Set([
  "desk", "workstation", "pc_desk", "table",
]);
export const SEAT_SERVE_MAX_DIST = 2.3;

export interface SeatServeTarget {
  item: SeatItemLike;
  dist: number;
  /** >0: furniture on the backrest side (local +z); <0: in front. */
  dot: number;
}

/** Nearest desk/table this seat serves, or null when it serves
 *  nothing (too far from every desk/table to belong to one). */
export function seatServeTarget(
  item: SeatItemLike,
  items: readonly SeatItemLike[],
): SeatServeTarget | null {
  if (!SEAT_FACE_KINDS.has(item.kind)) return null;
  const th = ((item.rot || 0) * Math.PI) / 180;
  const vx = Math.sin(th), vz = Math.cos(th); /* local +z in world */
  let best: SeatServeTarget | null = null;
  for (const other of items) {
    if (other === item || other.id === item.id || other.hidden) continue;
    if (!SEAT_SERVE_KINDS.has(other.kind)) continue;
    const dx = other.x - item.x, dz = other.z - item.z;
    const dist = Math.hypot(dx, dz);
    if (dist > SEAT_SERVE_MAX_DIST || dist < 0.01) continue;
    if (!best || dist < best.dist)
      best = { item: other, dist, dot: (dx * vx + dz * vz) / dist };
  }
  return best;
}

/** True when the served desk/table is behind the backrest: the
 *  seat as saved faces away from its furniture. */
export function seatFacesAway(
  item: SeatItemLike,
  items: readonly SeatItemLike[],
): boolean {
  const spec = SEAT_KIND_SPECS[item.kind];
  if (!spec || !spec.turnable) return false;
  const serve = seatServeTarget(item, items);
  return !!serve && serve.dot > 0.45;
}

/** The one visual yaw offset (radians, added to the saved rot)
 *  every render path applies: PI when the seat must turn to face
 *  its desk/table, else 0. Empty and occupied use the same value. */
export function seatVisualYaw(
  item: SeatItemLike,
  items: readonly SeatItemLike[],
): number {
  return seatFacesAway(item, items) ? Math.PI : 0;
}

/** No kind is assignable any more: all seats are public, so the
 *  ownership row must not offer CEO/COO/Vivy exclusivity. */
export function isOwnershipKind(kind: string): boolean {
  return CHAIR_KINDS.has(kind) || DESK_KINDS.has(kind) || kind === "sofa" || kind === "bench" || kind === "armchair";
}

/** Assign a main workstation: explicit ceo/coo/vivy honoured
 *  (their previous main seat demotes to public); null/public
 *  stays public, the default. Returns null for unknown id. */
export function assignSeatOwner(
  items: SeatItemLike[],
  itemId: string,
  setting: SeatOwnerSetting | null,
): { item: SeatItemLike; demotedIds: string[] } | null {
  const item = items.find((i) => i.id === itemId);
  if (!item) return null;
  const demotedIds: string[] = [];
  if (setting && setting !== "public") {
    for (const other of items) {
      if (other !== item && playerSeatOwner(other) === setting) {
        other.seatOwner = "public";
        demotedIds.push(other.id);
      }
    }
  }
  item.seatOwner = setting ?? "public";
  return { item, demotedIds };
}
