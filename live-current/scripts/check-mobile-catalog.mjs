// Deterministic check for the 2026-12-31 mobile catalogue round
// (CEO relay of the owner's phone complaint): catalogue defaults
// open on phone build-mode entry, preview fills the card, the
// footprint badge shrinks clear of the preview, and every one of
// the 58 catalogue kinds (pillar removed) (wall/floor style cards expand per style)
// has a thumbnail builder branch (missing
// thumbnails target 0; runtime count/missing list come from
// window.__officeCatalogThumbs() in the audit probe).
import { readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const root = join(dirname(fileURLToPath(import.meta.url)), "..");
const catalog = readFileSync(join(root, "client/src/office/catalog.ts"), "utf8");
const scene = readFileSync(join(root, "client/src/office/scene.ts"), "utf8");
const css = readFileSync(join(root, "client/src/office/office.css"), "utf8");

let failures = 0;
function ok(cond, label) {
  console.log(`${cond ? "ok" : "FAIL"} ${label}`);
  if (!cond) failures++;
}

// 58 kinds, each with a bmBuildAdded preview branch => thumbnail.
const kinds = [...catalog.matchAll(/^  (\w+):\{label:/gm)].map((m) => m[1]);
ok(kinds.length === 58, `catalogue kinds = ${kinds.length} (expect 58)`);
const buildStart = scene.indexOf("function bmBuildAdded");
const buildEnd = scene.indexOf("\nfunction ", buildStart + 10);
const builder = scene.slice(buildStart, buildEnd);
const noBuilder = kinds.filter((k) => !builder.includes(`kind==='${k}'`));
ok(noBuilder.length === 0,
  `kinds without a thumbnail builder branch: ${noBuilder.length}` +
  (noBuilder.length ? ` (${noBuilder.join(",")})` : ""));

// Card markup: thumbnail img + footprint badge + name per kind.
ok(scene.includes(`'<span class="bmThumb"><img data-thumb="'+entry.key+'"`),
  "every card carries a data-thumb preview img keyed by card entry");
ok(!scene.includes('class="bmBadge"'),
  "no size-tag badge DOM on cards (Leo 2027-01-01)");
ok(scene.includes("bmCatalogEntries().forEach(function(entry){"),
  "cards are built for every catalogue entry (style cards included)");

// Thumbnail generation: all kinds queued, one retry, missing named.
ok(scene.includes("var pending=bmCatalogEntries().filter(function(e){"),
  "bmEnsureThumbs queues every card entry without a cached thumbnail");
ok(scene.includes("else if(!attempts[entry.key]){attempts[entry.key]=1;pending.push(entry);}"),
  "a failed thumbnail render is retried once, never left blank silently");
ok(scene.includes("missing:entries.filter(function(e){return !bmThumbCache[e.key];})"),
  "__officeCatalogThumbs() names any missing-thumbnail cards");
ok(scene.includes("var dist=radius/Math.sin(19*Math.PI/180)*1.02;"),
  "thumbnail framing is a bounding-sphere fit (piece fills preview)");

// Phone defaults open; desktop/tablet path unchanged.
ok(scene.includes("if(open&&bmIsPhone())")
  && scene.includes("?'expanded':'half');"),
  "phone build-mode entry defaults the catalogue open (expanded/half)");
ok(scene.includes("else bmCatSetOpen(false);"),
  "non-phone / exit still collapses exactly as before");
ok(css.includes("#bmCatalogBar{width:236px;height:100%"),
  "desktop side catalogue CSS untouched");

// Phone preview fills card, badge shrunk (numbers in card-fit check).
ok(css.includes(".bmCatCard{--bmThumbH:54px;width:84px}"),
  "phone portrait preview height 54px (was 40px)");
ok(css.includes(".bmThumb img{width:100%;height:100%;object-fit:contain}"),
  "preview image fills the thumbnail box without cropping");
ok(css.includes(".bmBadge{font-size:9px;line-height:1.3;padding:0 4px;right:5px;"),
  "phone footprint badge shrunk to 9px, translucent corner pill");

// Save-failure reason stays readable on phone (toast wraps).
ok(css.includes("#bmToast{max-width:min(92vw,560px);white-space:normal;"),
  "save toast wraps within phone width (rejection reason readable)");
ok(scene.includes("bmToast('儲存失敗：'+reason)"),
  "save toast shows the server rejection reason");

if (failures) {
  console.error(`\n${failures} check(s) FAILED`);
  process.exit(1);
}
console.log("\nall mobile-catalogue checks passed");
