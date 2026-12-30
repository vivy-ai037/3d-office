// The server catalogue is authoritative; no fixed asset URLs are required.
export function assetFits(asset,item){
  return !item.exist && asset.kind===item.kind &&
    Math.abs(asset.w-item.w)<.0001 && Math.abs(asset.d-item.d)<.0001 &&
    !(item.kind==='chair'&&/會議/.test(item.label||''))
}
export function assetLibrary(T,api,decode,onChange){
  let enabled=false, generation=0, catalogue=[], revision=0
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
      g.scene.traverse(n=>{if(n.isMesh){n.castShadow=true;n.receiveShadow=true}})
      cache.set(asset.id,g.scene)
      return g.scene
    })().finally(()=>pending.delete(asset.id))
    pending.set(asset.id,task);return task
  }
  function match(item){return catalogue.find(a=>assetFits(a,item))}
  async function setEnabled(value,items){
    const token=++generation
    failed.clear()
    enabled=!!value
    if(!enabled){revision++;onChange();return {loaded:0,failed:0}}
    try{
      if(!catalogue.length)catalogue=(await api.listOfficeAssets({})).assets
      if(token!==generation)return {cancelled:true}
      const needed=catalogue.filter(a=>items.some(i=>!i.hidden&&assetFits(a,i)))
      const results=await Promise.allSettled(needed.map(a=>load(a).catch(e=>{failed.add(a.id);throw e})))
      if(token!==generation)return {cancelled:true}
      revision++;onChange()
      return {loaded:results.filter(r=>r.status==='fulfilled').length,failed:results.filter(r=>r.status==='rejected').length}
    }catch(e){if(token===generation){enabled=false;revision++;onChange()}throw e}
  }
  return {setEnabled,
    get enabled(){return enabled},
    key(item){return enabled&&match(item)&&cache.has(match(item).id)?match(item).id:'procedural'},
    model(item){
      const id=this.key(item)
      return id==='procedural'?null:cache.get(id).clone(true)
    },
    // Called after layout changes so new matching kinds load on demand.
    refresh(items){
      if(!enabled)return
      for(const a of catalogue){
        if(cache.has(a.id)||pending.has(a.id)||!items.some(i=>!i.hidden&&assetFits(a,i)))continue
        // Retry only on another explicit enable after a failure.
        if(failed.has(a.id))continue
        load(a).then(()=>{if(enabled){revision++;onChange()}}).catch(()=>failed.add(a.id))
      }
    },
    stats(){return {enabled,revision,catalogue:catalogue.length,cached:cache.size,pending:pending.size}}
  }
}
