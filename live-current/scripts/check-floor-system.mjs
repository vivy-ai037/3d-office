import { buildFloor, groupFloorTiles, registerFloorStyle, FLOOR_STYLES, LEGACY_FLOOR_KIND_STYLE } from '../client/src/office/floorSystem.js';
let pass = 0, fail = 0;
const ok = (c, name) => { c ? pass++ : (fail++, console.log('FAIL', name)); };
const throws = (fn, name) => { try { fn(); ok(false, name); } catch { ok(true, name); } };

// one model: every style shares geometry, only material differs
const all = Object.keys(FLOOR_STYLES).map(s => buildFloor({ style: s }));
ok(all.every(f => f.geometryKey === all[0].geometryKey), 'all styles one geometry');
ok(new Set(all.map(f => f.material.texture)).size === all.length, 'style = texture only');
ok(all.length === 11, 'existing 11 floor kinds covered');
// legacy kinds all migrate to a registered style
ok(Object.values(LEGACY_FLOOR_KIND_STYLE).every(s => FLOOR_STYLES[s]), 'legacy kind mapping complete');
// world UV continuity: neighbouring tile continues where previous ends
const a = buildFloor({ style: 'oak', x: 0, z: 0 }), b = buildFloor({ style: 'oak', x: 2, z: 0 });
ok(a.uv.u1 === b.uv.u0 && a.uv.v0 === b.uv.v0, 'world UV continuous across tiles');
// per-tile UV style restarts each tile (tatami border)
const t = buildFloor({ style: 'tatami', x: 4, z: 6 });
ok(t.uv.u0 === 0 && t.uv.u1 === 1, 'tatami per-tile UV');
// new style = one registry line, works immediately, same geometry
registerFloorStyle('checker_test', { texture: 'floor_checker' });
const n = buildFloor({ style: 'checker_test' });
ok(n.geometryKey === all[0].geometryKey && n.material.texture === 'floor_checker'
   && n.material.repeat === 1 && n.material.worldUV === true, 'new style one line + defaults');
throws(() => registerFloorStyle('bad', {}), 'style without texture rejected');
// many new styles: no hardcoded count
for (let i = 0; i < 30; i++) registerFloorStyle(`style_${i}`, { texture: `tex_${i}` });
ok(buildFloor({ style: 'style_29' }).material.texture === 'tex_29', '30 extra styles, no cap');
// build rules retained
throws(() => buildFloor({ style: 'oak', rot: 45 }), '45deg rejected');
ok(buildFloor({ style: 'oak', rot: 90 }).rot === 90, '90deg ok');
throws(() => buildFloor({ style: 'nope' }), 'unknown style rejected');
const f = buildFloor({ style: 'carpet' });
ok(f.sizeLock.w === 2 && f.sizeLock.d === 2 && f.nonsolid && f.walkable && f.fadeGroup === null,
   'size-lock 2x2, nonsolid, walkable, no fade');
// grouping: mixed legacy + new items, one group per used style, any count
const items = [
  { kind: 'floor_oak', x: 0, z: 0 }, { kind: 'floor_oak', x: 2, z: 0 },
  { style: 'carpet', x: 4, z: 0 }, { kind: 'chair', x: 0, z: 2 },
  ...Array.from({ length: 200 }, (_, i) => ({ style: 'grass', x: i * 2, z: 4 })),
];
const g = groupFloorTiles(items);
ok(g.length === 3 && g.find(x => x.style === 'oak').count === 2
   && g.find(x => x.style === 'grass').count === 200, 'group per style, 200 tiles, non-floor skipped');
ok(g.every(x => x.geometryKey === all[0].geometryKey), 'groups share one geometry');

console.log(`${pass} PASS, ${fail} FAIL`);
process.exit(fail ? 1 : 0);
