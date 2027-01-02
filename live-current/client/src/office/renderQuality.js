// Appearance preferences are local. Leave the saved scene and asset LOD alone.
export const QUALITY_MODES = ['auto','classic','cinema','refined','balanced','efficient']
export function normalizeQualityMode(mode){
  return QUALITY_MODES.includes(mode)?mode:'auto'
}
// Use device hints only to choose the initial budget. Actual frame times
// govern subsequent reductions and recovery. Unknown memory is common on iOS.
export function automaticTier({width=1280,height=800,touch=false,cores=0,memory=0,software=false,maxTextureSize=4096}={}){
  if(software || maxTextureSize<2048 || (memory>0&&memory<=2) || (cores>0&&cores<=2))return 'efficient'
  const compact=touch&&Math.min(width,height)<600
  if(compact && ((memory>0&&memory<=4)||(cores>0&&cores<=4)))return 'efficient'
  if(touch || Math.min(width,height)<650 || (memory>0&&memory<=4) || (cores>0&&cores<=4))return 'balanced'
  return 'refined'
}
export function qualityProfile(mode,step,maxTextureSize=2048,deviceTier='balanced'){
  mode=normalizeQualityMode(mode)
  let tier=mode==='auto'?deviceTier:mode
  if(tier!=='classic'){
    if(step>=2)tier='efficient'
    else if(step===1&&['refined','cinema'].includes(tier))tier='balanced'
  }
  const cinema=tier==='cinema',refined=tier==='refined'||cinema,balanced=tier==='balanced',eco=tier==='efficient'
  return {
    tier,refined,cinema,materialDetail:tier==='classic'?0:eco?.16:balanced?.6:1,
    size:Math.min(maxTextureSize,eco?512:cinema?4096:refined?2048:1024),
    radius:refined?2.35:balanced?1.5:1,
    normalBias:refined ? .018 : balanced ? .022 : eco ? .03 : 0,
    opacity:eco ? .16 : refined ? .255 : balanced ? .225 : .20,
    grain:refined ? 1 : balanced ? .76 : 0,
    ao:refined ? 1 : balanced ? .78 : 0,
    glass:refined ? 1 : balanced ? .78 : 0,
    relight:tier!=='classic'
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
  let mode='auto', profile=null,frameKey='',framing=null
  const bounce=new T.Color(0xe8d7bd), dusk=new T.Color(0xffbd8e)
  const nightSky=new T.Color(0xadc6ed), softFill=new T.Color(0xffe9c9)
  let tier=automaticTier(visualOptions.device?.())
  let previousStep=-1,previousMode='',previousTier=''
  try{mode=normalizeQualityMode(localStorage.getItem('office.visualQuality'))}catch{}
  const target=sun.target
  // Directional light target must be attached to the scene for updates.
  if(!target.parent)sun.parent.add(target)
  function setMode(value){
    mode=normalizeQualityMode(value)
    try{localStorage.setItem('office.visualQuality',mode)}catch{}
    return mode
  }
  function refreshDevice(){tier=automaticTier(visualOptions.device?.())}
  function apply(step,distance,center,isBuild){
    const changed=previousStep!==step||previousTier!==tier||previousMode!==mode
    const p=changed?qualityProfile(mode,step,renderer.capabilities.maxTextureSize||1024,tier):profile
    previousStep=step;previousTier=tier;previousMode=mode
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
    const f=shadowFraming(p.refined||p.tier==='balanced',distance,center,isBuild)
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
  function styleSky(day,cloud,hemi,fill,light,elev=30){
    // updateSky resets sun + hemispheric colour/intensity each frame.
    // Reset fill colour too, so toggling classic leaves no tint behind.
    fill.color.copy(softFill)
    if(!profile?.relight)return
    const golden=Math.max(0,1-Math.abs(elev-3)/12)*(1-.64*cloud)
    const night=1-day
    const clarity=day*(1-cloud)
    hemi.groundColor.lerp(bounce,.64*day).lerp(dusk,.24*golden)
    hemi.color.lerp(nightSky,.25*night).lerp(dusk,.12*golden)
    hemi.intensity*=1-.075*clarity+.10*night+.09*cloud
    fill.color.lerp(nightSky,.68*night).lerp(dusk,.38*golden)
    fill.intensity*=1-.16*clarity+.18*night
    light.color.lerp(dusk,.34*golden)
    light.intensity*=1+.115*clarity+.16*golden
    renderer.toneMappingExposure+=.025*night-.022*clarity-.018*golden
  }
  return {setMode,refreshDevice,mode:()=>mode,apply,styleSky,stats:()=>({
    mode,deviceTier:tier,effectiveTier:profile?.tier??tier,shadowSize:profile?.size??1024,
    shadowFraming:framing,effectiveRefined:profile?.refined??false,
    ambientOcclusion:!!profile?.ao,glassReflections:!!profile?.glass
  })}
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
