// Leo local error: A.intersectsFrustum is not a function.
// Newer three renderers call object.intersectsFrustum(frustum);
// objects from an older duplicate three copy lack the method.
import { readFileSync } from 'node:fs';
let pass = 0, fail = 0;
const check = (name, ok) => { ok ? pass++ : fail++; console.log((ok ? 'PASS' : 'FAIL') + ' ' + name); };

// extract the guard from the patch and run it for real
const patch = readFileSync(new URL('./intersects-frustum-fix.patch', import.meta.url), 'utf8');
const lines = patch.split('\n').filter(l => l.startsWith('+') && !l.startsWith('+++')).map(l => l.slice(1));
const src = lines.filter(l => !l.includes('ensureFrustumCompat(scene)')).join('\n');
check('patch defines ensureFrustumCompat', src.includes('function ensureFrustumCompat'));
check('guard runs before renderer.render', patch.indexOf('ensureFrustumCompat(scene)') < patch.indexOf('renderer.render(scene,camera)'));
const ensureFrustumCompat = new Function(src + '; return ensureFrustumCompat;')();

// fake scene: old-three mesh (geometry, no method), group, modern object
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
