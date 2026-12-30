// Runtime T-pose fitter. Positions are measured in the scene's rest frame.
// Existing skins, animated objects and morph targets are never rebound.
export function fitAvatar(T,gltf){
  const root=gltf.scene, parts=[]
  let protectedMesh=false
  root.updateMatrixWorld(true)
  root.traverse(n=>{
    if(n.isSkinnedMesh||n.isBone||n.isInstancedMesh||n.morphTargetInfluences?.length)protectedMesh=true
    if(n.isMesh)parts.push(n)
  })
  if(protectedMesh||gltf.animations?.length)return '保留原有骨架或動畫'
  const skip='未辨認到合適嘅 T 字人形，保留靜態模型'
  if(!parts.length||parts.some(m=>!m.geometry.attributes.position||m.children.length))return skip
  const box=new T.Box3().setFromObject(root,true),size=box.getSize(new T.Vector3())
  const h=size.y,w=size.x/h/2
  if(!(h>.01&&h<200&&w>.30&&w<.68&&size.z/h<.55))return skip
  const center=box.getCenter(new T.Vector3())
  center.y=box.min.y
  const v=new T.Vector3()
  let left=0,right=0,sumL=0,sumR=0,legs=0,total=0
  for(const m of parts){
    const p=m.geometry.attributes.position
    total+=p.count
    if(total>350000)return skip
    for(let i=0;i<p.count;i++){
      v.fromBufferAttribute(p,i).applyMatrix4(m.matrixWorld).sub(center).divideScalar(h)
      if(v.y<.18)legs|=v.x<-.025?1:v.x>.025?2:0
      if(v.y<.39||v.y>.89||Math.abs(v.x)<w*.86)continue
      if(v.x>0){left++;sumL+=v.y}else{right++;sumR+=v.y}
    }
  }
  if(legs!==3||Math.min(left,right)<4||Math.abs(sumL/left-sumR/right)>.09)return skip
  const shoulder=(sumL/left+sumR/right)/2
  if(shoulder<.445||shoulder>.84)return skip
  const hips=shoulder*.68, arm=w*.34, bones=[], rest=[]
  const group=new T.Group()
  group.position.copy(center)
  function bone(name,parent,x,y,z=0){
    const b=new T.Bone()
    b.name='office_'+name
    const pos=new T.Vector3(x,y,z).multiplyScalar(h)
    b.position.copy(pos)
    if(parent!==null)b.position.sub(rest[parent])
    ;(bones[parent]||group).add(b)
    rest.push(pos);bones.push(b)
    return bones.length-1
  }
  bone('hips',null,0,hips)
  bone('spine',0,0,(hips+shoulder)/2)
  bone('chest',1,0,shoulder)
  bone('neck',2,0,shoulder+.055)
  bone('head',3,0,shoulder+.095)
  for(const sign of [1,-1]){
    const suffix=sign===1?'L':'R'
    const a=bone('arm'+suffix,2,sign*arm,shoulder)
    bone('elbow'+suffix,a,sign*w*.62,shoulder)
    bone('hand'+suffix,a+1,sign*w*.85,shoulder)
    const leg=bone('leg'+suffix,0,sign*.076,hips)
    bone('knee'+suffix,leg,sign*.076,hips*.53)
    bone('foot'+suffix,leg+1,sign*.076,.06)
  }
  group.updateMatrixWorld(true)
  const skeleton=new T.Skeleton(bones)
  const smooth=(x,a,b)=>T.MathUtils.smoothstep(x,a,b)
  for(const src of parts){
    const geo=src.geometry.clone().applyMatrix4(src.matrixWorld).translate(-center.x,-center.y,-center.z)
    const p=geo.attributes.position,indices=new Uint16Array(4*p.count),weights=new Float32Array(4*p.count)
    for(let i=0;i<p.count;i++){
      const y=p.getY(i)/h,x=Math.abs(p.getX(i)/h),a=p.getX(i)>0?5:11
      let b,c,t
      if(Math.abs(y-shoulder)<.082&&x>arm*.78){
        if(x<arm*1.26){b=2;c=a;t=smooth(x,arm*.78,arm*1.26)}
        else if(x<w*.74){b=a;c=b+1;t=smooth(x,w*.54,w*.70)}
        else{b=a+1;c=b+1;t=smooth(x,w*.77,w*.93)}
      }else if(y<hips+.035){
        if(y>hips*.75){b=a+3;c=0;t=smooth(y,hips-.06,hips+.035)}
        else if(y>hips*.30){b=a+4;c=b-1;t=smooth(y,hips*.42,hips*.64)}
        else{b=a+5;c=b-1;t=smooth(y,.035,.085)}
      }else if(y<shoulder){b=0;c=1;t=smooth(y,hips,shoulder)}
      else if(y<shoulder+.055){b=2;c=3;t=smooth(y,shoulder+.02,shoulder+.055)}
      else{b=3;c=4;t=smooth(y,shoulder+.055,shoulder+.09)}
      indices[i*4]=b;indices[i*4+1]=c;weights[i*4]=1-t;weights[i*4+1]=t
    }
    geo.setAttribute('skinIndex',new T.Uint16BufferAttribute(indices,4))
    geo.setAttribute('skinWeight',new T.Float32BufferAttribute(weights,4))
    const mesh=new T.SkinnedMesh(geo,src.material)
    mesh.name=src.name;group.add(mesh);mesh.updateMatrixWorld(true);mesh.bind(skeleton,mesh.matrixWorld)
  }
  group.updateMatrixWorld(true)
  function animation(name,duration){
    const tracks=[]
    function rotate(i,x,z){
      const values=[]
      for(let k=0;k<5;k++){
        const f=Math.sin(k*Math.PI/2)
        values.push(...new T.Quaternion().setFromEuler(new T.Euler(x(f),0,z(f))).toArray())
      }
      tracks.push(new T.QuaternionKeyframeTrack(bones[i].name+'.quaternion',[0,.25,.5,.75,1].map(t=>t*duration),values))
    }
    const zero=()=>0
    rotate(1,f=>.025*f,zero)
    for(const a of [5,11]){
      const side=a===5?1:-1
      rotate(a,f=>name==='walk'?side*f*.33:0,f=>name==='wave'&&a===11?-.52+f*.27:-side*1.26)
      rotate(a+1,zero,f=>name==='wave'&&a===11?-.52+f*.29:0)
      rotate(a+3,f=>name==='sit'?-1.4:name==='walk'?-side*f*.48:0,zero)
      rotate(a+4,f=>name==='sit'?1.4:name==='walk'?Math.max(0,-side*f)*.52:0,zero)
    }
    return new T.AnimationClip(name,duration,tracks)
  }
  gltf.scene=group
  gltf.animations=['idle','walk','sit','wave'].map((n,i)=>animation(n,[3,1,3,1.4][i]))
  return '已自動綁定 17 根骨，產生 idle、walk、sit、wave'
}
