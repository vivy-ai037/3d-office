// Gender routing (updated 9e5152fc code) + toilet sign GLBs.
// Run: node scripts/check-gender-toilet-signs.mjs
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {getCharacterGender,canUseToilet,chooseToiletDestination}
  from '../client/src/office/characterGender.js'
let n=0;const ok=(c,m)=>{assert(c,m);console.log('ok',m);n++}
ok(getCharacterGender({id:'vivy'})==='female','Vivy female')
ok(getCharacterGender({id:'ceo'})==='male'&&getCharacterGender({id:'coo'})==='male',
  'CEO/COO male (default)')
const signs=[{id:'m',gender:'male',x:0,z:0},{id:'w',gender:'female',x:4,z:0}]
ok(chooseToiletDestination({id:'vivy'},signs).id==='w','Vivy -> women sign')
ok(chooseToiletDestination({id:'ceo'},signs).id==='m','CEO -> men sign')
ok(!canUseToilet({id:'vivy'},signs[0])&&canUseToilet({id:'vivy'},signs[1]),
  'canUseToilet gender-gated')
const scene=readFileSync(new URL('../client/src/office/scene.ts',import.meta.url),'utf8')
ok(scene.includes("from './characterGender.js'")
  &&scene.includes('a.gender=getCharacterGender({id:a.who})')
  &&scene.includes('__officeToiletDestination'),
  'scene wires gender field + toilet destination')
const cat=readFileSync(new URL('../client/src/office/catalog.ts',import.meta.url),'utf8')
ok(cat.includes("toilet_men_sign:{label:'男廁牌',w:0.5,d:0.5")
  &&cat.includes("toilet_women_sign:{label:'女廁牌',w:0.5,d:0.5"),
  'catalog kinds 0.5x0.5')
const C=JSON.parse(readFileSync(new URL('../server/src/assets/furniture.ts',import.meta.url),'utf8')
  .match(/furnitureCatalog = (.*?) as const;/)[1])
for(const id of ['toilet-men-sign','toilet-men-sign-lite','toilet-women-sign','toilet-women-sign-lite']){
  const e=C.find(a=>a.id===id)
  ok(e&&e.always===true&&e.w===0.5&&e.d===0.5,`${id} in Asset Library always 0.5x0.5`)
}
console.log(`\nall ${n} gender/toilet-sign checks passed`)
