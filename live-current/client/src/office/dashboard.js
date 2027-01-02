export const defaults={low:'#e04b3a',mid:'#e7a421',high:'#57b84e',accent:'#15695f'}
export const palette={...defaults}
export const quotaColor=pct=>pct<20?palette.low:pct<50?palette.mid:palette.high

export function dashboard(api,controls,redraw,groundPoint,performanceOptions){
  const get=id=>document.getElementById(id)
  const panel=get('panel'),toggle=get('boardToggle')
  toggle.textContent='任務'
  toggle.setAttribute('aria-controls','panel')
  panel.setAttribute('aria-label','辦公室選單')
  const tabs=document.createElement('nav')
  tabs.id='officeTabs'
  if(performanceOptions?.staffSection)panel.append(performanceOptions.staffSection)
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
    <h2>模型及效能</h2>
    <label>畫面質素 <select id="visualQuality" aria-label="畫面質素">
      <option value="auto">自動</option><option value="cinema">電影</option><option value="refined">精緻</option>
      <option value="balanced">均衡</option><option value="efficient">流暢</option>
      <option value="classic">原有畫質</option>
    </select></label>
    <button id="visualPreview" type="button">預覽 CEO 辦公區</button>
    <p id="visualNote" role="status">只影響你嘅畫面，唔改場景。</p>
    <label>家具模型版本 <select id="assetVariant" aria-label="家具模型版本">
      <option value="standard">標準版</option>
      <option value="lite">輕量版</option></select></label>
    <p>所有 GLB 家具已取代原有物品；蘑菇枱燈、咖啡杯、盆栽、記事簿喺建造目錄「佈置」入面揀，可放枱面、櫃面或地面。切換版本唔會改已放置位置。</p>
    <label><input id="floorBatch" type="checkbox" checked> 合併地板渲染（遊覽模式）</label>
    <button id="assetStats" type="button">查看渲染統計</button>
    <p id="assetNote" role="status">GLB 家具常駐載入，唔使開關。</p>
    <output id="perfMonitor" hidden aria-label="即時渲染統計"></output>
    <h2>辦公室配色</h2>
    <div id="swatches"></div>
    <button id="publishColors">套用至全辦公室</button> <button id="resetColors">預覽預設</button>
    <p id="colorNote" role="status">揀色只會本機預覽。套用後所有人都會見到。</p>`
  panel.append(extras)
  panel.prepend(tabs)
  // Group existing tools by the player's intent, not by implementation.
  const groups={
    tasks:['任務','指令'],
    people:['狀態',...(performanceOptions?.staffSection?['員工']:[]),'模型'],
    settings:['設定','資料']
  }
  const nav=get('topBtns')
  nav.setAttribute('role','navigation')
  nav.setAttribute('aria-label','辦公室主選單')
  function navButton(id,label){
    const b=document.createElement('button')
    b.type='button';b.id=id;b.textContent=label
    b.setAttribute('aria-controls','panel')
    nav.append(b);return b
  }
  const people=navButton('peopleBtn','人物'),settings=navButton('settingsBtn','更多')
  const routes={tasks:toggle,people,settings}
  let page='任務',group='tasks'
  function select(name){
    page=name
    group=Object.keys(groups).find(g=>groups[g].includes(name))||'tasks'
    sections.forEach(s=>s.hidden=s.dataset.page!==name)
    extras.hidden=name!=='設定'
    for(const b of tabs.children){
      b.hidden=!groups[group].includes(b.textContent)
      b.setAttribute('aria-pressed',String(b.textContent===name))
    }
    panel.scrollTop=0
    sync()
  }
  function sync(){
    for(const [key,b] of Object.entries(routes))
      b.setAttribute('aria-expanded',String(panel.classList.contains('open')&&group===key))
  }
  function openGroup(key){
    const close=panel.classList.contains('open')&&group===key
    if(!close)select(groups[key][0])
    panel.classList.toggle('open',!close);sync()
  }
  // The old scene listener toggles the task board, so route it here instead.
  toggle.addEventListener('click',e=>{e.stopImmediatePropagation();openGroup('tasks')},true)
  people.onclick=()=>openGroup('people')
  settings.onclick=()=>openGroup('settings')
  nav.addEventListener('click',e=>{
    if(e.target.closest('#buildBtn,#sceneBtn'))panel.classList.remove('open')
  },true)
  for(const label of Object.values(groups).flat()){
    const b=document.createElement('button')
    b.type='button';b.textContent=label;b.onclick=()=>select(label)
    tabs.append(b)
  }
  select(page)
  get('panelClose').textContent='×'
  new MutationObserver(sync).observe(panel,{attributes:true,attributeFilter:['class']});sync()
  document.addEventListener('keydown',e=>{
    if(e.key==='Escape'&&panel.classList.contains('open')){panel.classList.remove('open');routes[group].focus()}
  })
  if(performanceOptions){
    const batch=get('floorBatch'),note=get('assetNote')
    batch.checked=performanceOptions.stats().batchingEnabled
    batch.onchange=()=>performanceOptions.setBatching(batch.checked)
    const variantSel=get('assetVariant')
    if(variantSel&&performanceOptions.setVariant){
      variantSel.value=performanceOptions.variant?performanceOptions.variant():'standard'
      variantSel.onchange=async()=>{
        variantSel.disabled=true;note.textContent='載入模型中…'
        try{
          const r=await performanceOptions.setVariant(variantSel.value)
          note.textContent='家具模型已切換'+(variantSel.value==='lite'?'輕量版':'標準版')+'（載入 '+r.loaded+' 款 / 失敗 '+r.failed+' 款，失敗保留後備造型）'
        }catch{note.textContent='模型庫暫時無法連線，保留現有家具'}
        finally{variantSel.disabled=false}
      }
    }
    const quality=get('visualQuality'),qualityNote=get('visualNote')
    const tierName={cinema:'電影',refined:'精緻',balanced:'均衡',efficient:'流暢',classic:'原有畫質'}
    let lastQuality=''
    function describeQuality(){
      const s=performanceOptions.stats()
      const next=quality.value+'/'+s.effectiveTier
      if(lastQuality===next)return
      lastQuality=next
      const label=tierName[s.effectiveTier]||'調整中'
      qualityNote.textContent=quality.value==='auto'?'自動調節中 · 目前用緊'+label+'。只影響呢部裝置。':
        quality.value===s.effectiveTier?'目前用緊'+label+'。只影響呢部裝置。':'因應效能，暫時用緊'+label+'。'
    }
    if(performanceOptions.setVisualMode){
      quality.value=performanceOptions.visualMode()
      quality.onchange=()=>{
        performanceOptions.setVisualMode(quality.value)
        lastQuality=''
        requestAnimationFrame(()=>requestAnimationFrame(describeQuality))
      }
      get('visualPreview').onclick=()=>{
        const found=performanceOptions.previewQuality?.()
        if(!found){qualityNote.textContent='現有場景搵唔到 CEO 房或工位。';return}
        quality.value='cinema';performanceOptions.setVisualMode('cinema')
        qualityNote.textContent='電影畫質預覽中'
        panel.classList.remove('open')
      }
    }
    const statsButton=get('assetStats'),monitor=get('perfMonitor')
    let showStats=false
    function refreshStats(){
      if(!showStats||!panel.classList.contains('open')||extras.hidden)return
      const s=performanceOptions.stats()
      const fmt=v=>Number.isFinite(v)?v.toLocaleString():'—'
      monitor.textContent=(tierName[s.effectiveTier]||'')+' · FPS '+fmt(s.fps)+' · CPU 幀耗時 '+fmt(s.cpuMs)+' ms · Draw Calls '+fmt(s.calls)+' · 三角面 '+fmt(s.triangles)+' · 貼圖 '+fmt(s.textures)+' · 幾何 '+fmt(s.geometries)+' · 陰影 '+fmt(s.shadowSize)+' px · 接觸陰影 '+fmt(s.contactDrawCalls)+' 批次 · 自適應級別 '+fmt(s.qualityStep)+' · 員工 '+fmt(s.visibleStaff)+'/'+fmt(s.staff)+' · 遠距模型 '+fmt(s.liteStaff)+' · 員工三角面 '+fmt(s.staffTriangles)
    }
    statsButton.onclick=()=>{
      showStats=!showStats;monitor.hidden=!showStats
      statsButton.textContent=showStats?'隱藏即時渲染統計':'查看渲染統計'
      statsButton.setAttribute('aria-pressed',String(showStats))
      refreshStats()
    }
    setInterval(()=>{
      if(!panel.classList.contains('open')||extras.hidden)return
      if(performanceOptions.setVisualMode)describeQuality()
      refreshStats()
    },1000)
  }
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
