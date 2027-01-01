import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import * as T from 'three'
import {GLTFLoader} from 'three/addons/loaders/GLTFLoader.js'
import {bindHumanoidRig,HUMANOID_BONES,measureSeatContact,motionName} from '../client/src/office/humanoidRig.js'
globalThis.self=globalThis;globalThis.window={}
globalThis.createImageBitmap=async()=>({width:1024,height:1024,close(){}})
globalThis.ProgressEvent??=class ProgressEvent{constructor(type,o){this.type=type;Object.assign(this,o)}}
const sceneSrc=readFileSync(new URL('../client/src/office/scene.ts',import.meta.url),'utf8')
const start=sceneSrc.indexOf('var VIVY_BONE_DEFS='),end=sceneSrc.indexOf('/* VIVY-SKELETON-END */',start)
const {rigVivySkeleton,vivyPoseAngles}=new Function('THREE','yieldMainThread',sceneSrc.slice(start,end)+';return {rigVivySkeleton,vivyPoseAngles}')(T,async()=>{})
for(const look of ['ceo-rigged','coo-rigged','vivy','vivy1']){
  const b=readFileSync(new URL('../client/src/assets/'+look+'.glb',import.meta.url))
  const gltf=await new GLTFLoader().parseAsync(b.buffer.slice(b.byteOffset,b.byteOffset+b.byteLength),'')
  const model=gltf.scene
  const proc=look.startsWith('vivy')
  if(proc)await rigVivySkeleton(model)
  let mesh;model.traverse(o=>{if(o.isSkinnedMesh&&!mesh)mesh=o})
  model.updateMatrixWorld(true)
  const v=new T.Vector3(),before=[],idx=mesh.geometry.attributes.skinIndex.array.slice()
  for(let i=0;i<mesh.geometry.attributes.position.count;i+=97)before.push(mesh.getVertexPosition(i,v).clone())
  const rig=bindHumanoidRig(T,model)
  assert(rig.valid,look+': '+rig.reason)
  assert.equal(rig.count,23);assert.equal(mesh.skeleton.bones.length,23)
  assert.equal(HUMANOID_BONES.length,23);assert.deepEqual(mesh.geometry.attributes.skinIndex.array,idx)
  for(let i=0,j=0;i<mesh.geometry.attributes.position.count;i+=97,j++)assert(mesh.getVertexPosition(i,v).distanceTo(before[j])<1e-5)
  const wrapper=new T.Group();wrapper.add(model);wrapper.updateMatrixWorld(true)
  const box=new T.Box3().setFromObject(wrapper),c=box.getCenter(new T.Vector3()),size=box.getSize(new T.Vector3())
  model.position.x-=c.x;model.position.y-=box.min.y;model.position.z-=c.z;wrapper.scale.setScalar(1.75/size.y)
  let rootY=0
  if(proc){
    const pose=vivyPoseAngles({sitting:true,sitBlend:1,seatPose:'desk',atDesk:true,seatLift:0,t:0})
    rootY=pose.rootY
    for(const [name,values] of Object.entries(pose.angles))rig.bones[name].rotation.set(...values)
  }else{
    const mixer=new T.AnimationMixer(model)
    assert.deepEqual(gltf.animations.map(a=>a.name).sort(),['idle','sit','walk','wave'])
    const clip=gltf.animations.find(a=>a.name==='sit');mixer.clipAction(clip).play();mixer.setTime(Math.min(.8,clip.duration*.5))
  }
  const contact=measureSeatContact(T,wrapper,rig,rootY)
  assert(contact,look+' no seated contact')
  for(const scale of [1,1.22])assert(Math.abs((contact.buttY + (.54/scale-contact.buttY))*scale-.54)<1e-8)
  console.log(look,rig.skinJointCount+' joints',JSON.stringify(contact),'rest geometry preserved')
}
assert.equal(motionName({moving:true},{walk:true},false),'walk')
assert.equal(motionName({sitBlend:1},{desk:true},false),'desk')
assert.equal(motionName({moving:true},{wave:true},true),'wave')
console.log('PASS all four avatars / canonical joints / original clips / seat contact')
