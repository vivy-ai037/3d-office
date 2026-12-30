import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {fitAvatar} from '../client/src/office/autoRig.js'
import {touchCamera} from '../client/src/office/camera.js'
import {quotaColor} from '../client/src/office/dashboard.js'
const T=await import(process.argv[2]||'three')
for(const who of ['ceo','coo']){
  const data=readFileSync(new URL('../client/src/assets/'+who+'-rigged.glb',import.meta.url))
  const n=data.readUInt32LE(12),j=JSON.parse(data.subarray(20,20+n))
  const input=j.meshes[0].primitives[0].attributes
  const geo=new T.BufferGeometry()
  for(const [src,dest,count] of [['POSITION','position',3],['NORMAL','normal',3],['TEXCOORD_0','uv',2]]){
    const a=j.accessors[input[src]],view=j.bufferViews[a.bufferView]
    const array=new Float32Array(data.buffer,data.byteOffset+n+28+view.byteOffset+(a.byteOffset||0),count*a.count)
    geo.setAttribute(dest,new T.Float32BufferAttribute(array,count))
  }
  const mesh=new T.Mesh(geo,new T.MeshStandardMaterial()),scene=new T.Group()
  scene.add(mesh)
  const avatar={scene,animations:[]}
  console.log(who,fitAvatar(T,avatar))
  const rig=avatar.scene.children.find(m=>m.isSkinnedMesh)
  assert.equal(rig.skeleton.bones.length,17)
  assert.equal(rig.material,mesh.material)
  assert.deepEqual(rig.geometry.attributes.uv.array,geo.attributes.uv.array)
  avatar.scene.updateMatrixWorld(true)
  const p=new T.Vector3(),rest=new T.Vector3(),weight=new T.Vector4()
  for(let i=0;i<geo.attributes.position.count;i++){
    rig.getVertexPosition(i,p).applyMatrix4(rig.matrixWorld)
    rest.fromBufferAttribute(geo.attributes.position,i)
    assert.ok(p.distanceTo(rest)<.00001)
    weight.fromBufferAttribute(rig.geometry.attributes.skinWeight,i)
    assert.ok(Math.abs(weight.x+weight.y-1)<1e-5)
  }
  const mixer=new T.AnimationMixer(avatar.scene)
  for(const clip of avatar.animations){
    mixer.stopAllAction();mixer.clipAction(clip).play()
    mixer.update(clip.duration*.25);avatar.scene.updateMatrixWorld(true)
    let moved=0
    for(let i=0;i<geo.attributes.position.count;i+=20){
      rig.getVertexPosition(i,p).applyMatrix4(rig.matrixWorld)
      const d=p.distanceTo(rest.fromBufferAttribute(geo.attributes.position,i))
      assert.ok(Number.isFinite(d)&&d<1.5)
      if(d>.001)moved++
    }
    assert.ok(moved>0)
  }
  assert.equal(avatar.animations.length,4)
  const old=avatar.scene
  fitAvatar(T,avatar);assert.equal(old,avatar.scene)
}
const cam=new T.PerspectiveCamera(45,1,.1,100)
cam.position.set(0,6,12);cam.lookAt(0,0,0);cam.updateMatrixWorld()
const c={target:new T.Vector3(),minDistance:4,maxDistance:80,minPolarAngle:.12,maxPolarAngle:1.555,rotateSpeed:.62}
const t=touchCamera(T,{clientHeight:700,setPointerCapture(){}},cam,c,()=>{})
const event=(id,x,y=0)=>({pointerId:id,pointerType:'touch',clientX:x,clientY:y})
t.start(event(1,0));t.move(event(1,2));assert.equal(cam.position.x,0)
t.move(event(1,10));t.move(event(1,120));assert.ok(cam.position.x<0)
t.start(event(2,200));const before=cam.position.length()
t.move(event(2,220));t.move(event(2,260));t.move(event(2,310));assert.ok(cam.position.length()<before)
t.end(event(2,260));const fixed=cam.position.clone()
t.move(event(1,360));assert.ok(cam.position.equals(fixed))
t.reset();t.start(event(1,0),true);t.move(event(1,100));assert.ok(cam.position.equals(fixed))
t.reset();t.start(event(1,0));t.start(event(2,100));t.move(event(1,0,12));t.move(event(2,100,12));t.move(event(1,0,25))
assert.equal(t.mode,'pan');assert.ok(c.target.length()>0)
assert.deepEqual([19,20,49,50].map(quotaColor),['#e04b3a','#e7a421','#e7a421','#57b84e'])
console.log('PASS rest pose, UV, weights, animation, gesture locks and thresholds')
const {editDrag,isGroundKind}=await import('../client/src/office/camera.js')
const floor={item:{id:'tile',kind:'floor_oak'}},chair={item:{id:'c',kind:'chair'}}
const room={item:{id:'room1',kind:'room'}},rug={item:{id:'rug1',kind:'rug'}}
for(const selection of [null,'tile','c','room1','rug1']){
  assert.equal(editDrag(floor,selection,isGroundKind,false),false)
  assert.equal(editDrag(room,selection,isGroundKind,false),false)
  assert.equal(editDrag(rug,selection,isGroundKind,false),false)
  assert.equal(editDrag(chair,selection,isGroundKind,false),selection==='c')
}
assert.equal(editDrag(floor,'tile',isGroundKind,true),true)
assert.equal(editDrag(room,'room1',isGroundKind,true),true)
t.reset();t.start(event(1,0),true);t.start(event(2,100))
const initial=cam.position.distanceTo(c.target)
t.move(event(1,-10));t.move(event(2,110));t.move(event(2,150))
assert.equal(t.mode,'zoom');assert.ok(cam.position.distanceTo(c.target)<initial)
console.log('PASS indoor drag and pinch during edit')
