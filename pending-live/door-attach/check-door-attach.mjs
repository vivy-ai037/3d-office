// Check: door attaches to wall, wall digs hole, leaf independent.
// Run: node check-door-attach.mjs
import {
  attach, detach, wallPanels, wallPanes, floorSegments, worldColliders,
  doorway, leafSpecs, doorItemFor, syncDoorItems, detachDoorItem,
  migrateLegacy, registerDoorStyle, attachmentsOf, WALL_HEIGHT,
} from './door-attach.mjs';
import { readFileSync, existsSync } from 'node:fs';

let pass = 0, fail = 0;
const ok = (name, cond) => { cond ? pass++ : fail++; console.log((cond ? 'PASS' : 'FAIL') + ' ' + name); };
const area = ps => ps.reduce((s, p) => s + p.w * p.h, 0);
const wall = { id: 'w1', kind: 'wall_wood_slat', label: '木條牆', x: 0, z: 0, w: 2, d: 0.5, rot: 0, exist: null, hidden: false };

// 1. solid wall before attach
ok('素牆一塊 panel', wallPanels(wall).length === 1 && Math.abs(area(wallPanels(wall)) - 2 * WALL_HEIGHT) < 1e-9);
ok('素牆地面全擋', floorSegments(wall).length === 1);

// 2. attach door: kind unchanged, hole dug, lintel remains
const withDoor = attach(wall, { id: 'a1', type: 'door', along: 0 });
ok('貼門唔轉 kind（唔再 doorwall）', withDoor.kind === 'wall_wood_slat');
ok('門洞面積扣走', Math.abs(area(wallPanels(withDoor)) - (2 * WALL_HEIGHT - 1.0 * 2.15)) < 1e-9);
ok('門楣保留', wallPanels(withDoor).some(p => p.y >= 2.15 - 1e-9));
ok('地面留門洞 gap', floorSegments(withDoor).length === 2 &&
  Math.abs(floorSegments(withDoor)[0].x1 + 0.5) < 1e-9 &&
  Math.abs(floorSegments(withDoor)[1].x0 - 0.5) < 1e-9);

// 3. detach restores solid wall （刪門補牆）
const restored = detach(withDoor, 'a1');
ok('拆門補牆還原素牆', wallPanels(restored).length === 1 && restored.attachments.length === 0);

// 4. window same mechanism, sill blocks, pane present
const withWin = attach(wall, { id: 'a2', type: 'window', along: 0.25 });
ok('窗洞挖走', Math.abs(area(wallPanels(withWin)) - (2 * WALL_HEIGHT - 1.0 * 1.2)) < 1e-9);
ok('窗台保留+地面照擋', floorSegments(withWin).length === 1 && wallPanes(withWin).length === 1);

// 5. door + window on one long wall; many attachments, no hardcoded cap
let long = { ...wall, id: 'w2', w: 20 };
for (let i = 0; i < 10; i++)
  long = attach(long, { id: 'd' + i, type: 'door', along: -9 + i * 2 });
ok('10 門同牆自動包', attachmentsOf(long).length === 10 && floorSegments(long).length === 11);

// 6. rejects: overlap, outside, unknown style, non-wall, 45deg
const throws = fn => { try { fn(); return false; } catch { return true; } };
ok('重疊 reject', throws(() => attach(withDoor, { id: 'x', type: 'door', along: 0.2 })));
ok('出界 reject', throws(() => attach(wall, { id: 'x', type: 'door', along: 0.9 })));
ok('未知門款 reject', throws(() => attach(wall, { id: 'x', type: 'door', style: 'nope' })));
ok('非牆 reject', throws(() => attach({ ...wall, kind: 'desk' }, { id: 'x', type: 'door' })));
ok('45° reject', throws(() => attach({ ...wall, rot: 45 }, { id: 'x', type: 'door' })));

