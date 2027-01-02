// Vivy assets are T-posed meshes with translation-only bind joints.
// Build swing rotations from world/model-space segment directions instead
// of copying Euler twists from a different character's authored arm rig.
export function vivySeatPose(T,joints,input,hangAngles){
  const sb=Math.max(0,Math.min(1,input.sitBlend??1));
  const poseKind=input.seatPose||(input.atDesk?'desk':'leisure');
  const quats={},world={},parents={hips:null,spine:'hips',chest:'spine',neck:'chest',head:'neck'};
  for(const s of ['L','R']){
    parents['shoulder_'+s]='chest';parents['upperArm_'+s]='shoulder_'+s;parents['foreArm_'+s]='upperArm_'+s;parents['hand_'+s]='foreArm_'+s;
    parents['thigh_'+s]='hips';parents['shin_'+s]='thigh_'+s;parents['foot_'+s]='shin_'+s;
  }
  const qEuler=(x=0,y=0,z=0)=>new T.Quaternion().setFromEuler(new T.Euler(x,y,z));
  const identity=()=>new T.Quaternion();
  function put(name,q){
    quats[name]=q;
    world[name]=(parents[name]?world[parents[name]].clone():identity()).multiply(q);
  }
  function direction(name,child,target){
    const a=joints[name],b=joints[child];
    const rest=new T.Vector3(b.x-a.x,b.y-a.y,b.z-a.z).normalize();
    const inverse=world[parents[name]].clone().invert();
    const d=new T.Vector3(...target).normalize().applyQuaternion(inverse);
    put(name,new T.Quaternion().setFromUnitVectors(rest,d));
  }
  put('hips',identity());
  put('spine',qEuler(poseKind==='desk'?.035:.01));
  put('chest',qEuler(poseKind==='desk'?.025:0));
  put('neck',identity());
  put('head',qEuler(poseKind==='desk'?.05:.01,input.deskActivity==='think'?.08:0));
  for(const s of ['L','R']){
    const sign=s==='L'?-1:1;
    put('shoulder_'+s,identity());
    direction('upperArm_'+s,'foreArm_'+s,[sign*.10,poseKind==='desk'?-.76:-.94,poseKind==='desk'?.65:.28]);
    const micro=poseKind==='desk'&&input.deskActivity!=='think'?Math.sin((input.t||0)*5+(sign>0?1:0))*.025:0;
    direction('foreArm_'+s,'hand_'+s,[-sign*.14,poseKind==='desk'?.30+micro:-.33,.96]);
    put('hand_'+s,identity());
    direction('thigh_'+s,'shin_'+s,[sign*.06,-.48,.88]);
    direction('shin_'+s,'foot_'+s,[sign*.015,-.99,-.10]);
    // Shoes stay level, independent of knee bend.
    put('foot_'+s,world['shin_'+s].clone().invert());
  }
  const angles={};
  for(const [name,q] of Object.entries(quats)){
    const h=hangAngles[name]||[0,0,0];
    const blended=qEuler(...h).slerp(q,sb);
    const e=new T.Euler().setFromQuaternion(blended);
    angles[name]=[e.x,e.y,e.z];
  }
  return {angles,rootY:(input.seatLift||0)*sb};
}
// Estimate contact from a narrow, hip-weighted rear pelvis sample.
// Excludes skirt hem, legs and long hair; fall back to 9 cm if needed.
export function vivyPelvisContact(T,wrapper,rig){
  wrapper.updateMatrixWorld(true);
  const hip=rig.bones.hips.getWorldPosition(new T.Vector3());
  const origin=wrapper.getWorldPosition(new T.Vector3());
  const mesh=rig.skinned, si=mesh.geometry.attributes.skinIndex, sw=mesh.geometry.attributes.skinWeight;
  const hipsIndex=mesh.skeleton.bones.indexOf(rig.bones.hips), v=new T.Vector3(), samples=[];
  for(let i=0;i<si.count;i++){
    let weight=0;
    for(let k=0;k<4;k++)if(si.array[i*4+k]===hipsIndex)weight+=sw.array[i*4+k];
    if(weight<.4)continue;
    mesh.getVertexPosition(i,v).applyMatrix4(mesh.matrixWorld);
    if(Math.abs(v.x-hip.x)<.18&&v.z>hip.z-.13&&v.z<hip.z+.04&&v.y>hip.y-.16&&v.y<hip.y+.02)samples.push(v.y);
  }
  samples.sort((a,b)=>a-b);
  const offset=samples.length>=8?Math.max(.06,Math.min(.14,hip.y-samples[Math.floor(samples.length*.15)])):.09;
  return {buttY:hip.y-origin.y-offset,forward:.045,source:'pelvis-contact',samples:samples.length};
}

