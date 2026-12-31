// Deterministic check for the desk-nook GLB props (2026-12-31):
// four catalogue kinds （蘑菇枱燈/咖啡杯/盆栽/記事簿）, standard+lite
// GLBs at authored size with COLOR_0 vertex colours, Muse Actions
// payloads byte-identical to the GLBs, surface-height derivation
// (desk/table/counter/floor), variant switching with cache reuse,
// InstancedMesh batching path, and load-failure fallback.
// Run: node scripts/check-desk-nook.mjs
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
const dashboard=read('client/src/office/dashboard.js')
let n=0; const ok=(c,m)=>{assert(c,m);console.log('ok',m);n++}

const KINDS={nook_lamp:'蘑菇枱燈',nook_coffee:'咖啡杯',nook_planter:'盆栽',nook_journal:'記事簿'}
// Authored GLB sizes (m) from desk-nook-kit parts/ — must not change.
const SIZE={nook_lamp:[0.2497,0.3057,0.2497],nook_coffee:[0.1731,0.1043,0.145],
  nook_planter:[0.1898,0.2554,0.187],nook_journal:[0.2429,0.0325,0.1981]}
const ASSETS=Object.keys(KINDS).flatMap(k=>{
  const base='desk-nook-'+k.slice(5)
  return [{id:base,kind:k,variant:'standard'},{id:base+'-lite',kind:k,variant:'lite'}]
})

for(const [kind,label] of Object.entries(KINDS)){
  ok(catalog.includes(`${kind}:{label:'${label}',w:0.5,d:0.5,cat:'佈置'}`),
    `catalogue kind ${kind} ${label} 0.5x0.5 佈置`)
  ok(actions.includes(`"${kind}"`),`server enum/catalogue has ${kind}`)
  ok(actions.includes(`${kind}: { w: 0.5, d: 0.5 }`),`server size lock ${kind} 0.5x0.5`)
  ok(app.includes(`"${kind}"`),`App LayoutItem kind ${kind}`)
  ok(scene.includes(`item.kind==='${kind}'`),`procedural fallback builder ${kind}`)
}
ok(catalog.includes('BM_DESK_PROP')&&actions.includes('BM_DESK_PROP'),
  'BM_DESK_PROP both sides (fine snap + surface seating)')
ok(/nook_lamp:1,nook_coffee:1,nook_planter:1,nook_journal:1/.test(catalog),
  'props nonsolid client-side (may overlap host desk)')
ok(actions.includes('"nook_lamp", "nook_coffee", "nook_planter", "nook_journal"]'),
  'props nonsolid server-side')

const C=JSON.parse(read('server/src/assets/furniture.ts')
  .match(/furnitureCatalog = (.*?) as const;/)[1])
const tris={}
for(const a of ASSETS){
  const entry=C.find(e=>e.id===a.id)
  ok(entry&&entry.kind===a.kind&&entry.variant===a.variant&&entry.instanced===true
    &&entry.w===0.5&&entry.d===0.5,`asset catalogue ${a.id} (${a.variant}, instanced)`)
  const buf=readFileSync(new URL('../client/src/assets/furniture/'+a.id+'.glb',import.meta.url))
  ok(createHash('sha256').update(buf).digest('hex')===entry.sha256&&buf.length===entry.bytes,
    `${a.id} sha256/bytes match catalogue`)
  const payload=JSON.parse(read('server/src/assets/furniture/'+a.id+'.ts').match(/payload = (.*);/)[1])
  ok(gunzipSync(Buffer.from(payload.chunk,'base64')).equals(buf),
    `${a.id} Actions payload decodes byte-identical`)
  const j=JSON.parse(buf.subarray(20,20+buf.readUInt32LE(12)))
  ok(j.meshes.length===1&&j.meshes[0].primitives.length===1,`${a.id} single mesh`)
  const prim=j.meshes[0].primitives[0]
  ok(prim.attributes.COLOR_0!==undefined,`${a.id} COLOR_0 vertex colours present`)
  ok(!j.materials.some(m=>m.pbrMetallicRoughness.baseColorFactor),
    `${a.id} no baseColorFactor override (vertex colours are the colour)`)
  const acc=j.accessors[prim.attributes.POSITION]
  const size=acc.max.map((v,i)=>v-acc.min[i])
  ok(size.every((v,i)=>Math.abs(v-SIZE[a.kind][i])<0.002),
    `${a.id} authored size ${size.map(v=>v.toFixed(3)).join('x')}m`)
  ok(Math.abs(acc.min[1])<0.001,`${a.id} pivot on bottom face (min.y=0)`)
  tris[a.id]=j.accessors[prim.indices].count/3
}
for(const k of Object.keys(KINDS)){
  const base='desk-nook-'+k.slice(5)
  ok(tris[base]>tris[base+'-lite'],`${k} lite fewer triangles (${tris[base]} -> ${tris[base+'-lite']})`)
}

// --- surface-height derivation, running the real scene functions ---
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
  scene.indexOf('function bmBuildAdded')>0?scene.indexOf('/* --- build an added piece'):0)
const world=new Function('bmItems','bmGroundY','BM_DESK_PROP',`
  ${surfBlock}
  ${extract('bmPointInRect')}
  return {bmSurfaceY,bmItemY}`)(
  [
    {id:'d1',kind:'desk',x:0,z:0,w:2,d:1,rot:0,exist:null,hidden:false},
    {id:'w1',kind:'workstation',x:5,z:0,w:2,d:1,rot:0,exist:null,hidden:false},
    {id:'c1',kind:'counter',x:-5,z:0,w:2,d:1,rot:0,exist:null,hidden:false},
    {id:'t1',kind:'table',x:0,z:5,w:1.5,d:1,rot:0,exist:null,hidden:false},
    {id:'b1',kind:'bookshelf',x:5,z:5,w:1.5,d:0.5,rot:0,exist:null,hidden:false},
    {id:'ceo',kind:'desk',x:10,z:0,w:3.1,d:1.35,rot:0,exist:'ceoDesk',hidden:false},
    {id:'hid',kind:'counter',x:0,z:-5,w:2,d:1,rot:0,exist:null,hidden:true},
  ],
  (x,z)=>0,
  {nook_lamp:1,nook_coffee:1,nook_planter:1,nook_journal:1})
