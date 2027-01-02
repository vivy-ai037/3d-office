// Small, bounded spring-bone simulation. The nine joints are donor-relative:
// zero rotations reproduce the original skin. No per-vertex cloth solver.
export const SECONDARY_BONES=Object.freeze({
  hairHead:[.045,14,1.0],hairUpper:[.10,11,.85],hairLower:[.17,8,.76],
  hairSide_L:[.12,10,.79],hairSide_R:[.12,10,.79],
  skirtFront:[.055,14,.90],skirtBack:[.055,14,.90],
  skirtThigh_L:[.075,13,.85],skirtThigh_R:[.075,13,.85]
});
const clamp=(v,a,b)=>Math.min(b,Math.max(a,v));
const wrap=a=>Math.atan2(Math.sin(a),Math.cos(a));
export function createVivySecondary(T,model){
  const springs=Object.entries(SECONDARY_BONES).map(([name,[limit,freq,damping]])=>{
    const bone=model.getObjectByName(name);
    if(!bone?.isBone)throw Error('缺少次級骨架 '+name);
    return {name,bone,rest:bone.quaternion.clone(),limit,freq,damping,x:0,z:0,vx:0,vz:0};
  });
  let previous=null,forward=0,sideways=0,turn=0;
  const q=new T.Quaternion(),e=new T.Euler();
  function reset(){
    previous=null;forward=sideways=turn=0;
    for(const s of springs){s.x=s.z=s.vx=s.vz=0;s.bone.quaternion.copy(s.rest);}
  }
  function tick(input,dt){
    if(!Number.isFinite(dt)||dt<0||dt>.22){reset();return;}
    const elapsed=Math.min(dt,.10),p=input.position;
    let accel=0,lateral=0,angular=0;
    if(p&&Number.isFinite(p.x+p.z+p.yaw)&&previous&&elapsed>0){
      const dx=p.x-previous.x,dz=p.z-previous.z;
      if(Math.hypot(dx,dz)>1.8){reset();}
      else{
        const s=Math.sin(p.yaw),c=Math.cos(p.yaw);
        const f=clamp((dx*s+dz*c)/elapsed,-3,3),side=clamp((dx*c-dz*s)/elapsed,-3,3);
        const smooth=1-Math.exp(-elapsed*10);
        accel=clamp((f-forward)/Math.max(elapsed,.016),-12,12);
        lateral=clamp((side-sideways)/Math.max(elapsed,.016),-12,12);
        forward+=(f-forward)*smooth;sideways+=(side-sideways)*smooth;
        angular=clamp(wrap(p.yaw-previous.yaw)/elapsed,-5,5);turn+=(angular-turn)*smooth;
      }
    }
    previous=p?{...p}:null;
    const a=input.reduced?.22:1,walk=input.moving?1:0,seat=clamp(input.sitBlend||0,0,1);
    const phase=input.phase||0,t=input.t||0;
    const steps=Math.max(1,Math.ceil(elapsed*120)),h=elapsed/steps;
    for(const s of springs){
      const hair=s.name.startsWith('hair'),sign=s.name.endsWith('_L')?1:s.name.endsWith('_R')?-1:0;
      const gate=a*(hair?1-seat*.88:Math.pow(1-seat,3));
      // Acceleration + angular momentum, a little rhythmic follow-through.
      // Hair is restrained near the scalp; skirt is restrained at the waist.
      const f=hair?.020*forward+.006*accel:.009*forward+.003*accel;
      const z=hair?-.012*turn-.005*lateral:-.007*turn-.002*lateral;
      const tx=clamp(gate*(f+walk*Math.sin(phase-.7+sign*.3)*(hair?.033:.020)+Math.sin(t*1.7)*.008),-s.limit,s.limit);
      const tz=clamp(gate*(z+walk*Math.cos(phase-.6+sign*.45)*(hair?.025:.025)), -s.limit,s.limit);
      for(let i=0;i<steps;i++){
        const k=s.freq*s.freq,d=2*s.damping*s.freq;
        s.vx+=(k*(tx-s.x)-d*s.vx)*h;s.vz+=(k*(tz-s.z)-d*s.vz)*h;
        s.x=clamp(s.x+s.vx*h,-s.limit,s.limit);s.z=clamp(s.z+s.vz*h,-s.limit,s.limit);
      }
      // Rapidly neutralize skirt whilst seated to avoid chair/thigh clipping.
      const contact=hair?1-seat*.7:1-seat;
      s.bone.quaternion.copy(s.rest).multiply(q.setFromEuler(e.set(s.x*contact,0,s.z*contact)));
    }
  }
  function stats(){return springs.map(s=>({name:s.name,x:s.x,z:s.z,limit:s.limit}));}
  return {tick,reset,stats,count:springs.length};
}
