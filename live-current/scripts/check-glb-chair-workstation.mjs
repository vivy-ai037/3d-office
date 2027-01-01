// Deterministic check for the office-chair (teal+black) and
// workstation-desk-5 GLBs replacing the old chair/workstation looks
// in place (Leo 2026-12-31): same kinds, same locked footprints
// (chair 1x1, workstation 2x1), always-load clones (seat pull/flip
// animation keeps working), standard+lite variants, colourway rule
// (meeting/black-labelled chairs black, others teal), old chair-teal
// asset deleted, procedural fallbacks approximate the new GLBs,
// workstation desktop host height 0.64m, chair seat top 0.54m.
// Run: node scripts/check-glb-chair-workstation.mjs
import assert from 'node:assert/strict'
import {readFileSync,existsSync} from 'node:fs'
import {createHash} from 'node:crypto'
import {gunzipSync} from 'node:zlib'
import {assetFits,assetLibrary} from '../client/src/office/assetLibrary.js'

const read=p=>readFileSync(new URL('../'+p,import.meta.url),'utf8')
const scene=read('client/src/office/scene.ts')
const seats=read('client/src/office/seats.ts')
const actions=read('server/src/actions.ts')
let n=0; const ok=(c,m)=>{assert(c,m);console.log('ok',m);n++}

const ASSETS=[
  {id:'office-chair-teal',kind:'chair',variant:'standard',color:'teal',w:1,d:1,
   bytes:418200,tris:15888,sha256:'aae2423af3bd0c91d042fb5092841fc13ad345b0c8fe50477a8a66e773563369'},
  {id:'office-chair-teal-lite',kind:'chair',variant:'lite',color:'teal',w:1,d:1,
   bytes:187824,tris:7048,sha256:'88f5d8f270ef59084cd2757e48308ca406b7376baf117f381e92b7cdcc25c55b'},
  {id:'office-chair-black',kind:'chair',variant:'standard',color:'black',w:1,d:1,
   bytes:418204,tris:15888,sha256:'1b4d03a5e1a73ab7c3c6fcd6a6a14e3f5218b12b64733cf4806f37c5dd853f01'},
  {id:'office-chair-black-lite',kind:'chair',variant:'lite',color:'black',w:1,d:1,
   bytes:187828,tris:7048,sha256:'ee438e056aa5d6e4c4a5406be163b4b0eb162da5579a5a2c39dd1b12bda97dcf'},
  {id:'workstation-desk-5',kind:'workstation',variant:'standard',color:null,w:2,d:1,
   bytes:936928,tris:34124,sha256:'8df5f9bcef03188cca9de787e15a62407b8ad7e64e831864759ebefb9b008583'},
  {id:'workstation-desk-5-lite',kind:'workstation',variant:'lite',color:null,w:2,d:1,
   bytes:412224,tris:14574,sha256:'cab837c6d0fb3d2ef8b000864481b55b8a24dbb7bef51acb965adc0903bd80b3'},
]

ok(!existsSync(new URL('../client/src/assets/furniture/chair-teal.glb',import.meta.url))
  &&!existsSync(new URL('../server/src/assets/furniture/chair-teal.ts',import.meta.url)),
  'old chair-teal GLB + payload deleted')
ok(actions.includes('chair: { w: 1, d: 1 }')&&actions.includes('workstation: { w: 2, d: 1 }'),
  'server size lock chair 1x1 / workstation 2x1 unchanged')
ok(seats.includes('chair:     { style: "work",    seatTop: 0.54, seatAnchor: 0.63, anchorZ: -0.02,'),
  'chair seat contract 0.54m top, seatAnchor 0.63, anchorZ -0.02')
ok(scene.includes('workstation:0.64'),'workstation desktop host height 0.64m')
ok(scene.includes('office-chair GLB procedural approximation')
  &&scene.includes('workstation-desk-5 GLB procedural approximation'),
  'fallbacks approximate new GLBs (old looks deleted)')
ok(scene.includes("}else if(item.kind==='workstation'){"),
  'workstation no longer shares old desk builder')

const C=JSON.parse(read('server/src/assets/furniture.ts')
  .match(/furnitureCatalog = (.*?) as const;/)[1])