const prop=(x,z)=>({id:'p',kind:'nook_lamp',x,z,w:0.5,d:0.5,rot:0,exist:null,hidden:false})
ok(world.bmItemY(prop(0.25,0))===0.87,'prop on 書枱 sits at 0.87m desktop')
ok(world.bmItemY(prop(5.25,0))===0.64,'prop on workstation sits at 0.64m GLB desktop')
ok(world.bmItemY(prop(-5,0))===1.04,'prop on 櫃枱 sits at 1.04m counter top')
ok(world.bmItemY(prop(0,5))===0.845,'prop on 枱 sits at 0.845m table top')
ok(world.bmItemY(prop(5,5))===2.0,'prop on 書架 top sits at 2.0m')
ok(world.bmItemY(prop(10,0))===1.045,'prop on built-in CEO desk sits at 1.045m')
ok(world.bmItemY(prop(0,-5))===0,'hidden host ignored (floor)')
ok(world.bmItemY(prop(20,20))===0,'prop on floor sits at 0')
ok(world.bmItemY(prop(1.25,0))===0,'prop past desk edge falls to floor, no float')

// --- InstancedMesh batching path ---
ok(scene.includes('new THREE.InstancedMesh(entry.mesh.geometry'),
  'scene batches props through InstancedMesh')
ok(scene.includes('_propS=new THREE.Vector3(1,1,1)'),
  'instance matrices never scale the authored model')
ok(scene.includes('bmSyncPropBatches();'),'batches resync on layout apply')
ok(scene.includes('if(library.meshFor(item))return g;'),
  'batched props skip per-item clones')
ok(dashboard.includes('id="assetVariant"')&&dashboard.includes('輕量版'),
  '模型及效能 has standard/lite switch')

// --- library: variant switch, cache, failure fallback ---
const T=await import('three')
let requests=[]
class Loader{
  async parseAsync(){
    const s=new T.Group()
    const mesh=new T.Mesh(new T.BoxGeometry(.2,.3,.2),
      new T.MeshStandardMaterial({vertexColors:true}))
    mesh.position.y=.15;s.add(mesh)
    return {scene:s,animations:[]}
  }
}
const cat=ASSETS.map(a=>({id:a.id,kind:a.kind,label:a.id,w:0.5,d:0.5,seatTop:null,
  bytes:3,variant:a.variant,instanced:true,
  sha256:createHash('sha256').update(new Uint8Array([1,2,3])).digest('hex')}))
let failIds=new Set()
const library=assetLibrary({...T,GLTFLoader:Loader},{
  listOfficeAssets:async()=>({assets:cat}),
  getOfficeAsset:async({id})=>{requests.push(id)
    if(failIds.has(id))throw Error('boom')
    return {bytes:3,chunk:'x'}},
},async()=>new Uint8Array([1,2,3]).buffer,()=>{})
const items=Object.keys(KINDS).map((kind,i)=>({id:'p'+i,kind,w:0.5,d:0.5,hidden:false}))
library.refresh(items) // props load without the reskin toggle
await new Promise(r=>{const t=setInterval(()=>{if(requests.length>=4){clearInterval(t);r()}},10);setTimeout(()=>{clearInterval(t);r()},3000)})
ok(requests.length===4&&requests.every(id=>!id.endsWith('-lite')),
  'standard props auto-load (4 requests), lite untouched')
ok(items.every(i=>library.meshFor(i)?.id==='desk-nook-'+i.kind.slice(5)),
  'meshFor returns standard geometry/material per kind')
ok(library.meshFor(items[0]).material.vertexColors===true,
  'material kept as authored (vertexColors)')
const again=await library.setVariant('standard',items)
ok(requests.length===4,'re-selecting standard reuses cache (no refetch)')
const lite=await library.setVariant('lite',items)
ok(lite.loaded===4&&requests.length===8,'switch to lite loads 4 lite models')
ok(items.every(i=>library.meshFor(i)?.id.endsWith('-lite')),
  'meshFor returns lite after switch')
await library.setVariant('standard',items)
ok(requests.length===8,'switch back reuses cached standard (no refetch)')
ok(items.every(i=>library.key(i)==='desk-nook-'+i.kind.slice(5)),
  'key() tracks active variant for rebuild signatures')
// failure: a fresh library whose lamp fetch fails keeps fallback
failIds=new Set(['desk-nook-lamp'])
const lib2=assetLibrary({...T,GLTFLoader:Loader},{
  listOfficeAssets:async()=>({assets:cat}),
  getOfficeAsset:async({id})=>{if(failIds.has(id))throw Error('boom')
    return {bytes:3,chunk:'x'}},
},async()=>new Uint8Array([1,2,3]).buffer,()=>{})
lib2.refresh(items)
await new Promise(r=>setTimeout(r,500))
ok(lib2.meshFor(items[0])===null&&lib2.key(items[0])==='procedural',
  'failed GLB load -> procedural fallback, scene intact')
ok(lib2.meshFor(items[1])!==null,'other props still load after one failure')

console.log(`\nall ${n} desk-nook checks passed`)
