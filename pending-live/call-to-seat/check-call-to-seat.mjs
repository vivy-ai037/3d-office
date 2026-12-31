// Leo 2026-12-31: called COO to meeting room, character never moved.
// Root cause contracts: single candidate + single approach + silent
// failure + unconditional success toast. This check extracts the
// approach-variant logic and runs it, and asserts candidate retry
// wiring in scene.ts.
import { readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
const root = join(dirname(fileURLToPath(import.meta.url)), "..");
const scene = readFileSync(join(root, "client/src/office/scene.ts"), "utf8");
let failures = 0;
const check = (n, ok, d="") => { console.log(`${ok?"PASS":"FAIL"} ${n}${d?" — "+d:""}`); if(!ok) failures++; };

// run seatApproachVariants for real
const start = scene.indexOf("function seatApproachVariants(spot){");
let depth=0,end=-1;
for(let i=scene.indexOf("{",start);i<scene.length;i++){
  if(scene[i]==="{")depth++; else if(scene[i]==="}"&&--depth===0){end=i+1;break;}
}
check("seatApproachVariants exists", start>=0 && end>start);
if(start<0||end<=start){console.error("seatApproachVariants missing");process.exit(1);}
const fn = new Function(`${scene.slice(start,end)}\nreturn seatApproachVariants;`)();
const spot={sitting:true,x:-20,z:5,approach:[-20,4.12]};
const v=fn(spot);
check("calibrated approach first", v[0][0]===-20 && Math.abs(v[0][1]-4.12)<1e-9);
check("sideways variants both sides", v.some(p=>p[0]===-19.45)&&v.some(p=>p[0]===-20.55));
check("further-out variant", v.some(p=>Math.abs(p[1]-3.62)<1e-9));
check("anchor last resort", v[v.length-1][0]===-20 && v[v.length-1][1]===5);
check(">=8 variants", v.length>=8, String(v.length));
check("standing spot single target", fn({sitting:false,x:1,z:2}).length===1);

check("setSeatQueue tries every variant",
  scene.includes("for(var i=0;i<variants.length;i++)")
  && scene.includes("if(spot.sitting)spot.approach=variants[i];"));
check("meeting candidates all returned",
  scene.includes("function meetingSpots(who){")
  && scene.includes("if(seats.length)return seats;"));
check("table candidates nearest-first, stand last",
  scene.includes("function itemSpotsFor(who,item){")
  && scene.includes("cands.sort(function(p,q){return p.dist-q.dist;});")
  && scene.includes("spots.push(stand);"));
check("execute retries locked/unreachable candidates",
  scene.includes("if(!reserveSeat(who,spot))continue;")
  && scene.includes("if(a.reservedKey!==spot.key)releaseSeatKey(who,spot.key);\n      continue;"));
check("execute returns success/failure",
  scene.includes("return true;\n  }\n  /* every candidate locked/unreachable"));
check("card toast is honest",
  scene.includes("var ok=executeCharCommand(who,'use-item',null,null,item.id);")
  && scene.includes("去唔到"));
check("A* unchanged: 0.5m grid, no corner cutting, no wall fallback",
  scene.includes("blocked[cz2*cols+nx]||blocked[nz*cols+cx2]")
  && scene.includes("unreachable: no wall-clipping fallback"));
check("door waypoints still spliced",
  scene.includes("a.queue=doorPlanInsert([from].concat(filtered),colliders,a).slice(1);"));

// Leo 2026-12-31 follow-up: future chairs must be included
// automatically — candidate scan is live over bmItems, no fixed
// count. Run usableSpots/pickSpots/meetingSpots/itemSpotsFor for
// real with stubs, then add chairs and assert they appear.
function extractFn(name){
  const st=scene.indexOf(`function ${name}(`);
  let d=0,en=-1;
  for(let i=scene.indexOf("{",st);i<scene.length;i++){
    if(scene[i]==="{")d++;else if(scene[i]==="}"&&--d===0){en=i+1;break;}
  }
  if(st<0||en<=st)throw new Error(name+" missing");
  return scene.slice(st,en);
}
const stubs=`
var bmItems=[],seatLocks={};
var USABLE_KINDS={chair:1,cat_chair:1,armchair:1,bench:1,sofa:1,table:1,desk:1,workstation:1,pc_desk:1};
function actorOf(){return{g:{position:{x:0,z:0}}};}
function isSeatKind(k){return['chair','cat_chair','armchair','bench','sofa'].indexOf(k)>=0;}
function ownerOfCached(){return null;}
function playerSeatOwner(){return null;}
function seatZoneOwner(){return null;}
function seatZoneName(){return '';}
function seatSlotCount(i){return i.slots||1;}
function seatKeyOf(i,s){return i.id+':'+s;}
function canSitOn(){return true;}
function currentZoneOf(){return '';}
function seatScore(o){return o.dist;}
function spotForItem(item,who,slot){return{x:item.x,z:item.z,sitting:isSeatKind(item.kind),
  itemId:item.id,label:item.label,use:item.kind,key:item.id+':'+slot};}
`;
const api=new Function(stubs
  +extractFn("usableSpots")+extractFn("pickSpots")
  +extractFn("meetingSpots")+extractFn("itemSpotsFor")
  +`return{setItems:function(v){bmItems=v;},
    meetingSpots:meetingSpots,itemSpotsFor:itemSpotsFor};`)();
const mkChair=(id,x,z,label)=>({id,kind:'chair',x,z,label:label||'會議椅'});
let items=[mkChair('m1',-20,5),mkChair('m2',-20,7),mkChair('m3',-18,6)];
api.setItems(items);
check("meeting candidates = all current meeting chairs",
  api.meetingSpots('coo').length===3);
items.push(mkChair('m-new',-19,4,'會議新加椅'));
check("newly added meeting chair auto-included",
  api.meetingSpots('coo').some(s=>s.itemId==='m-new')
  &&api.meetingSpots('coo').length===4);
for(let i=0;i<46;i++)items.push(mkChair('mx'+i,-30+i,10));
check("no candidate cap (50 chairs all returned)",
  api.meetingSpots('coo').length===50,
  String(api.meetingSpots('coo').length));
const table={id:'t1',kind:'table',x:0,z:0,label:'會議枱'};
let near=[table,mkChair('n1',1,0,'椅'),mkChair('n2',-1,0,'椅')];
api.setItems(near);
check("table candidates = neighbouring chairs + stand",
  api.itemSpotsFor('coo',table).length===3);
near.push(mkChair('n-new',0,1,'新椅'));
check("new chair beside table auto-included",
  api.itemSpotsFor('coo',table).some(s=>s.itemId==='n-new')
  &&api.itemSpotsFor('coo',table).length===4);
check("candidate scan is live bmItems, no slice/limit",
  extractFn("usableSpots").includes("bmItems.forEach")
  &&!extractFn("pickSpots").includes(".slice(")
  &&!extractFn("meetingSpots").includes(".slice(")
  &&!extractFn("itemSpotsFor").includes(".slice(")
  &&scene.includes("for(var si=0;si<spots.length;si++)"));
if(failures){console.error(`${failures} failed`);process.exit(1);}
console.log("call-to-seat checks: all pass");
