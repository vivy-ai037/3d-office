import assert from 'node:assert/strict';
import {readFileSync,readdirSync} from 'node:fs';
import {gunzipSync} from 'node:zlib';
import * as T from 'three';
import {GLTFLoader} from 'three/addons/loaders/GLTFLoader.js';
import {clone} from 'three/addons/utils/SkeletonUtils.js';
import {normalizeStaffModel,STAFF_HEIGHT} from '../client/src/office/staffPlacement.js';
import {bindHumanoidRig} from '../client/src/office/humanoidRig.js';
import {createStaffSeatPose} from '../client/src/office/staffSeatPose.js';
import {seatTransition,staffSeatSignature,staffSeatKinds,staffDeskKinds} from '../client/src/office/staffSeatState.js';
import {firstDeparture,staffEpisode,planStaffTrip,staffRenderPolicy} from '../client/src/office/staffRoutine.js';
import {WORKSTATION_ANCHORS,keyboardAt} from '../client/src/office/workstationAnchors.js';
import * as female from '../client/src/assets/staffFemale.js';
import * as male from '../client/src/assets/staffMale.js';
globalThis.self=globalThis;globalThis.createImageBitmap=async()=>({width:1,height:1,close(){}});
const assets=new URL('../server/src/assets/',import.meta.url);
const lite={};
for(const kind of ['female','male']){
 const names=readdirSync(assets).filter(n=>n.startsWith('staff-lite-'+kind+'-')).sort((a,b)=>Number(a.match(/-(\d+)\.ts$/)[1])-Number(b.match(/-(\d+)\.ts$/)[1]));
 lite[kind]=names.map(n=>JSON.parse(readFileSync(new URL(n,assets),'utf8').slice('export default '.length).trim().replace(/;$/,'')));
}
for(const [kind,chunks] of [['F standard',female.chunks],['M standard',male.chunks],['F lite',lite.female],['M lite',lite.male]]){
 const raw=gunzipSync(Buffer.from(chunks.join(''),'base64'));
 const model=normalizeStaffModel(T,(await new GLTFLoader().parseAsync(new Uint8Array(raw).buffer,'')).scene);
 const root=new T.Group();root.position.set(3,0,5);root.rotation.y=1.23;root.add(model);root.updateMatrixWorld(true);
 const rig=bindHumanoidRig(T,model),solver=createStaffSeatPose(T,model,rig);
 for(const [work,keyboard] of [[true,{x:0,y:.83,z:.34}],[true,{x:0,y:.695,z:1.22}],[false,null]]){
 const r=solver.solve({seatTop:.54,deskTarget:keyboard,work});
 assert(r.contact.samples>8);assert(Math.abs(r.lift+r.contact.buttY-.54)<1e-6);
 assert(Object.values(r.pose).every(q=>q.toArray().every(Number.isFinite)));
 if(keyboard?.z===1.22)assert.equal(r.typing,false);
 if(keyboard?.z===.34)assert.equal(r.typing,true);
 for(const [name,q] of Object.entries(r.pose))rig.bones[name].quaternion.copy(q);
 model.position.y=r.lift;root.updateMatrixWorld(true);
 const pos=n=>root.worldToLocal(rig.bones[n].getWorldPosition(new T.Vector3()));
 for(const side of ['L','R']){
   const h=pos('thigh_'+side),k=pos('shin_'+side),f=pos('foot_'+side);
   assert(k.z>h.z+.15&&k.y<h.y-.04&&f.y<k.y-.08);
 }
 const bb=new T.Box3().setFromObject(model,true);assert(bb.min.y>=-.03);
 }
 for(const [desk,a] of Object.entries(WORKSTATION_ANCHORS)){
   const target=keyboardAt({kind:desk,x:0,z:0,rot:0},{x:a.parking.x,z:a.parking.z-.08,faceYaw:Math.PI});
   const r=solver.solve({seatTop:.54,deskTarget:target,work:true});
   const err=r.hands.map((p,i)=>p.distanceTo(new T.Vector3(target.x+(i===0?1:-1)*.11,target.y,target.z-.075)));
   console.log(kind,desk,'typing',r.typing,'wrist error',err);
   assert(r.typing,kind+' '+desk);assert(Math.max(...err)<.04);
 }
 console.log(kind,'seated pose, contact, reachable/unreachable target, no floor penetration PASS');
}
// Exercise the production staff lifecycle in a headless scene, using the real
// GLB loader, shared skeleton clones, fake clock, and minimal canvas fixture.
const code=readFileSync(new URL('../client/src/office/staffLayer.js',import.meta.url),'utf8');
const start=code.indexOf('export function staffLayer'),end=code.indexOf('  // The tab is owned by',start);
assert(start>=0&&end>start);
let now=0,show=true;
const clock={now:()=>now};
const doc={createElement:()=>({width:0,height:0,getContext:()=>({beginPath(){},roundRect(){},fill(){},fillText(){}})})};
const create=new Function('clone','bindHumanoidRig','createStaffSeatPose','seatTransition','normalizeStaffModel','STAFF_HEIGHT',
 'female','male','firstDeparture','staffEpisode','planStaffTrip','staffRenderPolicy','document','performance',
 code.slice(start,end).replace('export function','function')+'const list=null;return {sync,tick,live};}\nreturn staffLayer;')(
 clone,bindHumanoidRig,createStaffSeatPose,seatTransition,normalizeStaffModel,STAFF_HEIGHT,
 female,male,firstDeparture,staffEpisode,planStaffTrip,staffRenderPolicy,doc,clock);
