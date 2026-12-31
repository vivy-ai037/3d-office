// Deterministic check for the 電腦辦公枱 pc_desk GLB piece
// (2026-12-31): catalogue kind 69 (辦公， 2x1 size-lock, floor-
// required, solid), standard+lite GLBs at authored size with
// COLOR_0 vertex colours and no textures/skins/animations, Muse
// Actions payloads byte-identical to the GLBs, bounds inside the
// footprint, desk-nook props seat on its 0.76m desktop, variant
// switching with cache reuse, InstancedMesh batching path, and
// load-failure procedural fallback.
// Run: node scripts/check-pc-desk.mjs
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {createHash} from 'node:crypto'
import {gunzipSync} from 'node:zlib'
import {assetLibrary} from '../client/src/office/assetLibrary.js'

const read=p=>readFileSync(new URL('../'+p,import.meta.url),'utf8')
const scene=read('client/src/office/scene.ts')
const catalog=read('client/src/office/catalog.ts')
const actions=read('server/src/actions.ts')
const app=read('client/src/App.tsx')
let n=0; const ok=(c,m)=>{assert(c,m);console.log('ok',m);n++}

const ASSETS=[
  {id:'pc-desk',variant:'standard',bytes:367840,tris:11960,
   sha256:'1455f5d7f4a4fad9d4eb15e06c4f575333d1143efb0b35f62db6c2b16e686bfb'},
  {id:'pc-desk-lite',variant:'lite',bytes:129228,tris:4160,
   sha256:'ef80e489d42f5a0ca3e6db9fea1d0f0b60bda3bb9b0646f197c2bb02c61747b2'},
]

ok(catalog.includes("pc_desk:{label:'電腦辦公枱',w:2,d:1,cat:'辦公'}"),
  'catalogue kind pc_desk 電腦辦公枱 2x1 辦公')
ok(actions.includes('"pc_desk"'),'server enum/catalogue has pc_desk')
ok(actions.includes('pc_desk: { w: 2, d: 1 }'),'server size lock pc_desk 2x1')
ok(app.includes('"pc_desk"'),'App LayoutItem kind pc_desk')
ok(scene.includes("item.kind==='pc_desk'"),'procedural fallback builder pc_desk')
ok(/BM_FLOOR_REQ[^;]*pc_desk:1/.test(catalog),'pc_desk floor-required client-side')
ok(/BM_FLOOR_REQ = new Set\(\[[\s\S]*?"pc_desk"/.test(actions),
  'pc_desk floor-required server-side')
ok(!/BM_NONSOLID[^;]*pc_desk/.test(catalog)&&!/BM_NONSOLID[\s\S]*?pc_desk[\s\S]*?\]\);/.test(actions.slice(actions.indexOf('const BM_NONSOLID'),actions.indexOf('const BM_DESK_PROP'))),
  'pc_desk solid both sides (collision like desk/workstation)')
ok(scene.includes('pc_desk:0.76'),'desktop host height 0.76m in BM_SURFACE_Y')

const C=JSON.parse(read('server/src/assets/furniture.ts')
  .match(/furnitureCatalog = (.*?) as const;/)[1])
for(const a of ASSETS){
  const entry=C.find(e=>e.id===a.id)
  ok(entry&&entry.kind==='pc_desk'&&entry.variant===a.variant
    &&entry.instanced===true&&entry.w===2&&entry.d===1
    &&entry.bytes===a.bytes&&entry.sha256===a.sha256,
    `asset catalogue ${a.id} (${a.variant}, instanced, bytes/sha exact)`)
  const buf=readFileSync(new URL('../client/src/assets/furniture/'+a.id+'.glb',import.meta.url))
  ok(buf.length===a.bytes
    &&createHash('sha256').update(buf).digest('hex')===a.sha256,
    `${a.id} file bytes/sha256 match`)
  const payload=JSON.parse(read('server/src/assets/furniture/'+a.id+'.ts').match(/payload = (.*);/)[1])
  ok(payload.bytes===a.bytes
    &&gunzipSync(Buffer.from(payload.chunk,'base64')).equals(buf),
    `${a.id} Actions payload decodes byte-identical`)
  const j=JSON.parse(buf.subarray(20,20+buf.readUInt32LE(12)))
  ok(j.meshes.length===1&&j.meshes[0].primitives.length===1,`${a.id} single mesh/primitive`)
  const prim=j.meshes[0].primitives[0]
  ok(Object.keys(prim.attributes).sort().join()=== 'COLOR_0,NORMAL,POSITION',
    `${a.id} only POSITION/NORMAL/COLOR_0 attributes`)
  ok(!j.textures&&!j.images&&!j.skins&&!j.animations,
    `${a.id} no textures/skins/animations`)
  const bcf=j.materials[0]?.pbrMetallicRoughness?.baseColorFactor
  ok(j.materials.length===1&&(!bcf||bcf.every(v=>v===1)),
    `${a.id} single PBR material, baseColorFactor absent or white (vertex colours show)`)
  const acc=j.accessors[prim.attributes.POSITION]
  const size=acc.max.map((v,i)=>v-acc.min[i])
  ok(size[0]<=2.02&&size[2]<=1.02&&Math.abs(acc.min[1])<0.001,
    `${a.id} bounds ${size.map(v=>v.toFixed(3)).join('x')}m inside 2x1, pivot bottom`)
  ok(Math.abs(size[0]-1.82)<0.002&&Math.abs(size[1]-1.425)<0.002,
    `${a.id} authored size unscaled (1.82 wide, 1.425 high)`)
  ok(j.accessors[prim.indices].count/3===a.tris,`${a.id} ${a.tris} triangles`)
}

