// Keep a CPU-backed copy of the authored albedo. GLTFLoader can resolve
// with a null map when its blob loader fails inside an embedded page.
function pixels(img,checkWhite){
  if(!img?.width||!img.height)return null
  const canvas=document.createElement('canvas')
  const scale=Math.min(1,2048/Math.max(img.width,img.height))
  canvas.width=Math.max(1,Math.round(img.width*scale))
  canvas.height=Math.max(1,Math.round(img.height*scale))
  const ctx=canvas.getContext('2d',{willReadFrequently:true})
  ctx.drawImage(img,0,0,canvas.width,canvas.height)
  const {data,width,height}=ctx.getImageData(0,0,canvas.width,canvas.height)
  if(checkWhite){
    let valid=false
    for(let i=0;i<data.length;i+=4){
      if(data[i+3]>8&&Math.min(data[i],data[i+1],data[i+2])<245){valid=true;break}
    }
    if(!valid)return null
  }
  return {data:new Uint8Array(data.buffer,data.byteOffset,data.byteLength),width,height}
}
async function fromEmbedded(parser,index){
  const image=parser.json.images?.[parser.json.textures[index].source]
  if(image?.bufferView==null)throw Error('未能讀取內嵌貼圖')
  const bytes=new Uint8Array(await parser.getDependency('bufferView',image.bufferView))
  const parts=[]
  for(let i=0;i<bytes.length;i+=16384)parts.push(String.fromCharCode(...bytes.subarray(i,i+16384)))
  const img=new Image()
  await new Promise((resolve,reject)=>{
    img.onload=resolve
    img.onerror=()=>reject(Error('角色貼圖解碼失敗，請重試'))
    img.src='data:'+image.mimeType+';base64,'+btoa(parts.join(''))
  })
  return img
}
export async function ensureBaseMaps(T,gltf,look){
  const parser=gltf.parser
  const required=['ceo','coo','vivy','vivy1','vivyNew','vivyNewLite'].includes(look)
  const materials=new Set()
  gltf.scene.traverse(n=>{if(n.isMesh)for(const m of [n.material].flat())materials.add(m)})
  let count=0
  for(const m of materials){
    const idx=parser.associations.get(m)?.materials??(parser.json.materials?.length===1?0:null)
    const ref=parser.json.materials?.[idx]?.pbrMetallicRoughness?.baseColorTexture
    if(!ref)continue
    count++
    const prev=m.map
    if(!required&&prev?.image?.width)continue
    let rgba
    try{rgba=pixels(prev?.image,required)}catch{}
    if(!rgba)rgba=pixels(await fromEmbedded(parser,ref.index),required)
    if(!rgba)throw Error('角色貼圖空白，請重試')
    const tex=new T.DataTexture(rgba.data,rgba.width,rgba.height)
    if(prev){
      tex.wrapS=prev.wrapS;tex.wrapT=prev.wrapT
      tex.offset.copy(prev.offset);tex.repeat.copy(prev.repeat)
      tex.center.copy(prev.center);tex.rotation=prev.rotation
    }
    tex.channel=prev?.channel??ref.texCoord??0
    tex.flipY=false
    tex.colorSpace=T.SRGBColorSpace
    tex.needsUpdate=true
    m.map=tex
    m.needsUpdate=true
  }
  if(required&&!count)throw Error('模型缺少主貼圖，請重試')
}
