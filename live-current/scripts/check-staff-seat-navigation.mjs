import assert from 'node:assert/strict';
import {readFileSync,existsSync} from 'node:fs';
import * as seats from '../client/src/office/seats.ts';
import {BM_NONSOLID} from '../client/src/office/catalog.ts';
import {isWallKind,attachmentsOf,worldColliders} from '../client/src/office/doorAttach.js';
import {staffSeatKinds,staffDeskKinds,staffSeatSignature} from '../client/src/office/staffSeatState.js';
const s=readFileSync(new URL('../client/src/office/scene.ts',import.meta.url),'utf8');
const cut=(a,b)=>s.slice(s.indexOf(a),s.indexOf(b,s.indexOf(a)));
const code=[
 cut('function bmColliders()','function charCollidePush'),
 cut('function charGridBounds','/* Spawn rescue'),
 cut('function charLegPath','function setQueue'),
 cut('var seatLocks={};','function usableSpots'),
 cut('let staffColliderCache=','const staff=staffLayer'),
 'return {staffDestinations,staffRoute,staffFree,staffSeatAvailable,seatLocks,reserveSeat,releaseSeatKey};'
].join('\n');
function engine(bmItems){
 const ctx={...seats,staffSeatKinds,staffDeskKinds,staffSeatSignature,BM_NONSOLID,isWallKind,attachmentsOf,worldColliders,bmItems,
 PLATE_HW:18,PLATE_HD:12,BM_CELL:.5,BM_SURFACE_Y:{desk:.87,workstation:.64,pc_desk:.76},
 islandZmin:x=>Math.abs(x)>=96?1e9:26-62*Math.pow(1-Math.pow(Math.abs(x)/96,2.5),1/2.5),
 bmFloorVisible:()=>bmItems.some(i=>!i.hidden&&i.exist==='prop1'),
 visibleItem:id=>bmItems.find(i=>!i.hidden&&i.id===id),rigStateOf:()=>({seatContact:null}),actorOf:()=>null};
 return new Function(...Object.keys(ctx),code)(...Object.values(ctx));
}
function safePath(o,from,to){
 const path=o.staffRoute(from,to);if(!path)return false;
 let p=from;
 for(const q of path){const n=Math.max(1,Math.ceil(Math.hypot(q[0]-p[0],q[1]-p[1])/.05));
   for(let i=1;i<=n;i++)assert(o.staffFree(p[0]+(q[0]-p[0])*i/n,p[1]+(q[1]-p[1])*i/n),'path must not cross collision');
   p=q;
 }
 return true;
}
const items=[
 {id:'desk1',kind:'workstation',x:0,z:-1.5,w:2,d:1,rot:0},
 {id:'chair1',kind:'chair',x:0,z:0,w:1,d:1,rot:0},
 {id:'chair2',kind:'chair',x:4,z:0,w:1,d:1,rot:0},
 {id:'desk2',kind:'pc_desk',x:4,z:-1.5,w:2,d:1,rot:0}
];
const o=engine(items),goals=o.staffDestinations([2,2]).filter(g=>g.kind==='work');
assert.equal(goals.length,2);
for(const g of goals)assert(safePath(o,[2,2],[g.x,g.z]));
const g=goals[0];
assert(o.reserveSeat('vivy',g.seat));assert(!o.staffSeatAvailable('new1',g));
o.releaseSeatKey('vivy',g.seat.key);assert(o.staffSeatAvailable('new1',g));
assert(o.reserveSeat('staff:new1',g.seat));assert(!o.staffSeatAvailable('new2',g));
items[0].x+=.5;assert(!o.staffSeatAvailable('new1',g));
console.log('Shared physical-chair geometry, PC desk, strict A* endpoints, existing hero lock and layout invalidation PASS');
const url=process.argv[2]||new URL('../seed/scene-export.json',import.meta.url);
if(existsSync(url)){
 const data=JSON.parse(readFileSync(url,'utf8')),actual=data.activeScene?.items;
 if(actual?.length){
  const e=engine(actual),start=[3,0];
  if(e.staffFree(...start)){
   const work=e.staffDestinations(start).filter(g=>g.kind==='work');
   const count=work.filter(g=>safePath(e,start,[g.x,g.z])).length;
   console.log('Scene seed (read-only):',actual.length,'items;',count,'/',work.length,'work seats reachable from [3,0]');
  }
 }
}
