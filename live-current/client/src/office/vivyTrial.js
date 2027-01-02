// Pre-skinned Vivy trial with bounded secondary bone animation.
// Uses the same named joint topology and seat IK as dynamic office employees.
import {createStaffSeatPose} from './staffSeatPose.js';
import {createVivySurface} from './vivySurface.js';
import {createVivySecondary} from './vivySecondary.js';
export const TRIAL_LOOKS=Object.freeze(['vivyNew','vivyNewLite']);
export function isVivyTrial(id){return TRIAL_LOOKS.includes(id);}
export function trialLookAllowed(role,id){return !isVivyTrial(id)||role==='vivy';}
export function createVivyTrial(T,model,rig,options={}){
  if(!rig.valid||rig.skinJointCount!==32)throw Error('新 Vivy 骨架唔完整');
  const root=new T.Group();root.add(model);
  const solver=createStaffSeatPose(T,model,rig),bones=rig.bones,rest=solver.rest;
  const calibration=solver.solve({seatTop:.54,work:false});
  const secondary=createVivySecondary(T,model);
  const euler=new T.Euler(),temp=new T.Quaternion(),goal=new T.Quaternion();
  const xAxis=new T.Vector3(1,0,0);
  let seatKey='',solution=calibration,gait=0;
  // Sample the actual shoe soles once in bind pose. The four foot-local
  // markers stabilize contact without traversing the whole skin each frame.
  const markers=[];root.updateMatrixWorld(true);
  for(const side of ['L','R']){
    const bone=bones['foot_'+side],candidates=[];
    model.traverse(mesh=>{
      if(!mesh.isSkinnedMesh)return;
      const si=mesh.geometry.attributes.skinIndex,sw=mesh.geometry.attributes.skinWeight;
      const idx=mesh.skeleton.bones.indexOf(bone);
      for(let i=0;i<si.count;i++){
        let w=0;for(let k=0;k<4;k++)if(si.array[i*4+k]===idx)w+=sw.array[i*4+k];
        if(w<.75)continue;
        const p=mesh.getVertexPosition(i,new T.Vector3()).applyMatrix4(mesh.matrixWorld);
        const local=root.worldToLocal(p.clone());
        if(local.y<.035)candidates.push({p:bone.worldToLocal(p),y:local.y,z:local.z});
      }
    });
    if(candidates.length){
      candidates.sort((a,b)=>a.y-b.y);const bottom=candidates[0].y;
      const flat=candidates.filter(v=>v.y<bottom+.012).sort((a,b)=>a.z-b.z);
      for(const v of [flat[0],candidates[0],flat.at(-1)])if(v)markers.push({bone,p:v.p});
    }
  }
  const footPoint=new T.Vector3();
  const surface=createVivySurface(T,model,root,rig,options);
  let waveBlend=0,reachBlend=0;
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
    const t=input.t||0,amp=input.reduced?.35:1,phase=input.phase||0;
    const desired=input.moving?1:0;
    gait=snap?desired:gait+(desired-gait)*(1-Math.exp(-Math.min(.1,Math.max(0,dt))*10));
    const step=Math.sin(phase)*amp*gait,cycle=Math.cos(phase)*amp*gait;
    const heelLift=Math.pow(Math.max(0,Math.sin(phase*2)),2)*gait*amp;
    const sb=Math.max(0,Math.min(1,input.sitBlend||0));
    const sitting=sb>.001;
    const sol=sitting?seat(input.seatTop??.54,input.deskTarget,!!input.atDesk):solution;
    const breath=(Math.sin(t*1.65)+.18*Math.sin(t*3.3+.4))*amp,look=Math.sin(t*.52)*amp;
    const angles={spine:[-.008*breath,.012*step,-.018*cycle],chest:[.017*breath+.035*gait,step*.065,.018*cycle],
      neck:[-.012*breath,look*.025,0],head:[.015*Math.sin(t*.8)*amp,look*.075,-.012*cycle],hips:[.012*cycle,-step*.055,.026*cycle]};
    for(const [side,s] of [['L',1],['R',-1]]){
      // This rig's left is +X, unlike old Vivy. Hang from measured T pose.
      angles['upperArm_'+side]=[.0,0,-s*1.36];
      angles['foreArm_'+side]=[0,-s*.06,-s*.11];
      const swing=Math.max(0,s*step),heel=Math.max(0,-s*cycle);
      angles['thigh_'+side]=[-s*step*.40+.025*heelLift,0,s*.008*gait];
      angles['shin_'+side]=[.055*gait+.52*swing+.06*heelLift,0,0];
      angles['foot_'+side]=[-.14*s*step+.11*heel-.15*swing,0,0];
      angles['hand_'+side]=[.025*s*cycle,0,-s*(.035+.04*gait)];
      angles['fingers_'+side]=[.045+.025*breath,0,0];
      angles['fingers2_'+side]=[.035,0,0];
    }
    const wTarget=!sitting&&input.waving?1:0;
    waveBlend=snap?wTarget:waveBlend+(wTarget-waveBlend)*(1-Math.exp(-Math.max(0,Math.min(.1,dt))*7));
    const wave=waveBlend;
    if(wave){
      angles.upperArm_R=[-.18*wave,.06*wave,1.36-1.71*wave];
      angles.foreArm_R=[-.08*wave,.06+.04*wave,.11+wave*(-.96+Math.sin(t*7)*.20*amp)];
      angles.hand_R=[.12*wave,.06*wave,.12*Math.sin(t*7+.6)*amp*wave];
      angles.head=[-.025*wave,.10*wave,.04*wave];
    }
    const rTarget=sitting?0:Math.max(0,Math.min(1,input.doorReach||0));
    reachBlend=snap?rTarget:reachBlend+(rTarget-reachBlend)*(1-Math.exp(-Math.max(0,Math.min(.1,dt))*12));
    const reach=reachBlend;
    if(reach){
      angles.upperArm_R=[-.85*reach,0,1.36-.12*reach];
      angles.foreArm_R=[-.28*reach,-.06,.11];
      angles.hand_R=[-.10*reach,.06*reach,0];
    }
    for(const [n,q] of Object.entries(rest)){
      goal.copy(q);
      const a=angles[n];
      if(a)goal.multiply(temp.setFromEuler(euler.set(...a)));
      if(gait>.001&&n.startsWith('upperArm_')){
        const s=n.endsWith('_L')?1:-1;
        if(n!=='upperArm_R'||(!wave&&!reach))goal.premultiply(temp.setFromAxisAngle(xAxis,s*step*.24));
      }
      if(sitting&&sol.pose[n])goal.slerp(sol.pose[n],sb);
      if(sitting&&sol.typing&&sb>.97){
        const side=n.endsWith('_L')?1:-1,activity=input.deskActivity||'burst';
        const typing=activity==='burst'?1:activity==='mouse'?(side===-1?.30:.08):activity==='think'?.02:.35;
        const pulse=Math.pow(Math.max(0,Math.sin(t*11+side*1.4)+.32*Math.sin(t*19+side)),2)*typing*amp;
        if(n.startsWith('fingers_')||n.startsWith('fingers2_'))goal.multiply(temp.setFromAxisAngle(xAxis,.027*pulse));
        if(n.startsWith('hand_'))goal.multiply(temp.setFromAxisAngle(xAxis,.012*pulse));
      }
      if(snap)bones[n].quaternion.copy(goal);else bones[n].quaternion.slerp(goal,Math.min(1,dt*12));
    }
    secondary.tick(input,dt);
    let groundY=0;
    if(!sitting&&gait>.005&&markers.length){
      root.updateMatrixWorld(true);let lowest=Infinity;
      for(const m of markers){footPoint.copy(m.p);m.bone.localToWorld(footPoint);root.worldToLocal(footPoint);lowest=Math.min(lowest,footPoint.y);}
      groundY=Math.max(-.055,Math.min(.09,-lowest))*Math.min(1,gait*4);
    }
    const rootY=sitting?sol.lift*sb:groundY;
    surface.tick(input,dt,rootY,snap);
    return {rootY,typing:sitting&&sol.typing&&sb>.97};
  }
  tick({},0,true);
  return {root,tick,secondary,surface,dispose:()=>surface.dispose(),footMarkers:markers.length,seatContact:{buttY:calibration.contact.buttY,forward:.06,source:'trial-mesh',samples:calibration.contact.samples}};
}
