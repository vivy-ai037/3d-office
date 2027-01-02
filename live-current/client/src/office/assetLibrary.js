import { toiletAssets, toiletPayload } from './toiletAsset.js';
import { stage4Assets } from './stage4FurnitureData.js';
import { stage4bAssets } from './stage4bFurnitureData.js';
import { stage4cAssets } from './stage4cFurnitureData.js';
const bundledAssets=[...toiletAssets,...stage4Assets,...stage4bAssets,...stage4cAssets];
const bundledIds=new Set(bundledAssets.map(a=>a.id));
function bundledPayload(asset){
  if(asset.kind==='toilet')return toiletPayload(asset);
  if(asset.kind==='bookshelf')return import('../../../server/src/assets/furniture/coastal-bookshelf-v1.ts').then(m=>m.payload);
  if(asset.kind==='flowerbed')return import('../../../server/src/assets/furniture/coastal-flowerbed-v1.ts').then(m=>m.payload);
  if(asset.kind==='desk')return import('../../../server/src/assets/furniture/coastal-executive-desk-v1.ts').then(m=>m.payload);
  if(asset.kind==='table')return import('../../../server/src/assets/furniture/coastal-meeting-table-v1.ts').then(m=>m.payload);
  if(asset.kind==='sofa')return import('../../../server/src/assets/furniture/coastal-lounge-sofa-v1.ts').then(m=>m.payload);
  if(asset.kind==='counter')return import('../../../server/src/assets/furniture/coastal-pantry-counter-v1.ts').then(m=>m.payload);
  if(asset.kind==='coffee_machine')return import('../../../server/src/assets/furniture/coastal-coffee-station-v1.ts').then(m=>m.payload);
  if(asset.kind==='microwave')return import('../../../server/src/assets/furniture/coastal-microwave-station-v1.ts').then(m=>m.payload);
  if(asset.kind==='fridge')return import('../../../server/src/assets/furniture/coastal-retro-fridge-v1.ts').then(m=>m.payload);
  if(asset.kind==='water_dispenser')return import('../../../server/src/assets/furniture/coastal-water-station-v1.ts').then(m=>m.payload);
  if(asset.kind==='armchair')return import('../../../server/src/assets/furniture/coastal-lounge-armchair-v1.ts').then(m=>m.payload);
  if(asset.kind==='snack_rack')return import('../../../server/src/assets/furniture/coastal-snack-rack-v1.ts').then(m=>m.payload);
  return Promise.reject(new Error('Unknown bundled furniture'));
}
import { CREAM_KIND_CONTEXT, creamRemapLinearRgb, creamRemapRgb }
  from './creamStyle.js';

