// Calibrated against the actual standard/lite GLB vertex bounds. Desk
// coordinates: +Z is the chair side. Armrest front = 0.229m; desk
// front = 0.46/0.46/0.50m. Leave armrests in front of the desktop.
// keyboard is the near rows (not the visual centre), with wrist clearance.
export const WORKSTATION_ANCHORS=Object.freeze({
  workstation:{keyboard:{x:-.02,y:.692,z:.255},monitor:{x:.14,y:1.10,z:-.238},parking:{x:-.075,z:.72},front:.46},
  pc_desk:{keyboard:{x:.16,y:.816,z:.30},monitor:{x:.20,y:1.20,z:-.237},parking:{x:.04,z:.72},front:.46},
  desk:{keyboard:{x:-.24,y:.949,z:.21},monitor:{x:-.22,y:1.235,z:-.218},parking:{x:-.24,z:.76},front:.50}
});
const rad=r=>(r||0)*Math.PI/180;
export function worldPoint(item,x,z){
  const t=rad(item.rot),c=Math.cos(t),s=Math.sin(t);
  return {x:item.x+x*c+z*s,z:item.z-x*s+z*c};
}
export function localPoint(item,x,z){
  const t=rad(item.rot),c=Math.cos(t),s=Math.sin(t),dx=x-item.x,dz=z-item.z;
  return {x:dx*c-dz*s,z:dx*s+dz*c};
}
export function keyboardAt(desk,seat){
  const a=WORKSTATION_ANCHORS[desk.kind];if(!a||desk.exist)return null;
  const p=worldPoint(desk,a.keyboard.x,a.keyboard.z),dx=p.x-seat.x,dz=p.z-seat.z;
  const c=Math.cos(seat.faceYaw),s=Math.sin(seat.faceYaw);
  return {x:dx*c-dz*s,y:a.keyboard.y,z:dx*s+dz*c};
}
// Separating-axis rectangle test, respecting rotations and actual clearances.
export function overlapsRect(a,b){
  const axes=r=>{const t=rad(r);return [[Math.cos(t),-Math.sin(t)],[Math.sin(t),Math.cos(t)]];};
  const aa=axes(a.rot),bb=axes(b.rot),dot=(u,v)=>u[0]*v[0]+u[1]*v[1],d=[b.x-a.x,b.z-a.z];
  const radius=(o,ax,axis)=>Math.abs(dot(ax[0],axis))*o.w/2+Math.abs(dot(ax[1],axis))*o.d/2;
  return [...aa,...bb].every(axis=>Math.abs(dot(d,axis))<radius(a,aa,axis)+radius(b,bb,axis)-.001);
}
export function dockSweepClear(dock,colliders){
  return !colliders.some(c=>c.id!==dock.chairId&&c.id!==dock.deskId&&c.id!==dock.sweep.id&&overlapsRect(dock.sweep,c));
}
// Only calibrated office-chair assets use docking. Built-in procedural
// furniture, lounges and sideways/backwards desks retain ordinary seating.
export function workstationDock(chair,desk,spot,colliders=[]){
  const a=WORKSTATION_ANCHORS[desk?.kind];if(!a||chair.kind!=='chair'||chair.exist||desk.exist)return null;
  const start=localPoint(desk,chair.x,chair.z);
  const facing=Math.cos(spot.faceYaw-(rad(desk.rot)+Math.PI));
  if(facing<.98||start.z<.64||start.z>2.15||Math.abs(start.x-a.parking.x)>.62)return null;
  // Never pull a chair away from the desk when already closer.
  const targetZ=Math.min(start.z,a.parking.z);
  if(targetZ<a.front+.229+.02)return null;
  const target=worldPoint(desk,a.parking.x,targetZ),dx=target.x-chair.x,dz=target.z-chair.z;
  if(Math.hypot(dx,dz)>1.38)return null;
  const mid=worldPoint(desk,(start.x+a.parking.x)/2,(start.z+targetZ)/2+.025);
  const sweep={id:'staff-dock:'+spot.key,x:mid.x,z:mid.z,rot:desk.rot||0,
    w:.77+Math.abs(start.x-a.parking.x),d:.84+Math.abs(start.z-targetZ)};
  const dock={chairId:chair.id,deskId:desk.id,dx,dz,sweep,seat:{...spot,x:spot.x+dx,z:spot.z+dz}};
  dock.keyboard=keyboardAt(desk,dock.seat);
  return dockSweepClear(dock,colliders)?dock:null;
}
