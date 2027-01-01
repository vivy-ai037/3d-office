import assert from 'node:assert/strict';
import {readFileSync,existsSync} from 'node:fs';
import {createHash} from 'node:crypto';
import {gunzipSync} from 'node:zlib';
import * as T from 'three';
import {GLTFLoader} from 'three/addons/loaders/GLTFLoader.js';
import {assetFits,assetLibrary} from '../client/src/office/assetLibrary.js';
const read=p=>readFileSync(new URL('../'+p,import.meta.url),'utf8');
const catalog=JSON.parse(read('server/src/assets/furniture.ts').match(/furnitureCatalog = (.*?) as const;/)[1]);
const assets=catalog.filter(a=>a.kind==='toilet');
assert.equal(assets.length,2);
assert.deepEqual(assets.map(a=>a.variant).sort(),['lite','standard']);
const get=a=>JSON.parse(read('server/src/assets/furniture/'+a.id+'.ts').match(/payload = (.*);/)[1]);
const item={kind:'toilet',w:.5,d:1,exist:null,hidden:false,label:'馬桶'};
globalThis.self=globalThis;
// Decode metadata for three's ImageBitmap loader in this non-WebGL unit test.
globalThis.createImageBitmap=async()=>({width:1024,height:1024,close(){}});
globalThis.ProgressEvent??=class ProgressEvent{constructor(type,o){this.type=type;Object.assign(this,o)}};
for(const a of assets){
 const p=get(a),b=gunzipSync(Buffer.from(p.chunk,'base64'));
 assert.equal(b.length,a.bytes);assert.equal(createHash('sha256').update(b).digest('hex'),a.sha256);
 const j=JSON.parse(b.subarray(20,20+b.readUInt32LE(12)));
 const pr=j.meshes[0].primitives[0],i=j.accessors[pr.indices],pos=j.accessors[pr.attributes.POSITION];
 assert.equal(j.meshes.length,1);assert.equal(j.images.length,3);
 assert(j.images.every(im=>im.bufferView!==undefined&&!im.uri));
 assert(j.materials[0].normalTexture&&j.materials[0].pbrMetallicRoughness.baseColorTexture&&j.materials[0].pbrMetallicRoughness.metallicRoughnessTexture);
 assert(i.count/3<=(a.variant==='standard'?23000:9000));
 assert(a.always&&a.instanced&&assetFits(a,item,a.variant)&&!assetFits(a,{...item,w:1},a.variant));
 assert(pos.min[0]>=-.25&&pos.max[0]<=.25&&pos.min[2]>=-.5&&pos.max[2]<=.5&&Math.abs(pos.min[1])<.001);
 const gltf=await new GLTFLoader().parseAsync(b.buffer.slice(b.byteOffset,b.byteOffset+b.byteLength),'');
 const box=new T.Box3().setFromObject(gltf.scene);assert(box.getSize(new T.Vector3()).x<=.5);
 let mesh;gltf.scene.traverse(o=>{if(o.isMesh)mesh=o});
 assert(mesh.material.map&&mesh.material.normalMap&&mesh.material.roughnessMap&&mesh.material.metalnessMap);
 console.log(a.id,i.count/3,'tris',a.bytes,'bytes: bounds, GLTFLoader, texture channels PASS');
}
const requests=[];
const lib=assetLibrary({...T,GLTFLoader},{
 listOfficeAssets:async()=>({assets:[]}),
 getOfficeAsset:async({id})=>{requests.push(id);return get(assets.find(a=>a.id===id))}
},async(_,p)=>{const b=gunzipSync(Buffer.from(p.chunk,'base64'));return b.buffer.slice(b.byteOffset,b.byteOffset+b.byteLength)},()=>{});
for(const variant of ['standard','lite','standard']){
 const out=await lib.setVariant(variant,[item,item]);assert.equal(out.failed,0);
 const mesh=lib.meshFor(item), model=lib.model(item);
 assert(mesh&&model&&mesh.geometry.userData.officeShared);
 assert.equal(mesh.id,lib.key(item));
}
assert.equal(requests.length,0,'bundled toilet must not depend on the backend');
assert.equal(lib.stats().cached,2,'both LOD variants parsed once');
console.log('PASS shared geometry, standard/lite switching and cache');
