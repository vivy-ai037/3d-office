// Optional local visual preview; never reads/writes layout or server data.
// Three r160-compatible shadow controls and measured presentation statistics.
export const QUALITY_MODES = ['classic','refined','efficient']
export function normalizeQualityMode(mode){return QUALITY_MODES.includes(mode)?mode:'classic'}
export function qualityProfile(mode,step,maxTextureSize=2048){
  mode=normalizeQualityMode(mode)
  const refined=mode==='refined'&&step<2
  return {
    refined,
    size:Math.min(maxTextureSize,mode==='efficient'?512:refined&&step===0?2048:1024),
    radius:refined?2.2:1,
    normalBias:refined?.025:0,
    opacity:mode==='efficient'?.16:refined?.28:.20
  }
}
export function shadowFraming(refined,distance,target,isBuild){
  // Orthographic shadow camera coverage is independent of view-camera FOV.
  // Very near a desk, devote texels to the local room rather than the whole map.
  if(!refined||isBuild||distance>26)return {x:0,z:0,hx:28,hz:24}
  const snap=v=>Math.round(v/4)*4
  const half=distance>17?20:15
  return {x:snap(target.x),z:snap(target.z),hx:half,hz:half}
}
export function createRenderQuality(T,renderer,sun,visualOptions={}){
  let mode='classic', profile=null,frameKey='',framing=null
  const neutralBounce=new T.Color(0xcac3ae)
  try{mode=normalizeQualityMode(localStorage.getItem('office.visualQuality'))}catch{}
  const target=sun.target
  // Directional light target must be attached to the scene for updates.
  if(!target.parent)sun.parent.add(target)
  function setMode(value){
    mode=normalizeQualityMode(value)
    try{localStorage.setItem('office.visualQuality',mode)}catch{}
    return mode
  }
  function apply(step,distance,center,isBuild){
    const p=qualityProfile(mode,step,renderer.capabilities.maxTextureSize||1024)
    if(!profile||p.size!==profile.size||p.radius!==profile.radius||p.normalBias!==profile.normalBias){
      if(sun.shadow.mapSize.x!==p.size){
        // Resize only when necessary, never on every frame.
        sun.shadow.map?.dispose();sun.shadow.map=null
        sun.shadow.mapSize.set(p.size,p.size)
      }
      sun.shadow.radius=p.radius;sun.shadow.normalBias=p.normalBias
      renderer.shadowMap.needsUpdate=true
    }
    if(!profile||profile.opacity!==p.opacity)visualOptions.contactOpacity?.(p.opacity)
    profile=p
    const f=shadowFraming(p.refined,distance,center,isBuild)
    const key=[f.x,f.z,f.hx,f.hz].join('/')
    if(key!==frameKey){
      target.position.set(f.x,0,f.z)
      const c=sun.shadow.camera
      c.left=-f.hx;c.right=f.hx;c.top=f.hz;c.bottom=-f.hz
      c.updateProjectionMatrix()
      renderer.shadowMap.needsUpdate=true;frameKey=key;framing=f
    }
    // The sky system resets sun.position from the solar direction every frame.
    // Translate light and target equally to preserve that direction.
    sun.position.add(target.position)
    return p
  }
  function styleSky(day,cloud,hemi,fill,light){
    if(!profile?.refined)return
    // Less flat fill; keep character visibility at night and add directional contrast by day.
    hemi.intensity*=1-.12*day
    fill.intensity*=1-.16*day
    light.intensity*=1+.12*day*(1-cloud)
    hemi.groundColor.lerp(neutralBounce,.38*day)
  }
  return {setMode,mode:()=>mode,apply,styleSky,stats:()=>({mode,shadowSize:profile?.size??1024,shadowFraming:framing,effectiveRefined:profile?.refined??false})}
}
export function createFrameMonitor(now=()=>performance.now()){
  let start=null,n=0,total=0,latest={fps:null,cpuMs:null,sampleCount:0}
  return {
    sample(cost,stamp=now()){
      if(!Number.isFinite(cost)||!Number.isFinite(stamp))return
      if(start===null||stamp-start>4000){start=stamp;n=0;total=0;return}
      n++;total+=cost
      const dt=stamp-start
      if(dt>=1000){
        latest={fps:Math.round(n*10000/dt)/10,cpuMs:Math.round(total/n*10)/10,sampleCount:n}
        start=stamp;n=0;total=0
      }
    },
    stats:()=>({...latest})
  }
}
