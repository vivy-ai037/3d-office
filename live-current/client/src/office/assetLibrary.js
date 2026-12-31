// The server catalogue is authoritative; no fixed asset URLs are required.
// Desk-nook props (instanced:true, variant standard/lite) always load
// when placed — they are catalogue pieces in their own right, not an
// optional reskin — and render through one InstancedMesh per kind
// (scene.ts owns the batching; meshFor() hands it the shared
// geometry/material). Chair/workstation GLBs (always:true, Leo
// 2026-12-31) replaced the old procedural looks outright: they load
// without the toggle and render as per-item clones so the seat
// pull/flip animation still moves the chair group. Sofa/table
// reskins stay behind the 模型及效能 toggle. Every model is fetched once through Muse
// Actions, SHA-256 verified, parsed once and cached by asset id, so
// repeats and variant switches never refetch a model already held.
export function assetFits(asset,item,variant){
  // Chair colourway: meeting / explicitly black chairs take the
  // black GLB, every other chair the teal one (same kind, same
  // locked 1x1 footprint, saved layout untouched).
  const blackChair=item.kind==='chair'&&/會議|黑|black/i.test(item.label||'')
  return !item.exist && asset.kind===item.kind &&
    Math.abs(asset.w-item.w)<.0001 && Math.abs(asset.d-item.d)<.0001 &&
    (!asset.color || asset.color===(blackChair?'black':'teal')) &&
    (!asset.variant || !variant || asset.variant===variant)
}
export function assetLibrary(T,api,decode,onChange){
  let enabled=false, generation=0, catalogue=[], revision=0
  let variant='standard'
  try{variant=localStorage.getItem('office.assetVariant')==='lite'?'lite':'standard'}catch{}
  const cache=new Map(),pending=new Map(),failed=new Set()
  async function load(asset){
    if(cache.has(asset.id))return cache.get(asset.id)
    if(pending.has(asset.id))return pending.get(asset.id)
    const task=(async()=>{
      const payload=await api.getOfficeAsset({id:asset.id})
      const buffer=await decode(asset.id,payload,[payload.chunk],true)
      if(buffer.byteLength!==asset.bytes)throw Error('模型長度不符')
      if(globalThis.crypto?.subtle){
        const digest=await crypto.subtle.digest('SHA-256',buffer)
        const hex=Array.from(new Uint8Array(digest),v=>v.toString(16).padStart(2,'0')).join('')
        if(hex!==asset.sha256)throw Error('模型雜湊不符')
      }
      const g=await new T.GLTFLoader().parseAsync(buffer,'')
      if(g.animations.length)throw Error('家具須為靜態模型')
      const bounds=new T.Box3().setFromObject(g.scene)
      const size=bounds.getSize(new T.Vector3())
      if(bounds.isEmpty()||!Number.isFinite(size.y)||size.y<=0||
        size.x>asset.w+.02||size.z>asset.d+.02||Math.abs(bounds.min.y)>.03)
        throw Error('模型尺寸超出家具範圍')
      // Materials stay exactly as authored: desk-nook GLBs carry
      // COLOR_0 vertex colours and no baseColorFactor, so replacing
      // the material (e.g. plain white) would erase their colours.
      g.scene.traverse(n=>{if(n.isMesh){n.castShadow=true;n.receiveShadow=true}})
      cache.set(asset.id,g.scene)
      return g.scene
    })().finally(()=>pending.delete(asset.id))
    pending.set(asset.id,task);return task
  }
  function match(item){return catalogue.find(a=>assetFits(a,item,variant))}
  // A piece uses its GLB when the reskin toggle is on, or always for
  // instanced desk-nook props and always:true chair/workstation GLBs.
  function active(item){
    const a=match(item)
    return a&&(enabled||a.instanced||a.always)?a:null
  }
  async function ensureCatalogue(){
    if(!catalogue.length)catalogue=(await api.listOfficeAssets({})).assets
  }
  async function loadNeeded(items,token){
    const needed=catalogue.filter(a=>(enabled||a.instanced||a.always)&&
      items.some(i=>!i.hidden&&assetFits(a,i,variant)))
    const results=await Promise.allSettled(needed.map(a=>load(a).catch(e=>{failed.add(a.id);throw e})))
    if(token!==generation)return {cancelled:true}
    revision++;onChange()
    return {loaded:results.filter(r=>r.status==='fulfilled').length,failed:results.filter(r=>r.status==='rejected').length}
  }
  async function setEnabled(value,items){
    const token=++generation
    failed.clear()
    enabled=!!value
    if(!enabled){revision++;onChange();return {loaded:0,failed:0}}
    try{
      await ensureCatalogue()
      if(token!==generation)return {cancelled:true}
      return await loadNeeded(items,token)
    }catch(e){if(token===generation){enabled=false;revision++;onChange()}throw e}
  }
  // Standard/lite switch for desk-nook props: loads the other
  // variant's models (cached ones are reused), then re-applies the
  // scene. Placed items are never touched, so positions/rotations
  // and surface heights are unchanged by the switch.
  async function setVariant(value,items){
    variant=value==='lite'?'lite':'standard'
    try{localStorage.setItem('office.assetVariant',variant)}catch{}
    const token=++generation
    failed.clear()
    try{
      await ensureCatalogue()
      if(token!==generation)return {cancelled:true}
      return await loadNeeded(items||[],token)
    }catch(e){if(token===generation){revision++;onChange()}throw e}
  }
  return {setEnabled,setVariant,
    get enabled(){return enabled},
    get variant(){return variant},
    key(item){
      const a=active(item)
      return a&&cache.has(a.id)?a.id:'procedural'
    },
    model(item){
      const id=this.key(item)
      return id==='procedural'?null:cache.get(id).clone(true)
    },
    // Shared single-mesh geometry/material for InstancedMesh
    // batching, or null while unloaded/failed (caller falls back to
    // the procedural builder, so the scene never breaks).
    meshFor(item){
      let a=active(item)
      if(!a||!a.instanced)return null
      // While the other variant is still loading, keep showing the
      // cached one rather than flashing the procedural fallback.
      if(!cache.has(a.id))
        a=catalogue.find(x=>x.instanced&&assetFits(x,item,null)&&cache.has(x.id))||a
      if(!cache.has(a.id))return null
      let found=null
      cache.get(a.id).traverse(n=>{if(!found&&n.isMesh)found=n})
      return found?{id:a.id,geometry:found.geometry,material:found.material}:null
    },
    // Called after layout changes so new matching kinds load on demand.
    refresh(items){
      const start=async()=>{
        try{await ensureCatalogue()}catch{return}
        for(const a of catalogue){
          if(!(enabled||a.instanced||a.always))continue
          if(cache.has(a.id)||pending.has(a.id)||!items.some(i=>!i.hidden&&assetFits(a,i,variant)))continue
          // Retry only on another explicit enable/variant switch after a failure.
          if(failed.has(a.id))continue
          load(a).then(()=>{revision++;onChange()}).catch(()=>failed.add(a.id))
        }
      }
      start()
    },
    stats(){return {enabled,variant,revision,catalogue:catalogue.length,cached:cache.size,pending:pending.size}}
  }
}
