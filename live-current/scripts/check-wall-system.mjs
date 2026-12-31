import { buildWall, registerWallStyle, registerOpeningType, WALL_STYLES } from '../client/src/office/wallSystem.js';
let pass = 0, fail = 0;
const ok = (c, name) => { c ? pass++ : (fail++, console.log('FAIL', name)); };
const area = ps => ps.reduce((s, p) => s + p.w * p.h, 0);
const near = (a, b) => Math.abs(a - b) < 1e-9;

// plain wall: one panel, full area
let w = buildWall({});
ok(w.panels.length === 1 && near(area(w.panels), 5), 'plain wall one panel');
// style swap: same geometry/panels, different material only
let a = buildWall({ style: 'wood_slat' }), b = buildWall({ style: 'cream_panel' });
ok(a.geometryKey === b.geometryKey && JSON.stringify(a.panels) === JSON.stringify(b.panels)
   && a.material.texture !== b.material.texture, 'style = texture only');
// door hole: area removed, floor passable at door, header remains
w = buildWall({ openings: [{ type: 'door', x: 0.5, y: 0, w: 1, h: 2.1 }] });
ok(near(area(w.panels), 5 - 2.1), 'door hole area');
ok(w.floorBlocked.length === 2 && near(w.floorBlocked[0].x1, 0.5) && near(w.floorBlocked[1].x0, 1.5), 'door passable floor gap');
ok(w.panels.some(p => p.y >= 2.1), 'door header kept');
// window hole: sill+header kept, pane added, floor still blocked
w = buildWall({ openings: [{ type: 'window', x: 0.5, y: 0.9, w: 1, h: 1.1 }] });
ok(near(area(w.panels), 5 - 1.1) && w.panes.length === 1, 'window hole + pane');
ok(w.floorBlocked.length === 1 && near(w.floorBlocked[0].x0, 0) && near(w.floorBlocked[0].x1, 2), 'window floor blocked');
// door+window together, UV continuous
w = buildWall({ openings: [
  { type: 'door', x: 0.1, y: 0, w: 0.9, h: 2.1 },
  { type: 'window', x: 1.2, y: 0.9, w: 0.7, h: 1.1 }] });
ok(near(area(w.panels), 5 - 0.9 * 2.1 - 0.7 * 1.1), 'door+window area');
ok(w.panels.every(p => near(p.uv.u0, p.x / 2) && near(p.uv.u1, (p.x + p.w) / 2)), 'continuous UV');
// many windows: no hardcoded count
const many = Array.from({ length: 20 }, (_, i) =>
  ({ type: 'window', x: 0.05 + i * 0.1, y: 1, w: 0.06, h: 0.8 }));
w = buildWall({ width: 2.2, openings: many });
ok(w.panes.length === 20 && near(area(w.panels), 2.2 * 2.5 - 20 * 0.06 * 0.8), '20 windows auto');
// new style + new opening type register without code change elsewhere
registerWallStyle('test_brick', { texture: 'wall_brick' });
registerOpeningType('arch', { passable: true, pane: false });
w = buildWall({ style: 'test_brick', openings: [{ type: 'arch', x: 0.5, y: 0, w: 1, h: 2.2 }] });
ok(w.material.texture === 'wall_brick' && near(area(w.panels), 5 - 2.2), 'register style/opening');
// validation: overlap, outside, door floating, 45deg rejected
for (const [name, arg] of [
  ['overlap', { openings: [{ type: 'window', x: 0, y: 1, w: 1, h: 1 }, { type: 'window', x: 0.5, y: 1, w: 1, h: 1 }] }],
  ['outside', { openings: [{ type: 'window', x: 1.8, y: 1, w: 0.5, h: 1 }] }],
  ['floating door', { openings: [{ type: 'door', x: 0, y: 0.5, w: 1, h: 2 }] }],
  ['45deg', { rot: 45 }],
]) { let threw = false; try { buildWall(arg); } catch { threw = true; } ok(threw, `reject ${name}`); }
// size lock + fade group preserved
w = buildWall({});
ok(w.sizeLock.w === 2 && w.sizeLock.d === 0.1 && w.fadeGroup === 'wall', 'size lock + fade');
console.log(`check-wall-system: ${pass} PASS, ${fail} FAIL`);
process.exit(fail ? 1 : 0);
