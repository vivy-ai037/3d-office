// Shared lifecycle, separate from renderer and persistence.
export const staffSeatKinds=new Set(['chair','cat_chair','armchair','sofa','bench']);
export const staffDeskKinds=new Set(['desk','workstation','pc_desk']);
export function staffSeatSignature(item,desk){
  const key=i=>i?[i.id,i.kind,i.x,i.z,i.w,i.d,i.rot||0,!!i.hidden,i.seatOwner||''].join('|'):'';
  return key(item)+'::'+key(desk);
}
export function seatBlend(t){t=Math.max(0,Math.min(1,t));return t*t*(3-2*t);}
export function seatTransition(from,to,dt,duration=.65){
  const t=Math.min(1,(from.t||0)+dt/duration),e=seatBlend(t),turn=seatBlend(Math.min(1,t/.45));
  const dy=Math.atan2(Math.sin(to.yaw-from.yaw),Math.cos(to.yaw-from.yaw));
  return {t,x:from.x+(to.x-from.x)*e,z:from.z+(to.z-from.z)*e,yaw:from.yaw+dy*turn,blend:from.blend+(to.blend-from.blend)*e};
}
