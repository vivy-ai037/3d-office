// Local simulation, no periodic DB writes. Persisted x/z remains the explicit
// spawn/command target; autonomous motions never overwrite a player's command.
export function staffHash(id){
  let h=2166136261;
  for(const c of String(id)){h^=c.charCodeAt(0);h=Math.imul(h,16777619);}
  return h>>>0;
}
export function firstDeparture(id){return 1500+staffHash(id)%5500;}
export function staffEpisode(id,index){
  const h=staffHash(id+':'+index);
  // Mostly visit work areas; occasional pantry, lounge and toilet visits.
  const kind=index===0?'work':(['work','work','pantry','work','rest','toilet'][h%6]);
  return {kind,waitMs:kind==='work'?120000+h%120000:kind==='toilet'?15000+h%15000:25000+h%25000};
}
export function planStaffTrip({from,episode,candidates,occupied,route,valid,available=()=>true,reserve=()=>true,offset=0}){
  const byDistance=(a,b)=>Math.hypot(a.x-from[0],a.z-from[1])-Math.hypot(b.x-from[0],b.z-from[1]);
  const eligible=candidates.filter(c=>(c.seat||Math.hypot(c.x-from[0],c.z-from[1])>1.1)&&available(c)&&valid(c.x,c.z)&&
    !occupied.some(p=>Math.hypot(c.x-p[0],c.z-p[1])<.85));
  const sorted=eligible.filter(c=>c.kind===episode.kind).sort(byDistance);
  const i=sorted.length?offset%sorted.length:0,preferred=sorted.slice(i).concat(sorted.slice(0,i));
  const alternate=eligible.filter(c=>c.kind!==episode.kind).sort(byDistance);
  // Reserve a route attempt for a nearby fallback; otherwise four
  // unreachable desks behind a wall can starve a perfectly open aisle.
  const list=alternate.length?[...preferred.slice(0,3),...alternate,...preferred.slice(3)]:preferred;
  // Bound A* attempts; don't let one stuck character monopolize the frame.
  for(const goal of list.slice(0,4)){
    const path=route(from,[goal.x,goal.z]);
    if((path?.length||Math.hypot(goal.x-from[0],goal.z-from[1])<.055)&&reserve(goal))return {goal,path:path?.length?path:[],waitMs:goal.kind===episode.kind?episode.waitMs:goal.kind==='work'?120000:goal.kind==='rest'?25000:8000};
  }
  return null;
}
export function staffRenderPolicy(distance,tier,current='standard',model='male'){
  const cut=(tier==='efficient'?11:tier==='balanced'?18:23)+(model==='female'?5:0);
  // Hysteresis prevents constant GLB swaps when orbiting at the threshold.
  const lite=current==='lite'?distance>cut-3:distance>cut+3;
  return {lod:lite?'lite':'standard',poseHz:distance<12?30:distance<26?15:6,
    label:distance<48};
}