// The two costumes need different arm heights.
// Avoid pulling the second costume's sleeves from the first one's elbow height.
export function fitVivyJoints(joints,bounds,look){
  if(look!=='vivy1')return joints;
  const h=bounds.maxY-bounds.minY;
  for(const side of ['L','R']){
    for(const [name,offset] of [['shoulder',.018],['upperArm',.020],['foreArm',.028],['hand',.030]]){
      joints[name+'_'+side].y+=h*offset;
    }
  }
  return joints;
}
// Preserve the long rear hair and the continuous skirt instead of letting the
// generic closest-bone heuristic pull their vertices into elbows and knees.
export function refineVivyWeights(pairs,bounds,x,y,z,index){
  const h=bounds.maxY-bounds.minY,w=bounds.maxX-bounds.minX;
  const cx=(bounds.maxX+bounds.minX)/2,cz=(bounds.maxZ+bounds.minZ)/2;
  const hy=(y-bounds.minY)/h,ax=Math.abs(x-cx)/w,dz=(z-cz)/w;
  const smooth=(a,b,v)=>{const t=Math.max(0,Math.min(1,(v-a)/(b-a)));return t*t*(3-2*t);};
  const rear=(1-smooth(-.15,-.075,dz))*smooth(.21,.27,hy)*(1-smooth(.57,.66,hy));
  const side=smooth(.19,.24,ax)*(1-smooth(-.045,.015,dz))*smooth(.23,.29,hy)*(1-smooth(.47,.53,hy));
  const hair=Math.max(rear,side);
  let blend=hair, target=[[index.chest,.85],[index.spine,.15]];
  if(hair<.85&&hy>.16&&hy<.44){
    const garment=Math.max(smooth(.125,.17,ax),smooth(.09,.135,dz),1-smooth(-.055,-.018,dz));
    const band=smooth(.16,.21,hy)*(1-smooth(.395,.455,hy));
    const skirt=garment*band*(1-hair);
    if(skirt>blend){
      // Both thighs share the skirt front so the centre panel doesn't split.
      const forward=smooth(-.065,.075,dz),legs=.25+.65*forward;
      const sideMix=smooth(-.15,.15,(x-cx)/w);
      target=[[index.hips,1-legs],[index.thigh_L,legs*(1-sideMix)],[index.thigh_R,legs*sideMix]];
      blend=skirt;
    }
  }
  if(blend<.001)return pairs;
  const values=new Map();
  for(const [i,w] of pairs)values.set(i,w*(1-blend));
  for(const [i,w] of target)values.set(i,(values.get(i)||0)+w*blend);
  const top=[...values].filter(([,w])=>w>0).sort((a,b)=>b[1]-a[1]).slice(0,4),sum=top.reduce((n,p)=>n+p[1],0);
  return top.map(([i,w])=>[i,w/sum]);
}

// Keep the authored face/UVs and silhouette, but harmonize the chibi
// proportions with staff: mildly longer legs, smaller head, smooth neck blend.
// Apply in bind space AFTER weight calculation, to vertices AND joints alike.
export function harmonizeVivyProportions(geometry,joints,b){
  const h=b.maxY-b.minY,cx=(b.minX+b.maxX)/2,cz=(b.minZ+b.maxZ)/2;
  function transform(x,y,z){
    const t=(y-b.minY)/h, k=Math.max(0,Math.min(1,(t-.61)/.13));
    const blend=k*k*(3-2*k), width=1-.10*blend;
    const ny=t+.16*Math.min(t,.42)-.10*Math.max(0,t-.62);
    return [cx+(x-cx)*width,b.minY+h*ny,cz+(z-cz)*width];
  }
  const p=geometry.attributes.position;
  for(let i=0;i<p.count;i++)p.setXYZ(i,...transform(p.getX(i),p.getY(i),p.getZ(i)));
  p.needsUpdate=true;
  for(const v of Object.values(joints))[v.x,v.y,v.z]=transform(v.x,v.y,v.z);
  geometry.computeBoundingBox();geometry.computeBoundingSphere();
}