const visuals=new Map(),history=[];
const locks=new Map([['hero','vivy']]),removed=new Set();
const goals=[0,1,2].map(i=>({x:3+i*3,z:0,kind:'work',faceYaw:0,seat:{key:i===0?'hero':'seat'+i,itemId:'s'+i,x:3+i*3,z:1,seatTop:.54},keyboard:{x:0,y:.692,z:1.165},dock:{dx:0,dz:.78,seat:{x:3+i*3,z:1.78,faceYaw:0,seatTop:.54},keyboard:{x:-.055,y:.692,z:.385}}}));
const rows=[{id:'A',name:'A',department:'',mode:'npc',model:'female',x:0,z:0,updatedAt:'1'},
 {id:'B',name:'B',department:'',mode:'npc',model:'male',x:0,z:2,updatedAt:'1'}];
const scene=new T.Scene();
const valid=()=>true,avail=(id,g)=>!g.seat||(!removed.has(g.seat.key)&&(!locks.has(g.seat.key)||locks.get(g.seat.key)===id));
const layer=create({...T,GLTFLoader},scene,{},{
 ground:()=>0,point:()=>null,valid,route:(f,t)=>[t],spawn:(x,z)=>[x,z],notify:s=>{throw Error(s)},
 decode:async(id,meta,chunks)=>new Uint8Array(gunzipSync(Buffer.from(chunks.join(''),'base64'))).buffer,
 canShow:()=>show,candidates:()=>goals,camera:null,seatAvailable:avail,seatReserve:(id,g)=>{if(!avail(id,g))return false;if(g.seat)locks.set(g.seat.key,id);return true;},
 seatDockVisual:(id,g,amount)=>{visuals.set(id,amount);history.push([id,amount]);},
 seatRelease:(id,g)=>{visuals.set(id,0);if(locks.get(g?.seat?.key)===id)locks.delete(g.seat.key);},reduced:()=>false
});
layer.sync(rows);
for(let i=0;i<200&&[...layer.live.values()].some(a=>!a.model);i++)await new Promise(r=>setTimeout(r,10));
assert([...layer.live.values()].every(a=>a.model&&a.seatRig));
const run=ms=>{for(let i=0;i<ms/50;i++){now+=50;layer.tick(.05,{tier:'balanced'});}};
run(20000);
assert([...layer.live.values()].every(a=>a.seatBlend===1&&a.activityText.startsWith('工作中')));
assert([...layer.live.values()].every(a=>a.dockBlend===1&&a.activityText.includes('打字')));
assert.equal(visuals.get('A'),1);assert.equal(visuals.get('B'),1);
assert.notEqual(layer.live.get('A').seatGoal.seat.key,layer.live.get('B').seatGoal.seat.key);
assert.equal(locks.get('hero'),'vivy');assert.equal(locks.size,3);
const removedKey=layer.live.get('A').seatGoal.seat.key;removed.add(removedKey);run(2000);
assert.equal(visuals.get('A'),0);assert(!locks.has(removedKey));assert(!layer.live.get('A').seatGoal);
history.length=0;
const movedKey=layer.live.get('B').seatGoal.seat.key;
layer.sync([rows[0],{...rows[1],x:-2,z:2,mode:'bot',updatedAt:'2'}]);run(12000);
assert(history.some(([id,v])=>id==='B'&&v>0&&v<1));assert.equal(visuals.get('B'),0);
assert.notEqual(locks.get(movedKey),'B');assert(Math.abs(layer.live.get('B').root.position.x+2)<.05);
layer.sync([]);assert.equal(locks.size,1);
console.log('NPC lifecycle: two real model instances sit, respect hero lock, release deleted seat, stand before bot move, cleanup PASS');
