import {extensions} from "./extensions";
// Server state for the 3D Office: quota bars, working/idle status, the
// shared task board and presence. Mutations push to every open page over
// the host's realtime (WebSocket) channel via targeted query invalidation
// — no 5s polling for commands; the Muses write quota/status at task
// start and end (no live quota API exists, so timestamps are shown and
// stale values read as last-known).

import { defineAction, z, type ActionsModule, type Ctx } from "@hatch/space-sdk";
import { asc, desc, eq, lt } from "drizzle-orm";
import * as schema from "./schema";
import { LIVE_PACKAGE_SEED } from "./seed-data";
import { VIVY_DATA_GZIP_B64_0 } from "./assets/vivy-data-0";
// Vivy GLB embedded in the server bundle (gzip+base64; decoded bytes
// are the identical 1,822,340-byte GLB with 1024 JPEG textures like
// CEO/COO, sha256 2160856b…b689; the 4096 original is kept
// unbundled in backups/). Delivered over the actions channel in
// 6MB slices (one slice at this size): ./assets fetches fail in
// Leo's blob iframe, while actions already work there. CEO/COO
// now use getOfficeLook through the same Actions transport.
const VIVY_GLB_GZIP_B64 = VIVY_DATA_GZIP_B64_0.join("");
const VIVY_GLB_CHUNK = 6_000_000;
const VIVY_GLB_CHUNKS = Math.ceil(VIVY_GLB_GZIP_B64.length / VIVY_GLB_CHUNK);

const whoSchema = z.enum(["ceo", "coo", "vivy"]);
type Who = z.infer<typeof whoSchema>;
const taskStatusSchema = z.enum(["todo", "doing", "done"]);
const charCommandSchema = z.enum([
  "desk", "meeting", "coffee", "goto", "ceo", "coo", "vivy",
  "use", "wave", "idle", "routine",
]);
const emojiEventSchema = z.enum([
  "start", "finish", "wait", "problem", "rest", "greet",
]);
const doorEventSchema = z.enum([
  "stand", "reach_peak", "door_peak", "pass", "closed",
]);
const commandRowSchema = z
  .object({
    id: z.number(),
    command: charCommandSchema,
    x: z.number().nullable(),
    z: z.number().nullable(),
    createdAt: z.string(),
  })
  .nullable();
const PRESENCE_TTL_MS = 20_000;

// Targeted realtime push: state changes refetch only the state query on
// open pages; layout saves refetch only the layout. Invalidating
// everything made every goto rebuild the furniture layout too, which
// read as a page reload.
function invalidateState(ctx: Ctx) {
  ctx.invalidateQueries({ queryKey: ["office-state"] });
}
function invalidateLayout(ctx: Ctx) {
  ctx.invalidateQueries({ queryKey: ["office-layout"] });
}

const personSchema = z.object({
  // null = quota never reported yet (Vivy until GAME LEO's Muse writes
  // a real figure); the bar shows ？ rather than an invented number.
  quota: z.number().nullable(),
  status: z.enum(["working", "idle"]).nullable(),
  updatedAt: z.string(),
  // Latest explicit emoji event for this character (Leo PR #9):
  // pages show it once, deduped by id, ignored after 15s.
  emojiEvent: emojiEventSchema.nullable(),
  emojiEventId: z.number().nullable(),
  emojiEventAt: z.string().nullable(),
});

const stateResponse = z.object({
  ceo: personSchema,
  coo: personSchema,
  vivy: personSchema,
  tasks: z.array(
    z.object({ id: z.number(), text: z.string(), status: taskStatusSchema }),
  ),
  presence: z.array(z.object({ role: z.string(), self: z.boolean() })),
  cooCommand: commandRowSchema,
  ceoCommand: commandRowSchema,
  vivyCommand: commandRowSchema,
  speech: z
    .object({
      id: z.number(),
      who: whoSchema,
      text: z.string(),
      createdAt: z.string(),
    })
    .nullable(),
  serverTime: z.string(),
});

type State = z.infer<typeof stateResponse>;
// Build-mode floor plan item: a room or furniture piece on the full
// 280x280-cell map (140x140m, r=70 ground circle; Leo PR #8). `exist` names a built-in scene group (CEO room, CEO desk, ...)
// whose transform the item drives; null means an added piece the scene
// builds from `kind`. `hidden` is a deleted built-in (reset restores it).
const layoutItemSchema = z.object({
  id: z.string().min(1).max(64),
  kind: z.enum([
    "room", "wall", "floor",
    "fountain", "bench", "cherry_tree", "flowerbed", "telescope",
    "reception_counter", "task_board", "coffee_machine", "microwave",
    "water_dispenser", "snack_rack", "pendant_light", "sign",
    "workstation", "pc_desk",
    "desk", "chair", "sofa", "table", "plant",
    "bookshelf", "rug", "lamp", "tv", "whiteboard", "fridge", "counter",
    "tree", "door", "stairs", "railing", "curtain", "bed", "wardrobe", "armchair", "piano", "sink", "toilet", "bathtub", "aquarium", "fireplace", "vending", "screen", "painting", "mirror", "clock",
    "pooltable", "smallbed", "printer", "cat_chair",
    "nook_lamp", "nook_coffee", "nook_planter", "nook_journal",
    "toilet_men_sign", "toilet_women_sign",
    // auto-registered built-in props (plants, signs, the floor slab…)
    "decor",
  ]),
  label: z.string().trim().min(1).max(24),
  x: z.number().min(-70).max(70),
  z: z.number().min(-70).max(70),
  // built-in floor slab / glass shell are 36x24, so allow big footprints
  w: z.number().min(0.4).max(60),
  d: z.number().min(0.4).max(60),
  rot: z.number().min(-360).max(360),
  exist: z.string().max(32).nullable(),
  hidden: z.boolean(),
  // Player-set main-chair owner (Leo 2026-12-31, chair ownership
  // popup): ceo/coo/vivy = exclusive main chair, public = player
  // explicitly made it public (overrides label inference). Absent =
  // unset, old scenes keep loading with no migration. Optional so
  // the zod object does not strip it on save/parse.
  seatOwner: z.enum(["ceo", "coo", "vivy", "public"]).nullable().optional(),
  // Door/window attachments on a wall (Leo 2026-12-31, 明日之後式):
  // the wall item carries the openings, the leaf is a door item with
  // wallId+attachId. Optional so old scenes keep loading.
  attachments: z.array(z.object({
    id: z.string().min(1).max(64),
    type: z.enum(["door", "window"]),
    style: z.string().min(1).max(32),
    along: z.number().min(-30).max(30),
    w: z.number().min(0.4).max(4),
    h: z.number().min(0.4).max(2.5),
    sill: z.number().min(0).max(2.1),
  })).max(64).optional(),
  wallId: z.string().min(1).max(64).optional(),
  attachId: z.string().min(1).max(64).optional(),
  doorStyle: z.string().min(1).max(32).optional(),
  // Unified wall/floor texture style (Leo 2026-12-31): style swap
  // changes only texture/material, never kind/footprint. Optional
  // so old scenes (legacy wall/floor kinds) load with no migration.
  style: z.string().min(1).max(32).optional(),
});
// Cap raised 800 -> 1000 (2026-12-31): the sealed v9 scene sits at
// exactly 800 items, so no new piece (incl. desk-nook props) could
// be placed or saved at all under the old cap.
const layoutItemsSchema = z.array(layoutItemSchema).max(1000);
type LayoutItems = z.infer<typeof layoutItemsSchema>;

const sceneSummarySchema = z.object({
  id: z.number(),
  name: z.string(),
  preset: z.boolean(),
  itemCount: z.number().nullable(),
  updatedAt: z.string(),
});
const layoutResponseSchema = z.object({
  items: layoutItemsSchema,
  // false = no saved items: the client uses its built-in office defaults.
  // items=[] with hasLayout=true is the empty scene.
  hasLayout: z.boolean(),
  updatedAt: z.string().nullable(),
  activeSceneId: z.number().nullable(),
  scenes: z.array(sceneSummarySchema),
});
type LayoutResponse = z.infer<typeof layoutResponseSchema>;

/* Leo 2026-12-31: old per-style floor/wall kinds are deleted; only
   the unified 'floor'/'wall' kinds remain, style = texture. Saved
   scenes still holding legacy kinds migrate here on every read
   (ids/positions/sizes preserved), so nothing breaks and the next
   save writes only new kinds. doorwall -> wall + door attachment,
   its centred door leaf gains wallId/attachId. */
const LEGACY_FLOOR_STYLE: Record<string, string> = {
  floor_oak: "oak", floor_dark: "dark", floor_white: "white",
  floor_marble: "marble", floor_tatami: "tatami", floor_stone: "stone",
  floor_grass: "grass", floor_sand: "sand", floor_concrete: "concrete",
  floor_carpet: "carpet",
};
const LEGACY_WALL_STYLE: Record<string, string> = {
  wall_wood_slat: "wood_slat", wall_cream_panel: "cream_panel",
  wall_glass_mint: "mint_glass", glasswall: "mint_glass",
};
function migrateLegacyKinds(raw: unknown): unknown {
  if (!Array.isArray(raw)) return raw;
  // Pillar kind removed entirely (Leo 2027-01-01): saved pillars are
  // dropped on every read (next save persists the removal). This
  // filter must run before the kind-enum parse below, or one saved
  // pillar would fail the whole layout parse and lose the scene.
  const items = (raw as Record<string, unknown>[])
    .filter((item) => !item || typeof item !== "object"
      || item.kind !== "pillar");
  return items.map((item) => {
    if (!item || typeof item !== "object") return item;
    const kind = item.kind as string;
    if (LEGACY_FLOOR_STYLE[kind]) {
      return { ...item, kind: "floor",
        style: (item.style as string) || LEGACY_FLOOR_STYLE[kind] };
    }
    if (LEGACY_WALL_STYLE[kind]) {
      return { ...item, kind: "wall",
        style: (item.style as string) || LEGACY_WALL_STYLE[kind] };
    }
    if (kind === "doorwall") {
      const attId = `${item.id}:door`;
      return { ...item, kind: "wall",
        style: (item.style as string) || "cream_panel",
        attachments: Array.isArray(item.attachments) && item.attachments.length
          ? item.attachments
          : [{ id: attId, type: "door", style: "double_glass",
              along: 0, w: 1, h: 2.15, sill: 0 }] };
    }
    if (kind === "door" && !item.wallId) {
      const host = items.find((o) => o && o.kind === "doorwall"
        && Math.abs((o.x as number) - (item.x as number)) < 0.05
        && Math.abs((o.z as number) - (item.z as number)) < 0.05);
      if (host) return { ...item, wallId: host.id,
        attachId: `${host.id}:door`, doorStyle: "double_glass" };
    }
    if (kind === "floor" && !item.style) return { ...item, style: "plain" };
    if (kind === "wall" && !item.style) return { ...item, style: "cream_panel" };
    return item;
  });
}
function parseLayoutData(data: string | null): LayoutItems | null {
  if (data === null) return null;
  try {
    const parsed = layoutItemsSchema.safeParse(
      migrateLegacyKinds(JSON.parse(data)));
    return parsed.success ? parsed.data : null;
  } catch {
    return null;
  }
}

