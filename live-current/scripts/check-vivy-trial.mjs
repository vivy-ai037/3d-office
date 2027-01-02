import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {gunzipSync} from 'node:zlib';
import * as T from 'three';
import {GLTFLoader} from 'three/addons/loaders/GLTFLoader.js';
import {bindHumanoidRig} from '../client/src/office/humanoidRig.js';
import {createVivyTrial,trialLookAllowed} from '../client/src/office/vivyTrial.js';
import {patchVivyVertex,patchVivyFragment} from '../client/src/office/vivySurface.js';
import {projectCapsule} from '../client/src/office/vivyCloth.js';
import {wardrobe} from '../client/src/office/wardrobe.js';
import {vivyNew} from '../server/src/assets/vivy-trial-standard.ts';
import {vivyNewLite} from '../server/src/assets/vivy-trial-lite.ts';
globalThis.self=globalThis;globalThis.createImageBitmap=async()=>({width:1,height:1,close(){}});
const assets=process.argv[2]||new URL('../assets/stage5f/',import.meta.url);
for(const [variant,payload] of [['standard',vivyNew],['lite',vivyNewLite]]){
 const bytes=gunzipSync(Buffer.from(payload.parts.join(''),'base64'));
 assert.equal(bytes.length,payload.bytes);
 assert.deepEqual(bytes,readFileSync(typeof assets==='string'?assets+'/vivy-new-'+variant+'.glb':new URL('vivy-new-'+variant+'.glb',assets)));
 const gltf=await new GLTFLoader().parseAsync(new Uint8Array(bytes).buffer,'');
 const model=gltf.scene,rig=bindHumanoidRig(T,model),wrapper=new T.Group();wrapper.add(model);
 wrapper.updateMatrixWorld(true);
 const box=new T.Box3().setFromObject(wrapper,true),size=box.getSize(new T.Vector3()),centre=box.getCenter(new T.Vector3());
 model.position.set(-centre.x,-box.min.y,-centre.z);wrapper.scale.setScalar(1.68/size.y);
 assert(rig.valid&&rig.skinJointCount===32);
 const trial=createVivyTrial(T,wrapper,rig,{lite:variant==='lite'}),holder=new T.Group();holder.add(trial.root);holder.rotation.y=.7;
 const pos=n=>trial.root.worldToLocal(rig.bones[n].getWorldPosition(new T.Vector3()));
 function pose(input){
  const result=trial.tick(input,.1,true);holder.position.y=result.rootY;holder.updateMatrixWorld(true);
  for(const b of Object.values(rig.bones))assert(b.quaternion.toArray().every(Number.isFinite));
  return result;
 }
 assert(trial.secondary.count===9&&trial.footMarkers>=4);
 const surf=trial.surface,mat=surf.mesh.material;
 assert(surf.faceVertices>70&&surf.cloth.counts.hem>500&&surf.cloth.counts.hair>1000);
 assert.equal(surf.mesh.morphTargetInfluences.length,5);
 assert(surf.mesh.customDepthMaterial&&surf.mesh.customDistanceMaterial);
 const attr=surf.mesh.geometry.attributes.vivyCloth;assert.equal(attr.count,surf.mesh.geometry.attributes.position.count);
 assert(attr.array.every(x=>Number.isFinite(x)&&x>=0&&x<=1));
 const shader={uniforms:{},vertexShader:T.ShaderLib.standard.vertexShader,fragmentShader:T.ShaderLib.standard.fragmentShader};
 mat.onBeforeCompile(shader,{});
 assert(shader.vertexShader.includes('transformed=vivyCollide(transformed)'));
 assert(shader.fragmentShader.includes('Kajiya-Kay')&&shader.fragmentShader.includes('Wrapped diffuse'));
 const depth={uniforms:{},vertexShader:T.ShaderLib.depth.vertexShader,fragmentShader:T.ShaderLib.depth.fragmentShader};
 surf.mesh.customDepthMaterial.onBeforeCompile(depth,{});
 assert(depth.vertexShader.includes('transformed=vivyCollide(transformed)'));
 assert(!depth.vertexShader.includes('varying vec3 vVivyBind'));
 pose({t:1,blinkOverride:1,openOverride:.6,smileOverride:.7,roundOverride:.4});
 assert.equal(surf.uniforms.vivyExpression.value.x,1);assert.equal(surf.mesh.morphTargetInfluences[4],1);
 assert.equal(surf.mesh.morphTargetInfluences[0],.7);
 assert.equal(surf.mesh.morphTargetInfluences[1],.6);
 const movingMouth=surf.mesh.geometry.morphAttributes.position[1].array;
 assert(movingMouth.some(x=>Math.abs(x)>.0001)&&movingMouth.every(Number.isFinite));
 pose({t:2,speaking:true,speechText:'你好',speechProgress:.5});assert(surf.face.state.open>0);
 pose({t:2.1,speaking:true,speechText:'。',speechProgress:0});assert.equal(surf.face.state.open,0);
 pose({t:2.2,speaking:false});assert.equal(surf.face.state.open,0);
 pose({reduced:true});assert.equal(surf.uniforms.vivyDetail.value,.25);
 pose({});assert.equal(surf.uniforms.vivyDetail.value,variant==='lite'?.35:1);
 const testPoint=new T.Vector3(.02,.2,0),a=new T.Vector4(0,0,0,.05),b=new T.Vector4(0,.4,0,.05);
 const contact=projectCapsule(T,testPoint,a,b,1,.04);
 assert(Math.abs(contact.x-.05)<1e-6&&contact.distanceTo(testPoint)<=.04);
 assert(projectCapsule(T,testPoint,a,b,0).equals(testPoint));
 assert(surf.uniforms.vivyCapsulesA.value.every(v=>v.toArray().every(Number.isFinite)));

 // Drive an actual moving/turning trajectory, then stop and verify decay.
 trial.secondary.reset();
 for(let i=0;i<120;i++){
  const t=i/60;const yaw=t*.5;
  trial.tick({t,phase:t*8,moving:true,position:{x:Math.sin(yaw)*2,z:t*1.1,yaw}},1/60);
 }
 const energy=()=>trial.secondary.stats().reduce((v,s)=>v+Math.abs(s.x)+Math.abs(s.z),0);
 const movingEnergy=energy();assert(movingEnergy>.05);
 assert(trial.secondary.stats().every(s=>Number.isFinite(s.x+s.z)&&Math.abs(s.x)<=s.limit&&Math.abs(s.z)<=s.limit));
 for(let i=0;i<180;i++)trial.tick({t:2+i/60,moving:false,reduced:true,position:{x:Math.sin(1)*2,z:2.2,yaw:1}},1/60);
 assert(energy()<movingEnergy*.35);
 trial.secondary.tick({},1);assert(energy()===0);
 pose({});assert(pos('hand_L').y<pos('upperArm_L').y-.35);assert(pos('hand_R').y<pos('upperArm_R').y-.35);
 pose({moving:true,phase:Math.PI/2});assert(Math.abs(pos('foot_L').z-pos('foot_R').z)>.1);
 pose({waving:true,t:1});assert(pos('hand_R').y>pos('upperArm_R').y);
 pose({doorReach:1});assert(pos('hand_R').z>pos('upperArm_R').z+.1);
 const sit=pose({sitBlend:1,atDesk:true,seatTop:.54,deskTarget:{x:-.055,y:.692,z:.385}});
 assert(sit.typing);assert.equal(surf.uniforms.vivySeat.value.w,1);assert(surf.uniforms.vivyCapsulesB.value.every(v=>v.toArray().every(Number.isFinite)));for(const n of ['skirtFront','skirtBack','skirtThigh_L','skirtThigh_R'])assert(model.getObjectByName(n).quaternion.angleTo(new T.Quaternion())<1e-6);assert(Math.abs(sit.rootY+trial.seatContact.buttY-.54)<1e-5);
 assert(new T.Box3().setFromObject(holder,true).min.y>-.05);
 assert(!pose({sitBlend:1,atDesk:true,seatTop:.54,deskTarget:{x:0,y:.692,z:1.165}}).typing);
 assert.equal(pose({sitBlend:0}).rootY,0);
 console.log(variant,'payload exact, idle/walk/wave/door reach/seat/stand, secondary limits/settling/seat neutral, facial expressions, text visemes, material/depth patches, collision proxies PASS');
}
// Select trial only for Vivy, remember a successful selection, reset safely.
const store=new Map(),elements={};
const elem=()=>({value:'',style:{},children:[],append(...items){this.children.push(...items)},replaceChildren(){this.children=[]},before(){},setAttribute(){}});
globalThis.localStorage={getItem:k=>store.get(k),setItem:(k,v)=>store.set(k,v)};
globalThis.document={createElement:elem,getElementById:id=>elements[id]??=(Object.assign(elem(),{value:id==='rigTarget'?'ceo':''}))};
const model=wardrobe({});let success=true;
model.bind((role,id,done)=>{assert(trialLookAllowed(role,id));if(success)done()},()=>{});
assert(!elements.lookId.children.some(x=>x.value==='vivyNew'));
elements.rigTarget.value='vivy';elements.rigTarget.onchange();assert(elements.lookId.children.some(x=>x.value==='vivyNew'));
for(const id of ['vivyNew','vivyNewLite']){elements.lookId.value=id;elements.lookId.onchange();elements.applyLook.onclick();assert.equal(wardrobe({}).chosen.vivy,id);}
success=false;elements.rigReset.onclick();assert.equal(wardrobe({}).chosen.vivy,'vivyNewLite');success=true;elements.rigReset.onclick();assert.equal(wardrobe({}).chosen.vivy,'vivy');assert.equal(wardrobe({}).chosen.ceo,'ceo');
console.log('wardrobe scope, both trial variants, persistence and reset PASS');
