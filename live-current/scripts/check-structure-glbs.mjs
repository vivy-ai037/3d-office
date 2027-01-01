import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import * as T from 'three'
import {structureGlbData} from '../client/src/office/structureGlbData.js'
import {createStructureGlbs,readStructureGlb} from '../client/src/office/structureGlbs.js'
import {WALL_STYLES} from '../client/src/office/wallSystem.js'
import {FLOOR_STYLES} from '../client/src/office/floorSystem.js'
import {wallPanels,worldColliders} from '../client/src/office/doorAttach.js'
import {floorBatches} from '../client/src/office/floorBatches.js'
const lib=createStructureGlbs(T),mat=new T.MeshStandardMaterial()
assert.equal(Object.keys(structureGlbData).length,Object.keys(WALL_STYLES).length+Object.keys(FLOOR_STYLES).length)
function near(a,b){assert.ok(Math.abs(a-b)<1e-6,a+' != '+b)}
for(const [family,defs] of [['wall',WALL_STYLES],['floor',FLOOR_STYLES]]){
  for(const [style,def] of Object.entries(defs)){
    const key=family+'-'+style,encoded=structureGlbData[key]
    const disk=readFileSync(new URL('../assets/stage4e/'+key+'.glb',import.meta.url))
    assert.deepEqual(Buffer.from(encoded,'base64'),disk,key)
    const glb=lib.get(family,style)
    assert.equal(glb,lib.get(family,style),'cached')
    assert.equal(glb.geometry.index.count,36)
    assert.equal(glb.geometry.attributes.position.count,24)
    assert.equal(glb.geometry.userData.officeShared,true)
    assert.equal(glb.roughness,def.roughness)
    assert.equal(glb.opacity,def.transparent?.68:1)
    assert.equal(glb.width,512)
    assert.equal(glb.height,family==='wall'?640:512)
    assert.ok(glb.uri.startsWith(style==='mint_glass'?'data:image/png;base64,iVBOR':'data:image/jpeg;base64,/9j/'))
    const size=new T.Box3().setFromObject(lib.mesh(family,style,1.25,.66,.12,mat)).getSize(new T.Vector3())
    size.toArray().forEach((n,i)=>near(n,[1.25,.66,.12][i]))
    const expected=new T.BoxGeometry(...glb.size)
    assert.deepEqual(glb.geometry.attributes.uv.array,expected.attributes.uv.array)
    const independent=readStructureGlb(T,encoded)
    assert.deepEqual(independent.geometry.attributes.position.array,expected.attributes.position.array)
  }
}
// Render geometry leaves the opening and the walkable opening agrees.
const wall={id:'wall',kind:'wall',style:'wood_slat',w:2,d:.5,x:0,z:0,rot:90,
  attachments:[{type:'door',style:'single_wood',w:1,h:2,sill:0,along:0}]}
const root=new T.Group()
for(const p of wallPanels(wall)){
  const mesh=lib.mesh('wall',wall.style,p.w,p.h,.1,mat)
  mesh.position.set(p.x+p.w/2,p.y+p.h/2,0);root.add(mesh)
  const b=new T.Box3().setFromObject(mesh)
  assert.ok(b.max.x<=-.5+1e-6||b.min.x>=.5-1e-6||b.min.y>=2-1e-6)
}
assert.equal(worldColliders(wall).length,2)
const office=new T.Group(),tiles=[],groups={}
const floorMat=new T.MeshStandardMaterial({map:new T.Texture()})
for(let i=0;i<3;i++){
  const mesh=lib.mesh('floor','oak',2,.05,2,floorMat)
  mesh.position.set(2*i,.025,0);mesh.receiveShadow=true
  mesh.userData.floorStyleTile='oak';mesh.userData.floorUvKey='oak:uv'
  const group=new T.Group();group.add(mesh);office.add(group)
  const id='f'+i;groups[id]={group};tiles.push({id,kind:'floor',x:2*i,z:0})
}
const batch=floorBatches(T,office,k=>k==='floor')
batch.rebuild(tiles,groups,true)
assert.deepEqual(batch.stats(),{sourceMeshes:3,instanceDraws:1,savedDraws:2})
const instanced=office.children.find(g=>g.name==='Office floor instances').children[0]
assert.equal(instanced.geometry,lib.get('floor','oak').geometry)
const matrix=new T.Matrix4()
instanced.getMatrixAt(2,matrix)
const b=new T.Box3().copy(instanced.geometry.boundingBox).applyMatrix4(matrix)
near(b.min.x,3);near(b.max.x,5);near(b.min.y,0);near(b.max.y,.05)
batch.clear()
assert.ok(Object.values(groups).every(g=>g.group.children[0].visible))
console.log('PASS 18 GLB files / payloads / textures / dimensions / UVs / material parameters / door openings / floor batching')