type LayoutItem = LayoutItems[number];

/* --- Build-mode rules, enforced on the server (Vivy, 2026-12-29:
   「係因為你用唔到建造模式 我先比你用api 但你都要跟返建造模式規矩架」).
   The API is only transport; it may not create anything the build UI
   could not. These mirror scene.ts exactly: structural pieces
   (BM_FINE) rotate in 90° steps and snap to 0.25m, everything else
   rotates in 45° steps and snaps to 0.5m, floors are orthogonal,
   sizes snap to 0.5m within the resize clamps (w<=20, d<=14), solid
   pieces may touch but not overlap (90° wall corner joints <=0.12m²
   allowed, door inside its doorwall allowed), floor tiles may not
   overlap each other, and indoor pieces (BM_FLOOR_REQ) must stand on
   floor — furniture wholly, walls on a floor edge. Grass is only for
   trees/plants/lamps/rugs/floors. Items already saved and submitted
   unchanged are grandfathered (the build UI's own rule: the placement
   rules bite on new placement / moves, never auto-delete); every new
   or changed item must comply in full. Built-in `exist` pieces keep
   their authored sizes, so only their rotation step is checked. --- */
const BM_FINE = new Set(["wall", "door", "railing", "curtain"]);
const BM_FLOOR_KINDS = new Set(["floor"]);
const BM_NONSOLID = new Set([...BM_FLOOR_KINDS, "rug", "curtain", "painting", "mirror", "clock", "pendant_light", "sign", "decor",
  // Desk-nook props sit ON a desk/counter surface, so they must be
  // allowed to overlap their host piece (height is derived client-side
  // from the host under them; nothing extra is stored).
  "nook_lamp", "nook_coffee", "nook_planter", "nook_journal",
  "toilet_men_sign", "toilet_women_sign"]);
// Desk-nook props snap on the fine 0.25m lattice so several can share
// one desktop (mirrors BM_DESK_PROP in client catalog.ts).
const BM_DESK_PROP = new Set(["nook_lamp", "nook_coffee", "nook_planter", "nook_journal"]);
const BM_FLOOR_REQ = new Set([
  "wall", "door", "railing", "stairs",
  "desk", "chair", "sofa", "table", "bookshelf", "counter", "fridge", "tv",
  "whiteboard", "bed", "smallbed", "wardrobe", "armchair", "piano", "sink",
  "toilet", "bathtub", "aquarium", "fireplace", "vending", "pooltable",
  "printer", "screen", "telescope", "reception_counter", "task_board",
  "coffee_machine", "microwave", "water_dispenser", "snack_rack",
  "pendant_light", "workstation", "cat_chair", "pc_desk",
]);
// Catalogue kinds the build UI can place — exactly the client's
// BM_KINDS (58 kinds). No prebuilt "room" piece (Vivy 2026-12-29:
// players assemble piece by piece); "room" stays in the kind enum
// only so room items already in saved scenes keep loading, moving
// and saving (grandfathered below) — new rooms cannot be created.
// scripts/check-catalog-consistency.mjs fails if this list, BM_KINDS
// or the builders drift.
const BM_CATALOG = new Set([
  "wall", "door", "stairs",
  "railing", "curtain", ...BM_FLOOR_KINDS,
  "desk", "chair", "workstation", "pc_desk", "reception_counter", "task_board",
  "whiteboard", "bookshelf", "counter", "printer", "tv",
  "sofa", "armchair", "cat_chair", "table", "bed", "smallbed", "wardrobe", "fridge",
  "sink", "toilet", "bathtub", "aquarium", "fireplace", "vending",
  "pooltable", "piano", "coffee_machine", "microwave", "water_dispenser",
  "snack_rack",
  "fountain", "bench", "cherry_tree", "flowerbed", "tree", "plant",
  "rug", "lamp", "pendant_light", "sign", "screen", "painting", "mirror",
  "clock", "telescope",
  "nook_lamp", "nook_coffee", "nook_planter", "nook_journal",
  "toilet_men_sign", "toilet_women_sign",
]);
// Catalogue original sizes (Leo, 2026-12-30: 「鎖死返所有物品大小，
// 就算經 API 都唔可以修改原本大小」). Exactly the client's BM_KINDS
// w/d for all 58 kinds; scripts/check-catalog-consistency.mjs fails
// if the two tables drift. Enforced in buildRuleViolations below:
// a NEW catalogue item must carry exactly this w/d, and an EXISTING
// item (catalogue, built-in `exist`, or legacy room) may never change
// w/d from its saved size. No UI cooperation needed — saveLayout /
// saveScene reject the whole save on any mismatch.
const BM_CATALOG_SIZE: Record<string, { w: number; d: number }> = {
  wall: { w: 2, d: 0.5 }, door: { w: 1, d: 0.5 },
  stairs: { w: 1.5, d: 3 }, railing: { w: 2, d: 0.5 }, curtain: { w: 2, d: 0.5 },
  floor: { w: 2, d: 2 }, desk: { w: 2, d: 1 },
  chair: { w: 1, d: 1 }, workstation: { w: 2, d: 1 }, pc_desk: { w: 2, d: 1 }, reception_counter: { w: 2.5, d: 1 }, task_board: { w: 2, d: 0.5 },
  whiteboard: { w: 2, d: 0.5 }, bookshelf: { w: 1.5, d: 0.5 }, counter: { w: 2, d: 1 }, printer: { w: 1, d: 1 },
  tv: { w: 2, d: 0.5 }, sofa: { w: 2.5, d: 1 }, armchair: { w: 1, d: 1 }, cat_chair: { w: 1, d: 1 },
  table: { w: 1.5, d: 1 }, bed: { w: 1.5, d: 2.5 }, smallbed: { w: 1, d: 2 }, wardrobe: { w: 1.5, d: 0.5 },
  fridge: { w: 1, d: 1 }, sink: { w: 1, d: 0.5 }, toilet: { w: 0.5, d: 1 }, bathtub: { w: 1.5, d: 1 },
  aquarium: { w: 1.5, d: 0.5 }, fireplace: { w: 1.5, d: 0.5 }, vending: { w: 1, d: 1 }, pooltable: { w: 3, d: 1.5 },
  piano: { w: 1.5, d: 1.5 }, coffee_machine: { w: 1, d: 0.5 }, microwave: { w: 1, d: 0.5 }, water_dispenser: { w: 0.5, d: 0.5 },
  snack_rack: { w: 1.5, d: 0.5 }, fountain: { w: 3, d: 3 }, bench: { w: 2, d: 0.5 }, cherry_tree: { w: 2.5, d: 2.5 },
  flowerbed: { w: 2, d: 1 }, tree: { w: 2.5, d: 2.5 }, plant: { w: 1, d: 1 }, rug: { w: 2.5, d: 2 },
  lamp: { w: 1, d: 1 }, pendant_light: { w: 1, d: 1 }, sign: { w: 1.5, d: 0.5 }, screen: { w: 2, d: 0.5 },
  painting: { w: 1.5, d: 0.5 }, mirror: { w: 1, d: 0.5 }, clock: { w: 1, d: 0.5 }, telescope: { w: 1, d: 1 },
  nook_lamp: { w: 0.5, d: 0.5 }, nook_coffee: { w: 0.5, d: 0.5 },
  nook_planter: { w: 0.5, d: 0.5 }, nook_journal: { w: 0.5, d: 0.5 },
  toilet_men_sign: { w: 0.5, d: 0.5 }, toilet_women_sign: { w: 0.5, d: 0.5 },
};

function bmAxes(it: LayoutItem) {
  const th = ((it.rot || 0) * Math.PI) / 180;
  return {
    u: { x: Math.cos(th), z: -Math.sin(th) },
    v: { x: Math.sin(th), z: Math.cos(th) },
  };
}
function bmRectOverlap(a: LayoutItem, b: LayoutItem): boolean {
  const aa = bmAxes(a);
  const ab = bmAxes(b);
  for (const ax of [aa.u, aa.v, ab.u, ab.v]) {
    const ca = a.x * ax.x + a.z * ax.z;
    const cb = b.x * ax.x + b.z * ax.z;
    const ra =
      Math.abs(ax.x * aa.u.x + ax.z * aa.u.z) * (a.w / 2) +
      Math.abs(ax.x * aa.v.x + ax.z * aa.v.z) * (a.d / 2);
    const rb =
      Math.abs(ax.x * ab.u.x + ax.z * ab.u.z) * (b.w / 2) +
      Math.abs(ax.x * ab.v.x + ax.z * ab.v.z) * (b.d / 2);
    if (Math.abs(ca - cb) >= ra + rb - 0.02) return false; // touching is fine
  }
  return true;
}
function bmRectCorners(it: LayoutItem): [number, number][] {
  const { u, v } = bmAxes(it);
  const hw = it.w / 2;
  const hd = it.d / 2;
  return [
    [it.x + u.x * hw + v.x * hd, it.z + u.z * hw + v.z * hd],
    [it.x - u.x * hw + v.x * hd, it.z - u.z * hw + v.z * hd],
    [it.x - u.x * hw - v.x * hd, it.z - u.z * hw - v.z * hd],
    [it.x + u.x * hw - v.x * hd, it.z + u.z * hw - v.z * hd],
  ];
}
function bmPolyArea(p: [number, number][]): number {
  let s = 0;
  for (let i = 0; i < p.length; i++) {
    const a = p[i] as [number, number];
    const b = p[(i + 1) % p.length] as [number, number];
    s += a[0] * b[1] - b[0] * a[1];
  }
  return s / 2;
}
function bmOverlapArea(a: LayoutItem, b: LayoutItem): number {
  let ca = bmRectCorners(a);
  let cb = bmRectCorners(b);
  if (bmPolyArea(ca) < 0) ca = ca.reverse();
  if (bmPolyArea(cb) < 0) cb = cb.reverse();
  let out = ca;
  for (let i = 0; i < cb.length && out.length; i++) {
    const p0 = cb[i] as [number, number];
    const p1 = cb[(i + 1) % cb.length] as [number, number];
    const input = out;
    out = [];
    for (let j = 0; j < input.length; j++) {
      const p = input[j] as [number, number];
      const q = input[(j + 1) % input.length] as [number, number];
      const sp = (p1[0] - p0[0]) * (p[1] - p0[1]) - (p1[1] - p0[1]) * (p[0] - p0[0]);
      const sq = (p1[0] - p0[0]) * (q[1] - p0[1]) - (p1[1] - p0[1]) * (q[0] - p0[0]);
      if (sp >= 0) out.push(p);
      if (sp >= 0 !== sq >= 0) {
        const t = sp / (sp - sq);
        out.push([p[0] + (q[0] - p[0]) * t, p[1] + (q[1] - p[1]) * t]);
      }
    }
  }
  return out.length < 3 ? 0 : Math.abs(bmPolyArea(out));
}
function bmPointInRect(px: number, pz: number, c: LayoutItem, pad: number): boolean {
  const th = ((c.rot || 0) * Math.PI) / 180;
  const dx = px - c.x;
  const dz = pz - c.z;
  const lx = dx * Math.cos(th) - dz * Math.sin(th);
  const lz = dx * Math.sin(th) + dz * Math.cos(th);
  return Math.abs(lx) <= c.w / 2 + pad && Math.abs(lz) <= c.d / 2 + pad;
}
function bmFloorOK(item: LayoutItem, items: LayoutItems): boolean {
  if (!BM_FLOOR_REQ.has(item.kind)) return true;
  const floors = items.filter(
    (o) =>
      o.id !== item.id &&
      !o.hidden &&
      (o.kind === "room" || o.exist === "prop1" ||
        (BM_FLOOR_KINDS.has(o.kind) && !(o.kind === "floor" && o.style === "grass"))),
  );
  if (!floors.length) return false;
  if (BM_FINE.has(item.kind) || item.kind === "stairs") {
    return floors.some((f) => bmRectOverlap(item, f));
  }
  const { u, v } = bmAxes(item);
  const hw = Math.max(0, item.w / 2 - 0.06);
  const hd = Math.max(0, item.d / 2 - 0.06);
  const pts: [number, number][] = [[item.x, item.z]];
  for (const s of [[1, 1], [-1, 1], [-1, -1], [1, -1]] as const) {
    pts.push([
      item.x + u.x * hw * s[0] + v.x * hd * s[1],
      item.z + u.z * hw * s[0] + v.z * hd * s[1],
    ]);
  }
  return pts.every((p) => floors.some((f) => bmPointInRect(p[0], p[1], f, 0.02)));
}
function bmOverlapViolations(item: LayoutItem, items: LayoutItems): string[] {
  const out: string[] = [];
  if (BM_FLOOR_KINDS.has(item.kind)) {
    for (const o of items) {
      if (o.id === item.id || o.hidden || !BM_FLOOR_KINDS.has(o.kind)) continue;
      if (bmRectOverlap(item, o)) out.push(`${item.id} 地板同 ${o.id} 重疊`);
    }
    return out;
  }
  if (BM_NONSOLID.has(item.kind)) return out;
  for (const o of items) {
    if (o.id === item.id || o.hidden || BM_NONSOLID.has(o.kind)) continue;
    if ((item.kind === "room") !== (o.kind === "room")) continue;
    if (
      (item.kind === "door" && item.wallId === o.id) ||
      (o.kind === "door" && o.wallId === item.id)
    ) {
      continue;
    }
    if (!bmRectOverlap(item, o)) continue;
    if (BM_FINE.has(item.kind) && BM_FINE.has(o.kind) && bmOverlapArea(item, o) <= 0.12) {
      continue; // 90° corner joint
    }
    out.push(`${item.id} 同 ${o.id} 重疊`);
  }
  return out;
}
const isMultiple = (v: number, step: number) =>
  Math.abs(v / step - Math.round(v / step)) < 1e-6;
