// Authoring tool. Run with Node and the optional @napi-rs/canvas and
// sharp installed in an authoring environment (no runtime dependency).
import * as T from 'three'
import { createRequire } from 'node:module'
import { writeFileSync, mkdirSync } from 'node:fs'
import { createHash } from 'node:crypto'
import { WALL_STYLES } from '../client/src/office/wallSystem.js'
import { FLOOR_STYLES } from '../client/src/office/floorSystem.js'
import { renderStructureTexture } from './structure-texture-art.mjs'
const require=createRequire(import.meta.url),sharp=require('sharp')
const dir=new URL('../assets/stage4e/',import.meta.url)
mkdirSync(dir,{recursive:true})
const bundle={}
function glb(family,style,def,image,w,h,mimeType){
  const wall=family==='wall',size=wall?[2,2.5,.1]:[2,.05,2]
  const geo=new T.BoxGeometry(...size)
  const uv=geo.attributes.uv.clone()
  for(let i=0;i<uv.count;i++)uv.setY(i,1-uv.getY(i))
  const chunks=[],views=[],accessors=[]
  let offset=0
  function view(bytes,target){
    const pad=(4-bytes.length%4)%4
    const v={buffer:0,byteOffset:offset,byteLength:bytes.length}
    if(target)v.target=target
    views.push(v);chunks.push(bytes,Buffer.alloc(pad));offset+=bytes.length+pad
    return views.length-1
  }
  function attr(a,type,componentType,target,min,max){
    const v={bufferView:view(Buffer.from(a.array.buffer,a.array.byteOffset,a.array.byteLength),target),componentType,count:a.count,type}
    if(min){v.min=min;v.max=max}
    accessors.push(v);return accessors.length-1
  }
  const position=attr(geo.attributes.position,'VEC3',5126,34962,size.map(v=>-v/2),size.map(v=>v/2))
  const normal=attr(geo.attributes.normal,'VEC3',5126,34962)
  const texcoord=attr(uv,'VEC2',5126,34962)
  const indices=attr(geo.index,'SCALAR',5123,34963,[0],[23])
  const imageView=view(image)
  const id=family+'-'+style
  const material={name:id,pbrMetallicRoughness:{baseColorTexture:{index:0},baseColorFactor:[1,1,1,def.transparent ? .68 : 1],metallicFactor:0,roughnessFactor:def.roughness},doubleSided:wall}
  if(def.transparent)material.alphaMode='BLEND'
  const j={asset:{version:'2.0',generator:'3D Office modular structure'},scene:0,scenes:[{nodes:[0]}],
    nodes:[{mesh:0,name:id,translation:[0,size[1]/2,0]}],
    meshes:[{name:id,primitives:[{attributes:{POSITION:position,NORMAL:normal,TEXCOORD_0:texcoord},indices,material:0}]}],
    materials:[material],textures:[{source:0,sampler:0}],images:[{bufferView:imageView,mimeType,extras:{width:w,height:h}}],
    samplers:[{magFilter:9729,minFilter:9987,wrapS:wall?33071:10497,wrapT:wall?33071:10497}],
    accessors,bufferViews:views,buffers:[{byteLength:offset}],extras:{family,style,size}}
  let js=Buffer.from(JSON.stringify(j));js=Buffer.concat([js,Buffer.alloc((4-js.length%4)%4,32)])
  const head=Buffer.alloc(12),jh=Buffer.alloc(8),bh=Buffer.alloc(8)
  head.writeUInt32LE(0x46546c67);head.writeUInt32LE(2,4);head.writeUInt32LE(28+js.length+offset,8)
  jh.writeUInt32LE(js.length);jh.writeUInt32LE(0x4e4f534a,4);bh.writeUInt32LE(offset);bh.writeUInt32LE(0x004e4942,4)
  return Buffer.concat([head,jh,js,bh,...chunks])
}
for(const [family,defs] of [['wall',WALL_STYLES],['floor',FLOOR_STYLES]]){
  for(const [style,def] of Object.entries(defs)){
    const wall=family==='wall',w=512,h=wall?640:512
    const art=renderStructureTexture(family,style,w,h)
    const encoder=sharp(art.data,{raw:{width:w,height:h,channels:art.channels}})
    const image=art.alpha?await encoder.png({compressionLevel:9,palette:true,quality:96}).toBuffer():
      await encoder.jpeg({quality:88,chromaSubsampling:'4:4:4'}).toBuffer()
    const bytes=glb(family,style,def,image,w,h,art.alpha?'image/png':'image/jpeg'),id=family+'-'+style
    writeFileSync(new URL(id+'.glb',dir),bytes)
    bundle[id]=bytes.toString('base64')
    console.log(id,bytes.length,createHash('sha256').update(bytes).digest('hex').slice(0,12))
  }
}
const groups=[[],[],[],[],[]]
const entries=Object.entries(bundle)
let wallIndex=0
for(const [key,value] of entries){
  groups[key.startsWith('wall-')?Math.floor(wallIndex++/2):4].push([key,value])
}
for(let i=0;i<groups.length;i++){
  writeFileSync(new URL('../client/src/office/structureGlbPart'+i+'.js',import.meta.url),
    '// Generated GLB bytes. Do not hand edit.\nexport default '+JSON.stringify(Object.fromEntries(groups[i]),null,2)+'\n')
}
writeFileSync(new URL('../client/src/office/structureGlbData.js',import.meta.url),
  '// Generated manifest by generate-structure-glbs.mjs.\n'+groups.map((_,i)=>"import part"+i+" from './structureGlbPart"+i+".js'").join('\n')+
  '\nexport const structureGlbData={'+groups.map((_,i)=>'...part'+i).join(',')+'}\n')
