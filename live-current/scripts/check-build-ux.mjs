// Isolated behavior tests, no Muse runtime or WebGL required.
import { readFileSync } from 'node:fs';
import assert from 'node:assert/strict';
import vm from 'node:vm';
import { pointerRoute, touchCamera } from '../client/src/office/camera.js';
const scene=readFileSync(new URL('../client/src/office/scene.ts',import.meta.url),'utf8');
const extract=(start,end)=>scene.slice(scene.indexOf(start),scene.indexOf(end,scene.indexOf(start)+1));
let refresh=0,ended=0;
const g={kind:'chair',x:0,z:0,w:1,d:1,rot:90};
const ctx=vm.createContext({
  bmRepeatPlacement:true,bmGhostEnd(){ended++},bmGhostRefresh(){refresh++},
  bmIsDesktop:()=>true,BM_CELL:.5,bmSnapFor:(_,x)=>x,
  bmPlacementReason:t=>t.x===0&&t.z===0?'重疊':''
});
vm.runInContext(extract('function bmGhostNext(g){','function bmGhostRefresh(){'),ctx);
assert.equal(ctx.bmGhostNext(g),true);
assert.equal(g.rot,90);assert.equal(ended,0);
ctx.bmIsDesktop=()=>false;assert.equal(ctx.bmGhostNext(g),true);
assert.notDeepEqual([g.x,g.z],[0,0]);assert.equal(g.rot,90);
const door={kind:'door',doorWall:{id:'wall-1'},rot:90};
assert.equal(ctx.bmGhostNext(door),true);assert.equal(door.doorWall,null);
ctx.bmRepeatPlacement=false;assert.equal(ctx.bmGhostNext(g),false);assert.equal(ended,1);
assert.ok(refresh>=3);
const route=(kind,pointerType,selected=null,extra={})=>pointerRoute({
  build:true,ghost:false,pick:{item:{id:'object',kind}},selected,button:0,
  pointerType,...extra
});
assert.equal(route('chair','mouse'),'piece');
assert.equal(route('floor','mouse'),'rotate-pending');
assert.equal(route('room','mouse','object'),'rotate-pending');
assert.equal(route('chair','touch'),'rotate');
assert.equal(route('chair','touch','object'),'piece');
assert.equal(route('chair','mouse',null,{shift:true}),'pan');
assert.equal(route('chair','mouse',null,{ghost:true}),'ghost-pending');
assert.match(scene,/g\.lastPlaced=\{x:g\.x,z:g\.z,rot:g\.rot\}/);
assert.match(scene,/if\(!bmGhostNext\(g\)\)/);
assert.match(scene,/if\(previewOnly\)bmApplyToScene\(\)/);
assert.match(scene,/bmGhostStart\(item\.kind,item\.style,item\.label,item\)/);
assert.match(scene,/function bmAlignGhost/);
assert.match(scene,/function bmCheckRoute/);
class V {}
const cam=touchCamera({Vector3:V,Spherical:V},{setPointerCapture(){}},{},{},()=>{});
cam.start({pointerType:'touch',pointerId:1,clientX:0,clientY:0},false,false);
assert.equal(cam.claimPiece(1),true);
assert.equal(cam.mode,'piece');
cam.end({pointerId:1});
assert.equal(cam.claimPiece(1),false);
console.log('Build UX checks passed (preview, camera routing, touch long press, drag commit, duplication)');
