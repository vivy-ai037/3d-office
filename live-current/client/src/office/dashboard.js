export const defaults={low:'#e04b3a',mid:'#e7a421',high:'#57b84e',accent:'#15695f'}
export const palette={...defaults}
export const quotaColor=pct=>pct<20?palette.low:pct<50?palette.mid:palette.high

export function dashboard(api,controls,redraw,groundPoint){
  const get=id=>document.getElementById(id)
  const panel=get('panel'),toggle=get('boardToggle')
  toggle.textContent='選單'
  toggle.setAttribute('aria-controls','panel')
  panel.setAttribute('aria-label','辦公室選單')
  const tabs=document.createElement('nav')
  tabs.id='officeTabs'
  const sections=[...panel.querySelectorAll(':scope > section')]
  const extras=document.createElement('section')
  extras.innerHTML=`
    <h2>臨時訪客</h2>
    <form id="joinGuest"><input required maxlength="16" placeholder="顯示名稱" aria-label="訪客名稱">
    <input type="color" aria-label="外觀" value="#3d99a5"><button>加入</button></form>
    <button id="exitGuest" hidden>離開</button>
    <p id="guestNote" role="status">加入後輕點地面移動。離線約一分鐘後消失。</p>
    <h2>鏡頭</h2><label>旋轉速度 <input id="orbitSpeed" type="range" min="25" max="105" value="62"></label>
    <p>單指或滑鼠左鍵拖曳旋轉，雙指平移、捏合縮放。建造時拖地板或未選物件轉視角，點選家具後再拖可搬動，地板可用方向鍵或 Alt 拖動，俯視圖拖動平移。</p>
    <h2>辦公室配色</h2>
    <div id="swatches"></div>
    <button id="publishColors">套用至全辦公室</button> <button id="resetColors">預覽預設</button>
    <p id="colorNote" role="status">揀色只會本機預覽。套用後所有人都會見到。</p>`
  panel.append(extras)
  panel.prepend(tabs)
  function select(name){
    sections.forEach(s=>s.hidden=s.dataset.page!==name)
    extras.hidden=name!=='設定'
    for(const b of tabs.children)b.setAttribute('aria-pressed',String(b.textContent===name))
    panel.scrollTop=0
  }
  for(const label of ['任務','狀態','指令','模型','設定','資料']){
    const b=document.createElement('button')
    b.textContent=label;b.onclick=()=>select(label);tabs.append(b)
  }
  select('任務')
  get('panelClose').textContent='×'
  const sync=()=>toggle.setAttribute('aria-expanded',String(panel.classList.contains('open')))
  new MutationObserver(sync).observe(panel,{attributes:true,attributeFilter:['class']});sync()
  document.addEventListener('keydown',e=>{
    if(e.key==='Escape'&&panel.classList.contains('open')){panel.classList.remove('open');toggle.focus()}
  })
  const speed=get('orbitSpeed')
  try{speed.value=localStorage.getItem('office.orbit')||'62'}catch{}
  controls.rotateSpeed=Number(speed.value)/100
  speed.oninput=()=>{controls.rotateSpeed=Number(speed.value)/100;try{localStorage.setItem('office.orbit',speed.value)}catch{}}
  function apply(value){
    Object.assign(palette,value)
    document.documentElement.style.setProperty('--office-accent',palette.accent)
    const rgb=palette.accent.slice(1).match(/../g).map(c=>parseInt(c,16))
    document.documentElement.style.setProperty('--office-contrast',rgb[0]*.299+rgb[1]*.587+rgb[2]*.114>145?'#102820':'white')
    for(const k in defaults)get('tone-'+k).value=palette[k]
    redraw()
  }
  for(const [key,title] of Object.entries({high:'充足',mid:'中等',low:'偏低',accent:'主色'})){
    const label=document.createElement('label'),input=document.createElement('input')
    input.type='color';input.id='tone-'+key
    input.oninput=()=>{apply({[key]:input.value});get('colorNote').textContent='本機預覽中'}
    label.append(input,title);get('swatches').append(label)
  }
  apply(defaults)
  window.addEventListener('office-palette',e=>apply(e.detail))
  get('resetColors').onclick=()=>{apply(defaults);get('colorNote').textContent='預覽預設配色'}
  get('publishColors').onclick=async()=>{
    try{await api.saveTheme({...palette});get('colorNote').textContent='已同步至辦公室'}
    catch{get('colorNote').textContent='未能儲存，目前只限本機預覽。'}
  }
  const form=get('joinGuest'),leave=get('exitGuest'),note=get('guestNote')
  let guest=null,busy=false,timer
  async function send(next,exit=false){
    if(busy)return
    busy=true
    try{
      const result=await api.visitOffice({...next,leave:exit})
      if(!result.ok)throw Error()
      guest=exit?null:next
      clearInterval(timer)
      if(guest)timer=setInterval(()=>send(guest),15000)
      form.hidden=!!guest;leave.hidden=!guest
      note.textContent=guest?'已加入，收起選單後輕點地面移動。':'已離開'
    }catch{note.textContent='同步失敗，請檢查連線或稍後再試。'}
    finally{busy=false}
  }
  form.onsubmit=e=>{
    e.preventDefault()
    const name=form.elements[0].value.trim()
    if(!name)return
    send({id:crypto.randomUUID(),key:crypto.randomUUID(),name,color:form.elements[1].value,x:Math.random()*4-2,z:3})
  }
  leave.onclick=()=>send(guest,true)
  return e=>{
    if(!guest)return
    const p=groundPoint(e)
    if(p&&Math.hypot(p.x,p.z)<60)send({...guest,x:p.x,z:p.z})
  }
}
