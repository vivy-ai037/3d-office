// Regression: the three actual action payloads must match their distinct
// on-disk GLBs. Uses no SQLite, layout or network.
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { gunzipSync } from "node:zlib";
import { createHash } from "node:crypto";
import { Actions } from "../server/src/actions";
const raw = (chunk: string) => gunzipSync(Buffer.from(chunk, "base64"));
const ctx = {} as any;
const original = await Actions.getVivyGlbChunk.handler(ctx, { index: 0 });
assert.equal(original.index, 0);
const chunks = [original.chunk];
for (let i = 1; i < original.total; i++) {
  const part = await Actions.getVivyGlbChunk.handler(ctx, { index: i });
  assert.equal(part.index, i); assert.equal(part.total, original.total); chunks.push(part.chunk);
}
const classic = raw(chunks.join(""));
assert.equal(classic.length, 1822340);
assert.equal(createHash("sha256").update(classic).digest("hex"), "2160856b7e8bea13df853a3e7df4d358ef4f5349efd3585c4b8637add257b689");
assert.deepEqual(classic, readFileSync(new URL("../client/src/assets/vivy.glb", import.meta.url)));
for (const [id, file] of [["vivyNew", "standard"], ["vivyNewLite", "lite"]] as const) {
  const payload = await Actions.getOfficeLook.handler(ctx, { id });
  const bytes = raw(payload.chunk);
  assert.equal(bytes.length, payload.bytes);
  assert.deepEqual(bytes, readFileSync(new URL(`../assets/stage5f/vivy-new-${file}.glb`, import.meta.url)));
  console.log("PASS", id, bytes.length);
}
console.log("PASS classic getVivyGlbChunk", classic.length, "bytes, exact SHA-256");

// Stage 7: default heroes stream instead of inflating the entry JS.
for(const [id,expectedHash] of [
  ["ceo","aa35b7481dbf589d15f9891ad7f958d9311518ddda0a061eca33f4e6fad79cd7"],
  ["coo","da926ed447bc36184b5553a7b99aed675831b56237c9a1d80cab3c37989362da"]
] as const){
  const payload=await Actions.getOfficeLook.handler(ctx,{id});
  const bytes=raw(payload.chunk);
  assert.equal(bytes.length,payload.bytes);
  assert.equal(createHash("sha256").update(bytes).digest("hex"),expectedHash);
  assert.deepEqual(bytes,readFileSync(new URL(`../client/src/assets/${id}-rigged.glb`,import.meta.url)));
  console.log("PASS streamed hero",id,bytes.length,"bytes, exact SHA-256");
}
