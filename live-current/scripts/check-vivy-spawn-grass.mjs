// Deterministic guardrail (Leo 2027-01-01):
//  1. Vivy spawn: her start must not be the old walled-in toilet
//     point, and scene.ts must validate standing starts against the
//     live layout (charSpawnRescue wired into charLayoutChanged,
//     sitting characters exempt, pocket threshold asserted), so a
//     future scene edit cannot strand her at spawn again.
//  2. Outdoor grass: CREAM_GRASS is a light cream GREEN (Animal
//     Crossing pale, green-dominant — not cream-white/yellow, not
//     the old grey-sage), and both grass consumers (island lawn
//     texture + grass floor tiles) use it. Other cream models keep
//     the cream palette (check-cream-style covers those).
import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { CREAM_GRASS, isCreamFamily }
  from '../client/src/office/creamStyle.js';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const read = p => readFileSync(join(root, p), 'utf8');
const scene = read('client/src/office/scene.ts');
const actors = read('client/src/office/actors.ts');

let pass = 0, fail = 0;
const ok = (c, name) => { c ? pass++ : (fail++, console.log('FAIL', name)); };

// 1. Vivy start + spawn rescue wiring
const vivy = /vivy:\{[^}]*startX:(-?[0-9.]+),startZ:(-?[0-9.]+)\}/.exec(actors);
ok(!!vivy, 'vivy actor row parsed');
const [sx, sz] = [Number(vivy[1]), Number(vivy[2])];
ok(!(sx === 0.8 && sz === 3.4),
  `vivy start moved off the walled-in toilet point (now ${sx},${sz})`);
ok(sx === 0 && sz === -10,
  'vivy start is the open CCO aisle (0,-10)');
ok(/function charSpawnRescue\(a\)\{/.test(scene),
  'charSpawnRescue exists');
ok(/if\(a\.sitting\|\|a\.seatAnim\)return false;/.test(scene),
  'rescue never moves a sitting character');
ok(/CHAR_SPAWN_MIN_CELLS=80/.test(scene),
  'pocket threshold is 80 cells (20m2 open floor)');
ok(/charReachableCount\(blocked,bounds,here\.x,here\.z/.test(scene),
  'rescue flood-fills reachable area from the start cell');
ok(/bmPointInRect\(c\.x,c\.z,colliders\[j\],CHAR_R\+0\.2\)/.test(scene),
  'rescue target keeps clearance from walls/furniture');
const layoutChanged = scene.slice(
  scene.indexOf('function charLayoutChanged(immediate){'),
  scene.indexOf('window.__officeBehaviour'));
ok(layoutChanged.includes('charSpawnRescue(a)'),
  'charLayoutChanged runs spawn rescue on layout apply/change');
ok(layoutChanged.indexOf('charSpawnRescue(a)')
    < layoutChanged.indexOf('charCollidePush(a)'),
  'rescue runs before collide-push/planning');

// 2. Cream-green grass
const rgb = css => [1, 3, 5].map(i => parseInt(css.slice(i, i + 2), 16));
for (const key of ['base', 'mid', 'deep']) {
  const [r, g, b] = rgb(CREAM_GRASS[key]);
  ok(g > r + 15 && g > b + 30,
    `grass ${key} ${CREAM_GRASS[key]} is green-dominant (g>r,g>b)`);
  ok(isCreamFamily(parseInt(CREAM_GRASS[key].slice(1), 16)),
    `grass ${key} ${CREAM_GRASS[key]} inside cream family`);
}
const [br, bg, bb] = rgb(CREAM_GRASS.base);
ok((Math.max(br, bg, bb) + Math.min(br, bg, bb)) / 510 > 0.6,
  'grass base is pale/light (Animal Crossing), not dark green');
ok(CREAM_GRASS.base !== '#c9d2b8',
  'grass base is not the old grey-sage cream-white');
ok(scene.includes('ctx.fillStyle=CREAM_GRASS.base'),
  'island lawn texture uses CREAM_GRASS.base');
ok(scene.includes('grass:[CREAM_GRASS.base,CREAM_GRASS.mid,CREAM_GRASS.deep]'),
  'grass floor tiles use CREAM_GRASS');
const grassBlock = scene.slice(scene.indexOf('var grassTex='),
  scene.indexOf('grassTex.tex.wrapS'));
ok(!grassBlock.includes('#c9d2b8'),
  'no sage fill left in the lawn texture');

console.log(`check-vivy-spawn-grass: ${pass} PASS, ${fail} FAIL`);
process.exit(fail ? 1 : 0);
