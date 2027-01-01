// Leo local error: A.intersectsFrustum is not a function.
// Newer three renderers call object.intersectsFrustum(frustum);
// objects from an older duplicate three copy lack the method.
// Extracts ensureFrustumCompat from scene.ts and runs it for real.
import { readFileSync } from 'node:fs';
let pass = 0, fail = 0;
const check = (name, ok) => { ok ? pass++ : fail++; console.log((ok ? 'PASS' : 'FAIL') + ' ' + name); };

const scene = readFileSync(new URL('../client/src/office/scene.ts', import.meta.url), 'utf8');
const start = scene.indexOf('function ensureFrustumCompat(root){');
const end = scene.indexOf('\n}\n', start);
const src = start >= 0 && end > start ? scene.slice(start, end + 3) : '';
check('scene defines ensureFrustumCompat', src.includes('function ensureFrustumCompat'));
check('guard runs before renderer.render',
  scene.indexOf('ensureFrustumCompat(scene);') >= 0 &&
  scene.indexOf('ensureFrustumCompat(scene);') < scene.indexOf('renderer.render(scene,camera)'));
const ensureFrustumCompat = new Function(src + '; return ensureFrustumCompat;')();

const frustum = { intersectsObject: o => o.geometry.visible };
const oldMesh = { geometry: { visible: false }, children: [] };
const group = { children: [oldMesh] };
const modern = { geometry: { visible: true }, intersectsFrustum: () => 'modern', children: [] };
const root = { children: [group, modern], traverse(fn) { const walk = o => { fn(o); (o.children || []).forEach(walk); }; walk(this); } };

let crashed = false;
try { oldMesh.intersectsFrustum(frustum); } catch { crashed = true; }
check('reproduces Leo error before guard', crashed);

ensureFrustumCompat(root);
check('old mesh now delegates to frustum.intersectsObject (false)', oldMesh.intersectsFrustum(frustum) === false);
oldMesh.geometry.visible = true;
check('old mesh delegation tracks frustum result (true)', oldMesh.intersectsFrustum(frustum) === true);
check('group without geometry always passes', group.intersectsFrustum(frustum) === true);
check('missing frustum arg passes instead of crashing', oldMesh.intersectsFrustum() === true);
check('modern object method untouched', modern.intersectsFrustum(frustum) === 'modern');
ensureFrustumCompat(root);
check('guard idempotent', oldMesh.intersectsFrustum(frustum) === true);

console.log(`\n${pass} PASS, ${fail} FAIL`);
process.exit(fail ? 1 : 0);