// 7. new door style = one registry entry, same hole/panels
registerDoorStyle('sliding_wood', { leaves: 1, material: 'wood', label: '趟木門' });
const sliding = attach(wall, { id: 'a3', type: 'door', style: 'sliding_wood', along: 0 });
ok('新門款註冊即用、同洞', area(wallPanels(sliding)) === area(wallPanels(withDoor)) &&
  leafSpecs(attachmentsOf(sliding)[0]).length === 1);

// 8. leaf independent: hinges at hole edges, double leaves meet centre
const leaves = leafSpecs(attachmentsOf(withDoor)[0]);
ok('雙葉鉸喺洞邊、葉寬合洞', leaves.length === 2 &&
  Math.abs(leaves[0].hingeX + 0.5) < 1e-9 && Math.abs(leaves[1].hingeX - 0.5) < 1e-9 &&
  Math.abs(leaves[0].leafW + leaves[1].leafW - 1.0) < 1e-9);

// 9. doorway/A*: centre+stand points follow wall move/rotate
const rotWall = { ...withDoor, x: 4, z: 6, rot: 90 };
const dw = doorway(rotWall, attachmentsOf(rotWall)[0]);
ok('門洞跟牆移動旋轉', Math.abs(dw.centre.x - 4) < 1e-9 && Math.abs(dw.centre.z - 6) < 1e-9 &&
  dw.stand.length === 2 && Math.abs(Math.hypot(dw.stand[0].x - 4, dw.stand[0].z - 6) - 0.72) < 1e-9);
ok('collider 門洞缺口（rot90）', worldColliders(rotWall).length === 2 &&
  worldColliders(rotWall).every(c => c.rot === 90));

// 10. door item derived + sync + orphan removal + delete-leaf 補牆
const doorItem = doorItemFor(withDoor, attachmentsOf(withDoor)[0], 'door1');
let items = syncDoorItems([withDoor, { ...doorItem, x: 99, z: 99 }]);
ok('門葉位置由牆推導', items.find(i => i.id === 'door1').x === 0);
items = syncDoorItems(items.filter(i => i.id !== 'w1'));
ok('刪牆葉一齊走（冇浮門）', !items.some(i => i.id === 'door1'));
const afterDelete = detachDoorItem([withDoor, doorItem], 'door1');
ok('刪門葉自動補牆', wallPanels(afterDelete[0]).length === 1 && afterDelete.length === 1);

// 11. legacy doorwall+door migrates, ids/positions preserved
const legacy = [
  { id: 'dw1', kind: 'doorwall', label: '門框牆', x: 2, z: 3, w: 2, d: 0.5, rot: 0, exist: null, hidden: false },
  { id: 'dr1', kind: 'door', label: '門', x: 2, z: 3, w: 1, d: 0.5, rot: 0, exist: null, hidden: false },
];
const migrated = migrateLegacy(legacy);
ok('舊 doorwall 遷移做 wall+attachment', migrated[0].kind === 'wall' &&
  attachmentsOf(migrated[0]).length === 1 && migrated[1].wallId === 'dw1' &&
  area(wallPanels(migrated[0])) === area(wallPanels(withDoor)));

// 12. wiring assertions (patch applied to a v68 copy by the checker env,
//     or read from the patch file itself when present)
const patchPath = new URL('./door-attach.patch', import.meta.url);
if (existsSync(patchPath)) {
  const patch = readFileSync(patchPath, 'utf8').split('\n').filter(l => l.startsWith('+')).join('\n');
  ok('patch: 貼門唔再轉 doorwall', !patch.includes("wall.kind='doorwall'") &&
    patch.includes('attachOpening'));
  ok('patch: sig 含 attachments（重建觸發）', patch.includes('attachments'));
  ok('patch: collider 用附件段', patch.includes('worldColliders'));
  ok('patch: server schema attachments', patch.includes('attachments: z.array'));
} else {
  console.log('SKIP patch wiring (no door-attach.patch yet)');
}

console.log(`\n${pass} PASS, ${fail} FAIL`);
process.exit(fail ? 1 : 0);