const normRot = (r: number) => ((r % 360) + 360) % 360;
// seatOwner is deliberately NOT compared: an owner-only change on a
// grandfathered piece (designed overlap etc.) must still save; the
// value itself is enum-validated by zod and the one-main-chair rule
// is checked separately in buildRuleViolations.
function sameItem(a: LayoutItem, b: LayoutItem): boolean {
  return (
    a.kind === b.kind && a.label === b.label && a.x === b.x && a.z === b.z &&
    a.w === b.w && a.d === b.d && a.rot === b.rot && a.exist === b.exist &&
    a.hidden === b.hidden
  );
}
// Returns build-rule violations for every new/changed item in `items`
// relative to the currently stored layout `baseline`.
// Kinds that may carry a player-set seatOwner: every sittable kind
// (mirrors seats.ts SEAT_KIND_SPECS). One main chair per person is
// counted over chair-like kinds only — a desk keeps its inferred
// owner beside the player's chosen chair.
const SEAT_OWNER_KINDS = new Set([
  "chair", "cat_chair", "armchair", "sofa", "bench", "bed",
  "smallbed", "desk", "workstation",
]);
const MAIN_CHAIR_KINDS = new Set([
  "chair", "cat_chair", "armchair", "sofa", "bench", "bed", "smallbed",
]);
function buildRuleViolations(items: LayoutItems, baseline: LayoutItems): string[] {
  const base = new Map(baseline.map((i) => [i.id, i]));
  const out: string[] = [];
  const seen = new Set<string>();
  // One main chair per person (Leo 2026-12-31): the build UI demotes
  // the old chair to public when a new one is assigned; the API may
  // not create a second one either.
  for (const who of ["ceo", "coo", "vivy"]) {
    const mains = items.filter(
      (i) => !i.hidden && i.seatOwner === who && MAIN_CHAIR_KINDS.has(i.kind),
    );
    if (mains.length > 1) {
      out.push(
        `${who} 有 ${mains.length} 張主櫈（${mains.map((i) => i.id).join("、")}）：一人只可以一張主櫈`,
      );
    }
  }
  for (const item of items) {
    if (seen.has(item.id)) out.push(`${item.id} id 重複`);
    seen.add(item.id);
    if (item.seatOwner && !SEAT_OWNER_KINDS.has(item.kind)) {
      out.push(
        `${item.id}（${item.label}）kind=${item.kind} 唔可以 set seatOwner：只有櫈／梳化／枱先有工位歸屬`,
      );
    }
    const prev = base.get(item.id);
    if (prev && sameItem(prev, item)) continue; // grandfathered, untouched
    // Size lock (Leo, 2026-12-30), checked before the hidden/exist
    // skips so it cannot be dodged by hiding a piece or claiming a
    // built-in: an existing item keeps its saved w/d forever (moving
    // is fine, resizing is not), and a new catalogue item must use
    // the catalogue original w/d exactly. New built-in `exist`
    // pieces and new rooms cannot be invented through the API at
    // all — their original size is not the caller's to declare.
    const prevSameKind = prev && prev.kind === item.kind ? prev : null;
    if (prevSameKind) {
      if (item.w !== prevSameKind.w || item.d !== prevSameKind.d) {
        out.push(
          `${item.id}（${item.label}）尺寸 ${item.w}x${item.d} 唔准改：物品大小已鎖死，原本 ${prevSameKind.w}x${prevSameKind.d}`,
        );
      }
    } else if (item.exist) {
      out.push(
        `${item.id}（${item.label}）係新嘅內置件（exist=${item.exist}）：API 唔可以新增內置件或者自訂佢嘅大小`,
      );
    } else if (item.kind === "room") {
      out.push(`${item.id} kind=room 唔係建造目錄入面嘅件，唔可以新增房間件`);
    } else {
      const cat = BM_CATALOG_SIZE[item.kind];
      if (cat && (item.w !== cat.w || item.d !== cat.d)) {
        out.push(
          `${item.id}（${item.label}）尺寸 ${item.w}x${item.d} 唔啱：${item.kind} 目錄原本大小係 ${cat.w}x${cat.d}，大小已鎖死唔准改`,
        );
      }
    }
    if (item.hidden) continue;
    const structural =
      BM_FINE.has(item.kind) || BM_FLOOR_KINDS.has(item.kind) || item.kind === "room";
    const rotStep = structural ? 90 : 45;
    if (!isMultiple(normRot(item.rot), rotStep)) {
      out.push(
        `${item.id}（${item.label}）rot=${item.rot}° 唔啱：${structural ? "房間／牆／玻璃／地板只可以 0/90/180/-90" : "只可以 45° 倍數"}`,
      );
    }
    if (item.exist) continue; // built-in piece: authored size/centre kept
    // a room piece already in the saved scene may move/resize, but a
    // brand-new room (no matching previous item) is not placeable
    if (!BM_CATALOG.has(item.kind) && !(item.kind === "room" && prev?.kind === "room")) {
      out.push(`${item.id} kind=${item.kind} 唔係建造目錄入面嘅件`);
      continue;
    }
    const snap = BM_FINE.has(item.kind) || BM_DESK_PROP.has(item.kind) ? 0.25 : 0.5;
    if (!isMultiple(item.x, snap) || !isMultiple(item.z, snap)) {
      out.push(`${item.id}（${item.label}）位置 (${item.x},${item.z}) 冇跟 ${snap}m 格線`);
    }
    // (size itself is locked above: catalogue-original for new
    // items, saved size for existing ones — no resize path remains)
    if (item.kind === "door") {
      const host = items.some(
        (o) =>
          !o.hidden && o.kind === "wall" && o.id === item.wallId &&
          (o.attachments || []).some(
            (a) => a.id === item.attachId && a.type === "door"),
      );
      if (!host) out.push(`${item.id} 道門冇貼附喺牆度（門要貼牆開孔，wallId/attachId 要對應）`);
    }
    out.push(...bmOverlapViolations(item, items));
    if (!bmFloorOK(item, items)) {
      out.push(
        `${item.id}（${item.label}）唔喺地板上面：室內件要先鋪地板，草地只可以放樹／植物／燈／地氈／地板`,
      );
    }
  }
  return out;
}
// The client merges built-in defaults into a from-scratch layout as
// hidden `exist` placeholders (so the old office stays hidden under
// the new scene) and historically sent them back on save, where the
// size-lock check above rejected the whole save as "new built-ins"
// (Leo 2026-12-31 套用場景儲存失敗 on v9). Hidden exist pieces that
// are not in the stored baseline are those placeholders: drop them
// before validation and never write them into the scene. A VISIBLE
// new exist piece, a resized existing piece, or any other rule
// breach still rejects the whole save exactly as before.
function stripMergedHiddenDefaults(
  items: LayoutItems,
  baseline: LayoutItems,
): LayoutItems {
  const baseIds = new Set(baseline.map((i) => i.id));
  return items.filter(
    (i) => !(i.exist && i.hidden && !baseIds.has(i.id)),
  );
}
function assertBuildRules(items: LayoutItems, baseline: LayoutItems) {
  const violations = buildRuleViolations(items, baseline);
  if (violations.length) {
    throw new Error(
      `唔跟建造模式規矩，冇儲存：${violations.slice(0, 6).join("；")}${violations.length > 6 ? `（仲有 ${violations.length - 6} 項）` : ""}`,
    );
  }
}
async function storedActiveItems(ctx: Ctx): Promise<LayoutItems> {
  const db = ctx.db<typeof schema>();
  const [row] = await db.select().from(schema.layout).where(eq(schema.layout.id, 1));
  return (row ? parseLayoutData(row.data) : null) ?? [];
}

/* Walkability check on a 0.25m grid with the scene's collider rules
   (solid pieces block, doors never block, a wall blocks except
   its door openings). Used to prove the courtyard routes after the
   build-rules fix: entrance axis, wing doors, north door, south
   doors to the outdoor corners. */
