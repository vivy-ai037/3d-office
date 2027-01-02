// Canonical-joint, rest-pose-aware seat solver. No Euler-angle assumptions
// about the imported rig. Targets are in avatar parent metres (+Z forward).
export function createStaffSeatPose(T,model,rig){
  if(!rig.valid)return null;
  const root=model.parent,b=rig.bones,rest={};
  for(const [name,bone] of Object.entries(b))if(bone)rest[name]=bone.quaternion.clone();
  const v=()=>new T.Vector3(),q=()=>new T.Quaternion();
  const local=name=>root.worldToLocal(b[name].getWorldPosition(v()));
  const restore=()=>{for(const [name,quat] of Object.entries(rest))b[name].quaternion.copy(quat);model.position.y=0;root.updateMatrixWorld(true);};
  // Rotate a joint's existing child direction towards a root-local direction.
  function aim(name,child,direction){
    const a=b[name],c=b[child],parent=a.parent;
    root.updateMatrixWorld(true);
    const origin=a.getWorldPosition(v()),current=c.getWorldPosition(v()).sub(origin).normalize();
    const desired=direction.clone().transformDirection(root.matrixWorld);
    const inverse=parent.getWorldQuaternion(q()).invert();
    const swing=q().setFromUnitVectors(current.applyQuaternion(inverse),desired.applyQuaternion(inverse));
    a.quaternion.premultiply(swing);root.updateMatrixWorld(true);
  }
  const keepWorld=(name,quat)=>{
    const bone=b[name];bone.quaternion.copy(bone.parent.getWorldQuaternion(q()).invert().multiply(quat));
    root.updateMatrixWorld(true);
  };
  function twoBone(upper,lower,end,target,pole){
    const a=local(upper),m=local(lower),e=local(end),l1=a.distanceTo(m),l2=m.distanceTo(e);
    const axis=target.clone().sub(a);let dist=axis.length();if(dist<1e-5||l1<1e-5||l2<1e-5)return;
    axis.divideScalar(dist);
    dist=Math.max(Math.abs(l1-l2)+.001,Math.min(l1+l2-.002,dist));
    const along=(l1*l1-l2*l2+dist*dist)/(2*dist);
    const h=Math.sqrt(Math.max(0,l1*l1-along*along));
    const bend=pole.clone().addScaledVector(axis,-pole.dot(axis));
    if(bend.lengthSq()<1e-6)bend.set(1,0,0).addScaledVector(axis,-axis.x);
    if(bend.lengthSq()<1e-6)bend.set(0,1,0).addScaledVector(axis,-axis.y);
    bend.normalize();
    const joint=a.clone().addScaledVector(axis,along).addScaledVector(bend,h);
    const reached=a.clone().addScaledVector(axis,dist);
    aim(upper,lower,joint.clone().sub(a));aim(lower,end,reached.clone().sub(joint));
  }
  let contact;
  function calibrate(){
    const hip=local('hips'),ys=[];
    model.traverse(mesh=>{
      if(!mesh.isSkinnedMesh)return;
      const idx=mesh.geometry.attributes.skinIndex,w=mesh.geometry.attributes.skinWeight;
      if(!idx||!w)return;
      const pelvis=mesh.skeleton.bones.indexOf(b.hips),p=v(),stride=Math.max(1,Math.floor(idx.count/9000));
      for(let i=0;i<idx.count;i+=stride){
        let weight=0;for(let k=0;k<4;k++)if(idx.array[i*4+k]===pelvis)weight+=w.array[i*4+k];
        if(weight<.35)continue;
        mesh.getVertexPosition(i,p).applyMatrix4(mesh.matrixWorld);root.worldToLocal(p);
        if(Math.abs(p.x-hip.x)<.19&&p.z>hip.z-.19&&p.z<hip.z+.04&&p.y>hip.y-.20&&p.y<hip.y+.015)ys.push(p.y);
      }
    });
    ys.sort((a,b)=>a-b);
    return {buttY:ys.length>=8?Math.max(hip.y-.15,Math.min(hip.y-.055,ys[Math.floor(ys.length*.12)])):hip.y-.10,samples:ys.length};
  }
  function solve({seatTop=.54,deskTarget=null,work=false}={}){
    restore();
    for(const s of ['L','R']){
      const side=s==='L'?1:-1,thigh='thigh_'+s,shin='shin_'+s,foot='foot_'+s;
      const shoe=b[foot].getWorldQuaternion(q());
      // Keep thighs supported and below the hips; no bone scaling or
      // pelvis sinking to force short stylized shins onto the floor.
      aim(thigh,shin,v().set(side*.04,-.34,.94));
      aim(shin,foot,v().set(0,-.98,-.17));
      keepWorld(foot,shoe);
    }
    contact??=calibrate();
    const lift=seatTop-contact.buttY;
    let typing=!!(work&&deskTarget);
    const leanNames=['spine','chest'],leanRest=Object.fromEntries(leanNames.filter(n=>b[n]).map(n=>[n,b[n].quaternion.clone()]));
    if(typing&&deskTarget.z<.58){
      for(const n of leanNames){
        if(!b[n])continue;
        const axis=v().set(1,0,0).transformDirection(root.matrixWorld).applyQuaternion(b[n].getWorldQuaternion(q()).invert());
        b[n].quaternion.multiply(q().setFromAxisAngle(axis,n==='spine'?.10:.055));
        root.updateMatrixWorld(true);
      }
    }
    for(const s of ['L','R']){
      const upper='upperArm_'+s,lower='foreArm_'+s,hand='hand_'+s,side=s==='L'?1:-1;
      if(typing){
        const shoulder=local(upper),length=shoulder.distanceTo(local(lower))+local(lower).distanceTo(local(hand));
        const target=v().set(deskTarget.x+side*.11,deskTarget.y-lift,deskTarget.z-.075);
        if(target.distanceTo(shoulder)>length+.035||target.z<shoulder.z)typing=false;
      }
    }
    if(!typing){
      for(const [n,quat] of Object.entries(leanRest))b[n].quaternion.copy(quat);
      root.updateMatrixWorld(true);
    }
    for(const s of ['L','R']){
      const side=s==='L'?1:-1,upper='upperArm_'+s,lower='foreArm_'+s,hand='hand_'+s;
      const fingers='fingers_'+s;
      const hip=local('hips');
      const desired=typing?v().set(deskTarget.x+side*.11,deskTarget.y-lift,deskTarget.z-.075)
        :v().set(hip.x+side*.14,hip.y+.03,hip.z+.23);
      // Clamp unreachable keyboards to the model's actual arm length.
      twoBone(upper,lower,hand,desired,v().set(side*.40,-1,-.12));
      if(b[fingers]&&local(fingers).distanceTo(local(hand))>.005)aim(hand,fingers,v().set(0,typing?-.16:-.30,1));
    }
    // Small head tilt towards the work surface using its rest-local axis.
    if(work){const axis=v().set(1,0,0).transformDirection(root.matrixWorld).applyQuaternion(b.head.getWorldQuaternion(q()).invert());b.head.quaternion.multiply(q().setFromAxisAngle(axis,.09));}
    const pose=Object.fromEntries(Object.entries(rest).map(([n])=>[n,b[n].quaternion.clone()]));
    const hands=['L','R'].map(s=>local('hand_'+s).add(v().set(0,lift,0)));
    restore();return {pose,lift,contact,hands,typing};
  }
  return {solve,rest};
}
