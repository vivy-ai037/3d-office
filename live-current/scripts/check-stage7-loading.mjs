import assert from 'node:assert/strict'
import {createAssetQueue} from '../client/src/office/assetLibrary.js'
const queue=createAssetQueue(2)
let active=0,peak=0,completed=[]
let releases=[]
const tasks=Array.from({length:8},(_,i)=>queue(async()=>{
  active++;peak=Math.max(peak,active)
  await new Promise(resolve=>releases.push(resolve))
  active--;completed.push(i)
  if(i===3)throw Error('expected failure')
  return i
}))
const settled=Promise.allSettled(tasks)
await Promise.resolve();assert.equal(active,2)
while(completed.length<8){
  releases.splice(0).forEach(resolve=>resolve())
  await new Promise(r=>setTimeout(r,0))
}
const result=await settled
assert.equal(peak,2);assert.equal(result.filter(x=>x.status==='fulfilled').length,7)
assert.equal(result[3].status,'rejected')
assert.equal(completed.length,8)
console.log('PASS Stage 7 bounded furniture loading, queue drains after a failed asset')