for(const a of ASSETS){
  const entry=C.find(e=>e.id===a.id)
  ok(entry&&entry.kind===a.kind&&entry.variant===a.variant&&entry.color===a.color
    &&entry.always===true&&entry.instanced===false
    &&entry.w===a.w&&entry.d===a.d&&entry.bytes===a.bytes&&entry.sha256===a.sha256,
    `asset catalogue ${a.id} (${a.variant}, always clone, bytes/sha exact)`)
  const payload=JSON.parse(read('server/src/assets/furniture/'+a.id+'.ts').match(/payload = (.*);/)[1])
  const buf=gunzipSync(Buffer.from(payload.chunk,'base64'))
  ok(buf.length===a.bytes&&payload.bytes===a.bytes&&createHash('sha256').update(buf).digest('hex')===a.sha256,
    `${a.id} Actions payload bytes/sha256 match`)
  const source=new URL('../client/src/assets/furniture/'+a.id+'.glb',import.meta.url)
  if(existsSync(source))ok(readFileSync(source).equals(buf),`${a.id} source matches`)
  const j=JSON.parse(buf.subarray(20,20+buf.readUInt32LE(12)))
  const prim=j.meshes[0].primitives[0]
  ok(j.meshes.length===1&&Object.keys(prim.attributes).sort().join()==='COLOR_0,NORMAL,POSITION'
    &&!j.textures&&!j.images&&!j.skins&&!j.animations,
    `${a.id} single vertex-colour mesh, no textures/skins/animations`)
  const acc=j.accessors[prim.attributes.POSITION]
  const size=acc.max.map((v,i)=>v-acc.min[i])
  ok(size[0]<=a.w+.02&&size[2]<=a.d+.02&&Math.abs(acc.min[1])<.03,
    `${a.id} bounds ${size.map(v=>v.toFixed(3)).join('x')}m inside ${a.w}x${a.d}, pivot bottom`)
  ok(j.accessors[prim.indices].count/3===a.tris,`${a.id} ${a.tris} triangles`)
  if(a.kind==='chair')
    ok(acc.max[2]>0.4&&acc.min[2]>-0.37,
      `${a.id} backrest baked to local +z (Live seat convention)`)
}

// colourway + variant matching against saved-layout-shaped items
const byId=id=>C.find(e=>e.id===id)
ok(assetFits(byId('office-chair-teal'),{kind:'chair',w:1,d:1,label:'CEO主椅'},'standard')
  &&!assetFits(byId('office-chair-black'),{kind:'chair',w:1,d:1,label:'CEO主椅'},'standard'),
  'main-workstation chair takes teal')
ok(assetFits(byId('office-chair-black'),{kind:'chair',w:1,d:1,label:'會議椅'},'standard')
  &&assetFits(byId('office-chair-black-lite'),{kind:'chair',w:1,d:1,label:'黑色椅'},'lite')
  &&!assetFits(byId('office-chair-teal'),{kind:'chair',w:1,d:1,label:'會議椅'},'standard'),
  'meeting/black-labelled chair takes black')
ok(assetFits(byId('workstation-desk-5'),{kind:'workstation',w:2,d:1,label:'CEO工位'},'standard')
  &&!assetFits(byId('workstation-desk-5'),{kind:'workstation',w:1.7,d:0.85,label:'舊工位'},'standard'),
  'workstation GLB fits locked 2x1 only (off-size keeps fallback)')

// always-load without the reskin toggle, cache shared, variant switch
const T=await import('three')
class Loader{
  async parseAsync(){
    const s=new T.Group()
    const mesh=new T.Mesh(new T.BoxGeometry(0.7,1,0.77),
      new T.MeshStandardMaterial({vertexColors:true}))
    mesh.position.y=0.5;s.add(mesh)
    return {scene:s,animations:[]}
  }
}
const cat=ASSETS.map(a=>({id:a.id,kind:a.kind,label:a.id,w:a.w,d:a.d,seatTop:null,
  bytes:3,variant:a.variant,instanced:false,always:true,color:a.color,
  sha256:createHash('sha256').update(new Uint8Array([1,2,3])).digest('hex')}))
let requests=[]
const library=assetLibrary({...T,GLTFLoader:Loader},{
  listOfficeAssets:async()=>({assets:cat}),
  getOfficeAsset:async({id})=>{requests.push(id);return {bytes:3,chunk:'x'}},
},async()=>new Uint8Array([1,2,3]).buffer,()=>{})
const items=[{id:'c1',kind:'chair',w:1,d:1,label:'CEO主椅',hidden:false},
             {id:'c2',kind:'chair',w:1,d:1,label:'會議椅',hidden:false},
             {id:'w1',kind:'workstation',w:2,d:1,label:'工位',hidden:false}]
library.refresh(items) // no toggle: always assets still load
for(let attempt=0;attempt<300&&library.stats().cached<3;attempt++)await new Promise(r=>setTimeout(r,10))
ok(library.stats().cached===3,'all three asynchronous GLBs parsed and cached')
ok(requests.sort().join()==='office-chair-black,office-chair-teal,workstation-desk-5',
  'teal+black chair and workstation auto-load once each without toggle')
ok(library.key(items[0])==='office-chair-teal'&&library.key(items[1])==='office-chair-black'
  &&library.key(items[2])==='workstation-desk-5',
  'key() resolves colourway + workstation')
ok(library.model(items[0])&&library.model(items[0])!==library.model(items[0]),
  'per-item clones (seat pull/flip moves the group, geometry shared)')
const lite=await library.setVariant('lite',items)
ok(lite.loaded===3&&library.key(items[0])==='office-chair-teal-lite'
  &&library.key(items[2])==='workstation-desk-5-lite',
  'lite variant loads lite chair/workstation')
await library.setVariant('standard',items)
ok(requests.length===6,'switch back reuses cache (no refetch)')

console.log(`\nall ${n} glb chair/workstation checks passed`)
