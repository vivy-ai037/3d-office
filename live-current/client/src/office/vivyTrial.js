// Optional pre-skinned Vivy trial; no legacy T-pose rebinding or cloth simulation.
// Uses the same named joint topology and seat IK as dynamic office employees.
import {createStaffSeatPose} from './staffSeatPose.js';
export const TRIAL_LOOKS=Object.freeze(['vivyNew','vivyNewLite']);
export function isVivyTrial(id){return TRIAL_LOOKS.includes(id);}
export function trialLookAllowed(role,id){return !isVivyTrial(id)||role==='vivy';}
export function createVivyTrial(T,model,rig){
  if(!rig.valid||rig.skinJointCount!==23)throw Error('新 Vivy 骨架唔完整');
  const root=new T.Group();root.add(model);
  const solver=createStaffSeatPose(T,model,rig),bones=rig.bones,rest=solver.rest;
  const calibration=solver.solve({seatTop:.54,work:false});
  const euler=new T.Euler(),temp=new T.Quaternion(),goal=new T.Quaternion();
  const xAxis=new T.Vector3(1,0,0);
  let seatKey='',solution=calibration;
  // Solver measures relative to root, independent of the world actor's yaw.
  function seat(seatTop,deskTarget,work){
    const key=JSON.stringify([seatTop,deskTarget?.x,deskTarget?.y,deskTarget?.z,work]);
    if(seatKey===key)return solution;
    const prior=Object.entries(rest).map(([n])=>[n,bones[n].quaternion.clone()]);
    solution=solver.solve({seatTop,deskTarget,work});
    for(const [n,q] of prior)bones[n].quaternion.copy(q);
    root.updateMatrixWorld(true);seatKey=key;
    return solution;
  }
  function tick(input,dt,snap=false){
    const t=input.t||0,amp=input.reduced?.35:1,step=input.moving?Math.sin(input.phase||0)*amp:0;
    const sb=Math.max(0,Math.min(1,input.sitBlend||0));
    const sitting=sb>.001;
    const sol=sitting?seat(input.seatTop??.54,input.deskTarget,!!input.atDesk):solution;
    const angles={chest:[.020*Math.sin(t*1.8)*amp,step*.035,0],head:[0,.06*Math.sin(t*.6)*amp,0],hips:[0,-step*.045,0]};
    for(const [side,s] of [['L',1],['R',-1]]){
      // This rig's left is +X, unlike old Vivy. Hang from measured T pose.
      angles['upperArm_'+side]=[.0,0,-s*1.36];
      angles['foreArm_'+side]=[0,-s*.06,-s*.11];
      angles['thigh_'+side]=[-s*step*.39,0,0];
      angles['shin_'+side]=[input.moving?(.10+.32*Math.max(0,s*step))*amp:0,0,0];
      angles['foot_'+side]=[s*step*.10,0,0];
    }
    const wave=!sitting&&input.waving?1:0;
    if(wave){
      angles.upperArm_R=[-.18,0,-.35];
      angles.foreArm_R=[0,.10,-.85+Math.sin(t*8)*.24*amp];
    }
    const reach=sitting?0:Math.max(0,Math.min(1,input.doorReach||0));
    if(reach){
      angles.upperArm_R=[-.85*reach,0,1.36-.12*reach];
      angles.foreArm_R=[-.22*reach,-.06,.11];
    }
    for(const [n,q] of Object.entries(rest)){
      goal.copy(q);
      const a=angles[n];
      if(a)goal.multiply(temp.setFromEuler(euler.set(...a)));
      if(input.moving&&n.startsWith('upperArm_')){
        const s=n.endsWith('_L')?1:-1;
        if(n!=='upperArm_R'||(!wave&&!reach))goal.premultiply(temp.setFromAxisAngle(xAxis,s*step*.24));
      }
      if(sitting&&sol.pose[n])goal.slerp(sol.pose[n],sb);
      if(sitting&&sol.typing&&sb>.97&&n.startsWith('fingers_'))
        goal.multiply(temp.setFromAxisAngle(xAxis,.035*Math.sin(t*9+(n.endsWith('_L')?0:1))*amp));
      if(snap)bones[n].quaternion.copy(goal);else bones[n].quaternion.slerp(goal,Math.min(1,dt*12));
    }
    return {rootY:sitting?sol.lift*sb:input.moving?Math.abs(step)*.025:0,typing:sitting&&sol.typing&&sb>.97};
  }
  tick({},0,true);
  return {root,tick,seatContact:{buttY:calibration.contact.buttY,forward:.06,source:'trial-mesh',samples:calibration.contact.samples}};
}
