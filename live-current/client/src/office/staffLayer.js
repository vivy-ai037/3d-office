import { clone } from 'three/addons/utils/SkeletonUtils.js';
import { bindHumanoidRig } from './humanoidRig.js';
import * as female from '../assets/staffFemale.js';
import * as male from '../assets/staffMale.js';

// One parsed template per model; SkeletonUtils gives every employee a private
// skeleton, while textures/materials/geometries are shared.
export function staffLayer(T,scene,api,options){
  const {ground,point,valid,route,spawn,notify,decode,canShow}=options;
  const templates=new Map(), live=new Map();
  let rows=[], pending=null, busy=false, selected='', lastSignature='', refreshQueued=false;
  const loadModel=async kind=>{
    const pack=kind==='female' ? female : male;
    const bytes=await decode('staff-'+kind,{bytes:pack.bytes},pack.chunks,true);
    if(globalThis.crypto?.subtle){const hash=Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',bytes))).map(v=>v.toString(16).padStart(2,'0')).join('');if(hash!==pack.sha256)throw Error('Staff GLB checksum mismatch');}
    const gltf=await new T.GLTFLoader().parseAsync(bytes,'');
    const model=gltf.scene;
    const box=new T.Box3().setFromObject(model);
    if(box.isEmpty())throw Error('Empty staff model');
    const height=box.max.y-box.min.y;
    const wrapper=new T.Group();wrapper.add(model);model.position.y-=box.min.y;
    wrapper.scale.setScalar(1.68/height);
    wrapper.traverse(o=>{if(o.isMesh){o.castShadow=true;o.receiveShadow=true;
      // Shared materials; preserve embedded base color and normal maps.
      if(o.material){o.material.metalness=Math.min(o.material.metalness??0,.15);o.material.roughness=Math.max(o.material.roughness??.6,.55);}
    }});
    if(!bindHumanoidRig(T,wrapper).valid)throw Error('Staff rig failed validation');
    return wrapper;
  };
  function template(kind){
    if(!templates.has(kind)){
      const p=loadModel(kind).catch(e=>{templates.delete(kind);throw e;});
      templates.set(kind,p);
    }
    return templates.get(kind);
  }
  function label(text){
    const c=document.createElement('canvas');c.width=384;c.height=88;
    const ctx=c.getContext('2d');ctx.fillStyle='#f8f7ed';ctx.beginPath();ctx.roundRect(6,6,372,76,24);ctx.fill();
    ctx.font='bold 34px sans-serif';ctx.textAlign='center';ctx.textBaseline='middle';ctx.fillStyle='#31574b';
    ctx.fillText(text,192,44,344);
    const tex=new T.CanvasTexture(c);tex.colorSpace=T.SRGBColorSpace;
    const sprite=new T.Sprite(new T.SpriteMaterial({map:tex,depthTest:false,transparent:true}));
    sprite.position.y=1.97;sprite.scale.set(1.85,.424,1);sprite.renderOrder=30;return sprite;
  }
  function disposeLabel(a){if(!a.tag)return;a.root.remove(a.tag);a.tag.material.map.dispose();a.tag.material.dispose();}
  function remove(id){
    const a=live.get(id);if(!a)return;disposeLabel(a);
    a.model?.traverse(o=>{if(o.isSkinnedMesh)o.skeleton.dispose();});
    scene.remove(a.root);live.delete(id);
  }
  function add(row){
    const root=new T.Group();root.name='staff:'+row.id;
    const p=spawn(row.x,row.z);root.position.set(p[0],ground(p[0],p[1]),p[1]);
    root.rotation.y=Math.PI;scene.add(root);
    const a={root,row,model:null,tag:label(row.name),path:[],target:[row.x,row.z],phase:0,pose:[],loadToken:0,failedAt:0};root.add(a.tag);live.set(row.id,a);
    install(a,row.model);return a;
  }
  function install(a,kind){
    const token=++a.loadToken;
    template(kind).then(src=>{
      if(live.get(a.row.id)!==a||a.loadToken!==token)return;
      const model=clone(src);
      if(a.model){a.root.remove(a.model);a.model.traverse(o=>{if(o.isSkinnedMesh)o.skeleton.dispose();});}
      a.model=model;a.root.add(model);a.root.updateMatrixWorld(true);
      const rig=bindHumanoidRig(T,model);a.pose=[];
      // Convert the office-world X axis into each joint's rest-local frame.
      // This supports down-arms A-pose as well as articulated humanoid rigs.
      for(const [name,b] of Object.entries(rig.bones)){
        if(!b)continue;
        const q=b.getWorldQuaternion(new T.Quaternion());
        const axis=new T.Vector3(1,0,0).applyQuaternion(a.root.getWorldQuaternion(new T.Quaternion())).applyQuaternion(q.invert());
        a.pose.push({name,b,rest:b.quaternion.clone(),axis});
      }
      a.failedAt=0;
    }).catch(e=>{if(live.get(a.row.id)===a){a.failedAt=Date.now();notify('員工模型暫未載入：'+String(e.message||e));}});
  }
  function sync(next){
    const ids=new Set(next.map(r=>r.id));for(const id of live.keys())if(!ids.has(id))remove(id);
    for(const row of next){
      let a=live.get(row.id);if(!a){add(row);continue;}
      if(a.row.name!==row.name){disposeLabel(a);a.tag=label(row.name);a.root.add(a.tag);}
      if(a.row.model!==row.model)install(a,row.model);
      else if(a.failedAt&&Date.now()-a.failedAt>20000){a.failedAt=0;install(a,row.model);}
      if(a.target[0]!==row.x||a.target[1]!==row.z){
        a.target=[row.x,row.z];
        const path=route([a.root.position.x,a.root.position.z],a.target);
        a.path=path||[];if(!path)notify(row.name+' 嘅目的地通道受阻');
      }
      a.row=row;
    }
    rows=next;
  }
  function tick(dt){
    for(const a of live.values()){
      const root=a.root;root.visible=canShow();
      if(!root.visible)continue;
      let moving=false;
      if(a.path.length){
        const [x,z]=a.path[0],dx=x-root.position.x,dz=z-root.position.z,d=Math.hypot(dx,dz);
        if(d<.05)a.path.shift();
        else{
          const step=Math.min(d,dt*1.4),nx=root.position.x+dx/d*step,nz=root.position.z+dz/d*step;
          // A layout edit can invalidate an already planned movement.
          if(!valid(nx,nz)){a.path=[];}
          else{root.position.x=nx;root.position.z=nz;root.rotation.y=Math.atan2(dx,dz);moving=true;}
        }
      }
      if(!moving&&!a.path.length&&Date.now()-(a.lastCheck||0)>1500&&(a.lastCheck=Date.now())&&!valid(root.position.x,root.position.z)){const p=spawn(root.position.x,root.position.z);root.position.x=p[0];root.position.z=p[1];}
      root.position.y=ground(root.position.x,root.position.z);
      a.phase+=dt*(moving?7:2);
      const wave=Math.sin(a.phase),q=new T.Quaternion(),stride=a.row.model==='female'?.15:.26;
      for(const p of a.pose){
        let angle=0;
        if(moving){
          const sign=p.name.endsWith('_L')?1:-1;
          if(p.name.startsWith('thigh_'))angle=stride*wave*sign;
          if(p.name.startsWith('shin_'))angle=stride*.7*Math.max(0,wave*sign);
          if(p.name.startsWith('upperArm_'))angle=-.15*wave*sign;
        }else if(p.name==='chest')angle=.012*wave;
        p.b.quaternion.copy(p.rest).multiply(q.setFromAxisAngle(p.axis,angle));
      }
    }
  }
  // The tab is owned by the same navigation and responsive panel as the
  // game's other features; no overlapping second floating toolbar.
  const section=document.createElement('section');section.dataset.page='員工';section.hidden=true;
  section.style.overflowWrap='anywhere';
  section.innerHTML='<h2>員工管理</h2><form id="staffForm"><label>姓名 <input name="name" required maxlength="24"></label><label>部門 <input name="department" maxlength="32"></label><label>模型 <select name="model"><option value="female">F_Staff</option><option value="male">M_Staff</option></select></label><label>類型 <select name="mode"><option value="npc">NPC</option><option value="bot">AI Bot</option><option value="player">玩家</option></select></label><button type="submit">新增員工 · 選擺位</button> <button type="button" data-reset>清除編輯</button></form><p role="status" data-note>新增後點一下空地。類型係員工分類，AI 可透過 API 設目的地。</p><div data-list></div>';
  const form=section.querySelector('form'),status=section.querySelector('[data-note]'),list=section.querySelector('[data-list]');
  form.style.cssText='display:grid;gap:8px';
  for(const l of form.querySelectorAll('label'))l.style.cssText='display:grid;gap:4px';
  for(const x of form.querySelectorAll('input,select'))x.style.cssText='width:100%;min-width:0;min-height:40px;padding:6px 10px;border:1px solid #d6c7a9;border-radius:10px;background:#fff;color:#31574b;font:inherit';
  const submit=form.querySelector('[type=submit]');const fields=form.elements;
  function note(s){status.textContent=s;notify(s);}
  function reset(){selected='';form.reset();submit.textContent='新增員工 · 選擺位';}
  form.querySelector('[data-reset]').onclick=reset;
  async function refresh(){
    if(busy){refreshQueued=true;return;}busy=true;
    try{const r=await api.listOfficeStaff({});if(!Array.isArray(r.staff))throw Error('員工 API 未就緒');
      sync(r.staff);const signature=JSON.stringify(rows);
      if(lastSignature!==signature){lastSignature=signature;renderList();}
    }catch(e){status.textContent='員工資料未能連線：'+String(e.message||e);}
    finally{busy=false;if(refreshQueued){refreshQueued=false;void refresh();}}
  }
  function renderList(){
    list.replaceChildren();
    if(!rows.length){list.textContent='未有額外員工';return;}
    for(const row of rows){
      const block=document.createElement('div');block.className='office-staff-row';block.style.cssText='padding:10px 0;border-top:1px solid #dccfb4';
      const name=document.createElement('strong');name.textContent=row.name;
      const info=document.createElement('p');info.textContent=[row.department,row.model==='female'?'F_Staff':'M_Staff',row.mode].filter(Boolean).join(' · ');
      block.append(name,info);
      function button(text,fn){const b=document.createElement('button');b.type='button';b.textContent=text;b.style.cssText='margin:3px;padding:0 9px;border-radius:9px;background:#e6eadc;color:#31574b';b.onclick=fn;block.append(b);}
      button('編輯',()=>{selected=row.id;for(const k of ['name','department','model','mode'])fields.namedItem(k).value=row[k];submit.textContent='儲存修改';});
      button('移動',()=>{pending={row};document.getElementById('panel').classList.remove('open');note('點一下要去嘅空地，Esc 取消');});
      button('刪除',async()=>{if(!confirm('移除 '+row.name+'？'))return;try{const r=await api.removeOfficeStaff({id:row.id});if(!r.ok)throw Error('員工已不存在');if(selected===row.id)reset();await refresh();}catch(e){note(String(e.message||e));}});
      list.append(block);
    }
  }
  form.onsubmit=async e=>{
    e.preventDefault();const data=Object.fromEntries(new FormData(form));
    if(selected){submit.disabled=true;try{const r=await api.editOfficeStaff({id:selected,...data});if(!r.ok)throw Error('員工已不存在');reset();await refresh();}catch(e){note(String(e.message||e));}finally{submit.disabled=false;}return;}
    pending={data};document.getElementById('panel').classList.remove('open');note('點一下空地放置新員工，Esc 取消');
  };
  function place(e){
    if(!pending)return false;
    const p=point(e);if(!p||!valid(p.x,p.z)){note('呢度受阻，請揀另一個空地');return true;}
    const job=pending;
    if(job.row){const a=live.get(job.row.id);if(!a||!route([a.root.position.x,a.root.position.z],[p.x,p.z])){note('通道受阻，請揀另一個位置');return true;}}
    pending=null;
    void (async()=>{try{
      if(job.row){const r=await api.moveOfficeStaff({id:job.row.id,x:p.x,z:p.z});if(!r.ok)throw Error('員工已不存在');}
      else{await api.createOfficeStaff({...job.data,x:p.x,z:p.z});reset();}
      note('員工資料已儲存');await refresh();
    }catch(e){note('儲存失敗：'+String(e.message||e));}})();
    return true;
  }
  document.addEventListener('keydown',e=>{if(e.key==='Escape'&&pending){pending=null;note('已取消員工擺位');}});
  setInterval(refresh,5000);void refresh();
  return {section,tick,place,stats:()=>({staff:live.size,staffTemplates:templates.size})};
}
