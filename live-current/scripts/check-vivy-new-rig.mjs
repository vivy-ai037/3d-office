import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import * as T from 'three';
import {GLTFLoader} from 'three/addons/loaders/GLTFLoader.js';
import {bindHumanoidRig} from '../client/src/office/humanoidRig.js';
import {normalizeStaffModel} from '../client/src/office/staffPlacement.js';
import {createStaffSeatPose} from '../client/src/office/staffSeatPose.js';
globalThis.self=globalThis;
// This fixture verifies decoded material slots; the visual preview uses actual images.
globalThis.createImageBitmap=async()=>({width:1,height:1,close(){}});
const directory=process.argv[2]||new URL('../assets/stage5f/',import.meta.url);
for(const [variant,maxFaces,maxBytes] of [['standard',56000,5500000],['lite',18000,2000000]]){
 const file=typeof directory==='string'?directory+'/vivy-new-'+variant+'.glb':new URL('vivy-new-'+variant+'.glb',directory);
 const bytes=readFileSync(file);assert(bytes.length<maxBytes);
 const gltf=await new GLTFLoader().parseAsync(new Uint8Array(bytes).buffer,'');
 const model=normalizeStaffModel(T,gltf.scene),root=new T.Group();root.add(model);root.updateMatrixWorld(true);
 const rig=bindHumanoidRig(T,model);assert(rig.valid&&rig.skinJointCount===32&&rig.added.length===0);
 const solver=createStaffSeatPose(T,model,rig);let faces=0;
 model.traverse(m=>{
   if(!m.isSkinnedMesh)return;
   faces+=m.geometry.index.count/3;
   const si=m.geometry.attributes.skinIndex,sw=m.geometry.attributes.skinWeight;
   for(let i=0;i<si.count;i++){let total=0;for(let k=0;k<4;k++){const off=i*4+k;assert(si.array[off]<32);assert(sw.array[off]>=0);total+=sw.array[off];}assert(Math.abs(total-1)<1e-5);}
   assert(m.material.map&&m.material.normalMap&&m.material.roughnessMap&&m.material.metalnessMap);
 });
 assert(faces>0&&faces<=maxFaces);
 for(const [work,target] of [[true,{x:-.055,y:.692,z:.385}],[true,{x:0,y:.83,z:.34}],[false,null]]){
   const result=solver.solve({seatTop:.54,deskTarget:target,work});
   assert(result.contact.samples>8);assert(Math.abs(result.lift+result.contact.buttY-.54)<1e-6);
   assert.equal(result.typing,work);
   if(work)for(const [i,p] of result.hands.entries())assert(p.distanceTo(new T.Vector3(target.x+(i===0?1:-1)*.11,target.y,target.z-.075))<.04);
   for(const [n,q] of Object.entries(result.pose))rig.bones[n].quaternion.copy(q);
   model.position.y=result.lift;root.updateMatrixWorld(true);
   assert(new T.Box3().setFromObject(model,true).min.y>-.05);
 }
 console.log(variant,faces,'triangles',bytes.length,'bytes; all 23 core + 9 secondary bones, weights, PBR texture slots, seated IK PASS');
}
