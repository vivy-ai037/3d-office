import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import * as T from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';

globalThis.self = globalThis;
globalThis.createImageBitmap = async () => ({ width: 1, height: 1, close() {} });

const dir = new URL('../assets/stage5g/', import.meta.url);
for (const [variant, maxTris, maxBytes] of [['standard', 22000, 1400000], ['lite', 8000, 600000]]) {
  const bytes = readFileSync(new URL(`sofa-${variant}.glb`, dir));
  assert(bytes.length < maxBytes, `${variant} bytes ${bytes.length}`);
  const gltf = await new GLTFLoader().parseAsync(new Uint8Array(bytes).buffer, '');
  const root = gltf.scene;
  const box = new T.Box3().setFromObject(root);
  const size = box.getSize(new T.Vector3());
  // 2.5 x 1.0 footprint lock (assetLibrary tolerance +0.02)
  assert(Math.abs(size.x - 2.5) <= 0.02, `width ${size.x}`);
  assert(size.z <= 1.02, `depth ${size.z}`);
  assert(Math.abs(box.min.y) <= 0.03, `min y ${box.min.y}`);
  assert(gltf.animations.length === 0, 'must be static');
  let tris = 0, mats = 0;
  root.traverse(n => {
    if (!n.isMesh) return;
    tris += n.geometry.index.count / 3;
    mats++;
    const m = n.material;
    assert(m.map && m.normalMap && m.roughnessMap, 'missing PBR maps');
  });
  assert(tris > 0 && tris <= maxTris, `tris ${tris}`);
  assert(mats === 1, `single material expected, got ${mats}`);
  console.log(variant, 'PASS', tris, 'tris', bytes.length, 'bytes',
    `size ${size.x.toFixed(2)}x${size.y.toFixed(2)}x${size.z.toFixed(2)}`, 'minY', box.min.y.toFixed(3));
}