// --- desk-nook props seat on the pc_desk desktop (real scene fns) ---
function extract(name){
  const start=scene.indexOf(`function ${name}(`)
  assert(start>=0,name+' not found')
  let depth=0
  for(let i=scene.indexOf('{',start);i<scene.length;i++){
    if(scene[i]==='{')depth++
    else if(scene[i]==='}'&&--depth===0)return scene.slice(start,i+1)
  }
  throw new Error(name+' unterminated')
}
const surfBlock=scene.slice(scene.indexOf('var BM_SURFACE_Y='),
  scene.indexOf('/* --- build an added piece'))
const world=new Function('bmItems','bmGroundY','BM_DESK_PROP',`
  ${surfBlock}
  ${extract('bmPointInRect')}
  return {bmSurfaceY,bmItemY}`)(
  [{id:'pc1',kind:'pc_desk',x:0,z:0,w:2,d:1,rot:0,exist:null,hidden:false},
   {id:'pc2',kind:'pc_desk',x:5,z:0,w:2,d:1,rot:90,exist:null,hidden:false}],
  (x,z)=>0,
  {nook_lamp:1,nook_coffee:1,nook_planter:1,nook_journal:1})
const prop=(x,z)=>({id:'p',kind:'nook_lamp',x,z,w:0.5,d:0.5,rot:0,exist:null,hidden:false})
ok(world.bmItemY(prop(0.25,0))===0.76,'prop on 電腦辦公枱 sits at 0.76m desktop')
ok(world.bmItemY(prop(5,0.75))===0.76,'rotated pc_desk still hosts props at 0.76m')
ok(world.bmItemY(prop(1.25,0))===0,'prop past pc_desk edge falls to floor')

// --- InstancedMesh batching path includes pc_desk ---
ok(scene.includes("item.kind!=='pc_desk'"),
  'bmSyncPropBatches batches pc_desk with the props')
ok(scene.includes('new THREE.InstancedMesh(entry.mesh.geometry'),
  'scene batches through InstancedMesh')
ok(scene.includes('_propS=new THREE.Vector3(1,1,1)'),
  'instance matrices never scale the authored model')
ok(scene.includes('if(library.meshFor(item))return g;'),
  'batched pc_desk skips per-item clones (fallback when unloaded)')

// --- library: variant switch, cache, failure fallback ---
const T=await import('three')
let requests=[]
class Loader{
  async parseAsync(){
    const s=new T.Group()
    const mesh=new T.Mesh(new T.BoxGeometry(1.82,1.425,0.94),
      new T.MeshStandardMaterial({vertexColors:true}))
    mesh.position.y=0.7125;s.add(mesh)
    return {scene:s,animations:[]}
  }
}
const cat=ASSETS.map(a=>({id:a.id,kind:'pc_desk',label:a.id,w:2,d:1,seatTop:null,
  bytes:3,variant:a.variant,instanced:true,
  sha256:createHash('sha256').update(new Uint8Array([1,2,3])).digest('hex')}))
let failIds=new Set()
const mkLib=()=>assetLibrary({...T,GLTFLoader:Loader},{
  listOfficeAssets:async()=>({assets:cat}),
  getOfficeAsset:async({id})=>{requests.push(id)
    if(failIds.has(id))throw Error('boom')
    return {bytes:3,chunk:'x'}},
},async()=>new Uint8Array([1,2,3]).buffer,()=>{})
const items=[{id:'a',kind:'pc_desk',w:2,d:1,hidden:false},
             {id:'b',kind:'pc_desk',w:2,d:1,hidden:false}]
const library=mkLib()
library.refresh(items) // instanced pieces load without the reskin toggle
await new Promise(r=>{const t=setInterval(()=>{if(requests.length>=1){clearInterval(t);r()}},10);setTimeout(()=>{clearInterval(t);r()},3000)})
ok(requests.length===1&&requests[0]==='pc-desk',
  'standard pc_desk auto-loads once for two placed pieces (cache shared)')
ok(items.every(i=>library.meshFor(i)?.id==='pc-desk'),
  'meshFor returns standard geometry/material for both pieces')
ok(library.meshFor(items[0]).material.vertexColors===true,
  'material kept as authored (vertexColors)')
const lite=await library.setVariant('lite',items)
ok(lite.loaded===1&&requests.length===2,'switch to lite loads lite model once')
ok(items.every(i=>library.meshFor(i)?.id==='pc-desk-lite'),
  'meshFor returns lite after switch')
await library.setVariant('standard',items)
ok(requests.length===2,'switch back reuses cached standard (no refetch)')
ok(items.every(i=>library.key(i)==='pc-desk'),
  'key() tracks active variant for rebuild signatures')
failIds=new Set(['pc-desk'])
const lib2=mkLib()
lib2.refresh(items)
await new Promise(r=>setTimeout(r,500))
ok(lib2.meshFor(items[0])===null&&lib2.key(items[0])==='procedural',
  'failed GLB load -> procedural fallback, scene intact')

console.log(`\nall ${n} pc-desk checks passed`)
