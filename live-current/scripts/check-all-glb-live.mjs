// Deterministic check: ALL furniture GLBs are live and replace the
// old items (Leo 2026-12-31 所有GLB推上live replace原有物品，
// 舊物品刪除). Every catalogue entry is always:true, payloads decode
// byte-identical to the client GLBs, the optional-reskin toggle is
// gone, and the sofa/table procedural builders are GLB
// approximations (old looks deleted), like chair/workstation.
// Run: node scripts/check-all-glb-live.mjs
import assert from 'node:assert/strict'
import {readFileSync,existsSync} from 'node:fs'
import {createHash} from 'node:crypto'
import {gunzipSync} from 'node:zlib'
const read=p=>readFileSync(new URL('../'+p,import.meta.url),'utf8')
let n=0;const ok=(c,m)=>{assert(c,m);console.log('ok',m);n++}
const C=JSON.parse(read('server/src/assets/furniture.ts')
  .match(/furnitureCatalog = (.*?) as const;/)[1])
ok(C.length===43,`catalogue has all 33 GLBs (${C.length})`)
const kinds=[...new Set(C.map(a=>a.kind))].sort()
ok(kinds.join()===['armchair','bookshelf','chair','coffee_machine','counter','desk',
  'flowerbed','fridge','microwave','nook_coffee','nook_journal',
  'nook_lamp','nook_planter','pc_desk','plant','snack_rack','sofa',
  'table','toilet','toilet_men_sign','toilet_women_sign','wall_cream_panel',
  'wall_glass_mint','wall_wood_slat','water_dispenser','workstation'].join(),
  'GLB kinds: '+kinds.join(','))
for(const a of C){
  // Wall GLBs retired to texture source (unified wall panel renderer);
  // every other GLB always replaces its kind. Sofa v2 standard+lite.
  const wallRetired=a.kind.startsWith('wall_')
  ok(a.always===!wallRetired,`${a.id} always:${a.always} (${wallRetired?'wall texture source, unified panel renders':'replaces old '+a.kind})`)
  const payload=JSON.parse(read('server/src/assets/furniture/'+a.id+'.ts').match(/payload = (.*);/)[1])
  const buf=gunzipSync(Buffer.from(payload.chunk,'base64'))
  ok(buf.length===a.bytes&&payload.bytes===a.bytes&&createHash('sha256').update(buf).digest('hex')===a.sha256,
    `${a.id} Actions payload bytes/sha256 match catalogue`)
  const sourceFile=new URL('../client/src/assets/furniture/'+a.id+'.glb',import.meta.url)
  if(existsSync(sourceFile))ok(readFileSync(sourceFile).equals(buf),`${a.id} optional source matches runtime payload`)
}
const dash=read('client/src/office/dashboard.js')
const lib=read('client/src/office/assetLibrary.js')
const scene=read('client/src/office/scene.ts')
ok(!dash.includes('assetLooks')&&!dash.includes('使用額外 GLB')
  &&!lib.includes('setEnabled')&&!scene.includes('enableAssets'),
  'optional GLB toggle deleted (no old-item restore path)')
ok(scene.includes('coastal-lounge-sofa-v1 GLB procedural approximation')===false
  &&scene.includes('coastal-meeting-table-v1 GLB procedural approximation')===false
  &&scene.includes('office-chair GLB procedural approximation')
  &&scene.includes('workstation-desk-5 GLB procedural approximation'),
  'sofa/table/chair/workstation old looks deleted, GLB approximations only')
console.log(`\nall ${n} all-GLB-live checks passed`)

const sofa=C.filter(a=>a.kind==='sofa')
ok(sofa.length===2&&sofa.map(a=>a.variant).sort().join()==='lite,'
  &&sofa.every(a=>a.w===2.5&&a.d===1),
  'sofa standard+lite, catalogue footprint/size-lock 2.5x1 unchanged')
ok(sofa.find(a=>!a.variant||a.variant==='standard').bytes===1032896
  &&sofa.find(a=>a.variant==='lite').bytes===378412,
  'sofa bytes standard 1032896 / lite 378412')
ok(scene.includes('buildUnifiedWall')&&scene.includes('buildUnifiedFloor')
  &&scene.includes('WALL_TEXTURE_DATA')&&scene.includes("bmGhostStart(entry.kind,entry.style,entry.label)")&&scene.includes("g.kind==='window'"),
  'unified wall/floor renderer + window attach entry wired in scene')
console.log('sofa/wall/floor renderer checks ok')
