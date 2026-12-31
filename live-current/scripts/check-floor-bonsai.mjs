// Deterministic check for the 落地盆景 floor-bonsai GLB (2026-12-31):
// replaces the old plant look in place — same kind `plant`, same
// locked 1x1 footprint, standard+lite vertex-colour GLBs in the
// Asset Library, InstancedMesh batching, procedural fallback.
// Run: node scripts/check-floor-bonsai.mjs
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {createHash} from 'node:crypto'
import {gunzipSync} from 'node:zlib'
import {assetFits} from '../client/src/office/assetLibrary.js'

const read=p=>readFileSync(new URL('../'+p,import.meta.url),'utf8')
const scene=read('client/src/office/scene.ts')
const catalog=read('client/src/office/catalog.ts')
const actions=read('server/src/actions.ts')
let n=0; const ok=(c,m)=>{assert(c,m);console.log('ok',m);n++}

const ASSETS=[
  {id:'floor-bonsai',variant:'standard',bytes:363402,tris:5490,
   sha256:'f689c788f024c52b7b4fd3e3e4cbdb551796551552c2556e68cf881acbe41b01'},
  {id:'floor-bonsai-lite',variant:'lite',bytes:122825,tris:1845,
   sha256:'39aea2f5f7e6a6ce40eb28717d6b18e88298af4a157913c26dabe792f22b27b5'},
]

ok(catalog.includes("plant:{label:'落地盆景',w:1,d:1,cat:'戶外'}"),
  'catalogue plant relabelled 落地盆景, still 1x1 戶外')
ok(actions.includes('plant: { w: 1, d: 1 }'),'server size lock plant 1x1 unchanged')
ok(scene.includes("item.kind==='plant'"),'procedural fallback builder plant')
ok(scene.includes('落地盆景 procedural fallback'),'fallback is the bonsai, not old plant')
ok(scene.includes("item.kind!=='plant'"),'plant joins InstancedMesh batching')
ok(scene.includes("i.kind==='plant'"),'plant in prop debug/batch filter')

const C=JSON.parse(read('server/src/assets/furniture.ts')
  .match(/furnitureCatalog = (.*?) as const;/)[1])
for(const a of ASSETS){
  const entry=C.find(e=>e.id===a.id)
  ok(entry&&entry.kind==='plant'&&entry.variant===a.variant
    &&entry.instanced===true&&entry.w===1&&entry.d===1
    &&entry.bytes===a.bytes&&entry.sha256===a.sha256,
    `asset catalogue ${a.id} (${a.variant}, instanced, bytes/sha exact)`)
  ok(assetFits(entry,{kind:'plant',w:1,d:1,label:'植物'},a.variant),
    `${a.id} fits existing saved 植物 items (in-place replacement)`)
  ok(!assetFits(entry,{kind:'plant',w:0.8,d:0.8},a.variant),
    `${a.id} rejects off-size plants (fallback shows instead)`)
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
  ok(Object.keys(prim.attributes).sort().join()==='COLOR_0,NORMAL,POSITION',
    `${a.id} only POSITION/NORMAL/COLOR_0 attributes`)
  ok(!j.textures&&!j.images&&!j.skins&&!j.animations,
    `${a.id} no textures/skins/animations`)
  const bcf=j.materials[0]?.pbrMetallicRoughness?.baseColorFactor
  ok(j.materials.length===1&&(!bcf||bcf.every(v=>v===1)),
    `${a.id} single PBR material, vertex colours show`)
  const acc=j.accessors[prim.attributes.POSITION]
  const size=acc.max.map((v,i)=>v-acc.min[i])
  ok(size[0]<=1.02&&size[2]<=1.02&&Math.abs(acc.min[1])<0.001,
    `${a.id} bounds ${size.map(v=>v.toFixed(3)).join('x')}m inside 1x1, pivot bottom`)
  ok(Math.abs(size[1]-1.515)<0.01,`${a.id} authored height 1.515m`)
  ok(j.accessors[prim.indices].count/3===a.tris,`${a.id} ${a.tris} triangles`)
}
console.log(`PASS floor bonsai (${n} checks)`)
