// Leo 2026-12-31: wall/floor styles are catalogue cards (逐卡揀),
// not a selection-panel style picker; old per-style kinds deleted,
// only unified wall/floor kinds + style cards; legacy scenes migrate.
import { readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
const root = join(dirname(fileURLToPath(import.meta.url)), "..");
const scene = readFileSync(join(root, "client/src/office/scene.ts"), "utf8");
const catalog = readFileSync(join(root, "client/src/office/catalog.ts"), "utf8");
const server = readFileSync(join(root, "server/src/actions.ts"), "utf8");
const { FLOOR_STYLES, LEGACY_FLOOR_KIND_STYLE, registerFloorStyle } =
  await import(join(root, "client/src/office/floorSystem.js"));
const { WALL_STYLES, registerWallStyle } =
  await import(join(root, "client/src/office/wallSystem.js"));
const { migrateLegacy } =
  await import(join(root, "client/src/office/doorAttach.js"));
let failures = 0;
const check = (n, ok, d = "") => {
  console.log(`${ok ? "PASS" : "FAIL"} ${n}${d ? " — " + d : ""}`);
  if (!ok) failures++;
};

// BM_KINDS parsed from catalog.ts (pure data)
const kindsBlock = catalog.slice(catalog.indexOf("export const BM_KINDS"),
  catalog.indexOf("\n};", catalog.indexOf("export const BM_KINDS")));
const BM_KINDS = {};
for (const m of kindsBlock.matchAll(/(\w+):\{label:'([^']+)',w:([\d.]+),d:([\d.]+),cat:'([^']+)'\}/g))
  BM_KINDS[m[1]] = { label: m[2], w: +m[3], d: +m[4], cat: m[5] };

// extract + run bmCatalogEntries / bmMigrateLegacyItems for real
function extract(name) {
  const start = scene.indexOf(`function ${name}(`);
  let depth = 0, end = -1;
  for (let i = scene.indexOf("{", start); i < scene.length; i++) {
    if (scene[i] === "{") depth++;
    else if (scene[i] === "}" && --depth === 0) { end = i + 1; break; }
  }
  if (start < 0 || end <= start) throw new Error(name + " missing");
  return scene.slice(start, end);
}
const labelsStart = scene.indexOf("var WALL_STYLE_LABELS=");
const labelsEnd = scene.indexOf("function bmCatalogEntries(){");
const WALL_KIND_STYLE = { wall_wood_slat: "wood_slat",
  wall_cream_panel: "cream_panel", wall_glass_mint: "mint_glass",
  glasswall: "mint_glass", wall: "cream_panel", doorwall: "cream_panel" };
const api = new Function("BM_KINDS", "WALL_STYLES", "FLOOR_STYLES",
  "LEGACY_FLOOR_KIND_STYLE", "WALL_KIND_STYLE", "migrateLegacy",
  `${scene.slice(labelsStart, labelsEnd)}
   ${extract("bmCatalogEntries")}
   ${extract("bmMigrateLegacyItems")}
   return { bmCatalogEntries, bmMigrateLegacyItems };`)(
  BM_KINDS, WALL_STYLES, FLOOR_STYLES, LEGACY_FLOOR_KIND_STYLE,
  WALL_KIND_STYLE, migrateLegacy);

const entries = api.bmCatalogEntries();
const wallCards = entries.filter(e => e.kind === "wall");
const floorCards = entries.filter(e => e.kind === "floor");
check("one card per wall style", wallCards.length === Object.keys(WALL_STYLES).length,
  wallCards.map(e => e.key).join(","));
// Leo 2027-01-01: 7 wall texture cards in the catalogue
// (design-sheet picks 1,2,3,4,6,7,9), one per WALL_STYLES entry.
check("7 wall cards", wallCards.length === 7, String(wallCards.length));
check("wall card keys are the 7 picked styles",
  wallCards.map(e => e.key).join(",") ===
    "wall:cream_panel,wall:mint_glass,wall:wood_slat,wall:cream_padded," +
    "wall:cream_brick,wall:oak_plank,wall:grey_microcement",
  wallCards.map(e => e.key).join(","));
check("one card per floor style", floorCards.length === Object.keys(FLOOR_STYLES).length,
  floorCards.map(e => e.key).join(","));
check("wall cards labelled", wallCards.every(e => e.label.endsWith("牆")));
check("floor cards in 地板 tab, walls in 結構",
  floorCards.every(e => e.cat === "地板") && wallCards.every(e => e.cat === "結構"));
check("no generic wall/floor card",
  !entries.some(e => e.key === "wall" || e.key === "floor"));
const doorCards = entries.filter(e => e.kind === "door");
const windowCards = entries.filter(e => e.kind === "window");
check("one door card per wall style, in 門 tab",
  doorCards.length === Object.keys(WALL_STYLES).length
  && doorCards.every(e => e.cat === "門" && WALL_STYLES[e.style]
    && e.key === "door:" + e.style && e.label.endsWith("門")),
  doorCards.map(e => e.key).join(","));
check("one window card per wall style, in 窗 tab (not 結構)",
  windowCards.length === Object.keys(WALL_STYLES).length
  && windowCards.every(e => e.cat === "窗" && WALL_STYLES[e.style]
    && e.key === "window:" + e.style && e.label.endsWith("窗")),
  windowCards.map(e => e.key).join(","));
check("tabs order 全部/最近/常用/結構/門/窗/地板/辦公/生活/戶外/佈置",
  catalog.includes("'全部', '最近', '常用', '結構', '門', '窗', '地板', '辦公', '生活', '戶外', '佈置'"));
check("no generic door/window card",
  !entries.some(e => e.key === "door" || e.key === "window"));
const LEGACY = ["doorwall", "glasswall", "wall_cream_panel", "wall_glass_mint",
  "wall_wood_slat", "floor_oak", "floor_dark", "floor_white", "floor_marble",
  "floor_tatami", "floor_stone", "floor_grass", "floor_sand",
  "floor_concrete", "floor_carpet"];
check("old kinds deleted from BM_KINDS", LEGACY.every(k => !BM_KINDS[k]));
check("58 kinds remain (pillar removed)", Object.keys(BM_KINDS).length === 58,
  String(Object.keys(BM_KINDS).length));
check("old kinds deleted from server catalog/size",
  LEGACY.every(k => !new RegExp(`^\\s*${k}: \\{ w:`, "m").test(server)
    && !server.includes(`"${k}", "stairs"`)));
check("server enum has no legacy kinds (migration map aside)",
  LEGACY.every(k => {
    const enumPart = server.slice(server.indexOf("kind: z.enum(["),
      server.indexOf("]),", server.indexOf("kind: z.enum([")));
    return !enumPart.includes(`"${k}"`);
  }));
check("no selection-panel style picker",
  !scene.includes("bmStyleRow") && !scene.includes("bmWireStyleRow")
  && !scene.includes("data-style="));
check("cards place with style",
  scene.includes("bmGhostStart(entry.kind,entry.style,entry.label)")
  && scene.includes("if(g.style)item.style=g.style;"));
check("thumbnails per style card",
  scene.includes("data-thumb=\"'+entry.key+'\""));

// new style -> new card, no catalogue code change
registerWallStyle("test_wall_style", { texture: "x" });
registerFloorStyle("test_floor_style", { texture: "x" });
const entries2 = api.bmCatalogEntries();
check("new wall style auto card",
  entries2.some(e => e.key === "wall:test_wall_style"));
check("new floor style auto card",
  entries2.some(e => e.key === "floor:test_floor_style"));
check("new wall style auto door+window cards",
  entries2.some(e => e.key === "door:test_wall_style")
  && entries2.some(e => e.key === "window:test_wall_style"));
delete WALL_STYLES.test_wall_style; delete FLOOR_STYLES.test_floor_style;

// legacy scene migration: ids/positions/sizes preserved
const legacyScene = [
  { id: "f1", kind: "floor_oak", label: "橡木地板", x: 1, z: 2, w: 2, d: 2, rot: 0, exist: null, hidden: false },
  { id: "f2", kind: "floor_grass", label: "草地磚", x: 3, z: 2, w: 2, d: 2, rot: 90, exist: null, hidden: false },
  { id: "w1", kind: "wall_wood_slat", label: "木條牆", x: 0, z: 0, w: 2, d: 0.5, rot: 0, exist: null, hidden: false },
  { id: "w2", kind: "glasswall", label: "玻璃牆", x: 2, z: 0, w: 4, d: 0.5, rot: 90, exist: null, hidden: false },
  { id: "dw1", kind: "doorwall", label: "門框牆", x: 5, z: 0, w: 2, d: 0.5, rot: 0, exist: null, hidden: false },
  { id: "d1", kind: "door", label: "門", x: 5, z: 0, w: 1, d: 0.5, rot: 0, exist: null, hidden: false },
  { id: "c1", kind: "chair", label: "椅", x: 1, z: 1, w: 1, d: 1, rot: 0, exist: null, hidden: false },
];
const mig = api.bmMigrateLegacyItems(JSON.parse(JSON.stringify(legacyScene)));
const byId = Object.fromEntries(mig.map(i => [i.id, i]));
check("floor_oak -> floor+oak", byId.f1.kind === "floor" && byId.f1.style === "oak");
check("floor_grass -> floor+grass", byId.f2.kind === "floor" && byId.f2.style === "grass");
check("wall_wood_slat -> wall+wood_slat",
  byId.w1.kind === "wall" && byId.w1.style === "wood_slat");
check("glasswall -> wall+mint_glass, size kept",
  byId.w2.kind === "wall" && byId.w2.style === "mint_glass" && byId.w2.w === 4);
check("doorwall -> wall + door attachment",
  byId.dw1.kind === "wall" && byId.dw1.attachments?.[0]?.type === "door");
check("door leaf gains wallId/attachId",
  byId.d1.wallId === "dw1" && byId.d1.attachId === byId.dw1.attachments[0].id);
check("ids/positions preserved",
  mig.every((i, ix) => i.id === legacyScene[ix].id
    && i.x === legacyScene[ix].x && i.z === legacyScene[ix].z));
check("no legacy kind survives migration",
  mig.every(i => !LEGACY.includes(i.kind)));
check("non-wall/floor untouched", byId.c1.kind === "chair" && !byId.c1.style);
check("server migrates on read",
  server.includes("migrateLegacyKinds(JSON.parse(data))"));
check("client migrates on scene apply",
  scene.includes("bmMigrateLegacyItems(bmClone(payload.items))"));

if (failures) { console.error(`${failures} FAIL`); process.exit(1); }
console.log("ALL PASS");
