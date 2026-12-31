// Pure seat-system data + rules for the 3D Office (2026-12-30,
// Leo + CEO/Vivy consensus): every sittable kind's calibrated seat
// anchor / seat-top height / slot layout, main-workstation owners,
// private-zone rules and public-seat scoring. No engine, Three.js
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
}

export type SeatStyle = "work" | "meeting" | "leisure";
export type SeatPose = "desk" | "meeting" | "leisure";

export interface SeatKindSpec {
  /** Visual family: work / meeting / leisure chair. */
  style: SeatStyle;
  /** Cushion-top height in metres (builder must match exactly). */
  seatTop: number;
  /** Seat anchor offset along local z (backrest is local +z). */
  anchorZ: number;
  /** Approach/exit point distance beyond the front edge (local -z). */
  approachGap: number;
  /** Metres of width per seat slot (sofa/bench); 0 = single seat. */
  slotWidth: number;
  /** Width eaten by armrests/ends before slots are counted. */
  endWidth: number;
  /** Single chairs may visually turn 180° to face their desk/table
   *  when the layout placed the backrest toward it (v9 convention);
   *  multi-seat pieces never rotate. */
  turnable: boolean;
}

/* Calibrated per kind. seatTop is the cushion top the builder
   draws; the engine lifts/lowers the GLB hips (tuned to a 0.57m
   chair) by seatTop-0.66 so hips rest on the cushion and feet
   stay on the floor. */
export const SEAT_KIND_SPECS: Record<string, SeatKindSpec> = {
  chair:     { style: "work",    seatTop: 0.54, anchorZ: -0.02, approachGap: 0.38, slotWidth: 0, endWidth: 0,    turnable: true },
  cat_chair: { style: "leisure", seatTop: 0.57, anchorZ: -0.02, approachGap: 0.38, slotWidth: 0, endWidth: 0,    turnable: true },
  armchair:  { style: "leisure", seatTop: 0.63, anchorZ: -0.04, approachGap: 0.40, slotWidth: 0, endWidth: 0,    turnable: true },
  sofa:      { style: "leisure", seatTop: 0.82, anchorZ: -0.08, approachGap: 0.42, slotWidth: 0.95, endWidth: 0.64, turnable: false },
  bench:     { style: "leisure", seatTop: 0.50, anchorZ: -0.02, approachGap: 0.40, slotWidth: 0.95, endWidth: 0.3, turnable: false },
  bed:       { style: "leisure", seatTop: 0.61, anchorZ: 0,     approachGap: 0.45, slotWidth: 0, endWidth: 0,    turnable: false },
  smallbed:  { style: "leisure", seatTop: 0.55, anchorZ: 0,     approachGap: 0.45, slotWidth: 0, endWidth: 0,    turnable: false },
  /* A desk/workstation seat is the sitter's place behind it; when a
     real chair stands beside the desk the engine prefers that
     chair's spot (same owner) so the character sits ON the chair. */
  desk:        { style: "work", seatTop: 0.57, anchorZ: 0, approachGap: 0.55, slotWidth: 0, endWidth: 0, turnable: false },
  workstation: { style: "work", seatTop: 0.54, anchorZ: 0, approachGap: 0.55, slotWidth: 0, endWidth: 0, turnable: false },
};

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

/* ---- main workstations: hard-coded owners, extensible ----
   A main workstation (desk + its chair) belongs to exactly one
   character. Nobody else ever sits there — not when it is empty,
   not for a meeting, not when no public chair is free. The owner
   may still use public meeting/rest chairs temporarily.
   Future teams: each team's AI1–AI5 / 組長 seats in the v9 layout
   are already owned by those future members (owner ids below), so
   today's three characters never take them either. */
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

/* Future team seats already named in the layout: CEO隊 AI1–AI5,
   CCO隊 AI1–AI5 + 組長AI5, COO隊 AI1–AI5 + 組長AI5. Owner id is
   derived from the label so each future member owns exactly their
   own desk+chair and the design extends without code changes. */
const FUTURE_SEAT_LABEL = /^(CEO|CCO|COO)隊(組長)?\s*AI(\d)/;

export function futureSeatOwner(label: string): string | null {
  const m = FUTURE_SEAT_LABEL.exec(label || "");
  if (!m) return null;
  return `future:${(m[1] ?? "").toLowerCase()}-ai${m[3] ?? ""}`;
}

/** Owner of a piece by identity alone (exist id / label), or null
 *  when it is a public piece. Adjacency inheritance (an unlabelled
 *  chair beside an owned desk) is resolved by seatOwnerOf below. */
export function namedSeatOwner(item: SeatItemLike): string | null {
  for (const ws of MAIN_WORKSTATIONS) {
    if (item.exist && ws.exist.includes(item.exist)) return ws.who;
    if (ws.label.test(item.label || "")) return ws.who;
  }
  return futureSeatOwner(item.label || "");
}

const DESK_KINDS = new Set(["desk", "workstation"]);
const CHAIR_KINDS = new Set(["chair", "cat_chair", "armchair"]);

/** Full owner resolution: a chair beside an owned desk (or a desk
 *  beside an owned chair) inherits that owner, so the CEO's chair
 *  stays the CEO's even if someone renames it. */
export function seatOwnerOf(
  item: SeatItemLike,
  items: readonly SeatItemLike[],
): string | null {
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
    const owner = namedSeatOwner(other);
    if (owner) return owner;
  }
  return null;
}

/** Private zone of a piece: rest/visitor furniture inside a named
 *  person's area (CEO休息梳化, COO休息椅…). Only that person uses
 *  it; public-seat selection never sends anyone else in there. */
export function seatZoneOwner(item: SeatItemLike): string | null {
  const label = item.label || "";
  if (/^CEO(休息|訪客)/.test(label)) return "ceo";
  if (/^COO(休息|訪客)/.test(label)) return "coo";
  if (/^(CCO|Vivy)(休息|訪客)/.test(label)) return "vivy";
  return null;
}

/** May `who` sit on this piece at all? Main-workstation and
 *  private-zone pieces are owner-only, forever. */
export function canSitOn(
  who: string,
  item: SeatItemLike,
  items: readonly SeatItemLike[],
): boolean {
  const owner = seatOwnerOf(item, items);
  if (owner) return owner === who;
  const zone = seatZoneOwner(item);
  if (zone) return zone === who;
  return true;
}

/** Is this piece `who`'s own main workstation (desk or its chair)? */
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
