import assert from 'node:assert/strict'
import {readFileSync,existsSync} from 'node:fs'
import {createHash} from 'node:crypto'
import {gunzipSync} from 'node:zlib'
import {assetFits,assetLibrary} from '../client/src/office/assetLibrary.js'
import {floorBatches} from '../client/src/office/floorBatches.js'
const T=await import(process.argv[2]||'three')
const C=JSON.parse(readFileSync(new URL('../server/src/assets/furniture.ts',import.meta.url),'utf8').match(/furnitureCatalog = (.*?) as const;/)[1])
for(const a of C){
 const payload=JSON.parse(readFileSync(new URL('../server/src/assets/furniture/'+a.id+'.ts',import.meta.url),'utf8').match(/payload = (.*);/)[1])
 const buf=gunzipSync(Buffer.from(payload.chunk,'base64'))
 assert.equal(buf.length,a.bytes)
 assert.equal(payload.bytes,a.bytes)
 assert.equal(createHash('sha256').update(buf).digest('hex'),a.sha256)
 const sourceFile=new URL('../client/src/assets/furniture/'+a.id+'.glb',import.meta.url)
 if(existsSync(sourceFile))assert.deepEqual(readFileSync(sourceFile),buf)
 const j=JSON.parse(buf.subarray(20,20+buf.readUInt32LE(12)))
 // Colour comes from baseColorFactor or COLOR_0 vertex colours
 // (desk-nook props); a material with neither would render plain.
 assert(j.materials.every(m=>m.pbrMetallicRoughness.baseColorFactor||m.pbrMetallicRoughness.baseColorTexture||
   j.meshes.every(mesh=>mesh.primitives.every(pr=>pr.attributes.COLOR_0!==undefined))))
 assert(j.accessors.every(a=>a.count>0))
 assert(assetFits(a,{kind:a.kind,w:a.w,d:a.d,label:a.color==='black'?'會議椅':'椅'},a.variant))
 assert(!assetFits(a,{kind:a.kind,w:a.w+.5,d:a.d}))
 assert(!assetFits(a,{kind:a.kind,w:a.w,d:a.d,exist:'old'}))
}
const teal=C.find(a=>a.id==='office-chair-teal'),black=C.find(a=>a.id==='office-chair-black')
assert(assetFits(teal,{kind:'chair',w:1,d:1,label:'CEO主椅'},'standard'))
assert(!assetFits(teal,{kind:'chair',w:1,d:1,label:'會議椅'},'standard'))
assert(assetFits(black,{kind:'chair',w:1,d:1,label:'會議椅'},'standard'))
assert(!C.some(a=>a.id==='chair-teal'))
const office=new T.Group(),items=[],groups={}
const batch=floorBatches(T,office,k=>k==='floor')
const mat=new T.MeshStandardMaterial({color:0xabcdef})
for(let i=0;i<12;i++){
 const id='tile'+i,group=new T.Group()
 group.position.x=i%4*2;group.position.z=Math.floor(i/4)*2
 const mesh=new T.Mesh(new T.BoxGeometry(2,.05,2),mat)
 group.add(mesh);office.add(group);groups[id]={group}
 items.push({id,kind:'floor',x:group.position.x,z:group.position.z})
}
batch.rebuild(items,groups,true)
assert.deepEqual(batch.stats(),{sourceMeshes:12,instanceDraws:1,savedDraws:11})
const im=office.children[0].children[0],m=new T.Matrix4()
im.getMatrixAt(5,m);assert.equal(m.elements[12],2);assert.equal(m.elements[14],2)
batch.rebuild(items,groups,false)
assert.equal(batch.stats().sourceMeshes,0)
assert(items.every(i=>groups[i.id].group.children[0].visible))
let requests=0
class Loader{async parseAsync(){const scene=new T.Group();const mesh=new T.Mesh(new T.BoxGeometry(.5,.5,.5),mat);mesh.position.y=.25;scene.add(mesh);return {scene,animations:[]}}}
const cat={...C.find(a=>a.id==='office-chair-teal'),bytes:3,sha256:createHash('sha256').update(new Uint8Array([1,2,3])).digest('hex')}
const library=assetLibrary({...T,GLTFLoader:Loader},{listOfficeAssets:async()=>({assets:[cat]}),getOfficeAsset:async()=>{requests++;return {bytes:3,chunk:'fixture'}}},async()=>new Uint8Array([1,2,3]).buffer,()=>{})
const chair={kind:'chair',w:1,d:1,label:'辦公椅',hidden:false}
assert.equal(library.model(chair),null)
library.refresh([chair,chair]) // always:true — no toggle to enable
for(let attempt=0;attempt<300&&!library.stats().cached;attempt++)await new Promise(r=>setTimeout(r,10))
const first=library.model(chair),second=library.model(chair)
assert(first&&second);assert.notEqual(first,second)
assert.equal(first.children[0].geometry,second.children[0].geometry)
library.refresh([chair]);assert.equal(requests,1)
console.log('PASS GLBs, payloads, footprint, always-load cache, instances, transforms')
