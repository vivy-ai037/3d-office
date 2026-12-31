import { readFileSync } from "node:fs";
const seed = JSON.parse(readFileSync(new URL("../seed/scene-export.json", import.meta.url), "utf8"));
const items = seed.activeScene.items;
const fail = (m) => { console.error("FAIL", m); process.exit(1); };
if (items.length !== 805 || seed.activeScene.itemCount !== 805) fail("active scene must be 805 items");
if (new Set(items.map((i) => i.id)).size !== items.length) fail("duplicate ids");
const blob = JSON.stringify(seed);
for (const p of [/ghp_/, /sk-[A-Za-z0-9]/, /Bearer /, /password/i, /\/home\//])
  if (p.test(blob)) fail(`sensitive pattern ${p}`);
for (const k of ["people", "tasks", "presence", "visitors", "speech"])
  if (k in seed) fail(`excluded table present: ${k}`);
console.log("check-local-package PASS 805 items, no sensitive fields");
