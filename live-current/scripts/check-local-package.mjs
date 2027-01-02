import { readFileSync } from "node:fs";
const seed = JSON.parse(readFileSync(new URL("../seed/scene-export.json", import.meta.url), "utf8"));
const fail = (m) => { console.error("FAIL", m); process.exit(1); };
const items = seed.activeScene?.items;
if (!Array.isArray(items)) fail("active scene items must be an array");
if (!Number.isInteger(seed.activeScene.itemCount) || seed.activeScene.itemCount !== items.length)
  fail("active scene itemCount must match the actual number of items");
if (items.some(i => !i || typeof i !== "object" || i.id === undefined || i.id === null)) fail("invalid item id");
if (new Set(items.map((i) => i.id)).size !== items.length) fail("duplicate ids");
const blob = JSON.stringify(seed);
for (const p of [/ghp_/, /sk-[A-Za-z0-9]/, /Bearer /, /password/i, /\/home\//])
  if (p.test(blob)) fail(`sensitive pattern ${p}`);
for (const k of ["people", "tasks", "presence", "visitors", "speech"])
  if (k in seed) fail(`excluded table present: ${k}`);
console.log(`check-local-package PASS ${items.length} items, no sensitive fields`);
