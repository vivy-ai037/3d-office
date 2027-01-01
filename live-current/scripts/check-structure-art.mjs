// Optional authoring/texture regression test. Requires sharp.
import assert from 'node:assert/strict'
import {createRequire} from 'node:module'
import {readFileSync} from 'node:fs'
import {createHash} from 'node:crypto'
import {structureGlbData} from '../client/src/office/structureGlbData.js'
const sharp=createRequire(import.meta.url)('sharp')
const signatures=new Set()
let bytes=0
for(const [key,value] of Object.entries(structureGlbData)){
  const glb=Buffer.from(value,'base64'),jsonLength=glb.readUInt32LE(12)
  bytes+=glb.length
  assert.deepEqual(glb,readFileSync(new URL('../assets/stage4e/'+key+'.glb',import.meta.url)))
  const doc=JSON.parse(glb.subarray(20,20+jsonLength).toString())
  const im=doc.images[0],v=doc.bufferViews[im.bufferView],off=28+jsonLength+v.byteOffset
  const {data,info}=await sharp(glb.subarray(off,off+v.byteLength)).ensureAlpha().raw().toBuffer({resolveWithObject:true})
  assert.equal(info.width,512,key)
  assert.equal(info.height,key.startsWith('wall-')?640:512,key)
  let lo=255,hi=0,translucent=0,opaque=0,sum=0
  for(let i=0;i<data.length;i+=4){
    const y=.2126*data[i]+.7152*data[i+1]+.0722*data[i+2]
    lo=Math.min(lo,y);hi=Math.max(hi,y);sum+=y
    if(data[i+3]<200)translucent++
    if(data[i+3]>245)opaque++
  }
  assert.ok(hi-lo>9,key+' has material detail')
  if(key==='wall-mint_glass'){
    assert.equal(im.mimeType,'image/png')
    assert.equal(doc.materials[0].alphaMode,'BLEND')
    assert.ok(translucent/(info.width*info.height)>.8,'clear glass upper/lower panes')
    assert.ok(opaque/(info.width*info.height)>.02,'opaque frame texture')
  }else{
    assert.equal(im.mimeType,'image/jpeg')
    assert.equal(translucent,0)
  }
  signatures.add(createHash('sha256').update(data).digest('hex'))
  console.log(key,info.width+'x'+info.height,Math.round(hi-lo)+' luma range')
}
assert.equal(signatures.size,18)
assert.ok(bytes<843388,'new files must be smaller than 4E originals')
console.log('PASS 18 actual decoded material images, alpha and combined GLB byte budget',bytes)
