import { structureGlbData } from './structureGlbData.js'

// Synchronous reader for our generated single-primitive GLB subset.
// Uses the embedded mesh and PBR material data; no fetch, loader queue or
// scene rebuild. Other GLBs (characters/furniture) still use GLTFLoader.
export function readStructureGlb(T,base64){
  const bytes=Uint8Array.from(atob(base64),c=>c.charCodeAt(0))
  const dv=new DataView(bytes.buffer)
  if(dv.getUint32(0,true)!==0x46546c67||dv.getUint32(4,true)!==2||
     dv.getUint32(8,true)!==bytes.length)throw Error('Invalid structure GLB')
  const jsonLength=dv.getUint32(12,true)
  const doc=JSON.parse(new TextDecoder().decode(bytes.subarray(20,20+jsonLength)))
  const binary=28+jsonLength,primitive=doc.meshes[0].primitives[0]
  function attribute(index){
    const a=doc.accessors[index],v=doc.bufferViews[a.bufferView]
    const off=binary+(v.byteOffset||0)+(a.byteOffset||0)
    const n={SCALAR:1,VEC2:2,VEC3:3}[a.type]
    const ArrayType={5123:Uint16Array,5126:Float32Array}[a.componentType]
    if(!ArrayType||!n||v.byteStride||a.sparse)throw Error('Unsupported structure GLB accessor')
    return new T.BufferAttribute(new ArrayType(bytes.buffer,off,a.count*n).slice(),n)
  }
  const g=new T.BufferGeometry()
  g.setAttribute('position',attribute(primitive.attributes.POSITION))
  g.setAttribute('normal',attribute(primitive.attributes.NORMAL))
  const uv=attribute(primitive.attributes.TEXCOORD_0)
  // The shared canvas uses the Three.js convention (flipY=true).
  for(let i=0;i<uv.count;i++)uv.setY(i,1-uv.getY(i))
  g.setAttribute('uv',uv);g.setIndex(attribute(primitive.indices))
  g.computeBoundingBox();g.computeBoundingSphere()
  g.userData.officeShared=true
  const pbr=doc.materials[primitive.material].pbrMetallicRoughness
  const im=doc.images[doc.textures[pbr.baseColorTexture.index].source]
  const view=doc.bufferViews[im.bufferView]
  const image=bytes.subarray(binary+view.byteOffset,binary+view.byteOffset+view.byteLength)
  let raw=''
  for(let i=0;i<image.length;i+=8192)raw+=String.fromCharCode(...image.subarray(i,i+8192))
  return {geometry:g,size:doc.extras.size,roughness:pbr.roughnessFactor,
    opacity:pbr.baseColorFactor[3],uri:'data:'+im.mimeType+';base64,'+btoa(raw),
    width:im.extras.width,height:im.extras.height}
}
export function createStructureGlbs(T){
  const cache=new Map()
  function get(family,style){
    const key=family+'-'+style
    if(!cache.has(key)){
      const data=structureGlbData[key]
      if(!data)return null
      try{cache.set(key,readStructureGlb(T,data))}
      catch(err){console.error('[structure GLB]',key,err);cache.set(key,null)}
    }
    return cache.get(key)
  }
  function mesh(family,style,w,h,d,material){
    const asset=get(family,style)
    if(!asset)return new T.Mesh(new T.BoxGeometry(w,h,d),material)
    const m=new T.Mesh(asset.geometry,material)
    m.scale.set(w/asset.size[0],h/asset.size[1],d/asset.size[2])
    m.userData.structureGlb=family+'-'+style
    return m
  }
  return {get,mesh,stats:()=>({structureModels:[...cache.values()].filter(Boolean).length})}
}