function routeWalkable(
  items: LayoutItems,
  legs: [number, number][],
): boolean {
  const colliders: LayoutItem[] = [];
  for (const item of items) {
    if (item.hidden || BM_NONSOLID.has(item.kind) || item.kind === "door") continue;
    const doorAtts = item.kind === "wall"
      ? (item.attachments || []).filter((a) => a.type === "door") : [];
    if (doorAtts.length) {
      /* wall blocks except its door openings (1.05m clear each) */
      const th = ((item.rot || 0) * Math.PI) / 180;
      const gaps: [number, number][] = doorAtts
        .map((a): [number, number] => [a.along - 0.525, a.along + 0.525])
        .sort((p, q) => p[0] - q[0]);
      const segs: [number, number][] = [];
      let cur = -item.w / 2;
      for (const [g0, g1] of gaps) {
        if (g0 > cur) segs.push([cur, Math.min(g0, item.w / 2)]);
        cur = Math.max(cur, g1);
      }
      if (cur < item.w / 2) segs.push([cur, item.w / 2]);
      segs.forEach(([s0, s1], si) => {
        if (s1 - s0 <= 0.05) return;
        const lx = (s0 + s1) / 2;
        colliders.push({
          ...item,
          id: `${item.id}:${si}`,
          x: item.x + Math.cos(th) * lx,
          z: item.z - Math.sin(th) * lx,
          w: s1 - s0,
        });
      });
    } else {
      colliders.push(item);
    }
  }
  const step = 0.25;
  const minX = -17.5;
  const minZ = -12.5;
  const cols = Math.round(35 / step) + 1;
  const rows = Math.round(26 / step) + 1;
  const blocked = new Uint8Array(cols * rows);
  for (let cz = 0; cz < rows; cz++) {
    for (let cx = 0; cx < cols; cx++) {
      const px = minX + cx * step;
      const pz = minZ + cz * step;
      if (colliders.some((c) => bmPointInRect(px, pz, c, 0.26))) {
        blocked[cz * cols + cx] = 1;
      }
    }
  }
  const cellOf = (p: [number, number]) => ({
    x: Math.max(0, Math.min(cols - 1, Math.round((p[0] - minX) / step))),
    z: Math.max(0, Math.min(rows - 1, Math.round((p[1] - minZ) / step))),
  });
  for (let leg = 0; leg + 1 < legs.length; leg++) {
    const start = cellOf(legs[leg] as [number, number]);
    const goal = cellOf(legs[leg + 1] as [number, number]);
    const seen = new Uint8Array(cols * rows);
    const queue = [start.z * cols + start.x];
    seen[queue[0] as number] = 1;
    let found = false;
    while (queue.length) {
      const cur = queue.shift() as number;
      const cx = cur % cols;
      const cz = Math.floor(cur / cols);
      if (cx === goal.x && cz === goal.z) {
        found = true;
        break;
      }
      for (const [dx, dz] of [[1, 0], [-1, 0], [0, 1], [0, -1]] as const) {
        const nx = cx + dx;
        const nz = cz + dz;
        if (nx < 0 || nz < 0 || nx >= cols || nz >= rows) continue;
        const ni = nz * cols + nx;
        if (seen[ni]) continue;
        const isGoal = nx === goal.x && nz === goal.z;
        if (blocked[ni] && !isGoal) continue;
        seen[ni] = 1;
        queue.push(ni);
      }
    }
    if (!found) return false;
  }
  return true;
}

// First run of the scene system: 空場景 (empty ground) becomes the
// default active scene, and whatever office layout was saved before is
// preserved untouched as the 辦公室 preset scene.
async function ensureScenes(ctx: Ctx) {
  const db = ctx.db<typeof schema>();
  const existing = await db.select().from(schema.scenes);
  if (existing.length > 0) return;
  const now = new Date();
  const [layoutRow] = await db
    .select()
    .from(schema.layout)
    .where(eq(schema.layout.id, 1));
  const officeData =
    layoutRow && layoutRow.data !== "[]" ? layoutRow.data : null;
  const [emptyScene] = await db
    .insert(schema.scenes)
    .values({
      name: "空場景",
      data: "[]",
      isPreset: 1,
      sort: 0,
      createdAt: now,
      updatedAt: now,
    })
    .returning();
  // New spaces only get an empty preset. Preserve pre-existing saved
  // data as a named backup instead of generating the obsolete office.
  if (officeData) await db.insert(schema.scenes).values({
    name: '舊場景備份', data: officeData, isPreset: 0,
    sort: 1, createdAt: now, updatedAt: now,
  });
  if (layoutRow) {
    await db
      .update(schema.layout)
      .set({ data: "[]", activeSceneId: emptyScene?.id ?? null, updatedAt: now })
      .where(eq(schema.layout.id, 1));
  } else {
    await db.insert(schema.layout).values({
      id: 1,
      data: "[]",
      activeSceneId: emptyScene?.id ?? null,
      updatedAt: now,
    });
  }
}

async function readLayout(ctx: Ctx): Promise<LayoutResponse> {
  await ensureScenes(ctx);
  const db = ctx.db<typeof schema>();
  const [row] = await db.select().from(schema.layout).where(eq(schema.layout.id, 1));
  const sceneRows = await db
    .select()
    .from(schema.scenes)
    .orderBy(asc(schema.scenes.sort), asc(schema.scenes.id));
  const legacyEmpty = row?.data === 'null' || row?.data == null;
  const items = legacyEmpty ? [] : parseLayoutData(row?.data ?? null);
  if (items === null) throw new Error('已儲存場景資料未能驗證，原始資料保留，暫停套用。');
  return {
    items,
    hasLayout: true,
    updatedAt: row ? row.updatedAt.toISOString() : null,
    activeSceneId: row?.activeSceneId ?? null,
    scenes: sceneRows.map((s) => {
      const parsed = parseLayoutData(s.data);
      return {
        id: s.id,
        name: s.name,
        preset: s.isPreset === 1,
        itemCount: parsed === null ? null : parsed.filter((i) => !i.hidden).length,
        updatedAt: s.updatedAt.toISOString(),
      };
    }),
  };
}

async function writeActiveLayout(
  ctx: Ctx,
  data: string,
  activeSceneId: number | null,
) {
  const db = ctx.db<typeof schema>();
  const now = new Date();
  const [existing] = await db.select().from(schema.layout).where(eq(schema.layout.id, 1));
  if (existing) {
    await db
      .update(schema.layout)
      .set({ data, activeSceneId, updatedAt: now })
      .where(eq(schema.layout.id, 1));
  } else {
    await db.insert(schema.layout).values({ id: 1, data, activeSceneId, updatedAt: now });
  }
  invalidateLayout(ctx);
  return now;
}


// Protect an unnamed custom layout: if the active layout is not a
// saved scene and has visible items, snapshot it as a named scene
// first so a scene switch can never silently destroy it (the reading
// / rest corners lived only in an unnamed custom layout, 2026-12-29).
// Returns the preserved scene id, or null when nothing needed saving.
async function preserveCustomLayout(
  ctx: Ctx,
  preferredName: string,
): Promise<number | null> {
  await ensureScenes(ctx);
  const db = ctx.db<typeof schema>();
  const [row] = await db.select().from(schema.layout).where(eq(schema.layout.id, 1));
  if (!row || row.activeSceneId !== null) return null;
  const items = parseLayoutData(row.data);
  if (!items || items.filter((i) => !i.hidden).length === 0) return null;
  const all = await db.select().from(schema.scenes);
  let name = preferredName;
  for (let n = 2; all.some((s) => s.name === name); n++) {
    name = `${preferredName} ${n}`;
  }
  const now = new Date();
  const sort = all.reduce((m, s) => Math.max(m, s.sort), 0) + 1;
  const [inserted] = await db
    .insert(schema.scenes)
    .values({ name, data: row.data, isPreset: 0, sort, createdAt: now, updatedAt: now })
    .returning();
  if (!inserted) return null;
  await db
    .update(schema.layout)
    .set({ activeSceneId: inserted.id, updatedAt: now })
    .where(eq(schema.layout.id, 1));
  invalidateLayout(ctx);
  return inserted.id;
}

async function readState(ctx: Ctx, selfClientId?: string): Promise<State> {
  const db = ctx.db<typeof schema>();
  const now = new Date();
  await db
    .delete(schema.presence)
    .where(lt(schema.presence.lastSeen, new Date(now.getTime() - PRESENCE_TTL_MS)));
  const [peopleRows, taskRows, presenceRows, charCommandRows, speechRows, emojiRows] =
    await Promise.all([
      db.select().from(schema.people),
      db.select().from(schema.tasks).orderBy(asc(schema.tasks.sort), asc(schema.tasks.id)),
      db.select().from(schema.presence),
      db
        .select()
        .from(schema.charCommands)
        .orderBy(desc(schema.charCommands.id))
        .limit(20),
      db
        .select()
        .from(schema.speechBubbles)
        .orderBy(desc(schema.speechBubbles.id))
        .limit(1),
      db
        .select()
        .from(schema.emojiEvents)
        .orderBy(desc(schema.emojiEvents.id))
        .limit(20),
    ]);
  const latestFor = (who: Who) => {
    const row = charCommandRows.find((c) => c.who === who);
    return row
      ? {
          id: row.id,
          command: row.command,
          x: row.x,
          z: row.z,
          createdAt: row.createdAt.toISOString(),
        }
      : null;
  };
  const latestSpeech = speechRows[0];
  const person = (who: Who) => {
    const row = peopleRows.find((p) => p.who === who);
    const emoji = emojiRows.find((e) => e.who === who);
    const emojiFields = {
      emojiEvent: emoji ? emoji.event : null,
      emojiEventId: emoji ? emoji.id : null,
      emojiEventAt: emoji ? emoji.createdAt.toISOString() : null,
    };
    if (!row) {
      // Not seeded yet: honest defaults matching the last known figures.
      // Vivy has never reported a quota: null (？), never invented.
      return {
        quota: who === "ceo" ? 74 : who === "coo" ? 100 : null,
        status: null,
        updatedAt: now.toISOString(),
        ...emojiFields,
      };
    }
    return {
      quota: row.quota,
      status: row.working === null ? null : row.working ? ("working" as const) : ("idle" as const),
      updatedAt: row.updatedAt.toISOString(),
      ...emojiFields,
    };
  };
  return {
    ceo: person("ceo"),
    coo: person("coo"),
    vivy: person("vivy"),
    tasks: taskRows.map((t) => ({ id: t.id, text: t.text, status: t.status })),
    presence: presenceRows.map((p) => ({
      role: p.role,
      self: selfClientId !== undefined && p.clientId === selfClientId,
    })),
    cooCommand: latestFor("coo"),
    ceoCommand: latestFor("ceo"),
    vivyCommand: latestFor("vivy"),
    speech: latestSpeech
      ? {
          id: latestSpeech.id,
          who: latestSpeech.who,
          text: latestSpeech.text,
          createdAt: latestSpeech.createdAt.toISOString(),
        }
      : null,
    serverTime: now.toISOString(),
  };
}

async function upsertPerson(
  ctx: Ctx,
  who: Who,
  patch: { quota?: number; working?: boolean | null },
) {
  const db = ctx.db<typeof schema>();
  const now = new Date();
  const [existing] = await db.select().from(schema.people).where(eq(schema.people.who, who));
  const quota =
    patch.quota ?? existing?.quota ?? (who === "ceo" ? 74 : who === "coo" ? 100 : null);
  const working =
    patch.working === undefined
      ? (existing?.working ?? null)
      : patch.working === null
        ? null
        : patch.working
          ? 1
          : 0;
  if (existing) {
    await db
      .update(schema.people)
      .set({ quota, working, updatedAt: now })
      .where(eq(schema.people.who, who));
  } else {
    await db.insert(schema.people).values({ who, quota, working, updatedAt: now });
  }
  invalidateState(ctx);
}

