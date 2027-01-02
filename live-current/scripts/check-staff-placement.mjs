import assert from 'node:assert/strict';
import {gunzipSync} from 'node:zlib';
import * as T from 'three';
import {GLTFLoader} from 'three/addons/loaders/GLTFLoader.js';
import {normalizeStaffModel,measureStaffBounds,STAFF_HEIGHT} from '../client/src/office/staffPlacement.js';
import * as female from '../client/src/assets/staffFemale.js';
import * as male from '../client/src/assets/staffMale.js';
import {readFileSync} from 'node:fs';
import vm from 'node:vm';

// Headless geometry test: image pixels aren't needed to measure the rig;
// check-office-staff separately verifies actual embedded texture data.
globalThis.self=globalThis;
globalThis.createImageBitmap=async()=>({width:1,height:1,close(){}});
for(const [name,p] of [['F_Staff',female],['M_Staff',male]]){
  const bytes=gunzipSync(Buffer.from(p.chunks.join(''),'base64'));
  const model=(await new GLTFLoader().parseAsync(new Uint8Array(bytes).buffer,'')).scene;
  // Reproduce the original stale-bounds measurement before normalization.
  const wrong=new T.Box3().setFromObject(model);
  const normal=normalizeStaffModel(T,model);
  for(const ground of [0,-.62]){
    const actor=new T.Group();actor.position.set(9,ground,4);actor.rotation.y=Math.PI;actor.add(normal);
    const b=measureStaffBounds(T,actor);
    assert(Math.abs(b.min.y-ground)<.005,name+' feet must be on ground');
    assert(Math.abs(b.max.y-ground-STAFF_HEIGHT)<.005,name+' correct world height');
    console.log(name,'old measured height',wrong.max.y-wrong.min.y,'height',b.max.y-b.min.y,'foot Y',b.min.y);
  }
}
// Execute the same toast code in a small DOM fixture. Verify repeated
// messages, timer scheduling and no undeclared-variable ReferenceError.
const scene=readFileSync(new URL('../client/src/office/scene.ts',import.meta.url),'utf8');
const start=scene.indexOf('var bmToastEl=null,bmToastT=0;');
const end=scene.indexOf('function bmGroupOverlapCount',start);
assert(start>=0&&end>start);
let appended=0,el,removed=0,timer=0,hide;
const ctx={document:{getElementById:()=>el||null,createElement:()=>({setAttribute(){},classList:{add(){},remove(){removed++}}}),body:{appendChild(e){appended++;el=e;}}},requestAnimationFrame:fn=>fn(),clearTimeout(){},setTimeout(fn){hide=fn;return ++timer;}};
vm.runInNewContext(scene.slice(start,end)+'\nbmToast("first");bmToast("second");',ctx);
assert.equal(appended,1);assert.equal(el.textContent,'second');assert.equal(timer,2);hide();assert.equal(removed,1);
console.log('Staff placement and toast regression PASS');
