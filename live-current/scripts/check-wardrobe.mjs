import {wardrobe} from '../client/src/office/wardrobe.js'
import assert from 'node:assert/strict'
const storage=new Map(),elements={}
globalThis.localStorage={getItem:k=>storage.get(k),setItem:(k,v)=>storage.set(k,v)}
globalThis.document={createElement:()=>({}),getElementById:id=>elements[id]??={value:id==='rigTarget'?'ceo':'',replaceChildren(){},append(){}}}
const model=wardrobe({})
let succeed=true
model.bind((role,id,done)=>{if(succeed)done()},()=>{})
for(const [role,id] of [['ceo','vivy'],['coo','vivy1'],['vivy','ceo']]){
  elements.rigTarget.value=role
  elements.rigTarget.onchange()
  elements.lookId.value=id
  elements.lookId.onchange()
  elements.actorName.value='角色'+role
  elements.lookName.value='衣服'+id
  elements.applyLook.onclick()
}
const saved=wardrobe({})
assert.deepEqual(saved.chosen,{ceo:'vivy',coo:'vivy1',vivy:'ceo'})
assert.equal(saved.labels.vivy1,'衣服vivy1')
assert.equal(saved.actors.ceo,'角色ceo')
succeed=false
elements.rigReset.onclick()
assert.deepEqual(wardrobe({}).chosen,saved.chosen)
succeed=true
elements.rigReset.onclick()
assert.deepEqual(wardrobe({}).chosen,{ceo:'vivy',coo:'vivy1',vivy:'vivy'})
console.log('PASS three roles, aliases, reload, failed change and reset')