// The server catalogue is authoritative; no fixed asset URLs are required.
// All furniture GLBs are always:true (Leo 2026-12-31: 所有 GLB 推上
// Live replace 原有物品，舊物品刪除): every placed piece whose kind
// has a GLB renders that GLB — there is no optional reskin toggle
// and no old procedural look to restore. Instanced kinds (desk-nook
// props, pc_desk, plant) render through one InstancedMesh per kind
// (scene.ts owns the batching; meshFor() hands it the shared
// geometry/material); the rest render as per-item clones so the
// seat pull/flip animation still moves the chair group. Every model is fetched once through Muse
// Actions, SHA-256 verified, parsed once and cached by asset id, so
// repeats and variant switches never refetch a model already held.
export function assetFits(asset,item,variant){
  // Chair colourway: meeting / explicitly black chairs take the
  // black GLB, every other chair the teal one (same kind, same
  // locked 1x1 footprint, saved layout untouched). Both render
  // cream fabric under the cream-style remap at load; the
  // colourway only picks which authored model loads.
  const blackChair=item.kind==='chair'&&/會議|黑|black/i.test(item.label||'')
  return !item.exist && asset.kind===item.kind &&
    Math.abs(asset.w-item.w)<.0001 && Math.abs(asset.d-item.d)<.0001 &&
    (!asset.color || asset.color===(blackChair?'black':'teal')) &&
    (!asset.variant || !variant || asset.variant===variant)
}
// Cap decode/parse work across all catalogue refreshes and variant switches.
export function createAssetQueue(limit=2){
  let active=0;const waiting=[]
  function pump(){
    while(active<limit&&waiting.length){
      const {job,resolve,reject}=waiting.shift();active++
      Promise.resolve().then(job).then(resolve,reject).finally(()=>{active--;pump()})
    }
  }
  return job=>new Promise((resolve,reject)=>{waiting.push({job,resolve,reject});pump()})
}
const yieldFrame=()=>new Promise(resolve=>setTimeout(resolve,0))
export function assetLibrary(T,api,decode,onChange,decorate){
  let generation=0, catalogue=[...bundledAssets], revision=0, catalogueRequest=null, catalogueReady=false
  let variant='standard'
  try{variant=localStorage.getItem('office.assetVariant')==='lite'?'lite':'standard'}catch{}
  const cache=new Map(),pending=new Map(),failed=new Set()
  const enqueue=createAssetQueue(2)
  let notifyTimer=null
  function publish(){
    clearTimeout(notifyTimer);notifyTimer=null
    revision++;onChange()
  }
  function schedulePublish(){
    if(notifyTimer===null)notifyTimer=setTimeout(publish,180)
  }
  async function load(asset){
    if(cache.has(asset.id))return cache.get(asset.id)
    if(pending.has(asset.id))return pending.get(asset.id)
    const task=enqueue(async()=>{
      await yieldFrame()
      // Local builds lazy-load the exact authored bytes. Muse hosts that
      // cannot fetch a split chunk retain the existing Actions transport.
      const payload=bundledIds.has(asset.id)
        ? await bundledPayload(asset).catch(()=>api.getOfficeAsset({id:asset.id}))
        : await api.getOfficeAsset({id:asset.id})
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
      /* Wall signs (toilet_men/women_sign) are authored with the
         pivot at the plate's bottom edge (y 0..0.5, x/z centred);
         mount the bottom at 1.35m so the plate centre stays at
         1.6m on the wall, instead of the floor pivot every other
         piece uses. */
      const wallSign=asset.kind==='toilet_men_sign'||asset.kind==='toilet_women_sign'
      if(bounds.isEmpty()||!Number.isFinite(size.y)||size.y<=0||
        size.x>asset.w+.02||size.z>asset.d+.02||
        Math.abs(bounds.min.y)>.03)
        throw Error('模型尺寸超出家具範圍')
      if(wallSign)g.scene.position.y=1.35
      // Authored sofa faces +Z; all seat anchors use front -Z.
      // Correct the asset once, without altering the saved placement.
      if(asset.kind==='sofa')g.scene.rotation.y+=Math.PI
      // Cream style (Leo 2027-01-01): remap authored colours into
      // the cream family at load, once, on the cached scene — every
      // clone and the InstancedMesh batch share the remapped
      // geometry/material. COLOR_0 vertex colours and material
      // baseColorFactor are linear-sRGB (creamRemapLinearRgb);
      // geometry, pivots and (absent) animation are untouched, and
      // character GLBs never pass through here. Context by kind:
      // teal/black chairs -> cream fabric, toilet-sign icons keep
      // their hue, screens keep saturated blue, plants -> sage.
      const baseCreamContext=CREAM_KIND_CONTEXT[asset.kind]||'furniture'
      const seenGeo=new Set(),seenMat=new Set()
      const meshes=[]
      g.scene.traverse(n=>{if(n.isMesh)meshes.push(n)})
      let sliceStart=performance.now()
      for(const n of meshes){
        n.castShadow=true;n.receiveShadow=true
        // The new desk's display is the only screen-colour exception;
        // wood and painted surfaces still use the normal desk palette.
        const creamContext=((asset.id==='coastal-executive-desk-v1'||asset.id==='coastal-microwave-station-v1')&&n.material?.name==='CoastalDisplay')?'screen':baseCreamContext
        const geo=n.geometry
        if(geo&&!seenGeo.has(geo)){
          seenGeo.add(geo)
          geo.userData.officeShared=true // cached GLB meshes must survive thumbnail disposal
          const col=geo.attributes?.color
          if(col){
            for(let i=0;i<col.count;i++){
              const [r,g2,b]=creamRemapLinearRgb(
                col.getX(i),col.getY(i),col.getZ(i),
                {context:creamContext})
              col.setXYZ(i,r,g2,b)
              if((i&2047)===2047&&performance.now()-sliceStart>7){
                await yieldFrame();sliceStart=performance.now()
              }
            }
            col.needsUpdate=true
          }
        }
        for(const m of [n.material].flat()){
          if(!m||seenMat.has(m))continue
          seenMat.add(m)
          // Textured GLB: remap the base-colour texture pixels
          // into the cream family once at load (pattern/contrast
          // preserved, alpha untouched), same as wall textures in
          // scene.ts. Current furniture GLBs are vertex-colour
          // only and wall GLBs render via wallTexture(), but a
          // future textured furniture model must not bypass the
          // cream style. Emissive maps stay (functional glow).
          if(m.map?.image?.width){
            try{
              const img=m.map.image
              const cv=document.createElement('canvas')
              cv.width=img.width;cv.height=img.height
              const cx=cv.getContext('2d',{willReadFrequently:true})
              cx.drawImage(img,0,0)
              const id=cx.getImageData(0,0,cv.width,cv.height)
              const px=id.data
              for(let i=0;i<px.length;i+=4){
                if(px[i+3]===0)continue
                const [r,g2,b]=creamRemapRgb(
                  px[i]/255,px[i+1]/255,px[i+2]/255,
                  {context:creamContext})
                px[i]=Math.round(r*255);px[i+1]=Math.round(g2*255)
                px[i+2]=Math.round(b*255)
              }
              cx.putImageData(id,0,0)
              const tex=new T.CanvasTexture(cv)
              tex.wrapS=m.map.wrapS;tex.wrapT=m.map.wrapT
              tex.offset.copy(m.map.offset);tex.repeat.copy(m.map.repeat)
              tex.center.copy(m.map.center);tex.rotation=m.map.rotation
              tex.colorSpace=m.map.colorSpace;tex.flipY=m.map.flipY
              tex.channel=m.map.channel;tex.anisotropy=m.map.anisotropy
              tex.needsUpdate=true
              m.map=tex;m.needsUpdate=true
            }catch{/* tainted canvas: authored texture still shows */}
          }
          // Material colour is linear working-space in three.js;
          // white (vertex-colour GLBs) remaps to cream-white tint
          // only when there is no base map or vertex colour carrying the look,
          // otherwise it must stay white or it would double-tint.
          if(m.color&&!m.map&&!geo?.attributes?.color){
            const [r,g2,b]=creamRemapLinearRgb(
              m.color.r,m.color.g,m.color.b,{context:creamContext})
            m.color.setRGB(r,g2,b)
          }
        }
        if(performance.now()-sliceStart>7){await yieldFrame();sliceStart=performance.now()}
      }
      decorate?.(g.scene,asset.kind);
      cache.set(asset.id,g.scene)
      return g.scene
    }).finally(()=>pending.delete(asset.id))
    pending.set(asset.id,task);return task
  }
  function match(item){return catalogue.find(a=>assetFits(a,item,variant))}
  // A piece always uses its GLB when one fits (kind + locked
  // footprint + colourway + variant); the procedural builder in
  // scene.ts is only the thumbnail/ghost/load-failure approximation.
  function active(item){
    const a=match(item)
    return a&&a.always?a:null
  }
  async function ensureCatalogue(){
    if(catalogueReady)return
    if(!catalogueRequest)catalogueRequest=api.listOfficeAssets({}).then(r=>{
      catalogue=[...r.assets.filter(a=>!bundledAssets.some(b=>b.kind===a.kind)),...bundledAssets]
      catalogueReady=true
    }).catch(e=>console.warn('[office assets] catalogue unavailable; bundled furniture remains available',e))
      .finally(()=>{catalogueRequest=null})
    await catalogueRequest
  }
  async function loadNeeded(items,token){
    const needed=catalogue.filter(a=>a.always&&
      items.some(i=>!i.hidden&&assetFits(a,i,variant)))
    const results=await Promise.allSettled(needed.map(a=>load(a).catch(e=>{failed.add(a.id);console.error('[office assets]',a.id,e);throw e})))
    if(token!==generation)return {cancelled:true}
    publish()
    return {loaded:results.filter(r=>r.status==='fulfilled').length,failed:results.filter(r=>r.status==='rejected').length}
  }
  // Standard/lite switch for desk-nook props: loads the other
  // variant's models (cached ones are reused), then re-applies the
  // scene. Placed items are never touched, so positions/rotations
  // and surface heights are unchanged by the switch.
  async function setVariant(value,items){
    variant=value==='lite'?'lite':'standard'
    try{localStorage.setItem('office.assetVariant',variant)}catch{}
    const token=++generation
    clearTimeout(notifyTimer);notifyTimer=null
    failed.clear()
    try{
      await ensureCatalogue()
      if(token!==generation)return {cancelled:true}
      return await loadNeeded(items||[],token)
    }catch(e){if(token===generation){publish()}throw e}
  }
  return {setVariant,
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
      const token=generation
      const start=async()=>{
        // Start the bundled toilet immediately, even if the backend is stale/offline.
        schedule(bundledAssets)
        await ensureCatalogue()
        if(token===generation)schedule(catalogue)
      }
      function schedule(entries){
        for(const a of entries){
          if(!a.always)continue
          if(cache.has(a.id)||pending.has(a.id)||!items.some(i=>!i.hidden&&assetFits(a,i,variant)))continue
          // Retry only on another explicit variant switch after a failure.
          if(failed.has(a.id))continue
          load(a).then(()=>{if(token===generation)schedulePublish()}).catch(e=>{failed.add(a.id);console.error('[office assets]',a.id,e)})
        }
      }
      start()
    },
    stats(){return {variant,revision,catalogue:catalogue.length,cached:cache.size,pending:pending.size,failed:[...failed]}}
  }
}
