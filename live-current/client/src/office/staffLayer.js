import { clone } from 'three/addons/utils/SkeletonUtils.js';
import { createStaffSeatPose } from './staffSeatPose.js';
import { seatTransition } from './staffSeatState.js';
import { bindHumanoidRig } from './humanoidRig.js';
import { normalizeStaffModel, STAFF_HEIGHT } from './staffPlacement.js';
import {firstDeparture,staffEpisode,planStaffTrip,staffRenderPolicy} from './staffRoutine.js';
import * as female from '../assets/staffFemale.js';
import * as male from '../assets/staffMale.js';

// One parsed template per model; SkeletonUtils gives every employee a private
// skeleton, while textures/materials/geometries are shared.
export function staffLayer(T,scene,api,options){
  const {ground,point,valid,route,spawn,notify,decode,canShow,candidates,camera,seatAvailable,seatReserve,seatRelease,seatDockVisual,reduced}=options;
  const templates=new Map(), live=new Map();
  let rows=[], pending=null, busy=false, selected='', lastSignature='', refreshQueued=false;
  let nextPlanner=0,nextRenderCheck=0,lastTier='balanced',liteRetryAt=0;
  const frustum=new T.Frustum(),viewProjection=new T.Matrix4(),sphere=new T.Sphere(new T.Vector3(),1.25);
  const poseQuat=new T.Quaternion();
  const distance=a=>camera?camera.position.distanceTo(a.root.position):10;
  const desiredLod=a=>staffRenderPolicy(distance(a),lastTier,a.lod,a.row.model).lod;
  const visibleStatus={work:'工位',pantry:'茶水區',rest:'休息區',toilet:'廁所',roam:'散步',manual:'移動中'};
  function showActivity(a,text){
    if(a.activityText===text)return;
    a.activityText=text;
    if(a.tag){disposeLabel(a);a.tag=label(a.row.name+' · '+text);a.tag.visible=a.visible&&a.labelVisible!==false;a.root.add(a.tag);}
    const node=list?.querySelector('[data-staff-activity="'+a.row.id+'"]');
    if(node)node.textContent=text;
  }
  const loadModel=async (kind,lod)=>{
    const pack=lod==='lite'?await api.getOfficeStaffLite({model:kind}):(kind==='female'?female:male);
    const bytes=await decode('staff-'+kind+'-'+lod,{bytes:pack.bytes},pack.chunks||[pack.chunk],true);
    if(globalThis.crypto?.subtle){const hash=Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',bytes))).map(v=>v.toString(16).padStart(2,'0')).join('');if(hash!==pack.sha256)throw Error('Staff GLB checksum mismatch');}
    const gltf=await new T.GLTFLoader().parseAsync(bytes,'');
    const wrapper=normalizeStaffModel(T,gltf.scene);
    wrapper.traverse(o=>{if(o.isMesh){o.castShadow=false;o.receiveShadow=true;
      // Shared materials; preserve embedded base color and normal maps.
      if(o.material){o.material.metalness=Math.min(o.material.metalness??0,.15);o.material.roughness=Math.max(o.material.roughness??.6,.55);}
    }});
    if(!bindHumanoidRig(T,wrapper).valid)throw Error('Staff rig failed validation');
    return wrapper;
  };
  function template(kind,lod){
    const key=kind+':'+lod;
    if(!templates.has(key)){
      const p=loadModel(kind,lod).catch(e=>{templates.delete(key);throw e;});
      templates.set(key,p);
    }
    return templates.get(key);
  }
  function label(text){
    const c=document.createElement('canvas');c.width=384;c.height=88;
    const ctx=c.getContext('2d');ctx.fillStyle='#f8f7ed';ctx.beginPath();ctx.roundRect(6,6,372,76,24);ctx.fill();
    ctx.font='bold 34px sans-serif';ctx.textAlign='center';ctx.textBaseline='middle';ctx.fillStyle='#31574b';
    ctx.fillText(text,192,44,344);
    const tex=new T.CanvasTexture(c);tex.colorSpace=T.SRGBColorSpace;
    const sprite=new T.Sprite(new T.SpriteMaterial({map:tex,depthTest:false,transparent:true}));
    sprite.position.y=STAFF_HEIGHT+.29;sprite.scale.set(1.25,.286,1);sprite.renderOrder=30;return sprite;
  }
  function disposeLabel(a){if(!a.tag)return;a.root.remove(a.tag);a.tag.material.map.dispose();a.tag.material.dispose();}
  function remove(id){
    const a=live.get(id);if(!a)return;release(a);disposeLabel(a);
    a.model?.traverse(o=>{if(o.isSkinnedMesh)o.skeleton.dispose();});
    scene.remove(a.root);live.delete(id);
  }
  function add(row){
    const root=new T.Group();root.name='staff:'+row.id;
    const p=spawn(row.x,row.z);root.position.set(p[0],ground(p[0],p[1]),p[1]);
    root.rotation.y=Math.PI;scene.add(root);
    const a={root,row,model:null,tag:label(row.name),path:[],target:[row.x,row.z],phase:Math.random()*Math.PI*2,gait:.85+Math.random()*.3,strideK:.8+Math.random()*.45,speedK:.88+Math.random()*.24,pose:[],loadToken:0,failedAt:0,
      seatBlend:0,dockBlend:0,seatMotion:null,seatGoal:null,seatSolution:null,dockSolution:null,seatRig:null,afterStand:null,episode:0,nextDeparture:performance.now()+firstDeparture(row.id),activity:null,activityText:'待命',visible:true,lod:'standard',loading:false,poseClock:0,triangles:0};
    root.add(a.tag);live.set(row.id,a);
    install(a,row.model,performance.now()<liteRetryAt?'standard':desiredLod(a));return a;
  }
  function install(a,kind,lod='standard'){
    const token=++a.loadToken;
    a.loading=true;
    template(kind,lod).then(src=>{
      if(live.get(a.row.id)!==a||a.loadToken!==token)return;
      const model=clone(src);
      if(a.model){a.root.remove(a.model);a.model.traverse(o=>{if(o.isSkinnedMesh)o.skeleton.dispose();});}
      a.model=model;a.kind=kind;a.lod=lod;a.triangles=0;a.root.add(model);a.root.updateMatrixWorld(true);
      model.traverse(o=>{if(o.isMesh)a.triangles+=(o.geometry.index?.count??o.geometry.attributes.position.count)/3;});
      const rig=bindHumanoidRig(T,model);a.pose=[];
      // Convert the office-world X axis into each joint's rest-local frame.
      // This supports down-arms A-pose as well as articulated humanoid rigs.
      for(const [name,b] of Object.entries(rig.bones)){
        if(!b)continue;
        const q=b.getWorldQuaternion(new T.Quaternion());
        const axis=new T.Vector3(1,0,0).applyQuaternion(a.root.getWorldQuaternion(new T.Quaternion())).applyQuaternion(q.invert());
        a.pose.push({name,b,rest:b.quaternion.clone(),axis});
      }
      a.seatRig=createStaffSeatPose(T,model,rig);
      if(a.seatGoal){prepareSeat(a);if(!a.seatMotion&&a.seatBlend>.99&&a.seatGoal.kind==='work')showActivity(a,isTyping(a)?'工作中 · 打字':'工作中 · 閱讀');}
      model.position.y=seatLift(a);
      if(a.seatSolution&&a.seatBlend>0)for(const p of a.pose){p.b.quaternion.copy(p.rest);blendSeatBone(a,p);}
      a.failedAt=0;a.loading=false;a.model.visible=a.visible;a.shadow=undefined;
    }).catch(e=>{
      if(live.get(a.row.id)!==a||a.loadToken!==token)return;
      a.loading=false;
      if(lod==='lite'){liteRetryAt=performance.now()+60000;if(!a.model||a.kind!==kind)install(a,kind,'standard');return;}
      a.failedAt=Date.now();notify('員工模型暫未載入：'+String(e.message||e));
    });
  }
  function sync(next){
    const ids=new Set(next.map(r=>r.id));for(const id of live.keys())if(!ids.has(id))remove(id);
    for(const row of next){
      let a=live.get(row.id);if(!a){add(row);continue;}
      if(a.row.name!==row.name){disposeLabel(a);a.tag=label(row.name+' · '+a.activityText);a.root.add(a.tag);}
      if(a.row.mode!==row.mode){cancelTrip(a,performance.now(),null);a.nextDeparture=performance.now()+firstDeparture(row.id);showActivity(a,'待命');}
      if(a.row.model!==row.model)install(a,row.model,performance.now()<liteRetryAt?'standard':desiredLod(a));
      else if(a.failedAt&&Date.now()-a.failedAt>20000){a.failedAt=0;install(a,row.model);}
      const sameFields=['name','department','model','mode'].every(k=>a.row[k]===row[k]);
      if(a.target[0]!==row.x||a.target[1]!==row.z||(sameFields&&a.row.updatedAt!==row.updatedAt)){
        a.target=[row.x,row.z];
        cancelTrip(a,performance.now(),a.target.slice());

      }
      a.row=row;
    }
    rows=next;
  }
  function release(a){
    const goal=a.seatGoal||a.activity?.goal;
    if(goal?.seat)seatRelease(a.row.id,goal);
    a.seatGoal=null;a.seatMotion=null;a.seatSolution=null;a.dockSolution=null;a.seatBlend=0;a.dockBlend=0;
    if(a.model)a.model.position.y=0;
  }
  function prepareSeat(a){
    if(!a.seatGoal||!a.seatRig)return;
    const g=a.seatGoal;
    a.seatSolution=a.seatRig.solve({seatTop:g.seat.seatTop,deskTarget:g.keyboard,work:g.kind==='work'});
    a.dockSolution=g.dock?a.seatRig.solve({seatTop:g.seat.seatTop,deskTarget:g.dock.keyboard,work:true}):null;
  }
  function isTyping(a){return !!(a.dockBlend>.99?a.dockSolution?.typing:a.dockBlend<.01&&a.seatSolution?.typing);}
  function seatLift(a){
    const y=a.seatSolution?.lift||0,dy=a.dockSolution?.lift??y;
    return (y+(dy-y)*a.dockBlend)*a.seatBlend;
  }
  function blendSeatBone(a,p){
    const q=a.seatSolution?.pose[p.name],d=a.dockSolution?.pose[p.name];
    if(q&&a.seatBlend>0)p.b.quaternion.slerp(q,a.seatBlend);
    if(d&&a.dockBlend>0)p.b.quaternion.slerp(d,a.dockBlend*a.seatBlend);
  }
  function beginDock(a,enter){
    const g=a.seatGoal,d=g.dock,pt=enter?d.seat:g.seat;
    a.seatMotion={phase:enter?'dock':'undock',from:{x:a.root.position.x,z:a.root.position.z,yaw:a.root.rotation.y,blend:a.dockBlend,t:0},
      to:{x:pt.x,z:pt.z,yaw:g.faceYaw,blend:enter?1:0}};
    showActivity(a,enter?'靠近工作枱':'退回座位');
  }
  function beginStand(a){
    const g=a.seatGoal;
    a.seatMotion={phase:'stand',from:{x:a.root.position.x,z:a.root.position.z,yaw:a.root.rotation.y,blend:a.seatBlend,t:0},
      to:{x:g.x,z:g.z,yaw:g.faceYaw,blend:0}};
    showActivity(a,'起身中');
  }
  function working(a,now){
    a.nextDeparture=now+a.activity.waitMs;
    showActivity(a,a.seatGoal.kind==='work'?(isTyping(a)?'工作中 · 打字':'工作中 · 閱讀'):'休息中');
  }
  function arrive(a,now){
    const g=a.activity?.goal;
    if(!g){a.activity=null;a.nextDeparture=now+30000;showActivity(a,'待命');return;}
    if(g.seat){
      if(!seatAvailable(a.row.id,g)||!a.seatRig){cancelTrip(a,now,null);return;}
      a.seatGoal=g;prepareSeat(a);
      a.seatMotion={phase:'sit',from:{x:a.root.position.x,z:a.root.position.z,yaw:a.root.rotation.y,blend:0,t:0},
        to:{x:g.seat.x,z:g.seat.z,yaw:g.faceYaw,blend:1}};
      showActivity(a,'坐低中');
    }else{
      a.root.rotation.y=g.faceYaw;a.nextDeparture=now+(g.kind==='roam'?8000:a.activity.waitMs);
      showActivity(a,visibleStatus[g.kind]);
    }
  }
  function manual(a,now,target){
    const path=route([a.root.position.x,a.root.position.z],target);
    a.path=path||[];a.activity={manual:true};a.nextDeparture=now+30000;
    showActivity(a,path?'移動中':'通道受阻');if(!path)notify(a.row.name+' 嘅目的地通道受阻');
  }
  function cancelTrip(a,now,target){
    a.path=[];a.afterStand=target;
    if(a.seatGoal&&a.seatBlend>0){
      if(a.seatMotion?.phase==='undock'||a.seatMotion?.phase==='stand')return;
      if(a.dockBlend>0)beginDock(a,false);
      else beginStand(a);
      return;
    }
    release(a);a.activity=null;a.nextDeparture=now+2500;
    if(target)manual(a,now,target);else showActivity(a,'待命');
  }
  function plan(a,now){
    const from=[a.root.position.x,a.root.position.z];
    const episode=staffEpisode(a.row.id,a.episode);
    const occupied=[...live.values()].filter(b=>b!==a).map(b=>b.activity?.goal?[b.activity.goal.x,b.activity.goal.z]:[b.root.position.x,b.root.position.z]);
    const trip=planStaffTrip({from,episode,candidates:candidates(from),occupied,route,valid,
      available:g=>seatAvailable(a.row.id,g)&&(!g.gender||g.gender===a.row.model),reserve:g=>seatReserve(a.row.id,g),offset:a.routeOffset||0});
    if(!trip){a.routeOffset=(a.routeOffset||0)+3;a.nextDeparture=now+7000+firstDeparture(a.row.id);showActivity(a,'搵緊工位');return;}
    if(trip.goal.kind===episode.kind){a.episode++;a.routeOffset=0;}else a.routeOffset=(a.routeOffset||0)+3;
    a.activity=trip;a.path=trip.path.slice();showActivity(a,'前往'+visibleStatus[trip.goal.kind]);
    if(!a.path.length)arrive(a,now);
  }
  function tickSeat(a,dt,now){
    // Revalidate on bounded intervals, including layout edits/scene switches.
    if(now>=(a.nextSeatCheck||0)){
      a.nextSeatCheck=now+750;
      const g=a.seatGoal||a.activity?.goal;
      if(g?.seat&&!seatAvailable(a.row.id,g)){
        // A layout edit invalidates the old path: restore original chair
        // immediately, and recover to a safe standing point (never slide
        // through newly built furniture on an obsolete docking path).
        if(a.seatGoal){
          const pt=spawn(g.x,g.z);a.root.position.x=pt[0];a.root.position.z=pt[1];
        }
        const target=a.afterStand;a.afterStand=null;release(a);a.path=[];a.activity=null;a.nextDeparture=now+2500;
        if(target)manual(a,now,target);else showActivity(a,'待命');
        return true;
      }
    }
    if(!a.seatMotion&&a.seatGoal&&now>=a.nextDeparture)cancelTrip(a,now,null);
    if(a.seatMotion){
      const m=a.seatMotion,sliding=m.phase==='dock'||m.phase==='undock';
      const step=seatTransition({...m.from,t:m.t||0},m.to,dt,reduced?.()?.25:sliding?.85:.65);
      m.t=step.t;a.root.position.x=step.x;a.root.position.z=step.z;a.root.rotation.y=step.yaw;
      if(sliding)a.dockBlend=step.blend;else a.seatBlend=step.blend;
      if(step.t===1){
        a.seatMotion=null;
        if(m.phase==='sit'){
          const d=a.seatGoal.dock;
          if(d&&a.dockSolution?.typing&&!a.seatSolution?.typing&&Math.hypot(d.dx,d.dz)>.01)beginDock(a,true);
          else working(a,now);
        }else if(m.phase==='dock')working(a,now);
        else if(m.phase==='undock')beginStand(a);
        else{
          const target=a.afterStand;a.afterStand=null;release(a);a.activity=null;a.nextDeparture=now+500;
          if(target)manual(a,now,target);else showActivity(a,'待命');
        }
      }
      return true;
    }
    return !!a.seatGoal;
  }
  function updateRenderBudget(now,profile){
    lastTier=profile?.tier||lastTier;
    if(now<nextRenderCheck)return;
    nextRenderCheck=now+350;
    if(camera){camera.updateMatrixWorld(true);frustum.setFromProjectionMatrix(viewProjection.multiplyMatrices(camera.projectionMatrix,camera.matrixWorldInverse));}
    const ranked=[...live.values()].map(a=>({a,d:distance(a)})).sort((a,b)=>a.d-b.d);
    const shadowBudget=lastTier==='efficient'?3:lastTier==='balanced'?6:10;
    let shadows=0;
    for(const {a,d} of ranked){
      sphere.center.copy(a.root.position);sphere.center.y+=.85;
      a.visible=!camera||frustum.intersectsSphere(sphere);
      const policy=staffRenderPolicy(d,lastTier,a.lod,a.row.model);a.poseHz=policy.poseHz;
      a.labelVisible=policy.label;if(a.tag){a.tag.visible=a.visible&&policy.label;const f=Math.max(.55,Math.min(1,d/12));a.tag.scale.set(1.25*f,.286*f,1);}
      if(a.model){
        a.model.visible=a.visible;
        const shadow=a.visible&&d<34&&shadows<shadowBudget;if(shadow)shadows++;
        if(a.shadow!==shadow){a.shadow=shadow;a.model.traverse(o=>{if(o.isMesh)o.castShadow=shadow;});}
      }
      if(a.visible&&a.model&&!a.loading&&policy.lod!==a.lod&&!(policy.lod==='lite'&&now<liteRetryAt)){
        install(a,a.row.model,policy.lod);
      }
    }
  }
  function tick(dt,profile){
    const now=performance.now();const show=canShow();
    if(show)updateRenderBudget(now,profile);
    for(const a of live.values()){
      const root=a.root;root.visible=show;
      if(!show){
        if(a.seatGoal||a.activity?.goal?.seat){
          if(a.seatGoal){a.root.position.x=a.seatGoal.x;a.root.position.z=a.seatGoal.z;}
          release(a);a.path=[];a.activity=null;a.nextDeparture=now+1500;
        }
        continue;
      }
      const seating=tickSeat(a,dt,now);
      // Stagger planning, cap A* work to one NPC per window. AI/player do
      // not get autonomous orders; their explicit move target is respected.
      if(!seating&&a.row.mode==='npc'&&a.model&&!a.path.length&&now>=a.nextDeparture&&now>=nextPlanner){
        nextPlanner=now+700;plan(a,now);
      }
      let moving=false;
      if(!seating&&a.path.length){
        const [x,z]=a.path[0],dx=x-root.position.x,dz=z-root.position.z,d=Math.hypot(dx,dz);
        if(d<.05){
          root.position.x=x;root.position.z=z;a.path.shift();
          if(!a.path.length){
            arrive(a,now);
          }
        }else{
          const step=Math.min(d,dt*1.4*a.speedK),nx=root.position.x+dx/d*step,nz=root.position.z+dz/d*step;
          if(!valid(nx,nz)){release(a);a.path=[];a.activity=null;a.nextDeparture=now+6000;showActivity(a,'通道受阻');}
          else{root.position.x=nx;root.position.z=nz;root.rotation.y=Math.atan2(dx,dz);moving=true;}
        }
      }
      if(!seating&&!a.seatGoal&&!moving&&!a.path.length&&Date.now()-(a.lastCheck||0)>1500&&(a.lastCheck=Date.now())&&!valid(root.position.x,root.position.z)){
        const p=spawn(root.position.x,root.position.z);root.position.x=p[0];root.position.z=p[1];release(a);a.activity=null;a.nextDeparture=now+3000;
      }
      root.position.y=ground(root.position.x,root.position.z);
      if(a.model)a.model.position.y=seatLift(a);
      if(a.seatGoal?.dock)seatDockVisual?.(a.row.id,a.seatGoal,a.dockBlend);
      if(a.tag)a.tag.position.y=STAFF_HEIGHT+.29-.42*a.seatBlend;
      a.phase+=dt*(moving?7*a.gait:2*a.gait);a.poseClock+=dt;
      // Offscreen NPCs still navigate, but their skin poses are not updated.
      if(!a.visible||a.poseClock<1/(a.poseHz||15))continue;
      a.poseClock=0;
      const wave=Math.sin(a.phase),stride=(a.row.model==='female'?.15:.26)*a.strideK;
      for(const p of a.pose){
        let angle=0;
        if(moving){
          const sign=p.name.endsWith('_L')?1:-1;
          if(p.name.startsWith('thigh_'))angle=stride*wave*sign;
          if(p.name.startsWith('shin_'))angle=stride*.7*Math.max(0,wave*sign);
          if(p.name.startsWith('upperArm_'))angle=-.15*wave*sign;
        }else if(p.name==='chest')angle=.012*wave;
        p.b.quaternion.copy(p.rest).multiply(poseQuat.setFromAxisAngle(p.axis,angle));
        if(a.seatSolution&&a.seatBlend>0){
          blendSeatBone(a,p);
          if(p.name==='head'&&a.seatGoal?.kind==='work')p.b.quaternion.multiply(poseQuat.setFromAxisAngle(p.axis,.012*Math.sin(a.phase)*a.seatBlend));
          if(!a.seatMotion&&isTyping(a)&&p.name.startsWith('fingers_')){
            p.b.quaternion.multiply(poseQuat.setFromAxisAngle(p.axis,.045*Math.sin(a.phase*4+(p.name.endsWith('_L')?0:1))*a.seatBlend));
          }
        }
      }
    }
  }
  // The tab is owned by the same navigation and responsive panel as the
  // game's other features; no overlapping second floating toolbar.
  const section=document.createElement('section');section.dataset.page='員工';section.hidden=true;
  section.style.overflowWrap='anywhere';
  section.innerHTML='<h2>員工管理</h2><form id="staffForm"><label>姓名 <input name="name" required maxlength="24"></label><label>部門 <input name="department" maxlength="32"></label><label>模型 <select name="model"><option value="female">F_Staff</option><option value="male">M_Staff</option></select></label><label>類型 <select name="mode"><option value="npc">NPC</option><option value="bot">AI Bot</option><option value="player">玩家</option></select></label><button type="submit">新增員工 · 選擺位</button> <button type="button" data-reset>清除編輯</button></form><p role="status" data-note>新增後點一下空地。NPC 會預約空櫈，坐低後靠近工作枱；起身會還原座椅，間中休息及去茶水間；AI Bot／玩家由指令控制。</p><div data-list></div>';
  const form=section.querySelector('form'),status=section.querySelector('[data-note]'),list=section.querySelector('[data-list]');
  form.style.cssText='display:grid;gap:8px';
  for(const l of form.querySelectorAll('label'))l.style.cssText='display:grid;gap:4px';
  for(const x of form.querySelectorAll('input,select'))x.style.cssText='width:100%;min-width:0;min-height:40px;padding:6px 10px;border:1px solid #d6c7a9;border-radius:10px;background:#fff;color:#31574b;font:inherit';
  const submit=form.querySelector('[type=submit]');const fields=form.elements;
  function note(s){status.textContent=s;try{notify(s);}catch(e){console.warn('[staff toast]',e);}}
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
      const state=document.createElement('p');state.dataset.staffActivity=row.id;state.textContent=live.get(row.id)?.activityText||'待命';block.append(name,info,state);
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
    if(job.row){const a=live.get(job.row.id);if(!a||!route(a.seatGoal?[a.seatGoal.x,a.seatGoal.z]:[a.root.position.x,a.root.position.z],[p.x,p.z])){note('通道受阻，請揀另一個位置');return true;}}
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
  return {section,tick,place,stats:()=>({staff:live.size,staffTemplates:templates.size,
    visibleStaff:[...live.values()].filter(a=>a.visible).length,
    seatedStaff:[...live.values()].filter(a=>a.seatGoal&&a.seatBlend>.99).length,
    workingStaff:[...live.values()].filter(a=>a.seatGoal?.kind==='work'&&a.seatBlend>.99).length,
    typingStaff:[...live.values()].filter(a=>isTyping(a)&&a.seatBlend>.99).length,
    dockedStaff:[...live.values()].filter(a=>a.dockBlend>.99).length,
    liteStaff:[...live.values()].filter(a=>a.lod==='lite').length,
    staffTriangles:[...live.values()].filter(a=>a.visible).reduce((n,a)=>n+a.triangles,0)})};
}
