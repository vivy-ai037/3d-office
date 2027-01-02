import {TRIAL_LOOKS,trialLookAllowed} from './vivyTrial.js';
// Local appearance preferences. Asset and bot IDs never depend on editable labels.
export const profiles={ceo:'高速ババア',coo:'Leo 嘅 Muse',vivy:'Vivy'}
const names={ceo:'CEO 原裝',coo:'COO 原裝',vivy:'Vivy',vivy1:'Vivy 1',vivyNew:'Vivy 新造型（標準試用）',vivyNewLite:'Vivy 新造型（低模試用）',legacy:'舊版 COO',vroid:'VRoid（舊版）'}
const storageKey='office.leo.wardrobe.v2'
export function wardrobe(urls){
  const labels={...names},actors={...profiles},chosen={ceo:'ceo',coo:'coo',vivy:'vivy'}
  const clean=(v,fallback)=>typeof v==='string'&&v.trim()?v.trim().slice(0,20):fallback
  try{
    const data=JSON.parse(localStorage.getItem(storageKey)||'{}')
    for(const id of Object.keys(labels))labels[id]=clean(data.labels?.[id],names[id])
    for(const role of Object.keys(actors)){
      actors[role]=clean(data.actors?.[role],profiles[role])
      if(Object.hasOwn(names,data.chosen?.[role])&&trialLookAllowed(role,data.chosen[role]))chosen[role]=data.chosen[role]
    }
  }catch{}
  const get=id=>document.getElementById(id)
  function bind(load,refresh){
    const role=get('rigTarget'),look=get('lookId'),modelName=get('lookName'),actorName=get('actorName')
    const note=get('lookNote')
    const quick=document.createElement('div');quick.style.cssText='display:flex;flex-wrap:wrap;gap:7px;margin:8px 0';
    const heading=document.createElement('strong');heading.textContent='Vivy 快速換造型';heading.style.flexBasis='100%';quick.append(heading);
    const quickButtons=new Map();
    for(const id of ['vivy','vivy1',...TRIAL_LOOKS]){
      const b=document.createElement('button');b.type='button';b.textContent=id==='vivy'?'Vivy 原裝':names[id];
      b.style.cssText='flex:1;min-height:42px;border-radius:10px;padding:6px;background:#e4eadc;color:#31574b';
      b.onclick=()=>{role.value='vivy';redraw();look.value=id;modelName.value=labels[id];apply(false);};
      quickButtons.set(id,b);quick.append(b);
    }
    note.before(quick);
    function redraw(){
      const who=role.value
      look.replaceChildren()
      for(const [id,title] of Object.entries(labels)){
        if(!trialLookAllowed(who,id))continue;
        const option=document.createElement('option')
        option.value=id;option.textContent=title+' · '+id
        look.append(option)
      }
      look.value=chosen[who]
      modelName.value=labels[look.value]
      actorName.value=actors[who]
      for(const [id,b] of quickButtons){b.setAttribute('aria-pressed',String(chosen.vivy===id));b.style.outline=chosen.vivy===id?'2px solid #559c76':'none';}
    }
    role.onchange=redraw
    look.onchange=()=>{modelName.value=labels[look.value]}
    function apply(reset){
      const who=role.value,id=reset?who:look.value
      const name=reset?profiles[who]:clean(actorName.value,profiles[who])
      const label=reset?names[id]:clean(modelName.value,names[id])
      return load(who,id,()=>{
        chosen[who]=id;actors[who]=name;labels[id]=label
        refresh()
        if(role.value===who)redraw()
        try{
          localStorage.setItem(storageKey,JSON.stringify({actors,chosen,labels}))
          note.textContent='已儲存至本機 · '+who.toUpperCase()+' / '+label
        }catch{note.textContent='已套用，瀏覽器未能保存設定。'}
      })
    }
    get('applyLook').onclick=()=>apply(false)
    get('rigReset').onclick=()=>apply(true)
    redraw();refresh()
  }
  return {labels,actors,chosen,urls,bind}
}
