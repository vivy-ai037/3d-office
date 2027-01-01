// GitHub vivy-ai037/3d-office main 269cf804 (2027-01-01) sync into Live:
// only three code changes cross over — wall default style wood_slat,
// global user-select:none (editable fields excepted, index.html +
// theme.css), and a local-host-only /ws client in App.tsx. The local
// Vite/WS runtime, dist, caches and root-file deletions stay out.
import { readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
const root = join(dirname(fileURLToPath(import.meta.url)), "..");
const read = (p) => readFileSync(join(root, p), "utf8");
const scene = read("client/src/office/scene.ts");
const app = read("client/src/App.tsx");
const index = read("client/index.html");
const theme = read("client/src/theme.css");
let failures = 0;
const check = (n, ok, d = "") => {
  console.log(`${ok ? "PASS" : "FAIL"} ${n}${d ? " — " + d : ""}`);
  if (!ok) failures++;
};

// 1. Wall defaults: parse WALL_KIND_STYLE out of scene.ts and run
// wallStyleOf / the wall-no-style migration line for real.
const mapStart = scene.indexOf("var WALL_KIND_STYLE=");
const mapEnd = scene.indexOf("};", mapStart) + 2;
const WALL_KIND_STYLE = new Function(
  `${scene.slice(mapStart, mapEnd)} return WALL_KIND_STYLE;`)();
check("wall_cream_panel -> wood_slat", WALL_KIND_STYLE.wall_cream_panel === "wood_slat");
check("wall -> wood_slat", WALL_KIND_STYLE.wall === "wood_slat");
check("doorwall -> wood_slat", WALL_KIND_STYLE.doorwall === "wood_slat");
check("wall_wood_slat unchanged", WALL_KIND_STYLE.wall_wood_slat === "wood_slat");
check("wall_glass_mint/glasswall unchanged",
  WALL_KIND_STYLE.wall_glass_mint === "mint_glass"
  && WALL_KIND_STYLE.glasswall === "mint_glass");
const fnStart = scene.indexOf("function wallStyleOf(item){");
const fnEnd = scene.indexOf("}", scene.indexOf("wood_slat');}", fnStart)) + 1;
const wallStyleOf = new Function("WALL_KIND_STYLE", "WALL_STYLES",
  `${scene.slice(fnStart, fnEnd)} return wallStyleOf;`)(
  WALL_KIND_STYLE, { wood_slat: 1, cream_panel: 1, mint_glass: 1 });
check("wallStyleOf fallback wood_slat",
  wallStyleOf({ kind: "wall" }) === "wood_slat"
  && wallStyleOf({ kind: "unknown" }) === "wood_slat");
check("explicit style untouched (奶白牆 card stays cream)",
  wallStyleOf({ kind: "wall", style: "cream_panel" }) === "cream_panel");
check("bmMigrateLegacyItems wall-no-style -> wood_slat",
  scene.includes("if(item.kind==='wall'&&!item.style)\n"
    + "      return Object.assign({},item,{style:'wood_slat'});"));

// 2. user-select in both places, editable fields excepted.
for (const [name, text] of [["index.html", index], ["theme.css", theme]]) {
  check(`${name} global user-select none`,
    /html, body, \* \{[^}]*user-select: none/.test(text));
  check(`${name} editable exception`,
    /input, textarea,\s*\[contenteditable\][^{]*\{[^}]*user-select: text/.test(text));
}
check("theme.css rule inside @layer base",
  theme.indexOf("@layer base") < theme.indexOf("user-select: none"));

// 3. /ws client: local hosts only, kinds wired, backoff, cleanup.
const hostStart = app.indexOf("function isLocalHost(");
const hostEnd = app.indexOf("\n}\n", hostStart) + 3;
const isLocalHost = new Function(
  `${app.slice(hostStart, hostEnd)
    .replace("(hostname: string): boolean", "(hostname)")}
   return isLocalHost;`)();
for (const h of ["localhost", "app.localhost", "127.0.0.1", "::1",
  "10.0.0.5", "172.16.0.9", "172.31.255.1", "192.168.1.20",
  "100.64.0.1", "100.127.0.1"])
  check(`isLocalHost ${h}`, isLocalHost(h) === true);
for (const h of ["", "example.com", "8.8.8.8", "172.32.0.1",
  "192.169.1.1", "100.63.0.1", "100.128.0.1", "evil-localhost.com"])
  check(`not local ${h || "(empty/blob)"}`, isLocalHost(h) === false);
check("ws gated on isLocalHost",
  app.includes("if (!isLocalHost(window.location.hostname)) return;"));
check("ws endpoint /ws on same host",
  app.includes("new WebSocket(`${scheme}://${window.location.host}/ws`)"));
check("state/init/sync -> office-state",
  app.includes('kind === "state" || kind === "init" || kind === "sync"')
  && app.includes('invalidateQueries({ queryKey: ["office-state"] })'));
check("layout -> office-layout",
  app.includes('kind === "layout"')
  && app.includes('invalidateQueries({ queryKey: ["office-layout"] })'));
check("backoff capped 30s + reset on open",
  app.includes("Math.min(backoffMs * 2, 30_000)")
  && app.includes("socket.onopen = () => { backoffMs = 1000; };"));
check("cleanup stops reconnect + closes socket",
  app.includes("stopped = true;") && app.includes("socket?.close();"));

if (failures) { console.error(`${failures} FAIL`); process.exit(1); }
console.log("ALL PASS");
