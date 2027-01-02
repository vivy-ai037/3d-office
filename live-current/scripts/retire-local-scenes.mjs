// Explicit LOCAL maintenance, never executed on Muse and never at startup.
// Usage: bun scripts/retire-local-scenes.mjs --apply
import { Database } from 'bun:sqlite'
import { existsSync } from 'node:fs'
import { resolve } from 'node:path'
const apply=process.argv.includes('--apply')
const endpoint='http://127.0.0.1:8788/actions'
const keepName='Harbor HQ・海港辦公室 V2'
const oldNames=new Set(['公司辦公室v9香港凹凸','Harbor HQ・海港創意辦公室'])
async function action(action,args={}){
  const response=await fetch(endpoint,{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({action,args}),signal:AbortSignal.timeout(10000)})
  if(!response.ok)throw Error('後端 '+response.status+'：'+(await response.text()).slice(0,200))
  const payload=await response.json()
  if(payload.error)throw Error(payload.error)
  return payload
}
function verified(payload){
  const current=payload.scenes?.find(s=>s.id===payload.activeSceneId)
  if(!payload.hasLayout||!Array.isArray(payload.items)||!payload.items.length||current?.name!==keepName)
    throw Error('V2 未成功載入或唔係目前場景；停止清理，冇刪除任何資料')
  return current
}
const layout=await action('getLayout')
const current=verified(layout)
const candidates=layout.scenes.filter(s=>!s.preset&&s.id!==current.id&&oldNames.has(s.name))
console.table(candidates)
if(!apply){console.log('只預覽。確認後加 --apply，先備份再刪除。');process.exit(0)}
if(!candidates.length){console.log('冇需要清理嘅舊場景。');process.exit(0)}
const dbPath=resolve(import.meta.dir,'../local/office.db')
if(!existsSync(dbPath))throw Error('搵唔到本機 office.db；停止')
const db=new Database(dbPath,{readonly:true})
const stamp=new Date().toISOString().replace(/[:.]/g,'-')
const backup=resolve(import.meta.dir,'../local/office-backup-'+stamp+'.db')
function snapshot(d){
  return {active:d.query('SELECT active_scene_id,json_array_length(data) AS items FROM layout WHERE id=1').get(),
    scenes:d.query('SELECT id,name,is_preset,json_array_length(data) AS items FROM scenes ORDER BY id').all()}
}
const original=snapshot(db)
if(original.active?.active_scene_id!==current.id||original.active?.items!==layout.items.length||
   candidates.some(c=>!original.scenes.some(s=>s.id===c.id&&s.name===c.name&&s.is_preset===0)))
  throw Error('本機 Database 同埋 API 狀態不一致；停止清理')
try{db.query('VACUUM INTO ?').run(backup)}finally{db.close()}
const copy=new Database(backup,{readonly:true})
try{
  if(JSON.stringify(snapshot(copy))!==JSON.stringify(original))throw Error('備份驗證唔成功，停止清理')
}finally{copy.close()}
console.log('已驗證備份：'+backup)
for(const c of candidates){
  const live=await action('getLayout');verified(live)
  if(!live.scenes.some(s=>s.id===c.id&&s.name===c.name&&!s.preset&&s.id!==live.activeSceneId))
    throw Error('舊場景狀態已改變，停止清理')
  verified(await action('deleteScene',{id:c.id}))
  console.log('已刪除：'+c.name)
}
const final=await action('getLayout');verified(final)
console.table(final.scenes.map(s=>({id:s.id,name:s.name,items:s.itemCount})))
console.log('保留目前 V2：'+final.items.length+' 件；原始備份：'+backup)