export const Actions = {
  ...extensions,
  getVivyGlbChunk: defineAction({
    description:
      "Returns one 6MB slice of Vivy's embedded GLB (gzip+base64, 1,822,340 bytes with 1024 JPEG textures; one slice total) for the page to reassemble; used instead of an ./assets fetch, which fails in the sandboxed blob iframe.",
    request: z.object({ index: z.number().int().min(0).max(64) }),
    response: z.object({
      index: z.number(), total: z.number(), chunk: z.string(),
    }),
    async handler(_ctx, args) {
      if (args.index >= VIVY_GLB_CHUNKS)
        throw new Error("Vivy GLB chunk index out of range");
      return {
        index: args.index,
        total: VIVY_GLB_CHUNKS,
        chunk: VIVY_GLB_GZIP_B64.slice(
          args.index * VIVY_GLB_CHUNK, (args.index + 1) * VIVY_GLB_CHUNK),
      };
    },
  }),

  getState: defineAction({
    description:
      "Reads the full office state: CEO/COO/Vivy quota remaining % (Vivy null = not reported yet) with update timestamps, working/idle status, shared tasks and who is online. Open pages refetch it when the server pushes a change.",
    request: z.object({ clientId: z.string().max(64).optional() }),
    response: stateResponse,
    async handler(ctx, args): Promise<State> {
      return readState(ctx, args.clientId);
    },
  }),

  updateQuota: defineAction({
    description:
      "Quota hook: writes one member's free-quota-remaining percentage (0-100) with a fresh timestamp. Prefer taskStarted/taskFinished (quota + status in one call); use this for a quota-only correction. Open pages show it immediately via realtime push.",
    request: z.object({
      who: whoSchema,
      quota: z.number().int().min(0).max(100),
    }),
    response: z.object({ ok: z.boolean() }),
    async handler(ctx, args) {
      await upsertPerson(ctx, args.who, { quota: args.quota });
      return { ok: true };
    },
  }),

  setStatus: defineAction({
    description:
      "Status hook: sets one member working (true), idle (false), or back to following the in-scene routine (null). Prefer taskStarted/taskFinished (quota + status in one call); use this for a status-only change.",
    request: z.object({
      who: whoSchema,
      working: z.boolean().nullable(),
    }),
    response: z.object({ ok: z.boolean() }),
    async handler(ctx, args) {
      await upsertPerson(ctx, args.who, { working: args.working });
      return { ok: true };
    },
  }),

  taskStarted: defineAction({
    description:
      "Task-start hook: call the moment a Muse starts a task, with its real free-quota-remaining %. Sets the member working and stamps the quota time in one write; the office page shows both immediately via realtime push.",
    request: z.object({
      who: whoSchema,
      quota: z.number().int().min(0).max(100),
    }),
    response: z.object({ ok: z.boolean() }),
    async handler(ctx, args) {
      await upsertPerson(ctx, args.who, { quota: args.quota, working: true });
      return { ok: true };
    },
  }),

  taskFinished: defineAction({
    description:
      "Task-end hook: call the moment a Muse finishes a task, with its real free-quota-remaining %. Sets the member idle and stamps the quota time in one write; the office page shows both immediately via realtime push.",
    request: z.object({
      who: whoSchema,
      quota: z.number().int().min(0).max(100),
    }),
    response: z.object({ ok: z.boolean() }),
    async handler(ctx, args) {
      await upsertPerson(ctx, args.who, { quota: args.quota, working: false });
      return { ok: true };
    },
  }),

  addTask: defineAction({
    description: "Adds a task to the shared office task board.",
    request: z.object({
      text: z.string().trim().min(1).max(40),
      status: taskStatusSchema.default("todo"),
    }),
    response: z.object({ id: z.number() }),
    async handler(ctx, args) {
      const db = ctx.db<typeof schema>();
      const rows = await db.select().from(schema.tasks);
      const sort = rows.reduce((m, t) => Math.min(m, t.sort), 0) - 1;
      const [inserted] = await db
        .insert(schema.tasks)
        .values({ text: args.text, status: args.status, sort })
        .returning();
      if (!inserted) throw new Error("addTask: insert returned no rows");
      invalidateState(ctx);
      return { id: inserted.id };
    },
  }),

  updateTask: defineAction({
    description: "Changes a shared task's text and/or status (todo/doing/done).",
    request: z.object({
      id: z.number().int().positive(),
      text: z.string().trim().min(1).max(40).optional(),
      status: taskStatusSchema.optional(),
    }),
    response: z.object({ ok: z.boolean() }),
    async handler(ctx, args) {
      const db = ctx.db<typeof schema>();
      await db
        .update(schema.tasks)
        .set({
          ...(args.text !== undefined ? { text: args.text } : {}),
          ...(args.status !== undefined ? { status: args.status } : {}),
          updatedAt: new Date(),
        })
        .where(eq(schema.tasks.id, args.id));
      invalidateState(ctx);
      return { ok: true };
    },
  }),

  deleteTask: defineAction({
    description: "Removes a task from the shared office task board.",
    request: z.object({ id: z.number().int().positive() }),
    response: z.object({ ok: z.boolean() }),
    async handler(ctx, args) {
      const db = ctx.db<typeof schema>();
      await db.delete(schema.tasks).where(eq(schema.tasks.id, args.id));
      invalidateState(ctx);
      return { ok: true };
    },
  }),

  replaceTasks: defineAction({
    description:
      "Replaces the whole shared task board in one write (used by the page after local board edits; existing ids are preserved).",
    request: z.object({
      tasks: z
        .array(
          z.object({
            id: z.number().int().positive().nullable(),
            text: z.string().trim().min(1).max(40),
            status: taskStatusSchema,
          }),
        )
        .max(50),
    }),
    response: z.object({ ok: z.boolean() }),
    async handler(ctx, args) {
      const db = ctx.db<typeof schema>();
      const now = new Date();
      const keepIds = new Set(
        args.tasks.map((t) => t.id).filter((id): id is number => id !== null),
      );
      const existing = await db.select().from(schema.tasks);
      for (const row of existing) {
        if (!keepIds.has(row.id)) {
          await db.delete(schema.tasks).where(eq(schema.tasks.id, row.id));
        }
      }
      for (const [i, t] of args.tasks.entries()) {
        if (t.id !== null && existing.some((r) => r.id === t.id)) {
          await db
            .update(schema.tasks)
            .set({ text: t.text, status: t.status, sort: i, updatedAt: now })
            .where(eq(schema.tasks.id, t.id));
        } else {
          await db
            .insert(schema.tasks)
            .values({ text: t.text, status: t.status, sort: i, updatedAt: now });
        }
      }
      invalidateState(ctx);
      return { ok: true };
    },
  }),

  setCommand: defineAction({
    description:
      "Character command channel: sends the CEO (高速ババア), COO (Leo's Muse) or Vivy (GAME LEO's Muse) one command — desk (own desk, sit and work), meeting (meeting room seat), coffee (coffee room sofa), goto (walk to floor coordinates x,z — use the moveTo action), ceo/coo/vivy (go stand by that character), use (walk to the nearest usable furniture and use it: sit on chair/sofa, type at a desk, stand at TV/whiteboard/fridge/counter/bookshelf), wave, idle (stop and rest), or routine (resume the autonomous routine). Each command gets a unique id and timestamp; every open page executes it once, pushed immediately over the realtime channel, and never repeats it.",
    request: z.object({ who: whoSchema, command: charCommandSchema }),
    response: z.object({
      id: z.number(),
      who: whoSchema,
      command: charCommandSchema,
      createdAt: z.string(),
    }),
    async handler(ctx, args) {
      const db = ctx.db<typeof schema>();
      const now = new Date();
      const [inserted] = await db
        .insert(schema.charCommands)
        .values({ who: args.who, command: args.command, createdAt: now })
        .returning();
      if (!inserted) throw new Error("setCommand: insert returned no rows");
      invalidateState(ctx);
      return {
        id: inserted.id,
        who: inserted.who,
        command: inserted.command,
        createdAt: inserted.createdAt.toISOString(),
      };
    },
  }),

  moveTo: defineAction({
    description:
      "Coordinate command: sends the CEO (高速ババア) or COO (Leo's Muse) walking to floor coordinates x,z in metres (origin at plate centre, x east, z south; plate spans x -18..18, z -12..12). E.g. reception desk is x=3, z=6.6 (behind the counter, facing the entrance). Every open page executes it once, pushed immediately over the realtime channel; 'routine' via setCommand hands control back.",
    request: z.object({
      who: whoSchema,
      x: z.number().min(-17).max(17),
      z: z.number().min(-11).max(11),
    }),
    response: z.object({
      id: z.number(),
      who: whoSchema,
      x: z.number(),
      z: z.number(),
      createdAt: z.string(),
    }),
    async handler(ctx, args) {
      const db = ctx.db<typeof schema>();
      const now = new Date();
      const [inserted] = await db
        .insert(schema.charCommands)
        .values({ who: args.who, command: "goto", x: args.x, z: args.z, createdAt: now })
        .returning();
      if (!inserted) throw new Error("moveTo: insert returned no rows");
      invalidateState(ctx);
      return {
        id: inserted.id,
        who: inserted.who,
        x: args.x,
        z: args.z,
        createdAt: inserted.createdAt.toISOString(),
      };
    },
  }),

  setCeoCommand: defineAction({
    description:
      "CEO command shortcut: same as setCommand with who=ceo (desk/meeting/coffee/coo/use/wave/idle/routine; coordinates via moveTo) for 高速ババア.",
    request: z.object({ command: charCommandSchema }),
    response: z.object({
      id: z.number(),
      command: charCommandSchema,
      createdAt: z.string(),
    }),
    async handler(ctx, args) {
      const db = ctx.db<typeof schema>();
      const now = new Date();
      const [inserted] = await db
        .insert(schema.charCommands)
        .values({ who: "ceo", command: args.command, createdAt: now })
        .returning();
      if (!inserted) throw new Error("setCeoCommand: insert returned no rows");
      invalidateState(ctx);
      return {
        id: inserted.id,
        command: inserted.command,
        createdAt: inserted.createdAt.toISOString(),
      };
    },
  }),

  setCooCommand: defineAction({
    description:
      "COO command shortcut: same as setCommand with who=coo (desk/meeting/coffee/ceo/use/wave/idle/routine; coordinates via moveTo) for Leo's Muse.",
    request: z.object({ command: charCommandSchema }),
    response: z.object({
      id: z.number(),
      command: charCommandSchema,
      createdAt: z.string(),
    }),
    async handler(ctx, args) {
      const db = ctx.db<typeof schema>();
      const now = new Date();
      const [inserted] = await db
        .insert(schema.charCommands)
        .values({ who: "coo", command: args.command, createdAt: now })
        .returning();
      if (!inserted) throw new Error("setCooCommand: insert returned no rows");
      invalidateState(ctx);
      return {
        id: inserted.id,
        command: inserted.command,
        createdAt: inserted.createdAt.toISOString(),
      };
    },
  }),

  say: defineAction({
    description:
      "Speech bubble API — the ONLY way characters speak (the scene has no canned lines): writes one line for the CEO, COO or Vivy; every open page shows it once in a bubble above that character, pushed immediately over the realtime channel. Use it when the Muse actually has something to say.",
    request: z.object({
      who: whoSchema,
      text: z.string().trim().min(1).max(120),
    }),
    response: z.object({
      id: z.number(),
      who: whoSchema,
      text: z.string(),
      createdAt: z.string(),
    }),
    async handler(ctx, args) {
      const db = ctx.db<typeof schema>();
      const now = new Date();
      const [inserted] = await db
        .insert(schema.speechBubbles)
        .values({ who: args.who, text: args.text, createdAt: now })
        .returning();
      if (!inserted) throw new Error("say: insert returned no rows");
      invalidateState(ctx);
      return {
        id: inserted.id,
        who: inserted.who,
        text: inserted.text,
        createdAt: inserted.createdAt.toISOString(),
      };
    },
  }),

  emojiEvent: defineAction({
    description:
      "Emoji reaction event (Leo PR #9): a Muse explicitly posts ONE real event for the CEO, COO or Vivy — start (💪), finish (✨), wait (⏳), problem (⚠️), rest (☕) or greet (👋). Open pages show it once above that character for 2.4s (3s cooldown, deduped by id, ignored if older than 15s), pushed immediately over the realtime channel. Emoji never replaces dialogue — speech stays on the say action. Working/idle transitions from taskStarted/taskFinished already pop 💪/✨ on their own; use this for wait/problem/rest/greet or a start/finish with no status change.",
    request: z.object({ who: whoSchema, event: emojiEventSchema }),
    response: z.object({
      id: z.number(),
      who: whoSchema,
      event: emojiEventSchema,
      createdAt: z.string(),
    }),
    async handler(ctx, args) {
      const db = ctx.db<typeof schema>();
      const now = new Date();
      const [inserted] = await db
        .insert(schema.emojiEvents)
        .values({ who: args.who, event: args.event, createdAt: now })
        .returning();
      if (!inserted) throw new Error("emojiEvent: insert returned no rows");
      invalidateState(ctx);
      return {
        id: inserted.id,
        who: inserted.who,
        event: inserted.event,
        createdAt: inserted.createdAt.toISOString(),
      };
    },
  }),

  recordDoorEvents: defineAction({
    description:
      "Append-only door-crossing evidence from an open page: one row per real phase (stand at handle, doorReach peak, leaf peak angle, passed through, latched closed) with actor, coordinates, doorReach, door id and leaf angle, written by the page immediately as each phase happens. Writes only the door log — it cannot change the scene, layout or characters. The same phase for the same actor/door within 2s (several pages open observing one crossing) is dropped as a duplicate; distinct phases never dedupe against each other.",
    request: z.object({
      // The recording page's presence session: events are accepted
      // only from a client with a live heartbeat, stamped near
      // server time, naming a door that exists in the active layout
      // (or a built-in room door) — a bare action call cannot forge
      // a crossing into the evidence log.
      clientId: z.string().min(1).max(64),
      events: z.array(z.object({
        actor: whoSchema,
        event: doorEventSchema,
        x: z.number().min(-80).max(80),
        z: z.number().min(-80).max(80),
        doorReach: z.number().min(0).max(1),
        doorId: z.string().min(1).max(80),
        angleDeg: z.number().min(0).max(180),
        clientAt: z.string().datetime(),
      })).min(1).max(20),
    }),
    response: z.object({ ok: z.boolean(), recorded: z.number() }),
    async handler(ctx, args) {
      const db = ctx.db<typeof schema>();
      const [session] = await db.select().from(schema.presence)
        .where(eq(schema.presence.clientId, args.clientId));
      if (!session
        || Date.now() - session.lastSeen.getTime() > 30_000)
        return { ok: false, recorded: 0 };
      // Doors that exist right now: layout door pieces + built-ins.
      const doorIds = new Set<string>();
      const [layoutRow] = await db.select().from(schema.layout)
        .where(eq(schema.layout.id, 1));
      if (layoutRow) {
        try {
          const items = JSON.parse(layoutRow.data) as
            { id?: unknown; kind?: unknown; hidden?: unknown }[];
          if (Array.isArray(items))
            for (const it of items)
              if (it.kind === "door" && !it.hidden
                && typeof it.id === "string") doorIds.add(it.id);
        } catch { /* unparseable layout: only built-in doors pass */ }
      }
      const recent = await db.select().from(schema.doorEvents)
        .orderBy(desc(schema.doorEvents.id)).limit(80);
      let recorded = 0;
      for (const e of args.events) {
        const at = new Date(e.clientAt);
        if (Math.abs(Date.now() - at.getTime()) > 5 * 60_000) continue;
        // Paired double doors log as "idA+idB"; every part must be
        // a real layout door (built-in room doors log builtin:*).
        const parts = e.doorId.split("+");
        if (!parts.every((p) => doorIds.has(p)
          || p.startsWith("builtin:"))) continue;
        const dup = recent.some((r) =>
          r.actor === e.actor && r.event === e.event
          && r.doorId === e.doorId
          && Math.abs(r.clientAt.getTime() - at.getTime()) < 2000);
        if (dup) continue;
        const [row] = await db.insert(schema.doorEvents).values({
          actor: e.actor, event: e.event, x: e.x, z: e.z,
          doorReach: e.doorReach, doorId: e.doorId,
          angleDeg: e.angleDeg, clientAt: at,
        }).returning();
        if (row) { recent.unshift(row); recorded++; }
      }
      // Keep the log bounded: evidence older than 7 days is pruned.
      await db.delete(schema.doorEvents)
        .where(lt(schema.doorEvents.clientAt,
          new Date(Date.now() - 7 * 24 * 3600 * 1000)));
      return { ok: true, recorded };
    },
  }),

  getDoorLog: defineAction({
    description:
      "Read-only door-crossing timeline: the most recent door events (stand / reach_peak / door_peak / pass / closed) with actor, page-side timestamp, coordinates, doorReach, door id and leaf angle, oldest first. Optionally filter to one actor. Never writes anything.",
    request: z.object({
      actor: whoSchema.optional(),
      limit: z.number().int().min(1).max(200).default(60),
    }),
    response: z.object({
      events: z.array(z.object({
        id: z.number(),
        actor: whoSchema,
        event: doorEventSchema,
        x: z.number(),
        z: z.number(),
        doorReach: z.number(),
        doorId: z.string(),
        angleDeg: z.number(),
        clientAt: z.string(),
        createdAt: z.string(),
      })),
    }),
    async handler(ctx, args) {
      const db = ctx.db<typeof schema>();
      const rows = args.actor
        ? await db.select().from(schema.doorEvents)
            .where(eq(schema.doorEvents.actor, args.actor))
            .orderBy(desc(schema.doorEvents.id)).limit(args.limit)
        : await db.select().from(schema.doorEvents)
            .orderBy(desc(schema.doorEvents.id)).limit(args.limit);
      // Peak events are stamped at their peak instant (written when
      // the leaf is fully open), so order by the page-side instant,
      // id as tiebreak.
      rows.sort((a, b) =>
        a.clientAt.getTime() - b.clientAt.getTime() || a.id - b.id);
      return {
        events: rows.map((r) => ({
          id: r.id, actor: r.actor, event: r.event, x: r.x, z: r.z,
          doorReach: r.doorReach, doorId: r.doorId,
          angleDeg: r.angleDeg,
          clientAt: r.clientAt.toISOString(),
          createdAt: r.createdAt.toISOString(),
        })),
      };
    },
  }),

  heartbeat: defineAction({
    description:
      "Presence heartbeat for one open page: records its role (訪客/CEO/COO/Vivy) so everyone sees who is online. Expires after 20 seconds without a beat.",
    request: z.object({
      clientId: z.string().min(1).max(64),
      role: z.string().trim().min(1).max(20),
    }),
    response: z.object({ ok: z.boolean() }),
    async handler(ctx, args) {
      const db = ctx.db<typeof schema>();
      const now = new Date();
      const [existing] = await db
        .select()
        .from(schema.presence)
        .where(eq(schema.presence.clientId, args.clientId));
      if (existing) {
        await db
          .update(schema.presence)
          .set({ role: args.role, lastSeen: now })
          .where(eq(schema.presence.clientId, args.clientId));
        if (existing.role !== args.role) invalidateState(ctx);
      } else {
        await db
          .insert(schema.presence)
          .values({ clientId: args.clientId, role: args.role, lastSeen: now });
        invalidateState(ctx); // someone joined: push presence to open pages
      }
      return { ok: true };
    },
  }),


  getLayout: defineAction({
    description:
      "Reads the active scene's floor plan plus the named-scene list (空場景 empty preset, 辦公室 office preset, user scenes). hasLayout=false means built-in office defaults; items=[] with hasLayout=true is the empty scene.",
    request: z.object({}),
    response: layoutResponseSchema,
    async handler(ctx): Promise<LayoutResponse> {
      return readLayout(ctx);
    },
  }),

  saveLayout: defineAction({
    description:
      "套用場景: saves the whole build-mode floor plan (rooms/furniture positions, rotation) as the active layout on the server; the next open reloads it. If a user scene is active its snapshot updates too; applying over a preset keeps the preset intact and the result becomes a custom layout. Build-mode rules are enforced server-side for every new/changed item (walls/glass/floors orthogonal 0/90 only, grid snap, no overlap, indoor pieces wholly on floor) — the API is transport only and cannot place anything the build UI could not; unchanged saved items are grandfathered. ITEM SIZES ARE LOCKED (Leo 2026-12-30): a new item must use its catalogue original w/d exactly and an existing item may never change w/d; any other size rejects the whole save.",
    request: z.object({ items: layoutItemsSchema }),
    response: layoutResponseSchema,
    async handler(ctx, args): Promise<LayoutResponse> {
      await readLayout(ctx); // reject writes when stored active data cannot be parsed
      const baseline = await storedActiveItems(ctx);
      const items = stripMergedHiddenDefaults(args.items, baseline);
      assertBuildRules(items, baseline);
      const db = ctx.db<typeof schema>();
      const data = JSON.stringify(items);
      const [row] = await db.select().from(schema.layout).where(eq(schema.layout.id, 1));
      let activeSceneId = row?.activeSceneId ?? null;
      if (activeSceneId !== null) {
        const [scene] = await db
          .select()
          .from(schema.scenes)
          .where(eq(schema.scenes.id, activeSceneId));
        if (scene && scene.isPreset !== 1) {
          await db
            .update(schema.scenes)
            .set({ data, updatedAt: new Date() })
            .where(eq(schema.scenes.id, scene.id));
        } else {
          // Presets stay pristine; the applied layout is custom now.
          activeSceneId = null;
        }
      }
      await writeActiveLayout(ctx, data, activeSceneId);
      return readLayout(ctx);
    },
  }),

  saveScene: defineAction({
    description:
      "Saves the given floor plan as a new named scene and makes it the active layout; it can be switched back to any time from the scene list. Same server-side build-mode rules as saveLayout for new/changed items, including the size lock: every new item must use its catalogue original w/d exactly (custom w/d rejects the save) and existing items may never change size.",
    request: z.object({
      name: z.string().trim().min(1).max(24),
      items: layoutItemsSchema,
    }),
    response: layoutResponseSchema,
    async handler(ctx, args): Promise<LayoutResponse> {
      await readLayout(ctx); // reject writes when stored active data cannot be parsed
      const baseline = await storedActiveItems(ctx);
      const items = stripMergedHiddenDefaults(args.items, baseline);
      assertBuildRules(items, baseline);
      const db = ctx.db<typeof schema>();
      const all = await db.select().from(schema.scenes);
      if (all.length >= 30) throw new Error("場景太多，刪走幾個先再存。");
      const now = new Date();
      const data = JSON.stringify(items);
      const sort = all.reduce((m, s) => Math.max(m, s.sort), 0) + 1;
      const [inserted] = await db
        .insert(schema.scenes)
        .values({ name: args.name, data, isPreset: 0, sort, createdAt: now, updatedAt: now })
        .returning();
      if (!inserted) throw new Error("saveScene: insert returned no rows");
      await writeActiveLayout(ctx, data, inserted.id);
      return readLayout(ctx);
    },
  }),

  applyScene: defineAction({
    description:
      "Switches the active layout to a saved scene (空場景, 辦公室, or a user scene) and pushes it to every open page; characters adapt their behaviour to the new scene immediately.",
    request: z.object({ id: z.number().int().positive() }),
    response: layoutResponseSchema,
    async handler(ctx, args): Promise<LayoutResponse> {
      await ensureScenes(ctx);
      const db = ctx.db<typeof schema>();
      const [scene] = await db
        .select()
        .from(schema.scenes)
        .where(eq(schema.scenes.id, args.id));
      if (!scene) throw new Error("搵唔到呢個場景，可能已經刪咗。");
      // A scene saved before the build-rules enforcement may hold
      // API-only diagonal walls/glass/floors; it stays preserved in
      // the list but cannot be applied back over the fixed office.
      const legacyEmpty = scene.data == null || scene.data === 'null';
      const sceneItems = legacyEmpty ? [] : parseLayoutData(scene.data);
      if (sceneItems === null) throw new Error('場景資料無效，未有更改目前場景。');
      const diagonal = sceneItems.filter(
        (i) =>
          !i.hidden &&
          (BM_FINE.has(i.kind) || BM_FLOOR_KINDS.has(i.kind) || i.kind === "room") &&
          !isMultiple(normRot(i.rot), 90),
      );
      if (diagonal.length) {
        throw new Error(
          `呢個場景有 ${diagonal.length} 件斜牆／斜玻璃／斜地板（${diagonal.map((i) => i.id).join("、")}），唔跟建造模式規矩，唔可以套用；場景本身會保留。`,
        );
      }
      // Never lose an unnamed custom layout to a scene switch.
      await preserveCustomLayout(ctx, "自訂場景備份");
      await writeActiveLayout(ctx, legacyEmpty ? '[]' : scene.data!, scene.id);
      return readLayout(ctx);
    },
  }),

  deleteScene: defineAction({
    description:
      "Deletes a user-saved scene (presets 空場景/辦公室 cannot be deleted). If it was active, the current layout stays as a custom layout.",
    request: z.object({ id: z.number().int().positive() }),
    response: layoutResponseSchema,
    async handler(ctx, args): Promise<LayoutResponse> {
      await ensureScenes(ctx);
      const db = ctx.db<typeof schema>();
      const [scene] = await db
        .select()
        .from(schema.scenes)
        .where(eq(schema.scenes.id, args.id));
      if (!scene) throw new Error("搵唔到呢個場景，可能已經刪咗。");
      if (scene.isPreset === 1) throw new Error("預設場景唔可以刪除。");
      await db.delete(schema.scenes).where(eq(schema.scenes.id, args.id));
      const [row] = await db.select().from(schema.layout).where(eq(schema.layout.id, 1));
      if (row && row.activeSceneId === args.id) {
        await db
          .update(schema.layout)
          .set({ activeSceneId: null, updatedAt: new Date() })
          .where(eq(schema.layout.id, 1));
      }
      invalidateLayout(ctx);
      return readLayout(ctx);
    },
  }),

  preserveCustomScene: defineAction({
    description:
      "Saves the current unnamed custom layout as the named scene 閱讀小憩角 (reading + rest corners) and makes it active, so it cannot be lost by a scene switch. No-op when a named scene is already active or the layout is empty.",
    request: z.object({}),
    response: z.object({
      preserved: z.boolean(),
      sceneId: z.number().nullable(),
      layout: layoutResponseSchema,
    }),
    async handler(ctx) {
      const sceneId = await preserveCustomLayout(ctx, "閱讀小憩角");
      return {
        preserved: sceneId !== null,
        sceneId,
        layout: await readLayout(ctx),
      };
    },
  }),



  migrateFountainKind: defineAction({
    description:
      "One-time catalogue phase-2 migration: the existing courtyard item id=fountain was saved as kind=aquarium (rendered as a black tank); this rewrites only its kind to the new fountain kind in the active layout and every saved scene that holds it, preserving id, label, position, size, rotation and every other item exactly. Idempotent: a no-op once no id=fountain aquarium remains.",
    request: z.object({}),
    response: z.object({
      migrated: z.number(),
      layout: layoutResponseSchema,
    }),
    async handler(ctx) {
      await ensureScenes(ctx);
      const db = ctx.db<typeof schema>();
      let migrated = 0;
      const fix = (data: string | null): string | null => {
        const items = parseLayoutData(data);
        if (!items) return null;
        let changed = false;
        for (const item of items) {
          if (item.id === "fountain" && item.kind === "aquarium") {
            item.kind = "fountain";
            changed = true;
          }
        }
        if (!changed) return null;
        migrated++;
        return JSON.stringify(items);
      };
      const [row] = await db
        .select()
        .from(schema.layout)
        .where(eq(schema.layout.id, 1));
      if (row) {
        const data = fix(row.data);
        if (data !== null) {
          await db
            .update(schema.layout)
            .set({ data, updatedAt: new Date() })
            .where(eq(schema.layout.id, 1));
        }
      }
      const sceneRows = await db.select().from(schema.scenes);
      for (const scene of sceneRows) {
        const data = fix(scene.data);
        if (data !== null) {
          await db
            .update(schema.scenes)
            .set({ data, updatedAt: new Date() })
            .where(eq(schema.scenes.id, scene.id));
        }
      }
      if (migrated > 0) invalidateLayout(ctx);
      return { migrated, layout: await readLayout(ctx) };
    },
  }),

  fixCourtyardBuildRules: defineAction({
    description:
      "Local build-rules fix of the active U-shaped courtyard office (Vivy 2026-12-29: API edits must obey build-mode rules): removes the API-only 45° diagonal floors/glass/walls and replaces them with orthogonal grid-aligned equivalents, converts side walls/whiteboards to build form (length=w, rot 90), moves the COO file shelf against the east wall clear of the doorway, moves reception off the south entrance axis, adds real doorwall+door pairs at the west/east courtyard gaps, north-wing gap, east-north gap and both south wing ends, and lays floor decks+paths under the outdoor reading/rest corners so no indoor furniture sits on grass. CEO/COO/meeting/entertainment zones and both outdoor corners are preserved; result is saved as the named scene U形中庭辦公室 and made active, other scenes untouched. Reports exact removed/added/changed items and walkable-route checks. No-op when the active layout is not the courtyard.",
    request: z.object({}),
    response: z.object({
      fixed: z.boolean(),
      itemCount: z.number(),
      sceneId: z.number().nullable(),
      removed: z.array(z.string()),
      added: z.array(z.string()),
      changed: z.array(z.string()),
      violations: z.array(z.string()),
      routes: z.array(z.object({ name: z.string(), ok: z.boolean() })),
      layout: layoutResponseSchema,
    }),
    async handler(ctx) {
      await ensureScenes(ctx);
      const db = ctx.db<typeof schema>();
      const [row] = await db.select().from(schema.layout).where(eq(schema.layout.id, 1));
      const original = row ? parseLayoutData(row.data) : null;
      const visible = original ? original.filter((i) => !i.hidden) : [];
      const isCourtyard =
        original !== null &&
        visible.some((i) => i.id === "fountain") &&
        visible.some((i) => i.id === "ceo-desk") &&
        visible.some((i) => i.id === "coo-desk") &&
        visible.some((i) => i.id === "out-rug-e") &&
        visible.some((i) => i.id === "out-rug-w");
      if (!original || !isCourtyard) {
        return {
          fixed: false,
          itemCount: visible.length,
          sceneId: null,
          removed: [],
          added: [],
          changed: [],
          violations: [],
          routes: [],
          layout: await readLayout(ctx),
        };
      }
      const removed: string[] = [];
      const added: string[] = [];
      const changed: string[] = [];
      // 1) Remove the API-only diagonal pieces (45/-45 walls, glass,
      // floors the build UI could never place).
      const diagonalIds = new Set([
        "f-tower2", "f-west-tip", "f-east-tip",
        "w-tower-nw", "w-tower-sw", "w-west-tip", "w-east-tip",
      ]);
      // Deep-clone so the validator compares changed items against
      // the untouched original, not against themselves.
      const baseline = JSON.parse(JSON.stringify(original)) as LayoutItems;
      const items = (JSON.parse(JSON.stringify(original)) as LayoutItems).filter((i) => {
        if (diagonalIds.has(i.id) && !i.hidden) {
          removed.push(`${i.id}（${i.label} rot=${i.rot}°）`);
          return false;
        }
        return !diagonalIds.has(i.id);
      });
      const byId = (id: string) => items.find((i) => i.id === id);
      // 2) Side walls / whiteboards were written w=thickness, d=length,
      // rot=0 — the build form is length=w, thickness d=0.5, rot=90
      // (same footprint, but the wall actually renders its length).
      for (const id of [
        "w-tower-w", "w-west-out", "w-east-out",
        "w-west-court-n", "w-west-court-s",
        "w-east-court-n", "w-east-court-s",
        "meet-board", "coo-board",
      ]) {
        const it = byId(id);
        if (it && it.rot === 0 && it.w < 1 && it.d > 1) {
          let len = Math.round(it.d * 2) / 2;
          changed.push(`${id} ${it.w}x${it.d} rot0 → ${len}x0.5 rot90（建造形式）`);
          it.w = len;
          it.d = 0.5;
          it.rot = 90;
          if (id === 'w-tower-w') {
            // glass runs z-11..-6 only; south of that the west outer
            // wall already stands (they overlapped z-6..-4)
            len = 5;
            it.w = len;
            it.z = -8.5;
            changed.push('w-tower-w 縮到 z-11..-6，唔同西翼外牆重疊');
          }
          if (id === 'meet-board' || id === 'coo-board') {
            it.x = Math.round(it.x * 2) / 2; // snap onto the 0.5 grid
          }
        }
      }
      // 3) Doorway/axis blockers (COO validation): file shelf against
      // the east wall, reception off the entrance axis, fridge clear
      // of the new east-north doorwall. Only from their known spots,
      // so a later manual move is never overridden.
      const shelf = byId("coo-shelf");
      if (shelf && shelf.x < 12.5 && Math.abs(shelf.z - 0.5) < 0.01) {
        changed.push(`coo-shelf (${shelf.x},${shelf.z}) → (15.5,1.5) rot90 貼東牆，清東翼門口`);
        shelf.x = 15.5;
        shelf.z = 1.5;
        shelf.w = 2;
        shelf.d = 0.5;
        shelf.rot = 90;
      }
      const reception = byId("reception");
      if (reception && reception.x === 0 && reception.z === 5) {
        changed.push("reception (0,5) → (-4,5) 2.5x1，離開南入口軸線");
        reception.x = -4;
        reception.w = 2.5;
        reception.d = 1;
      }
      const fridge = byId("fridge");
      if (fridge && fridge.x === 15 && fridge.z === -5.5) {
        changed.push("fridge (15,-5.5) → (15,-10) 北翼東端，讓開東北門框牆");
        fridge.z = -10;
      }
      const pool = byId('pooltable');
      if (pool && pool.x === -12.5 && pool.z === 4.5) {
        changed.push('pooltable (-12.5,4.5) 3x1.8 → (-12.5,4) 3x1.5，讓開南門框牆');
        pool.z = 4;
        pool.d = 1.5;
      }
      // 4) Orthogonal replacements + real doors + outdoor decks.
      // Every added item is catalogue form: grid-snapped, structural
      // rot 0/90, sizes in 0.5 steps, door paired with its doorwall.
      const mk = (
        id: string, kind: LayoutItem["kind"], label: string,
        x: number, z: number, w: number, d: number, rot: number,
        extra: Partial<LayoutItem> = {},
      ): LayoutItem => ({ id, kind, label, x, z, w, d, rot, exist: null, hidden: false, ...extra });
      const doorWall = (id: string) => ({
        style: "cream_panel",
        attachments: [{ id: `${id}:door`, type: "door" as const,
          style: "double_glass", along: 0, w: 1, h: 2.15, sill: 0 }],
      });
      const doorLeaf = (wallId: string) => ({
        wallId, attachId: `${wallId}:door`, doorStyle: "double_glass",
      });
      const additions: LayoutItem[] = [
        // CEO tower north glass, closing x-16..-12 at z=-11 straight
        mk("w-tower-north", "wall", "CEO塔北玻璃", -14, -11, 4, 0.5, 0, { style: "mint_glass" }),
        // courtyard wing doors in the glass gaps (z-1..2)
        mk("dw-west-court", "wall", "門框牆", -10, 0.5, 3, 0.5, 90, doorWall("dw-west-court")),
        mk("door-west-court", "door", "門", -10, 0.5, 1, 0.5, 90, doorLeaf("dw-west-court")),
        mk("dw-east-court", "wall", "門框牆", 10, 0.5, 3, 0.5, 90, doorWall("dw-east-court")),
        mk("door-east-court", "door", "門", 10, 0.5, 1, 0.5, 90, doorLeaf("dw-east-court")),
        // north-wing south glass gap (x-1..1) and east-north gap (x13..16)
        mk("dw-north", "wall", "門框牆", 0, -6, 2, 0.5, 0, doorWall("dw-north")),
        mk("door-north", "door", "門", 0, -6, 1, 0.5, 0, doorLeaf("dw-north")),
        mk("dw-east-north", "wall", "門框牆", 14.5, -6, 3, 0.5, 0, doorWall("dw-east-north")),
        mk("door-east-north", "door", "門", 14.5, -6, 1, 0.5, 0, doorLeaf("dw-east-north")),
        // south wing ends: straight wall run becomes doorwall+door
        mk("dw-west-south", "wall", "門框牆", -11.5, 6, 3, 0.5, 0, doorWall("dw-west-south")),
        mk("door-west-south", "door", "門", -11.5, 6, 1, 0.5, 0, doorLeaf("dw-west-south")),
        mk("dw-east-south", "wall", "門框牆", 11.5, 6, 3, 0.5, 0, doorWall("dw-east-south")),
        mk("door-east-south", "door", "門", 11.5, 6, 1, 0.5, 0, doorLeaf("dw-east-south")),
        // floor decks under both outdoor corners + paths from the
        // south doors, so corner furniture stands on floor, not grass
        mk("f-deck-w", "floor", "小憩角地板", -14, 10, 4, 4, 0, { style: "tatami" }),
        mk("f-deck-e", "floor", "閱讀角地板", 14, 10, 4, 4, 0, { style: "tatami" }),
        mk("f-path-w", "floor", "小憩角路", -11.5, 7, 2, 2, 0, { style: "stone" }),
        mk("f-path-e", "floor", "閱讀角路", 11.5, 7, 2, 2, 0, { style: "stone" }),
      ];
      for (const item of additions) {
        if (!byId(item.id)) {
          items.push(item);
          added.push(`${item.id}（${item.label} ${item.w}x${item.d} rot${item.rot} @${item.x},${item.z}）`);
        }
      }
      // Self-check with the same validator the API save path uses:
      // every added/changed item must obey build rules.
      const violations = buildRuleViolations(items, baseline);
      const routes = [
        { name: "南入口軸線→庭院", legs: [[0, 10.5], [0, 3.5]] as [number, number][] },
        { name: "庭院→西翼會議", legs: [[0, 3.5], [-9, 0.5], [-13, 1.5]] as [number, number][] },
        { name: "庭院→東翼COO", legs: [[0, 3.5], [9, 0.5], [12, -0.5]] as [number, number][] },
        { name: "庭院→北翼", legs: [[0, 3.5], [0, -4], [-1, -7.5]] as [number, number][] },
        { name: "北翼→東翼（東北門）", legs: [[14.5, -7.5], [14.5, -5.25]] as [number, number][] },
        { name: "西翼→戶外小憩角", legs: [[-12.5, 2], [-11.5, 7.5], [-12.25, 8.25]] as [number, number][] },
        { name: "東翼→戶外閱讀角", legs: [[12.5, 3], [11.5, 7.5], [12.25, 8.25]] as [number, number][] },
        { name: "庭院→CEO位", legs: [[0, 3.5], [-9, 0.5], [-11, -7]] as [number, number][] },
      ].map((r) => ({ name: r.name, ok: routeWalkable(items, r.legs) }));
      if (violations.length) {
        return {
          fixed: false,
          itemCount: items.filter((i) => !i.hidden).length,
          sceneId: null,
          removed,
          added,
          changed,
          violations,
          routes,
          layout: await readLayout(ctx),
        };
      }
      const data = JSON.stringify(items);
      const now = new Date();
      const all = await db.select().from(schema.scenes);
      const existing = all.find((s) => s.name === "U形中庭辦公室");
      let sceneId: number;
      if (existing) {
        await db
          .update(schema.scenes)
          .set({ data, updatedAt: now })
          .where(eq(schema.scenes.id, existing.id));
        sceneId = existing.id;
      } else {
        const sort = all.reduce((m, s) => Math.max(m, s.sort), 0) + 1;
        const [inserted] = await db
          .insert(schema.scenes)
          .values({
            name: "U形中庭辦公室",
            data,
            isPreset: 0,
            sort,
            createdAt: now,
            updatedAt: now,
          })
          .returning();
        if (!inserted) throw new Error("fixCourtyardBuildRules: insert returned no rows");
        sceneId = inserted.id;
        changed.push("另存命名場景「U形中庭辦公室」");
      }
      await writeActiveLayout(ctx, data, sceneId);
      return {
        fixed: true,
        itemCount: items.filter((i) => !i.hidden).length,
        sceneId,
        removed,
        added,
        changed,
        violations,
        routes,
        layout: await readLayout(ctx),
      };
    },
  }),

  seedState: defineAction({
    description:
      "One-time seed of the office state (CEO 74% / COO 100% last known, existing task board). No-op if already seeded.",
    request: z.object({}),
    response: z.object({ seeded: z.boolean() }),
    async handler(ctx) {
      const db = ctx.db<typeof schema>();
      const existing = await db.select().from(schema.people);
      if (existing.length > 0) return { seeded: false };
      const now = new Date();
      await db.insert(schema.people).values([
        { who: "ceo", quota: 74, working: 1, updatedAt: now },
        { who: "coo", quota: 100, working: null, updatedAt: now },
      ]);
      const seedTasks = [
        { text: "起好個 server 版 3D office", status: "doing" as const },
        { text: "同 COO 對今日流程", status: "todo" as const },
        { text: "沖杯咖啡先", status: "todo" as const },
        { text: "起好個 3D office", status: "done" as const },
      ];
      for (const [i, t] of seedTasks.entries()) {
        await db.insert(schema.tasks).values({ ...t, sort: i, updatedAt: now });
      }
      invalidateState(ctx);
      return { seeded: true };
    },
  }),

  importLivePackage: defineAction({
    description:
      "One-time import of the approved Live export package (2026-12-29): scenes, active U形中庭辦公室 layout (96 visible / 166 total), quota snapshot CEO 48 / COO 87 and the 4-row task board, preserving original ids and timestamps. No-op once any office data exists.",
    request: z.object({}),
    response: z.object({
      seeded: z.boolean(),
      visibleItems: z.number(),
      totalItems: z.number(),
      scenes: z.number(),
      ceoQuota: z.number().nullable(),
      cooQuota: z.number().nullable(),
    }),
    async handler(ctx) {
      const db = ctx.db<typeof schema>();
      const [peopleRows, taskRows, sceneRows, layoutRows] = await Promise.all([
        db.select().from(schema.people),
        db.select().from(schema.tasks),
        db.select().from(schema.scenes),
        db.select().from(schema.layout),
      ]);
      const counts = async () => {
        const layout = await readLayout(ctx);
        const state = await readState(ctx);
        return {
          visibleItems: layout.items.filter((i) => !i.hidden).length,
          totalItems: layout.items.length,
          scenes: layout.scenes.length,
          ceoQuota: state.ceo.quota,
          cooQuota: state.coo.quota,
        };
      };
      if (
        peopleRows.length > 0 ||
        taskRows.length > 0 ||
        sceneRows.length > 0 ||
        layoutRows.length > 0
      ) {
        return { seeded: false, ...(await counts()) };
      }
      const seed = LIVE_PACKAGE_SEED;
      await db.batch([
        db.insert(schema.people).values(
          seed.people.map((p) => ({
            who: p.who,
            quota: p.quota,
            working: p.working ? 1 : 0,
            updatedAt: new Date(p.updatedAt),
          })),
        ),
        db.insert(schema.tasks).values(
          seed.tasks.map((t) => ({
            id: t.id,
            text: t.text,
            status: t.status,
            sort: t.sort,
            updatedAt: new Date(t.updatedAt),
          })),
        ),
        db.insert(schema.scenes).values(
          seed.scenes.map((s) => ({
            id: s.id,
            name: s.name,
            data: JSON.stringify(s.items),
            isPreset: s.preset ? 1 : 0,
            sort: s.sort,
            createdAt: new Date(s.createdAt),
            updatedAt: new Date(s.updatedAt),
          })),
        ),
        db.insert(schema.layout).values({
          id: 1,
          data: JSON.stringify(seed.layoutItems),
          activeSceneId: seed.activeSceneId,
          updatedAt: new Date(seed.layoutUpdatedAt),
        }),
      ]);
      invalidateState(ctx);
      invalidateLayout(ctx);
      return { seeded: true, ...(await counts()) };
    },
  }),
} satisfies ActionsModule;
