import {ensureBaseMaps} from '../client/src/office/baseMaps.js'
import assert from 'node:assert/strict'
const T=await import(process.argv[2]||'three')
let image,blank=false
globalThis.document={createElement:()=>({getContext:()=>({
  drawImage(i){image=i},
  getImageData(){return {width:1,height:1,data:new Uint8ClampedArray(image.bad||blank?[255,255,255,255]:[80,55,22,255])}}
})})}
globalThis.Image=class{
  width=1;height=1
  set src(url){assert.equal(url,'data:image/png;base64,AQI=');this.onload()}
}
const m=new T.MeshStandardMaterial()
const gltf={scene:new T.Mesh(new T.BoxGeometry(),m),parser:{
  json:{materials:[{pbrMetallicRoughness:{baseColorTexture:{index:0}}}],textures:[{source:0}],images:[{bufferView:1,mimeType:'image/png'}]},
  associations:new Map(),getDependency:async()=>new Uint8Array([1,2])}}
for(const initial of [null,new T.Texture({width:1,height:1,bad:true})]){
  m.map=initial
  await ensureBaseMaps(T,gltf,'vivy')
  assert.ok(m.map.isDataTexture)
  assert.deepEqual([...m.map.image.data],[80,55,22,255])
  assert.equal(m.map.colorSpace,T.SRGBColorSpace)
  assert.equal(m.map.flipY,false)
}
blank=true
await assert.rejects(ensureBaseMaps(T,gltf,'ceo'),/貼圖空白/)
console.log('PASS missing, white and unrecoverable albedo')
