// Canonical rig adapter. Keep the mesh's existing skin indices, bind matrices
// and authored animation tracks: adding neutral joints never reweights a mesh.
const core = ['hips','spine','chest','neck','head']
const sides = ['L','R']
for (const side of sides) core.push(...['upperArm','foreArm','hand','thigh','shin','foot'].map(n=>n+'_'+side))
export const HUMANOID_BONES = [...core,...sides.flatMap(s=>['shoulder','fingers','fingers2'].map(n=>n+'_'+s))]
const aliases = {hips:'hips',spine:'spine',chest:'chest',neck:'neck',head:'head',
  upperArm:'arm',foreArm:'elbow',hand:'hand',thigh:'leg',shin:'knee',foot:'foot'}
function find(bones, name) {
  const [part,side] = name.split('_')
  return bones.find(b=>b.name===name) ||
    bones.find(b=>b.name==='office_'+aliases[part]+(side||''))
}
export function bindHumanoidRig(T,model) {
  const skeletons=new Set()
  model.traverse(n=>{if(n.isSkinnedMesh)skeletons.add(n.skeleton)})
  const primary=[...skeletons][0]
  if(!primary)return {valid:false,reason:'no skin',bones:{},count:0}
  const bones={}
  for(const name of HUMANOID_BONES)bones[name]=find(primary.bones,name)
  const missing=core.filter(n=>!bones[n])
  if(missing.length)return {valid:false,reason:'unmapped core joints',missing,bones,count:primary.bones.length}
  // Multi-skin models with additional independent rigs must not be silently
  // modified. Existing built-ins and the T-pose fitter share one joint set.
  if([...skeletons].some(s=>s.bones.length!==primary.bones.length||
      s.bones.some((b,i)=>b!==primary.bones[i])))
    return {valid:false,reason:'independent skins',bones,count:primary.bones.length}
  const add=[]
  function joint(name,parent,child) {
    const b=new T.Bone(); b.name=name; parent.add(b)
    if(child && child.parent===parent)b.add(child) // identity intermediary, same bind transform
    bones[name]=b;add.push(b);return b
  }
  for(const s of sides){
    if(!bones['shoulder_'+s])joint('shoulder_'+s,bones.chest,bones['upperArm_'+s])
    if(!bones['fingers_'+s])joint('fingers_'+s,bones['hand_'+s])
    if(!bones['fingers2_'+s])joint('fingers2_'+s,bones['fingers_'+s])
  }
  model.updateMatrixWorld(true)
  for(const s of skeletons){
    for(const b of add){s.bones.push(b);s.boneInverses.push(b.matrixWorld.clone().invert())}
    if(add.length){s.boneTexture?.dispose();s.boneTexture=null;s.init()}
  }
  return {valid:true,bones,count:HUMANOID_BONES.length,skinJointCount:primary.bones.length,added:add.map(b=>b.name)}
}

// Sample the deformed surface once at install, not in the animation loop.
// Pelvis/upper-leg weights and a tight central pelvis band exclude shoes,
// hands and hair. Root sink is included for procedural sit poses.
export function measureSeatContact(T,wrapper,rig,rootY=0) {
  if(!rig.valid)return null
  wrapper.updateMatrixWorld(true)
  const hip=rig.bones.hips.getWorldPosition(new T.Vector3())
  const centre=wrapper.getWorldPosition(new T.Vector3())
  const v=new T.Vector3(), ys=[]
  let back=Infinity
  wrapper.traverse(mesh=>{
    if(!mesh.isSkinnedMesh)return
    const {position:p,skinIndex:si,skinWeight:sw}=mesh.geometry.attributes
    if(!p||!si||!sw)return
    const pelvis=new Set([rig.bones.hips,rig.bones.thigh_L,rig.bones.thigh_R])
    const stride=Math.max(1,Math.floor(p.count/16000))
    for(let i=0;i<p.count;i+=stride){
      let weight=0
      for(let k=0;k<4;k++){
        const index=si.array[i*si.itemSize+k]
        if(pelvis.has(mesh.skeleton.bones[index]))weight+=sw.array[i*sw.itemSize+k]
      }
      if(weight<.45)continue
      mesh.getVertexPosition(i,v).applyMatrix4(mesh.matrixWorld)
      if(Math.abs(v.x-hip.x)>.20||v.y<hip.y-.32||v.y>hip.y+.12||v.z>hip.z+.10)continue
      ys.push(v.y-centre.y+rootY);back=Math.min(back,v.z-centre.z)
    }
  })
  if(ys.length<12)return null
  ys.sort((a,b)=>a-b)
  const buttY=ys[Math.floor((ys.length-1)*.08)]
  if(!Number.isFinite(buttY)||buttY<-.20||buttY>.8)return null
  // Chair local -Z is forward. Keep the original minimum clearance and
  // increase it only if the seated pelvis actually extends farther back.
  return {buttY,forward:Math.max(.12,Math.min(.24,-back-.16)),samples:ys.length}
}
export function motionName(actor,actions,waving){
  if(waving&&actions.wave)return 'wave'
  if(actor.moving)return 'walk'
  if((actor.sitBlend||0)>.4&&actions.desk)return 'desk'
  return 'idle'
}
export function playMotion(state,name){
  if(state.current===name)return
  const next=state.actions[name]||state.actions.idle
  state.current=name
  if(!next||next===state.currentAction)return
  next.reset().setEffectiveWeight(1).fadeIn(.25).play()
  state.currentAction?.fadeOut(.25)
  state.currentAction=next
}
