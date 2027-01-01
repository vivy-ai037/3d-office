// Run from live-current with the project's installed Three.js r160.
import assert from 'node:assert/strict'
import * as T from 'three'
import { automaticTier, createRenderQuality, qualityProfile } from '../client/src/office/renderQuality.js'
import { ambientFootprints, bakeAmbientField } from '../client/src/office/ambientField.js'
import { createFinishLighting, finishTextureData } from '../client/src/office/finishLighting.js'

const desktop={width:1600,height:900,cores:8,memory:8}
const phone={width:390,height:844,touch:true,cores:4,memory:4}
const tablet={width:1024,height:768,touch:true,cores:8}
for(const [hints,want] of [
  [desktop,'refined'], [phone,'efficient'], [tablet,'balanced'],
  [{...phone,width:844,height:390},'efficient'],
  [{...desktop,software:true},'efficient'],
  [{...desktop,cores:2},'efficient'],
  [{...desktop,maxTextureSize:1024},'efficient']
])assert.equal(automaticTier(hints),want)
assert.equal(qualityProfile('refined',0,1024).size,1024)
const sun=new T.DirectionalLight(),fill=new T.DirectionalLight(),hemi=new T.HemisphereLight()
new T.Scene().add(sun,hemi,fill)
const renderer={capabilities:{maxTextureSize:4096},shadowMap:{},toneMappingExposure:1.12}
let saved=null,device=desktop
const storage={getItem:()=>saved,setItem:(k,v)=>{assert.equal(k,'office.visualQuality');saved=v}}
const descriptor=Object.getOwnPropertyDescriptor(globalThis,'localStorage')
Object.defineProperty(globalThis,'localStorage',{value:storage,configurable:true})
const make=()=>createRenderQuality(T,renderer,sun,{device:()=>device})
const q=make()
const apply=step=>{
  sun.position.set(12,20,15)
  const profile=q.apply(step,10,{x:9,z:-9},false)
  assert.deepEqual(sun.position.clone().sub(sun.target.position).toArray(),[12,20,15])
  assert.equal(sun.shadow.mapSize.x,profile.size)
  return profile
}
try{
  assert.equal(q.mode(),'auto')
  assert.deepEqual([0,1,2,1,0].map(i=>apply(i).size),[2048,1024,512,1024,2048])
  assert.equal(saved,null)
  device=phone;q.refreshDevice()
  assert.equal(apply(0).tier,'efficient')
  q.setMode('balanced')
  assert.equal(make().mode(),'balanced')
  assert.equal(apply(0).tier,'balanced')
  q.styleSky(0,0,hemi,fill,sun,-10)
  assert.notEqual(fill.color.getHex(),0xffe9c9)
  q.setMode('classic')
  assert.equal(make().mode(),'classic')
  assert.equal(apply(2).ao,0)
  renderer.toneMappingExposure=1.12
  q.styleSky(1,0,hemi,fill,sun,35)
  assert.equal(fill.color.getHex(),0xffe9c9)
  assert.equal(renderer.toneMappingExposure,1.12)
}finally{
  if(descriptor)Object.defineProperty(globalThis,'localStorage',descriptor)
  else delete globalThis.localStorage
}

const wall={id:'w',kind:'wall',w:4,d:.1,x:0,z:0,rot:90,style:'wood_slat'}
const door={type:'door',along:0,w:1.4,h:2,sill:0,style:'single_wood'}
const open={...wall,attachments:[door]}
const chair={kind:'chair',w:1,d:1,x:2,z:1}
const items=[open,chair,{...chair,hidden:true,x:0}]
const before=JSON.stringify(items)
const shapes=ambientFootprints(items)
assert.equal(shapes.length,3)
assert.equal(ambientFootprints([{...wall,kind:'doorwall'}]).length,2)
const {data,rect}=bakeAmbientField(shapes,256)
const at=(x,z,c)=>data[4*(Math.floor((x-rect[0])*rect[2]*256)+256*Math.floor((z-rect[1])*rect[3]*256))+c]
assert.ok(at(0,1.5,1)>at(.45,1.5,1))
assert.ok(at(0,0,1)<at(0,1.5,1)*.3)
assert.ok(at(2,1,2)>0)
assert.equal(at(0,0,2),0)
assert.equal(at(0,1.5,0),0)
assert.ok(at(0,1.5,3)>0)
assert.ok(bakeAmbientField([]).data.every(v=>v===0))
assert.deepEqual(finishTextureData(),finishTextureData())

const fx=createFinishLighting(T),sky=new T.Color(0x9bd4ee)
function update(mode,dragging=false){fx.update(qualityProfile(mode,0),sky,hemi,sun,1,dragging)}
fx.sync(items);update('efficient')
assert.equal(fx.stats().ambientRevision,0)
update('refined')
assert.deepEqual(fx.stats(),{ambientRevision:1,ambientShapes:3})
fx.sync(structuredClone(items));update('balanced')
assert.equal(fx.stats().ambientRevision,1)
assert.equal(JSON.stringify(items),before)
fx.sync([wall]);update('refined',true)
assert.equal(fx.stats().ambientRevision,1)
fx.sync([chair]);update('refined')
assert.deepEqual(fx.stats(),{ambientRevision:2,ambientShapes:1})
fx.sync([]);update('balanced')
assert.deepEqual(fx.stats(),{ambientRevision:3,ambientShapes:0})

function compile(type,style=''){
  const glass=type==='glass'
  const material=glass?new T.MeshPhysicalMaterial({transparent:true,opacity:.2}):new T.MeshStandardMaterial()
  const copy=fx.clone(fx.apply(material,type,style))
  assert.equal(copy.customProgramCacheKey(),material.customProgramCacheKey())
  const shader={...T.ShaderLib[glass?'physical':'standard'],uniforms:{}}
  copy.onBeforeCompile(shader)
  return shader
}
const floor=compile('floor','oak'),panel=compile('wall','cream_padded'),glass=compile('glass')
assert.match(floor.vertexShader,/instanceMatrix \* officeVertex/)
assert.match(floor.fragmentShader,/texture2D\(officeField,uvAO\)/)
assert.match(panel.vertexShader,/vMapUv.y \* 2.5/)
assert.match(glass.fragmentShader,/fresnel/)
assert.equal(floor.uniforms.officeFinish,glass.uniforms.officeFinish)
assert.notDeepEqual(floor.uniforms.officeSurface.value,panel.uniforms.officeSurface.value)
update('classic')
assert.deepEqual(floor.uniforms.officeFinish.value.toArray(),[0,0,0])
console.log('PASS 4D device tiers, recovery, preferences, openings, drag, AO cache, material hooks and reset')
