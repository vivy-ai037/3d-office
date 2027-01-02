import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {gunzipSync} from 'node:zlib';
import * as T from 'three';
import {GLTFLoader} from 'three/addons/loaders/GLTFLoader.js';
import {vivySeatPose,vivyPelvisContact,fitVivyJoints,refineVivyWeights,harmonizeVivyProportions} from '../client/src/office/vivySeatPose.js';
globalThis.self=globalThis;
globalThis.window={};
globalThis.Image = class Image {
  constructor() { this.src = ''; this.onload = null; this.onerror = null; this.width = 1; this.height = 1; }
  set crossOrigin(v) {}
  set onload(fn) { if (fn) setTimeout(fn, 0); }
  set onerror(fn) { if (fn) setTimeout(fn, 0); }
};
globalThis.createImageBitmap=async()=>({width:1,height:1,close(){}});
globalThis.HTMLCanvasElement = class HTMLCanvasElement { getContext() { return {}; } width = 1; height = 1; };
const scene=readFileSync(new URL('../client/src/office/scene.ts',import.meta.url),'utf8');
const code=scene.slice(scene.indexOf('var VIVY_BONE_DEFS='),scene.indexOf('/* VIVY-SKELETON-END */'));
const {rigVivySkeleton,vivyPoseAngles}=new Function('THREE','yieldMainThread','fitVivyJoints','refineVivyWeights','harmonizeVivyProportions',code+';return {rigVivySkeleton,vivyPoseAngles}')(T,async()=>{},fitVivyJoints,refineVivyWeights,harmonizeVivyProportions);
const rawDir=process.argv[2];

async function main() {
  for(const [look,file] of [['vivy','vivy-data-0.ts'],['vivy1','vivy1-look.ts']]) {
    let raw;
    if(rawDir) raw=readFileSync(rawDir+'/'+look+'.glb');
    else {
      const source=readFileSync(new URL('../server/src/assets/'+file,import.meta.url),'utf8');
      const chunks=[...source.matchAll(/['"]([A-Za-z0-9+/=]+)['"]/g)].map(m=>m[1]);
      const start=chunks.findIndex(v=>v.startsWith('H4sI'));
      assert(start>=0,'missing gzip payload');
      raw=gunzipSync(Buffer.from(look==='vivy1'?chunks[start]:chunks.slice(start).join(''),'base64'));
    }
    const model=(await new GLTFLoader().parseAsync(new Uint8Array(raw).buffer,'')).scene;
    const rig=await rigVivySkeleton(model,look),wrapper=new T.Group();wrapper.add(model);
    wrapper.updateMatrixWorld(true);
    const box=new T.Box3().setFromObject(wrapper,true),size=box.getSize(new T.Vector3()),center=box.getCenter(new T.Vector3());
    model.position.set(-center.x,-box.min.y,-center.z);wrapper.scale.setScalar(1.60/size.y);
    wrapper.updateMatrixWorld(true);
    const standing=new T.Box3().setFromObject(wrapper,true);
    assert(Math.abs(standing.min.y)<.005&&Math.abs(standing.max.y-1.60)<.005);
    assert(rig.stats.minWeightSum>.999&&rig.stats.maxWeightSum<1.001&&rig.stats.maxInfluences<=4);
    for(const seatPose of ['desk','leisure']) {
      const pose=vivySeatPose(T,rig.stats.joints,{seatPose,sitting:true,sitBlend:1,t:0},vivyPoseAngles({t:0}).angles);
      for(const [key,angles] of Object.entries(pose.angles)) {
        assert(angles.every(Number.isFinite));rig.bones[key].rotation.set(...angles);
      }
      wrapper.updateMatrixWorld(true);
      const pos=name=>rig.bones[name].getWorldPosition(new T.Vector3());
      const hip=pos('hips'),knee=pos('shin_L'),foot=pos('foot_L'),hand=pos('hand_L'),elbow=pos('foreArm_L');
      assert(knee.y<hip.y-.025&&knee.z>hip.z+.05,'knees forward and below hips');
      assert(foot.y<knee.y-.035,'shins descend');
      assert(hand.z>elbow.z+.025,'forearm reaches forward');
      const contact=vivyPelvisContact(T,wrapper,rig);
      assert(Number.isFinite(contact.buttY)&&contact.samples>=8);
      const lift=.54-contact.buttY;
      const result=vivySeatPose(T,rig.stats.joints,{seatPose,sitting:true,sitBlend:1,t:0,seatLift:lift},vivyPoseAngles({t:0}).angles);
      assert(Math.abs(contact.buttY+result.rootY-.54)<1e-6);
      const bounds=new T.Box3().setFromObject(wrapper,true);
      assert(bounds.min.y+lift>-.04,'seated geometry must not sink into floor');
      console.log(look,seatPose,'contact samples',contact.samples,'foot min',+(bounds.min.y+lift).toFixed(3),'hand height',+(hand.y+lift).toFixed(3),'seat lift',+lift.toFixed(3));
    }
  }
  console.log('Vivy seat and skin regression PASS');
}
main().catch(e => { console.error(e); process.exit(1); });
