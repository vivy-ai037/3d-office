// @ts-nocheck
/* Synced from the GitHub local package (main f0c7d73, scene.js)
   so Live matches local exactly: rigged CEO/COO scan models,
   emoji reactions, dynamic room nav + character dock, build
   套用場景/退出, loading screen. Only Live adaptations: the two
   rigged GLBs load from bundled asset URLs instead of the local
   package's assets/ paths, and initOffice is exported for React
   (window.__officeLoader is provided by App.tsx). Server state
   (quota/tasks/layout/commands/speech) stays in Live actions. */
/* Ported from the static 3D Office (ts-spaces/3d-office) — same scene,
   same HUD. Sync layer swapped: server changes push to the page over
   the host realtime (WebSocket) channel and React calls
   window.__officeApply; local edits go out via window.__officePush;
   presence heartbeat via window.__officePresence. */
import * as THREE_NS from "three";
import { OrbitControls } from "three/addons/controls/OrbitControls.js";
import { GLTFLoader } from "three/addons/loaders/GLTFLoader.js";
import { RoundedBoxGeometry } from "three/addons/geometries/RoundedBoxGeometry.js";
import ceoRiggedUrl from "../assets/ceo-rigged.glb";
import cooRiggedUrl from "../assets/coo-rigged.glb";

const THREE = { ...THREE_NS, OrbitControls, GLTFLoader, RoundedBoxGeometry };

export function initOffice() {
var errBox=document.getElementById('err');
function showErr(m){errBox.style.display='block';errBox.textContent='出咗少少問題：'+m;
  if(window.__officeLoader)window.__officeLoader.hide();}
window.addEventListener('error',function(e){showErr(e.message||'未知錯誤');});

var reduced=window.matchMedia&&window.matchMedia('(prefers-reduced-motion: reduce)').matches;
var FONT='"PingFang HK","PingFang TC","Microsoft JhengHei","Noto Sans TC",system-ui,sans-serif';

/* ---------- renderer / scene / camera ---------- */
var container=document.getElementById('scene');
var renderer=new THREE.WebGLRenderer({antialias:false});
renderer.setPixelRatio(Math.min(window.devicePixelRatio||1,2));
renderer.setSize(innerWidth,innerHeight);
renderer.shadowMap.enabled=true;
renderer.shadowMap.type=THREE.PCFShadowMap;
renderer.shadowMap.autoUpdate=false; /* refreshed every 2nd frame in animate() */
renderer.shadowMap.needsUpdate=true;
renderer.outputColorSpace=THREE.SRGBColorSpace;
renderer.toneMapping=THREE.ACESFilmicToneMapping;
renderer.toneMappingExposure=1.12;
container.appendChild(renderer.domElement);

var scene=new THREE.Scene();
scene.background=new THREE.Color(0xa8dff2);
scene.fog=new THREE.Fog(0xa8dff2,75,170);
/* no PMREM: keeps first frame fast on software WebGL */
/* floor plate 36m x 24m: at 0.5m per build cell that is 72 x 48
   = 3,456 cells (was 26x17m = 52x34 = 1,768). Existing rooms and
   furniture keep their coordinates; the extra floor is new space
   around them. */
var PLATE_W=36,PLATE_D=24,PLATE_HW=PLATE_W/2,PLATE_HD=PLATE_D/2;
var isCoarse=!!(window.matchMedia&&window.matchMedia('(pointer: coarse)').matches)
  ||((navigator.maxTouchPoints||0)>0&&('ontouchstart' in window)); /* phone/tablet: bigger tap targets */
var isPortrait=innerHeight>innerWidth;
if(isCoarse)document.body.classList.add('touch');
/* Desktop build controls (LifeAfter-style mouse/keyboard) apply only
   with a fine pointer on a wide screen; phones/tablets keep the
   compact touch build UI. Evaluated live so resizing / rotating /
   docking a tablet switches layouts without a reload. */
var bmDesktopMq=window.matchMedia
  ?window.matchMedia('(pointer:fine) and (min-width:1024px)'):null;
function bmIsDesktop(){return !!(bmDesktopMq&&bmDesktopMq.matches);}
function bmSyncDesktopClass(){
  document.body.classList.toggle('bm-desktop',bmIsDesktop());
}
bmSyncDesktopClass();
var isLandscapePhone=!isPortrait&&innerHeight<=520; /* phone held sideways: short screen, wide plate */
var camera=new THREE.PerspectiveCamera(isLandscapePhone?54:((isPortrait&&innerWidth<=560)?76:(innerWidth<=820?66:46)),innerWidth/innerHeight,0.1,300);
/* Panorama = user's reference angle (2026-12-29, 要呢個視角): much
   closer + lower than the old 48.8m framing, from the south-east so
   the courtyard runs diagonally, fountain just below centre, south
   grass in the foreground, north sea horizon + sailboats in the
   upper third, characters large; east/west wings crop at the edges.
   Portrait: dist ~23.9m, pitch ~28deg, azimuth ~21deg east of south,
   FOV 76. Desktop/landscape keep the same composition at a lower
   pitch so the horizon stays in frame at their narrower FOV. */
if(isPortrait)camera.position.set(7.5,12,15.7);
else if(isLandscapePhone)camera.position.set(8,9,18);
else camera.position.set(8,8,18);

var controls=new THREE.OrbitControls(camera,renderer.domElement);
if(isPortrait)controls.target.set(0,0.8,-4);
else controls.target.set(0,0.8,-3.5);
controls.enableDamping=true;controls.dampingFactor=0.07;
controls.rotateSpeed=0.85;
controls.touches={ONE:THREE.TOUCH.PAN,TWO:THREE.TOUCH.DOLLY_ROTATE};
controls.minDistance=4.5;controls.maxDistance=80;
controls.maxPolarAngle=Math.PI*0.495;controls.minPolarAngle=0.12;
controls.enablePan=true;controls.panSpeed=0.7;
/* phone: one-hand zoom buttons next to the bottom bar */
(function zoomCtl(){
  var wrap=document.getElementById('zoomCtl');if(!wrap)return;
  function zoomBy(k){
    var off=camera.position.clone().sub(controls.target);
    var d=Math.max(controls.minDistance,Math.min(controls.maxDistance,off.length()*k));
    camera.position.copy(controls.target).add(off.setLength(d));
    controls.update();
  }
  var zi=document.getElementById('zoomIn'),zo=document.getElementById('zoomOut');
  if(zi)zi.addEventListener('click',function(){zoomBy(0.78);});
  if(zo)zo.addEventListener('click',function(){zoomBy(1.28);});
})();
var lastLayout='';
function layoutScene(){
  var top=0,bottom=0; /* cards are transparent: scene runs full-screen behind them */
  container.style.top=top+'px';container.style.bottom=bottom+'px';
  var w=container.clientWidth||innerWidth,h=container.clientHeight||innerHeight;
  var key=top+'/'+bottom+'/'+w+'/'+h;
  if(key===lastLayout)return;lastLayout=key;
  camera.aspect=w/h;
  camera.fov=(innerWidth>innerHeight&&innerHeight<=520)?54:((innerHeight>innerWidth&&innerWidth<=560)?76:(innerWidth<=820?66:46));
  camera.updateProjectionMatrix();
  renderer.setSize(w,h);
}
layoutScene();

/* ---------- lights ---------- */
var hemi=new THREE.HemisphereLight(0xfff6dd,0xa8d08d,0.95);scene.add(hemi);
var sun=new THREE.DirectionalLight(0xfff3d0,2.2);
sun.position.set(-10,20,-12);sun.castShadow=true;
sun.shadow.mapSize.set(1024,1024);
sun.shadow.camera.left=-28;sun.shadow.camera.right=28;
sun.shadow.camera.top=24;sun.shadow.camera.bottom=-24;
sun.shadow.camera.far=85;sun.shadow.bias=-0.0004;
scene.add(sun);
var fill=new THREE.DirectionalLight(0xd8f2ff,0.5);fill.position.set(10,9,13);scene.add(fill);
var moonLight=new THREE.DirectionalLight(0xa9c4ff,0);scene.add(moonLight);
var pendantCount=0,indoorLights=[],bulbMats=[];
function pendantLight(x,y,z){
  if(++pendantCount>2)return null;
  var p=new THREE.PointLight(0xffd9a0,14,10,1.9);p.position.set(x,y,z);scene.add(p);indoorLights.push(p);return p;
}

/* ---------- helpers ---------- */
function mat(c,r,m){return new THREE.MeshStandardMaterial({color:c,roughness:r===undefined?0.72:r,metalness:m||0});}
function RB(w,h,d,r){
  if(THREE.RoundedBoxGeometry)return new THREE.RoundedBoxGeometry(w,h,d,3,Math.min(r||0.04,Math.min(w,h,d)/2.01));
  return new THREE.BoxGeometry(w,h,d);
}
function box(parent,w,h,d,c,x,y,z,o){
  if(x&&typeof x==='object'){var opts=x;x=y;y=z;z=o||0;o=opts;}
  o=o||{};
  var ms=new THREE.Mesh(o.round?RB(w,h,d,o.round):new THREE.BoxGeometry(w,h,d),o.material||mat(c,o.rough,o.metal));
  ms.position.set(x,y,z);
  if(o.rx)ms.rotation.x=o.rx;if(o.ry)ms.rotation.y=o.ry;if(o.rz)ms.rotation.z=o.rz;
  ms.castShadow=o.cast!==false;ms.receiveShadow=o.recv!==false;
  if(o.name)ms.name=o.name;
  parent.add(ms);return ms;
}
function cyl(parent,rt,rb,h,c,x,y,z,o){
  o=o||{};
  var ms=new THREE.Mesh(new THREE.CylinderGeometry(rt,rb,h,o.seg||18),o.material||mat(c,o.rough,o.metal));
  ms.position.set(x,y,z);
  if(o.rx)ms.rotation.x=o.rx;if(o.ry)ms.rotation.y=o.ry;if(o.rz)ms.rotation.z=o.rz;
  ms.castShadow=o.cast!==false;ms.receiveShadow=true;parent.add(ms);return ms;
}
function sph(parent,r,c,x,y,z,o){
  o=o||{};
  var ms=new THREE.Mesh(new THREE.SphereGeometry(r,o.seg||22,o.seg||16),o.material||mat(c,o.rough,o.metal));
  ms.position.set(x,y,z);
  if(o.sx||o.sy||o.sz)ms.scale.set(o.sx||1,o.sy||1,o.sz||1);
  ms.castShadow=o.cast!==false;ms.receiveShadow=true;parent.add(ms);return ms;
}
function canvasTex(w,h,draw){
  var cv=document.createElement('canvas');cv.width=w;cv.height=h;
  var ctx=cv.getContext('2d');draw(ctx,w,h);
  var tx=new THREE.CanvasTexture(cv);tx.colorSpace=THREE.SRGBColorSpace;tx.anisotropy=8;
  return {canvas:cv,ctx:ctx,tex:tx,redraw:function(){ctx.clearRect(0,0,w,h);draw(ctx,w,h);tx.needsUpdate=true;}};
}
function rr(ctx,x,y,w,h,r){ctx.beginPath();ctx.moveTo(x+r,y);ctx.arcTo(x+w,y,x+w,y+h,r);ctx.arcTo(x+w,y+h,x,y+h,r);ctx.arcTo(x,y+h,x,y,r);ctx.arcTo(x,y,x+w,y,r);ctx.closePath();}

var clickables=[]; /* {obj, action} */
function tagClickable(root,action){root.traverse(function(n){if(n.isMesh){n.userData.action=action;clickables.push(n);}});}

/* ---------- palette ---------- */
var C={wall:0xfff3d6,wallTeal:0x8fd0b2,floor:0xe3b87e,walnut:0xa9744f,oak:0xe0b57e,
  teal:0x5fb8a6,red:0xef6f6c,gold:0xf6c453,ink:0x5b4636,white:0xffffff,
  blue:0x8ec9e8,slate:0x93a8b8,green:0x6fbf73,leaf:0x5dbb63,leaf2:0x8fd07a,sofa:0x7fc8a9};

/* ---------- island ground: an organic rounded island in the sea ----------
   Superellipse (n=4) so the map is a soft rounded-square island instead of a
   hard quadrilateral; the playable grid square (±70m) sits fully inside it,
   with a grass fringe and a beach all around. */
var GRASS_HALF=70;
var ISL_A=96,ISL_B=62,ISL_CZ=26,ISL_N=2.5;
function islandPt(t,k){ /* outline point at angle t, pushed outward k metres */
  var c=Math.cos(t),s=Math.sin(t);
  var x=ISL_A*Math.sign(c)*Math.pow(Math.abs(c),2/ISL_N);
  var z=ISL_B*Math.sign(s)*Math.pow(Math.abs(s),2/ISL_N);
  var l=Math.hypot(x,z)||1;
  return [x+x/l*k,ISL_CZ+z+z/l*k];
}
function islandZmin(x){ /* northern land edge at x (superellipse) */
  var r=Math.abs(x)/ISL_A;
  if(r>=1)return 1e9;
  return ISL_CZ-ISL_B*Math.pow(1-Math.pow(r,ISL_N),1/ISL_N);
}
function islandShape(k){
  var shp=new THREE.Shape(),N=160;
  for(var i=0;i<N;i++){
    var p=islandPt(i/N*Math.PI*2,k);
    if(i===0)shp.moveTo(p[0],-p[1]);else shp.lineTo(p[0],-p[1]);
  }
  shp.closePath();return shp;
}
var grassTex=canvasTex(256,256,function(ctx,w,h){
  ctx.fillStyle='#8fd07a';ctx.fillRect(0,0,w,h);
  var cell=64;
  for(var gy=0;gy<4;gy++)for(var gx=0;gx<4;gx++){
    var ox=gx*cell,oy=gy*cell;
    ctx.beginPath();ctx.moveTo(ox+32,oy+6);ctx.lineTo(ox+58,oy+58);ctx.lineTo(ox+6,oy+58);
    ctx.closePath();ctx.fillStyle=((gx+gy)%2)?'rgba(255,255,255,.05)':'rgba(60,130,60,.05)';ctx.fill();
    ctx.beginPath();ctx.moveTo(ox+32,oy+58);ctx.lineTo(ox+58,oy+6);ctx.lineTo(ox+6,oy+6);
    ctx.closePath();ctx.fillStyle=((gx+gy)%2)?'rgba(60,130,60,.05)':'rgba(255,255,255,.05)';ctx.fill();
  }
});
grassTex.tex.wrapS=grassTex.tex.wrapT=THREE.RepeatWrapping;
grassTex.tex.repeat.set(1/6,1/6);
var ground=new THREE.Mesh(new THREE.ShapeGeometry(islandShape(0)),
  new THREE.MeshStandardMaterial({map:grassTex.tex,roughness:1,metalness:0}));
ground.rotation.x=-Math.PI/2;ground.position.y=-0.62;
ground.receiveShadow=true;scene.add(ground);

/* island nature around the office : round trees, flowers, stepping stones.
   The trees are collected so build mode can select/move/delete them. */
var outdoorTrees=[];
(function nature(){
  function tree(x,z,sc){
    var g=new THREE.Group();g.position.set(x,-0.6,z);g.scale.setScalar(sc);scene.add(g);
    cyl(g,0.16,0.24,1.5,0x9a6b4a,0,0.75,0,{rough:0.9});
    sph(g,1.05,0x5dbb63,0,2.15,0,{rough:0.9});
    sph(g,0.78,0x74c96e,-0.72,1.75,0.25,{rough:0.9});
    sph(g,0.72,0x8fd07a,0.7,1.8,-0.2,{rough:0.9});
    sph(g,0.09,0xef6f6c,0.45,2.3,0.85,{cast:false});
    sph(g,0.09,0xef6f6c,-0.6,2.0,0.8,{cast:false});
    sph(g,0.09,0xf6c453,0.05,2.75,0.6,{cast:false});
    outdoorTrees.push({group:g,x:x,z:z,sc:sc});
  }
  /* 草地清空、海島移除：樹全部唔要 */
  var seed=23;function rnd(){seed=(seed*16807)%2147483647;return seed/2147483647;}
  var flowerCols=[0xef8fb5,0xffffff,0xf6c453,0xef6f6c,0xb79ced];
  /* 草地上的小蘑菇形花己按用戶要求移除 */
  /* 石春路已按用戶要求移除 */
})();

/* ---------- the sea north of the office (CEO sea view) ----------
   Animal-Crossing style: bright cyan water, wavy shoreline with a soft
   sand rim, a pale aqua shallows band and a white foam edge that laps
   in and out. */
var boatList=[],foamList=[],seaTex=null,shoreFoam=null;
/* animated lapping waves: foam stripes that roll out from the shore and
   fade (the island outline is rebuilt per frame — only 3 stripes x 120 pts) */
var waveBands=[];
function updateSeaWaves(t,amp){
  var BN=120;
  for(var bi=0;bi<waveBands.length;bi++){
    var w=waveBands[bi];
    var ph=((t*0.16+bi/waveBands.length)%1+1)%1;
    var kIn=0.05+ph*2.4,kOut=kIn+0.5;
    var op=Math.sin(Math.PI*ph)*0.55*amp;
    w.m.material.opacity=op;w.m.visible=op>0.02;
    if(!w.m.visible)continue;
    var pos=w.pos;
    for(var i=0;i<=BN;i++){
      var a=i/BN*Math.PI*2;
      var p1=islandPt(a,kIn),p2=islandPt(a,kOut);
      var o=i*6;
      pos[o]=p1[0];   pos[o+1]=-0.571;pos[o+2]=p1[1];
      pos[o+3]=p2[0]; pos[o+4]=-0.571;pos[o+5]=p2[1];
    }
    w.g.attributes.position.needsUpdate=true;
  }
}
/* (old straight wavy shoreline shoreZ removed: the island outline
   (islandPt / islandZmin) is the coast now) */
(function sea(){
  seaTex=canvasTex(512,512,function(ctx,w,h){
    ctx.fillStyle='#57c6e6';ctx.fillRect(0,0,w,h);
    ctx.lineCap='round';
    var cells=8,cw=w/cells,ch=h/cells;
    for(var ry=0;ry<cells;ry++)for(var rx=0;rx<cells;rx++){
      var cx=rx*cw+cw*0.5,cy=ry*ch+ch*0.45;
      var wob=0.9+0.18*Math.sin(rx*1.7+ry*0.9);
      ctx.strokeStyle='rgba(255,255,255,0.34)';ctx.lineWidth=5.5;
      ctx.beginPath();
      ctx.moveTo(cx-17*wob,cy);
      ctx.quadraticCurveTo(cx-8*wob,cy-9,cx,cy);
      ctx.quadraticCurveTo(cx+8*wob,cy+9,cx+17*wob,cy);
      ctx.stroke();
      ctx.strokeStyle='rgba(30,140,180,0.22)';ctx.lineWidth=4;
      ctx.beginPath();
      ctx.moveTo(cx-13*wob,cy+13);
      ctx.quadraticCurveTo(cx-4*wob,cy+7,cx+5*wob,cy+11);
      ctx.stroke();
    }
    ctx.fillStyle='rgba(255,255,255,.7)';
    for(var i=0;i<36;i++){
      var px=(i*97+13)%w,py=(i*53+29)%h;
      ctx.beginPath();ctx.arc(px,py,1.7,0,6.3);ctx.fill();
    }
  });
  seaTex.tex.wrapS=seaTex.tex.wrapT=THREE.RepeatWrapping;
  seaTex.tex.repeat.set(1/18,1/18);
  /* ocean: a huge sea plane with the island shape cut out as a hole, so
     zooming out shows sea on every side (no hard square edge any more). */
  var seaShape=new THREE.Shape();
  seaShape.moveTo(-420,-420);seaShape.lineTo(420,-420);
  seaShape.lineTo(420,420);seaShape.lineTo(-420,420);seaShape.closePath();
  var hole=new THREE.Path(),HN=160;
  for(var hi=HN;hi>=0;hi--){
    var hp=islandPt(hi/HN*Math.PI*2,-0.15);
    if(hi===HN)hole.moveTo(hp[0],-hp[1]);else hole.lineTo(hp[0],-hp[1]);
  }
  hole.closePath();seaShape.holes.push(hole);
  var seaMesh=new THREE.Mesh(new THREE.ShapeGeometry(seaShape),
    new THREE.MeshStandardMaterial({map:seaTex.tex,roughness:0.42,metalness:0.0}));
  seaMesh.rotation.x=-Math.PI/2;seaMesh.position.y=-0.58;
  seaMesh.receiveShadow=true;scene.add(seaMesh);

  /* flat colour bands following the island outline (k = metres outward) */
  function islandBand(kA,kB,color,opacity,y){
    var pos=[],idx=[],n=0,BN=160;
    for(var i=0;i<=BN;i++){
      var t=i/BN*Math.PI*2;
      var a=islandPt(t,kA),b=islandPt(t,kB);
      pos.push(a[0],y,a[1], b[0],y,b[1]);
      if(i>0)idx.push(n-2,n-1,n, n-1,n+1,n);
      n+=2;
    }
    var g2=new THREE.BufferGeometry();
    g2.setAttribute('position',new THREE.Float32BufferAttribute(pos,3));
    g2.setIndex(idx);
    var m=new THREE.Mesh(g2,new THREE.MeshBasicMaterial({color:color,
      transparent:opacity<1,opacity:opacity,side:THREE.DoubleSide,depthWrite:opacity>=1}));
    scene.add(m);return m;
  }
  /* sand beach rim (on the island), shallow aqua water, white foam edge */
  islandBand(-2.6,-0.05,0xf7ebc6,1,-0.604);
  islandBand(0.05,7.0,0xa7ecf4,0.55,-0.576);
  shoreFoam=islandBand(-0.3,0.75,0xffffff,0.72,-0.572);
  /* three lapping wave stripes (geometry updated every frame) */
  (function(){
    var BN=120;
    for(var bi=0;bi<3;bi++){
      var pos=new Float32Array((BN+1)*2*3),idx=[],n=0;
      for(var i=0;i<=BN;i++){
        if(i>0)idx.push(n-2,n-1,n, n-1,n+1,n);
        n+=2;
      }
      var g2=new THREE.BufferGeometry();
      g2.setAttribute('position',new THREE.BufferAttribute(pos,3));
      g2.setIndex(idx);
      var m=new THREE.Mesh(g2,new THREE.MeshBasicMaterial({color:0xffffff,
        transparent:true,opacity:0,side:THREE.DoubleSide,depthWrite:false}));
      m.frustumCulled=false;scene.add(m);
      waveBands.push({g:g2,m:m,pos:pos});
    }
    window.__officeWaveBands=function(){return waveBands;};
  })();
  function boat(x,z,sc,hullCol,sailCol,ry){
    var g=new THREE.Group();g.position.set(x,-0.56,z);g.scale.setScalar(sc);
    g.rotation.y=ry;scene.add(g);
    box(g,1.7,0.42,0.62,hullCol,0,0.22,0,{round:0.14,rough:0.6});
    var bow=new THREE.Mesh(new THREE.ConeGeometry(0.31,0.78,4),mat(hullCol,0.6));
    bow.position.set(1.14,0.22,0);bow.rotation.set(0,Math.PI/4,-Math.PI/2);
    bow.scale.z=0.72;bow.castShadow=true;g.add(bow);
    box(g,1.5,0.09,0.5,0xfff3d6,0,0.46,0,{round:0.03});
    cyl(g,0.035,0.045,1.95,0x9a6b4a,-0.08,1.36,0,{});
    function sail(x0,hgt,wid){
      var shape=new THREE.Shape();
      shape.moveTo(0,0);shape.lineTo(0,hgt);shape.lineTo(wid,0.1);shape.closePath();
      var m=new THREE.Mesh(new THREE.ShapeGeometry(shape),
        new THREE.MeshStandardMaterial({color:sailCol,roughness:0.85,side:THREE.DoubleSide}));
      m.position.set(x0,0.58,0.02);m.castShadow=true;g.add(m);
    }
    sail(0.02,1.58,0.98);sail(-0.14,1.25,-0.72);
    box(g,0.3,0.16,0.03,C.red,0.08,2.3,0,{cast:false});
    boatList.push({g:g,baseY:-0.56,baseX:x,phase:x*0.7});
  }
  boat(-32,-46,1.15,0xef6f6c,0xffffff,0.25);
  boat(22,-50,1.35,0x5fb8a6,0xfff3d6,-0.2);
  boat(48,-40,0.9,0xf6c453,0xffffff,0.5);
  boat(-52,-38,1.0,0x8ec9e8,0xffffff,-0.35);
})();

/* ---------- Leo weather system : HKO rhrread + real HK sunlight ----------
   Weather: Hong Kong Observatory open data (rhrread), refetched every
   10 minutes. Sunlight: solar position computed for Hong Kong
   (22.3193N, 114.1694E) from the current Hong Kong time, so sky colour,
   sun angle, sunrise/sunset glow, night moon/stars and brighter indoor
   lights all follow the real day. If the fetch fails the card says so
   and the sunlight still follows HK time; no weather is invented. */
var HK_LAT=22.3193,HK_LON=114.1694;
var wxState={cloud:0.2,rain:0,thunder:false,foggy:false,loaded:false,label:''};
var indoorNightLight=new THREE.PointLight(0xffc98a,0,36,1.5);
indoorNightLight.position.set(0,3.5,0);scene.add(indoorNightLight);
var thunderLight=new THREE.DirectionalLight(0xeaf2ff,0);
thunderLight.position.set(-8,30,-25);scene.add(thunderLight);

/* stars */
var starMat=new THREE.PointsMaterial({color:0xffffff,size:0.55,transparent:true,
  opacity:0,depthWrite:false,fog:false});
(function stars(){
  var n=750,pos=new Float32Array(n*3),seed=97;
  function rnd(){seed=(seed*16807)%2147483647;return seed/2147483647;}
  for(var i=0;i<n;i++){
    var az=rnd()*Math.PI*2,el=0.12+rnd()*1.35,r=110;
    pos[i*3]=Math.cos(az)*Math.cos(el)*r;
    pos[i*3+1]=Math.sin(el)*r;
    pos[i*3+2]=Math.sin(az)*Math.cos(el)*r-12;
  }
  var geo=new THREE.BufferGeometry();
  geo.setAttribute('position',new THREE.BufferAttribute(pos,3));
  var pts=new THREE.Points(geo,starMat);pts.renderOrder=1;scene.add(pts);
})();
/* moon + glow, sun disc */
var moonGroup=new THREE.Group();scene.add(moonGroup);
var moonMat=new THREE.MeshBasicMaterial({color:0xf6efdc,fog:false,transparent:true,opacity:0});
var moonBall=new THREE.Mesh(new THREE.SphereGeometry(2.6,24,18),moonMat);
moonGroup.add(moonBall);
[[-0.8,0.7,2.35,0.5],[0.9,-0.5,2.4,0.38],[0.2,1.1,2.45,0.3]].forEach(function(c){
  var crater=new THREE.Mesh(new THREE.CircleGeometry(c[3],18),
    new THREE.MeshBasicMaterial({color:0xd9d2bd,fog:false,transparent:true,opacity:0}));
  crater.position.set(c[0],c[1],c[2]);crater.userData.crater=true;moonGroup.add(crater);
});
var glowTex=canvasTex(256,256,function(ctx,w,h){
  var g=ctx.createRadialGradient(128,128,8,128,128,128);
  g.addColorStop(0,'rgba(255,246,214,.95)');
  g.addColorStop(0.35,'rgba(255,236,180,.45)');
  g.addColorStop(1,'rgba(255,236,180,0)');
  ctx.fillStyle=g;ctx.fillRect(0,0,w,h);
});
var moonGlow=new THREE.Sprite(new THREE.SpriteMaterial({map:glowTex.tex,transparent:true,
  opacity:0,depthWrite:false,fog:false}));
moonGlow.scale.setScalar(17);moonGroup.add(moonGlow);
var sunSprite=new THREE.Sprite(new THREE.SpriteMaterial({map:glowTex.tex,transparent:true,
  opacity:0,depthWrite:false,fog:false,color:0xfff0b8}));
sunSprite.scale.setScalar(26);scene.add(sunSprite);


/* rain streaks */
var RAIN_N=1600,rainPos=new Float32Array(RAIN_N*3),rainSpeed=new Float32Array(RAIN_N);
var rainGeo=new THREE.BufferGeometry();
(function rainInit(){
  var seed=57;function rnd(){seed=(seed*16807)%2147483647;return seed/2147483647;}
  for(var i=0;i<RAIN_N;i++){
    rainPos[i*3]=-28+rnd()*56;
    rainPos[i*3+1]=rnd()*19;
    rainPos[i*3+2]=-32+rnd()*56;
    rainSpeed[i]=11+rnd()*7;
  }
  rainGeo.setAttribute('position',new THREE.BufferAttribute(rainPos,3));
})();
var rainTex=canvasTex(16,64,function(ctx){
  var g=ctx.createLinearGradient(0,0,0,64);
  g.addColorStop(0,'rgba(210,235,255,0)');
  g.addColorStop(0.5,'rgba(210,235,255,.95)');
  g.addColorStop(1,'rgba(210,235,255,0)');
  ctx.fillStyle=g;ctx.fillRect(6,0,4,64);
});
var rainMat=new THREE.PointsMaterial({map:rainTex.tex,size:0.62,transparent:true,
  opacity:0.55,depthWrite:false,color:0xd6ecff});
var rainPts=new THREE.Points(rainGeo,rainMat);
rainPts.visible=false;rainPts.renderOrder=6;rainPts.frustumCulled=false;scene.add(rainPts);

/* lightning bolt */
var boltGeo=new THREE.BufferGeometry();
boltGeo.setAttribute('position',new THREE.BufferAttribute(new Float32Array(10*3),3));
var boltMat=new THREE.LineBasicMaterial({color:0xfff3b0,transparent:true,opacity:0,fog:false});
var bolt=new THREE.Line(boltGeo,boltMat);
bolt.visible=false;bolt.frustumCulled=false;scene.add(bolt);
var nextThunder=0,flashStart=-9;
function strikeBolt(){
  var x=-26+Math.random()*52,z=-36+Math.random()*10;
  var arr=boltGeo.attributes.position.array;
  for(var i=0;i<10;i++){
    arr[i*3]=x+(Math.random()-0.5)*2.4;
    arr[i*3+1]=23-i*1.65;
    arr[i*3+2]=z;
    x+=(Math.random()-0.5)*1.6;
  }
  boltGeo.attributes.position.needsUpdate=true;
}

/* --- solar position for Hong Kong --- */
function hkNow(){return new Date(Date.now()+8*3600*1000);} /* read with getUTC* */
function pad2(n){return (n<10?'0':'')+n;}
function fmtMin(mins){
  mins=((mins%1440)+1440)%1440;
  return pad2(Math.floor(mins/60))+':'+pad2(Math.floor(mins%60));
}
function solarHK(){
  var d=hkNow();
  var start=Date.UTC(d.getUTCFullYear(),0,0);
  var doy=Math.floor((Date.UTC(d.getUTCFullYear(),d.getUTCMonth(),d.getUTCDate())-start)/86400000);
  var hour=d.getUTCHours()+d.getUTCMinutes()/60+d.getUTCSeconds()/3600;
  var gamma=2*Math.PI/365*(doy-1+(hour-12)/24);
  var eqtime=229.18*(0.000075+0.001868*Math.cos(gamma)-0.032077*Math.sin(gamma)
    -0.014615*Math.cos(2*gamma)-0.040849*Math.sin(2*gamma));
  var decl=0.006918-0.399912*Math.cos(gamma)+0.070257*Math.sin(gamma)
    -0.006758*Math.cos(2*gamma)+0.000907*Math.sin(2*gamma)
    -0.002697*Math.cos(3*gamma)+0.00148*Math.sin(3*gamma);
  var lat=HK_LAT*Math.PI/180;
  var tst=hour*60+eqtime+4*HK_LON-480; /* true solar time, minutes */
  var ha=(tst/4-180)*Math.PI/180;
  var cosZen=Math.sin(lat)*Math.sin(decl)+Math.cos(lat)*Math.cos(decl)*Math.cos(ha);
  cosZen=Math.max(-1,Math.min(1,cosZen));
  var elev=90-Math.acos(cosZen)*180/Math.PI;
  var az=Math.atan2(Math.sin(ha),
    Math.cos(ha)*Math.sin(lat)-Math.tan(decl)*Math.cos(lat))*180/Math.PI+180;
  var cosHa0=Math.cos(90.833*Math.PI/180)/(Math.cos(lat)*Math.cos(decl))
    -Math.tan(lat)*Math.tan(decl);
  cosHa0=Math.max(-1,Math.min(1,cosHa0));
  var ha0=Math.acos(cosHa0)*180/Math.PI;
  var sunrise=720-4*(HK_LON+ha0)-eqtime+480;
  var sunset=720-4*(HK_LON-ha0)-eqtime+480;
  var phase;
  if(elev<-6)phase='夜晚';
  else if(elev<0)phase=ha<0?'黎明':'黃昏';
  else if(elev<7)phase=ha<0?'日出':'日落';
  else if(hour<11)phase='上午';
  else if(hour<14)phase='中午';
  else if(hour<17)phase='下午';
  else phase='傍晚';
  return {elev:elev,az:az,ha:ha,sunrise:sunrise,sunset:sunset,phase:phase,date:d};
}

/* --- sky / light blending --- */
var skyStops=[[-14,0x060f24],[-7,0x16294f],[-2,0x6d5578],[1.5,0xf0a56e],
  [6,0xcfe4e8],[14,0xaedff2],[30,0xa8dff2]];
var _c1=new THREE.Color(),_c2=new THREE.Color(),_grey=new THREE.Color(0x93a5b1);
function skyColorAt(elev,out){
  if(elev<=skyStops[0][0])return out.setHex(skyStops[0][1]);
  for(var i=1;i<skyStops.length;i++){
    if(elev<=skyStops[i][0]){
      var a=skyStops[i-1],b=skyStops[i];
      out.setHex(a[1]);_c2.setHex(b[1]);
      return out.lerp(_c2,(elev-a[0])/(b[0]-a[0]));
    }
  }
  return out.setHex(skyStops[skyStops.length-1][1]);
}
function clamp01(v){return Math.max(0,Math.min(1,v));}
var wxClockEl=document.getElementById('wxSub'),wxSunEl=document.getElementById('wxSun');
var lastSkySecond=-1,skyDayF=1;
function updateSky(dt,t){
  var s=solarHK();
  var elev=s.elev,cloud=wxState.cloud;
  var dayF=clamp01((elev+4)/10);            /* 0 night .. 1 day */
  skyDayF=dayF;
  var nightF=clamp01((1.5-elev)/7.5);       /* 1 deep night */
  var golden=clamp01(1-Math.abs(elev-1)/7); /* sunrise/sunset warmth */

  skyColorAt(elev,_c1);
  _c1.lerp(_grey,cloud*0.5*dayF);           /* overcast greys the sky */
  scene.background.copy(_c1);
  scene.fog.color.copy(_c1);
  var fogFar=170,fogNear=75;
  if(wxState.foggy){fogNear=16;fogFar=78;}
  else if(wxState.rain>0.55){fogNear=34;fogFar=112;}
  else if(nightF>0.4){fogNear=48;fogFar=140;}
  scene.fog.near+=(fogNear-scene.fog.near)*Math.min(1,dt*2);
  scene.fog.far+=(fogFar-scene.fog.far)*Math.min(1,dt*2);
  renderer.toneMappingExposure=1.0+0.12*dayF-cloud*0.05;

  /* sun direction: north = -Z, east = +X */
  var azR=s.az*Math.PI/180,elR=Math.max(elev,-4)*Math.PI/180;
  var sx=Math.sin(azR)*Math.cos(elR),sy=Math.sin(elR),sz=-Math.cos(azR)*Math.cos(elR);
  sun.position.set(sx*34,Math.max(sy,0.03)*34+4,sz*34);
  sun.intensity=Math.max(0,Math.sin(Math.max(elev,0)*Math.PI/180))*2.5*(1-cloud*0.72)
    +golden*0.35*(1-cloud*0.6);
  sun.color.setHex(0xfff3d0).lerp(_c2.setHex(0xff9a4d),golden*0.85);
  sunSprite.position.set(sx*95,Math.max(sy,-0.02)*95+3,sz*95);
  sunSprite.material.opacity=clamp01((elev+2)/6)*(1-cloud*0.85)*0.95;
  sunSprite.material.color.setHex(0xfff0b8).lerp(_c2.setHex(0xffa050),golden);

  hemi.intensity=(0.24+0.72*dayF)*(1-cloud*0.22)+nightF*0.05;
  hemi.color.setHex(0xfff6dd).lerp(_c2.setHex(0x8fa8d8),nightF*0.85)
    .lerp(_c2.setHex(0xffc9a0),golden*0.4);
  hemi.groundColor.setHex(0xa8d08d).lerp(_c2.setHex(0x24382e),nightF*0.85);
  fill.intensity=0.07+0.43*dayF*(1-cloud*0.4);

  /* stars + moon at night, hidden by cloud */
  starMat.opacity=nightF*(1-cloud*0.88)*0.95;
  var moonAz=(s.az+180)*Math.PI/180;
  var moonEl=Math.max(10,Math.min(52,-elev+20))*Math.PI/180;
  moonGroup.position.set(Math.sin(moonAz)*Math.cos(moonEl)*95,
    Math.sin(moonEl)*95,-Math.cos(moonAz)*Math.cos(moonEl)*95);
  moonGroup.lookAt(camera.position);
  var moonOp=nightF*(1-cloud*0.75);
  moonMat.opacity=moonOp;
  moonGlow.material.opacity=moonOp*0.75;
  moonGroup.children.forEach(function(ch){
    if(ch.userData.crater)ch.material.opacity=moonOp;
  });
  moonGroup.visible=moonOp>0.02;

  /* indoor lights brighter after dark — but only when something is built
     (floor slab / room / floor patch). With everything deleted there is no
     building to light, so switch indoor lamps off and lean on moonlight. */
  var indoorOn=bmHasIndoor()?1:0;
  indoorNightLight.intensity=(nightF*34+golden*8)*indoorOn;
  indoorLights.forEach(function(p){p.intensity=(5+nightF*24+golden*5)*indoorOn;});
  /* moon fill: keep it high in the sky so flat ground actually gets light
     (a low directional light barely lights the grass) */
  moonLight.position.set(moonGroup.position.x*0.35,68,moonGroup.position.z*0.35);
  moonLight.intensity=(1-indoorOn)*(0.08+nightF*0.95+golden*0.16);
  bulbMats.forEach(function(m){
    m.color.setHex(0xffe2ae).lerp(_c2.setHex(0xffbe55),nightF);
  });
  if(typeof glassMat!=='undefined'){
    glassMat.opacity=0.13+nightF*0.09;
    glassMat.color.setHex(0xdff4f7).lerp(_c2.setHex(0xffe0b0),nightF*0.55);
  }

  /* rain */
  var rainOn=wxState.rain>0.03;
  rainPts.visible=rainOn;
  if(rainOn){
    var count=Math.floor(RAIN_N*wxState.rain*(reduced?0.45:1));
    rainGeo.setDrawRange(0,count);
    rainMat.opacity=0.35+wxState.rain*0.35;
    var arr=rainGeo.attributes.position.array;
    for(var i=0;i<count;i++){
      arr[i*3+1]-=rainSpeed[i]*dt;
      arr[i*3]+=dt*1.6; /* slanting drift */
      if(arr[i*3+1]<0){arr[i*3+1]=17+Math.random()*3;arr[i*3]=-28+Math.random()*56;}
      if(arr[i*3]>29)arr[i*3]=-29;
    }
    rainGeo.attributes.position.needsUpdate=true;
  }

  /* thunder: double-flash + bolt, never strobing fast */
  var flash=0;
  if(wxState.thunder&&!reduced){
    if(t>nextThunder){flashStart=t;strikeBolt();nextThunder=t+4.5+Math.random()*7;}
    var ft=t-flashStart;
    if(ft<0.55)flash=Math.max(0,Math.sin(ft*22))*Math.exp(-ft*5.5);
  }
  thunderLight.intensity=flash*3.2;
  boltMat.opacity=flash>0.12?Math.min(1,flash*1.4):0;
  bolt.visible=boltMat.opacity>0.02;

  /* HK clock + phase + sunrise/sunset on the card, once a second */
  var sec=s.date.getUTCSeconds();
  if(sec!==lastSkySecond){
    lastSkySecond=sec;
    wxClockEl.textContent='香港時間 '+pad2(s.date.getUTCHours())+':'
      +pad2(s.date.getUTCMinutes())+':'+pad2(sec)+' · '+s.phase
      +(wxState.label?' · '+wxState.label:'');
    wxSunEl.textContent=fmtMin(s.sunrise)+'–'+fmtMin(s.sunset);
  }
}

/* --- HKO rhrread fetch (every 10 minutes) --- */
var WX_ICONS={
  50:['晴天',0.08,0,0,0],51:['間中有陽光',0.32,0,0,0],52:['有陽光',0.26,0,0,0],
  53:['間中有陽光，幾陣驟雨',0.52,0.38,0,0],54:['驟雨',0.72,0.62,0,0],
  60:['多雲',0.8,0,0,0],61:['密雲',0.95,0.05,0,0],62:['微雨',0.86,0.42,0,0],
  63:['雨',0.9,0.72,0,0],64:['大雨',0.97,1,0,0],65:['雷暴',0.95,0.88,1,0],
  70:['晴朗',0.16,0,0,0],71:['晴朗',0.16,0,0,0],72:['晴朗',0.16,0,0,0],
  73:['晴朗',0.16,0,0,0],74:['晴朗',0.16,0,0,0],75:['晴朗',0.16,0,0,0],
  76:['大致多雲，有幾陣雨',0.8,0.36,0,0],77:['大致天晴',0.2,0,0,0],
  80:['有風',0.36,0,0,0],81:['乾燥',0.16,0,0,0],82:['潮濕',0.46,0,0,0],
  83:['霧',0.72,0,0,1],84:['薄霧',0.6,0,0,1],85:['煙霞',0.56,0,0,1],
  90:['炎熱',0.1,0,0,0],91:['和暖',0.16,0,0,0],92:['涼',0.3,0,0,0],93:['寒冷',0.3,0,0,0]
};
function wxIconSvg(kind){
  var sun='<circle cx="15" cy="15" r="6" fill="#f6c453" stroke="#e8a83c" stroke-width="2"/>'
    +'<g stroke="#e8a83c" stroke-width="2.4" stroke-linecap="round">'
    +'<path d="M15 3v3M15 24v3M3 15h3M24 15h3M6.5 6.5l2 2M21.5 21.5l2 2M23.5 6.5l-2 2M8.5 21.5l-2 2"/></g>';
  var cloud='<path d="M9 23h13a5 5 0 0 0 .8-9.9A7.5 7.5 0 0 0 8.4 15 4.6 4.6 0 0 0 9 23z" '
    +'fill="#ffffff" stroke="#9db8c6" stroke-width="2"/>';
  var rain='<g stroke="#5da8d8" stroke-width="2.4" stroke-linecap="round">'
    +'<path d="M10 25l-1.4 3M16 25l-1.4 3M22 25l-1.4 3"/></g>';
  var bolt='<path d="M16 21l-4 6h3.4L13 31l6.4-7h-3.6l2.2-3z" fill="#f6c453" stroke="#e8a83c"/>';
  var moon='<path d="M21 4a10 10 0 1 0 5 15A11.5 11.5 0 0 1 21 4z" fill="#f2d98c" stroke="#e0b84e" stroke-width="2"/>';
  var body;
  if(kind==='thunder')body=cloud+bolt;
  else if(kind==='rain')body=cloud+rain;
  else if(kind==='cloud')body=cloud;
  else if(kind==='partly')body='<g transform="translate(-3,-4) scale(.82)">'+sun+'</g>'
    +'<g transform="translate(4,6) scale(.88)">'+cloud+'</g>';
  else if(kind==='moon')body=moon;
  else body=sun;
  return '<svg viewBox="0 0 32 32" aria-hidden="true">'+body+'</svg>';
}
function setWxIcon(){
  var kind='sun';
  if(wxState.thunder)kind='thunder';
  else if(wxState.rain>0.3)kind='rain';
  else if(wxState.cloud>0.68)kind='cloud';
  else if(wxState.cloud>0.24)kind='partly';
  else if(solarHK().elev<0)kind='moon';
  document.getElementById('wxIcon').innerHTML=wxIconSvg(kind);
}
setWxIcon();
var lastWxFetch=0;
function fetchWeather(){
  lastWxFetch=Date.now();
  fetch('https://data.weather.gov.hk/weatherAPI/opendata/weather.php?dataType=rhrread&lang=tc',
    {cache:'no-store'})
    .then(function(r){if(!r.ok)throw new Error('HKO '+r.status);return r.json();})
    .then(function(data){
      var icon=(data.icon&&data.icon[0])||0;
      var info=WX_ICONS[icon]||['香港天氣',0.4,0,0,0];
      wxState.cloud=info[1];wxState.rain=info[2];
      wxState.thunder=!!info[3];wxState.foggy=!!info[4];
      wxState.label=info[0];wxState.loaded=true;

      var warnings=(data.warningMessage||[]).concat(data.specialWxTips||[]);
      if(data.rainstormReminder)warnings.push(data.rainstormReminder);
      var warnText=warnings.join(' ');
      if(/雷暴/.test(warnText))wxState.thunder=true;
      if(/暴雨/.test(warnText)){wxState.rain=1;wxState.cloud=Math.max(wxState.cloud,0.97);}
      if(/霧/.test(info[0]))wxState.foggy=true;

      var temps=(data.temperature&&data.temperature.data)||[];
      var temp=null;
      temps.forEach(function(x){if(x.place==='香港天文台')temp=x.value;});
      if(temp===null&&temps.length)temp=temps[0].value;
      var hum=(data.humidity&&data.humidity.data&&data.humidity.data[0])
        ?data.humidity.data[0].value:null;
      var uv=(data.uvindex&&data.uvindex.data&&data.uvindex.data[0])
        ?data.uvindex.data[0]:null;
      var rainMax=0,rainPlace='';
      ((data.rainfall&&data.rainfall.data)||[]).forEach(function(x){
        if(typeof x.max==='number'&&x.max>rainMax){rainMax=x.max;rainPlace=x.place;}
      });
      if(rainMax>=10)wxState.rain=1;
      else if(rainMax>=2)wxState.rain=Math.max(wxState.rain,0.75);
      else if(rainMax>0)wxState.rain=Math.max(wxState.rain,0.45);
      if(wxState.rain>0.3)wxState.cloud=Math.max(wxState.cloud,0.8);

      document.getElementById('wxCond').textContent=info[0]
        +(wxState.thunder?' · 有雷暴':'');
      document.getElementById('wxTempWrap').style.display='';
      var tempNum=(temp===null)?NaN:Number(temp);
      document.getElementById('wxTemp').textContent=
        isFinite(tempNum)?String(Math.round(tempNum*10)/10):'--';
      document.getElementById('wxHum').textContent=(hum!==null&&isFinite(Number(hum)))?Number(hum)+'%':'--';
      document.getElementById('wxUv').textContent=(uv&&isFinite(Number(uv.value)))?(Number(uv.value)+' '+String(uv.desc||'')):'—';
      document.getElementById('wxRain').textContent=rainMax+' 毫米'
        +(rainMax>0&&rainPlace?'（'+rainPlace+'）':'');
      setWxIcon();
      lastSkySecond=-1; /* refresh clock line with the condition label */
    })
    .catch(function(){
      if(!wxState.loaded){
        document.getElementById('wxCond').textContent='未能取得天文台數據';
        /* no temperature to show: hide the placeholder instead of
           squeezing "-°C" against the pill edge on phones */
        document.getElementById('wxTempWrap').style.display='none';
      }
    });
}
fetchWeather();
setInterval(fetchWeather,10*60*1000);
document.addEventListener('visibilitychange',function(){
  if(!document.hidden&&Date.now()-lastWxFetch>10*60*1000)fetchWeather();
});
/* weather card collapses on small screens */
(function(){
  var head=document.getElementById('wxHead'),body=document.getElementById('wxBody');
  if(innerWidth<=820||innerHeight<=520){body.style.display='none';head.setAttribute('aria-expanded','false');}
  head.addEventListener('click',function(){
    var open=body.style.display!=='none';
    body.style.display=open?'none':'';
    head.setAttribute('aria-expanded',open?'false':'true');
    layoutScene();
  });
})();


/* ---------- Grade A office shell : non-rectangular plate, curtain wall ----------
   1 unit = 1 metre. Plate 36.0m (E-W) x 24.0m (N-S) = 72 x 48 build
   cells of 0.5m (3,456 cells), NE corner chamfered for the sea view,
   SW corner stepped back. Gross floor area ~837 m2. */
var office=new THREE.Group();scene.add(office);
var FW=PLATE_W,FD=PLATE_D,WH=4.2; /* overall plate w/d (m), slab-to-slab height */
var PLATE=[[-18,-12],[13,-12],[18,-7],[18,12],[-13,12],[-13,9],[-18,9]];

var wood=canvasTex(1024,1024,function(ctx,w,h){
  ctx.fillStyle='#e3b87e';ctx.fillRect(0,0,w,h);
  var rows=8,rh=h/rows;
  for(var i=0;i<rows;i++){
    ctx.fillStyle=i%2?'#dbaf74':'#eac48c';ctx.fillRect(0,i*rh,w,rh);
    ctx.strokeStyle='rgba(150,104,64,.4)';ctx.lineWidth=3;
    ctx.beginPath();ctx.moveTo(0,i*rh);ctx.lineTo(w,i*rh);ctx.stroke();
    var joint=((i*397)%w);
    ctx.beginPath();ctx.moveTo(joint,i*rh);ctx.lineTo(joint,(i+1)*rh);ctx.stroke();
    ctx.strokeStyle='rgba(170,120,70,.18)';ctx.lineWidth=2;
    for(var k=0;k<5;k++){var y=i*rh+12+k*(rh/5);
      ctx.beginPath();ctx.moveTo(0,y);
      for(var x=0;x<=w;x+=64)ctx.lineTo(x,y+Math.sin(x/90+i+k)*3);
      ctx.stroke();}
  }
});
wood.tex.wrapS=wood.tex.wrapT=THREE.RepeatWrapping;wood.tex.repeat.set(0.16,0.16);
function plateMesh(scale,depth,material,y){
  var shape=new THREE.Shape();
  PLATE.forEach(function(pt,i){
    var px=pt[0]*scale,py=-pt[1]*scale; /* shape Y = -world Z */
    if(i===0)shape.moveTo(px,py);else shape.lineTo(px,py);
  });
  shape.closePath();
  var geo=new THREE.ExtrudeGeometry(shape,{depth:depth,bevelEnabled:false});
  geo.rotateX(-Math.PI/2);
  var ms=new THREE.Mesh(geo,material);
  ms.position.y=y;ms.receiveShadow=true;office.add(ms);ms.userData.bmShell=true;return ms;
}
var floor=plateMesh(1,0.5,new THREE.MeshStandardMaterial({map:wood.tex,roughness:0.62}),-0.5);
floor.name='floor';
plateMesh(1.025,0.34,mat(0xd9b98a,0.9),-0.84); /* plinth */

/* frameless floor-to-ceiling glass around the plate (no mullion grid:
   dense posts made the building look fenced in). South side is cut
   away low for the dollhouse view. */
var glassMat=new THREE.MeshPhysicalMaterial({color:0xdff4f7,roughness:0.06,metalness:0,
  transparent:true,opacity:0.13,side:THREE.DoubleSide,depthWrite:false});
var frameMat=mat(0xfff6e0,0.5,0.05);
function curtain(x1,z1,x2,z2,h,ends){
  var dx=x2-x1,dz=z2-z1,len=Math.hypot(dx,dz);
  var g=new THREE.Group();g.position.set((x1+x2)/2,0,(z1+z2)/2);
  g.rotation.y=Math.atan2(-dz,dx);g.userData.bmShell=true;office.add(g);
  var glass=new THREE.Mesh(new THREE.PlaneGeometry(len,h),glassMat);
  glass.position.y=h/2;glass.renderOrder=4;g.add(glass);
  box(g,len,0.14,0.18,0,{material:frameMat},0,h-0.07,0);
  box(g,len,0.12,0.18,0,{material:frameMat},0,0.06,0);
  /* corner posts only at free ends. At the two 45-degree chamfered
     joints the walls meet edge-to-edge (frameless), so a post there
     would overlap the neighbour and leave a visible gap.
     ends = 'both' | 'start' | 'end' | 'none' */
  ends=ends||'both';
  if(ends==='both'||ends==='start')box(g,0.14,h,0.18,0,{material:frameMat},-len/2,h/2,0);
  if(ends==='both'||ends==='end')box(g,0.14,h,0.18,0,{material:frameMat},len/2,h/2,0);
  return g;
}
curtain(-18,-12,13,-12,WH,'start'); /* north: post at NW corner only (NE joint is 45deg) */
curtain(13,-12,18,-7,WH,'none');    /* chamfered NE corner: frameless, both joints 45deg */
curtain(18,-7,18,12,WH,'end');      /* east: post at SE free end only */
/* 南面磨砂矮玻璃條已按用戶要求移除 */
curtain(-18,9,-18,-12,WH,'start');  /* west: post at SW free end only */
/* skirting + rug */
var rugTex=canvasTex(512,512,function(ctx,w,h){
  ctx.fillStyle='#f6d7b8';ctx.fillRect(0,0,w,h);
  ctx.strokeStyle='#ef8f6b';ctx.lineWidth=7;ctx.strokeRect(26,26,w-52,h-52);
  ctx.strokeStyle='rgba(95,184,166,.55)';ctx.lineWidth=3;ctx.strokeRect(52,52,w-104,h-104);
  ctx.fillStyle='rgba(95,184,166,.32)';
  for(var i=0;i<8;i++)for(var j=0;j<8;j++){ctx.beginPath();ctx.arc(84+i*50,84+j*50,6,0,7);ctx.fill();}
});
var rug=new THREE.Mesh(new THREE.CircleGeometry(2.55,44),
  new THREE.MeshStandardMaterial({map:rugTex.tex,roughness:0.95}));
rug.rotation.x=-Math.PI/2;rug.position.set(3.4,0.05,-5.4);rug.receiveShadow=true;office.add(rug);

/* ---------- furniture builders ---------- */
function chair(parent,x,z,ry,color){
  var g=new THREE.Group();g.position.set(x,0,z);g.rotation.y=ry;parent.add(g);
  box(g,0.62,0.11,0.58,color,0,0.55,0,{round:0.05,rough:0.85});
  var back=box(g,0.6,0.78,0.1,color,0,1.08,0.3,{round:0.05,rough:0.85});back.rotation.x=0.1;
  cyl(g,0.045,0.045,0.5,0x9a7b5f,0,0.27,0,{metal:0.7,rough:0.35});
  for(var i=0;i<5;i++){var a=i/5*Math.PI*2;
    var leg=box(g,0.07,0.05,0.42,0x9a7b5f,Math.sin(a)*0.2,0.05,Math.cos(a)*0.2,{metal:0.7,rough:0.35});
    leg.rotation.y=a;
    sph(g,0.05,0x8a6f55,Math.sin(a)*0.38,0.05,Math.cos(a)*0.38,{});
  }
  return g;
}
function monitor(parent,x,y,z,ry,screenDraw,w){
  w=w||0.95;
  var g=new THREE.Group();g.position.set(x,y,z);g.rotation.y=ry;parent.add(g);
  var scr=canvasTex(512,320,screenDraw);
  box(g,w,w*0.62,0.05,0x6b5138,0,w*0.42,0,{round:0.02,rough:0.4});
  var face=new THREE.Mesh(new THREE.PlaneGeometry(w-0.07,w*0.62-0.07),
    new THREE.MeshBasicMaterial({map:scr.tex}));
  face.position.set(0,w*0.42,0.028);g.add(face);
  box(g,0.09,0.34,0.06,0x9a7b5f,0,0.05,-0.03,{metal:0.6,rough:0.4});
  box(g,0.42,0.035,0.3,0x9a7b5f,0,-0.12,0.02,{round:0.015,metal:0.6,rough:0.4});
  g.userData.screen=scr;return g;
}
function keyboard(parent,x,y,z,ry){
  var g=new THREE.Group();g.position.set(x,y,z);g.rotation.y=ry;parent.add(g);
  box(g,0.78,0.035,0.27,0xe9e4d8,0,0,0,{round:0.015,rough:0.6});
  for(var r=0;r<3;r++)for(var i=0;i<11;i++)
    box(g,0.055,0.018,0.055,r===0?0xef6f6c:0xd8cfc0,-0.33+i*0.066,0.026,-0.08+r*0.075,{cast:false});
  box(g,0.3,0.018,0.055,0xd8cfc0,0,0.026,0.095,{cast:false});
  return g;
}
function mug(parent,x,y,z,color){
  var g=new THREE.Group();g.position.set(x,y,z);parent.add(g);
  cyl(g,0.075,0.065,0.15,color,0,0.075,0,{rough:0.35});
  cyl(g,0.066,0.066,0.012,0x4a2c17,0,0.145,0,{rough:0.25});
  var h=new THREE.Mesh(new THREE.TorusGeometry(0.05,0.013,10,20,Math.PI),mat(color,0.35));
  h.position.set(0.085,0.075,0);h.rotation.z=-Math.PI/2;h.castShadow=true;g.add(h);
  return g;
}
function plant(parent,x,z,s,potColor){
  s=s||1;
  var g=new THREE.Group();g.position.set(x,0,z);g.scale.setScalar(s);parent.add(g);
  cyl(g,0.3,0.23,0.52,potColor||0xe08a6d,0,0.26,0,{rough:0.8});
  cyl(g,0.32,0.32,0.07,potColor||0xe08a6d,0,0.53,0,{rough:0.8});
  cyl(g,0.035,0.05,0.75,0x5d4630,0,0.85,0,{});
  var leaves=new THREE.Group();leaves.position.y=1.15;g.add(leaves);
  for(var i=0;i<9;i++){
    var a=i/9*Math.PI*2,tilt=0.5+((i*37)%10)/22;
    var leaf=sph(leaves,0.42,i%2?C.leaf:C.leaf2,Math.sin(a)*0.34,0.28+((i*53)%10)/26,Math.cos(a)*0.34,
      {sx:0.42,sy:1.15,sz:0.16,rough:0.85});
    leaf.rotation.set(Math.cos(a)*tilt,a,-Math.sin(a)*tilt);
  }
  sph(leaves,0.34,C.leaf2,0,0.62,0,{sx:0.6,sy:1.2,sz:0.6,rough:0.85});
  g.userData.leaves=leaves;
  return g;
}
function bookshelf(parent,x,z,ry){
  var g=new THREE.Group();g.position.set(x,0,z);g.rotation.y=ry;parent.add(g);
  box(g,1.5,2.1,0.34,C.walnut,0,1.05,-0.05,{round:0.02});
  var cols=[0xef8f6b,0x5fb8a6,0xf6c453,0xf2b879,0x8ec9e8,0xfff3d6,0x8fd07a];
  for(var s=0;s<4;s++){
    var y=0.32+s*0.48;
    box(g,1.36,0.05,0.3,C.oak,0,y,0.06,{});
    var bx=-0.6;
    while(bx<0.55){
      var bw=0.06+((bx*91+s*37)%10)/160,bh=0.3+((bx*57+s*23)%10)/55;
      if(((bx*100+s)|0)%7===0){bx+=0.14;continue;}
      box(g,bw,bh,0.2,cols[Math.abs(((bx*100)|0)+s)%cols.length],bx+bw/2,y+bh/2+0.03,0.07,{rough:0.8});
      bx+=bw+0.015;
    }
  }
  return g;
}
function pendant(parent,x,z,y){
  y=y||3.1;
  var g=new THREE.Group();g.position.set(x,0,z);parent.add(g);
  cyl(g,0.016,0.016,WH-y,0xb08968,0,(WH+y)/2,0,{cast:false});
  var shade=cyl(g,0.07,0.3,0.32,0x63b18e,0,y,0,{rough:0.45,metal:0.25});
  shade.material.side=THREE.DoubleSide;
  var bulb=sph(g,0.085,0xffe2ae,0,y-0.17,0,{cast:false,
    material:new THREE.MeshBasicMaterial({color:0xffe2ae})});
  bulbMats.push(bulb.material);
  pendantLight(x,y-0.25,z);
  return g;
}
function nameSprite(main,sub,accent){
  var ct=canvasTex(640,190,function(ctx,w,h){
    ctx.clearRect(0,0,w,h);
    rr(ctx,10,18,w-20,h-52,34);
    ctx.fillStyle='rgba(255,251,235,.96)';ctx.fill();
    ctx.strokeStyle=accent;ctx.lineWidth=5;ctx.stroke();
    ctx.beginPath();ctx.moveTo(w/2-16,h-36);ctx.lineTo(w/2+16,h-36);ctx.lineTo(w/2,h-6);ctx.closePath();
    ctx.fillStyle='rgba(255,251,235,.96)';ctx.fill();
    ctx.textAlign='center';
    ctx.fillStyle='#5b4636';ctx.font='900 54px '+FONT;
    ctx.fillText(main,w/2,92);
    ctx.fillStyle=accent;ctx.font='900 42px '+FONT;
    ctx.fillText(sub,w/2,146);
  });
  var sp=new THREE.Sprite(new THREE.SpriteMaterial({map:ct.tex,transparent:true,depthWrite:false}));
  sp.scale.set(2.35,0.7,1);sp.renderOrder=8;
  sp.userData.redraw=function(m2,s2,a2){
    main=m2;sub=s2;accent=a2;ct.redraw();
  };
  return sp;
}
function deskNameplate(parent,x,y,z,main,sub,accentCss){
  var ct=canvasTex(640,170,function(ctx,w,h){
    ctx.fillStyle='#fff8e7';ctx.fillRect(0,0,w,h);
    ctx.strokeStyle=accentCss;ctx.lineWidth=8;ctx.strokeRect(10,10,w-20,h-20);
    ctx.textAlign='center';
    ctx.fillStyle='#5b4636';ctx.font='900 56px '+FONT;ctx.fillText(main,w/2,80);
    ctx.fillStyle=accentCss;ctx.font='900 44px '+FONT;ctx.fillText(sub,w/2,138);
  });
  var g=new THREE.Group();g.position.set(x,y,z);parent.add(g);
  var plate=box(g,1.15,0.31,0.045,0,{material:new THREE.MeshStandardMaterial({map:ct.tex,roughness:0.4})},0,0.16,0,{round:0.015});
  plate.rotation.x=-0.16;
  box(g,1.2,0.04,0.2,C.walnut,0,0.02,-0.02,{});
  g.userData.redraw=function(m2,s2,a2){main=m2;sub=s2;accentCss=a2;ct.redraw();};
  return g;
}

/* ---------- glass partitions for independent rooms ---------- */
/* Build mode: while a room is being built, collectParts gathers its
   partition/door/sign/rug objects so they can be wrapped in one
   movable group (drag/resize the whole room on the floor plan). */
var collectParts=null,ceoRoomParts=[],coffeeRoomParts=[],pantryParts=[];
function collect(obj){if(collectParts)collectParts.push(obj);}
var roomGlassMat=new THREE.MeshPhysicalMaterial({color:0xe4f6f8,roughness:0.05,
  transparent:true,opacity:0.16,side:THREE.DoubleSide,depthWrite:false});
function glassPartition(x1,z1,x2,z2,action,accent){
  var dx=x2-x1,dz=z2-z1,len=Math.hypot(dx,dz);
  var g=new THREE.Group();g.position.set((x1+x2)/2,0,(z1+z2)/2);
  g.rotation.y=Math.atan2(-dz,dx);office.add(g);
  var glass=new THREE.Mesh(new THREE.PlaneGeometry(len,3.3),roomGlassMat);
  glass.position.y=1.65;glass.renderOrder=5;g.add(glass);
  box(g,len,0.13,0.11,0,{material:frameMat},0,3.34,0);
  box(g,len,0.11,0.11,0,{material:frameMat},0,0.055,0);
  box(g,len,0.07,0.07,accent||0x63b18e,0,1.02,0,{rough:0.6});
  var n=Math.max(1,Math.round(len/1.45));
  for(var i=0;i<=n;i++)
    box(g,0.1,3.3,0.1,0,{material:frameMat},-len/2+i*len/n,1.65,0);
  if(action)tagClickable(g,action);
  collect(g);
  return g;
}
function roomDoor(x,z,theta,len,action){
  var g=new THREE.Group();g.position.set(x,0,z);g.rotation.y=theta;office.add(g);
  var glass=new THREE.Mesh(new THREE.PlaneGeometry(len,3.05),roomGlassMat);
  glass.position.set(len/2,1.56,0);glass.renderOrder=5;g.add(glass);
  box(g,len,0.1,0.08,0,{material:frameMat},len/2,3.12,0);
  box(g,len,0.1,0.08,0,{material:frameMat},len/2,0.08,0);
  box(g,0.09,3.05,0.09,0,{material:frameMat},0.04,1.56,0);
  box(g,0.09,3.05,0.09,0,{material:frameMat},len-0.04,1.56,0);
  box(g,0.05,0.52,0.05,C.gold,len-0.18,1.45,0.09,{metal:0.8,rough:0.3});
  if(action)tagClickable(g,action);
  collect(g);
  return g;
}
function roomSign(text,bg,x,z,w){
  var ct=canvasTex(760,170,function(ctx,cw,h){
    ctx.fillStyle=bg;rr(ctx,6,6,cw-12,h-12,34);ctx.fill();
    ctx.fillStyle='#ffffff';ctx.textAlign='center';ctx.font='900 72px '+FONT;
    ctx.fillText(text,cw/2,114);
  });
  var g=new THREE.Group();g.position.set(x,3.66,z);office.add(g);
  [0.035,-0.035].forEach(function(off,i){
    var p=new THREE.Mesh(new THREE.PlaneGeometry(w,w*170/760),
      new THREE.MeshBasicMaterial({map:ct.tex,transparent:true}));
    p.position.z=off;if(i)p.rotation.y=Math.PI;g.add(p);
  });
  collect(g);
  return g;
}
function roomRug(x,z,w,d,outer,inner){
  var a=new THREE.Mesh(RB(w,0.035,d,0.02),mat(outer,0.95));
  a.position.set(x,0.02,z);a.receiveShadow=true;office.add(a);
  var b=new THREE.Mesh(RB(w-0.5,0.04,d-0.5,0.02),mat(inner,0.95));
  b.position.set(x,0.025,z);b.receiveShadow=true;office.add(b);
  collect(a);collect(b);
}

/* ---------- CEO desk (高速ババア) ---------- */
var ceoDesk=new THREE.Group();ceoDesk.position.set(7.6,0,-6.2);office.add(ceoDesk);
box(ceoDesk,3.1,0.13,1.35,C.walnut,0,0.98,0,{round:0.03,rough:0.45});
box(ceoDesk,0.14,0.92,1.2,C.walnut,-1.42,0.46,0,{});
box(ceoDesk,0.95,0.88,1.18,0xa9744f,0.98,0.44,0,{round:0.02});
for(var di=0;di<3;di++){
  box(ceoDesk,0.8,0.2,0.04,0x65452e,0.98,0.72-di*0.27,0.61,{});
  box(ceoDesk,0.3,0.035,0.05,C.gold,0.98,0.72-di*0.27,0.65,{metal:0.8,rough:0.3});
}
monitor(ceoDesk,-0.55,1.18,-0.28,0.1,function(ctx,w,h){
  ctx.fillStyle='#33544a';ctx.fillRect(0,0,w,h);
  ctx.fillStyle='#e8a83c';ctx.font='900 40px '+FONT;ctx.textAlign='left';
  ctx.fillText('今日進度',34,58);
  var bars=[0.85,0.62,0.94,0.45],labels=['速度','招財','開會','咖啡'];
  for(var i=0;i<4;i++){
    ctx.fillStyle='#cfe0dc';ctx.font='700 27px '+FONT;ctx.fillText(labels[i],34,118+i*50);
    ctx.fillStyle='rgba(255,255,255,.16)';rr(ctx,140,94+i*50,320,24,12);ctx.fill();
    ctx.fillStyle=i%2?'#2a9d8f':'#e8a83c';rr(ctx,140,94+i*50,320*bars[i],24,12);ctx.fill();
  }
},1.15);
monitor(ceoDesk,0.62,1.14,-0.34,-0.28,function(ctx,w,h){
  ctx.fillStyle='#f7f2e4';ctx.fillRect(0,0,w,h);
  ctx.fillStyle='#ef6f6c';ctx.font='900 92px '+FONT;ctx.textAlign='center';
  ctx.fillText('千万両',w/2,140);
  ctx.fillStyle='#7d94a6';ctx.font='700 34px '+FONT;
  ctx.fillText('高速ババア · CEO',w/2,212);
  ctx.fillStyle='#e8a83c';ctx.beginPath();ctx.arc(w/2,268,26,0,7);ctx.fill();
},0.82);
keyboard(ceoDesk,-0.45,1.07,0.28,0.04);
mug(ceoDesk,0.95,1.05,0.32,C.red);
box(ceoDesk,0.5,0.05,0.36,0xffffff,-1.15,1.07,0.3,{ry:0.3,rough:0.9});
box(ceoDesk,0.44,0.04,0.32,0xf6c453,-1.13,1.11,0.3,{ry:0.12,rough:0.9});
/* gold coin stack + lucky bell on CEO desk */
for(var gi=0;gi<4;gi++)cyl(ceoDesk,0.13,0.13,0.035,C.gold,1.32,1.07+gi*0.037,-0.3,{metal:0.85,rough:0.25});
sph(ceoDesk,0.11,C.gold,1.32,1.3,-0.3,{metal:0.85,rough:0.2});
var ceoPlate=deskNameplate(ceoDesk,0,1.05,0.62,'高速ババア','CEO','#e8a83c');
chair(office,7.6,-5.05,0,C.red);
var ceoSign=nameSprite('高速ババア','CEO','#e8a83c');
ceoSign.position.set(6.55,2.95,-6.0);/* 汽泡已按用戶要求移除: not added to scene */
bookshelf(office,11.6,-2.72,Math.PI);
plant(office,12.15,-3.7,1.15,0xef6f6c);
plant(office,1.15,-7.65,0.9,0x63b18e);

/* CEO sea-view suite (Leo PR #1, kept in the Grade A redesign):
   x 0.3..13 (12.7m), z -8.5..-2.23 (6.27m), NE corner chamfered by the
   curtain wall. Glass partitions + south door, lounge table inside. */
(function ceoRoom(){
  collectParts=ceoRoomParts;
  roomRug(4.6,-5.45,8.0,4.8,0x9fd4cc,0xd8f0e8);
  glassPartition(0.3,-2.23,1.35,-2.23,'ceo-room',0xe8a83c);
  glassPartition(2.95,-2.23,12.9,-2.23,'ceo-room',0xe8a83c);
  glassPartition(0.3,-8.4,0.3,-2.23,'ceo-room',0xe8a83c);
  roomDoor(1.35,-2.23,Math.PI,1.05,'ceo-room'); /* south door open flat on the glass, 1.6m clear gap */
  roomSign('CEO 海景房','#c98a1b',6.5,-2.23,2.6);
  /* telescope by the window, pointing out to sea */
  var tg=new THREE.Group();tg.position.set(11.15,0,-4.65);tg.rotation.y=0.55;office.add(tg);
  [[-0.32,0.22],[0.32,0.22],[0,-0.38]].forEach(function(p){
    var leg=cyl(tg,0.03,0.035,1.15,0x9a6b4a,p[0]/2,0.55,p[1]/2,{});
    leg.rotation.z=-p[0]*0.75;leg.rotation.x=p[1]*0.75;
  });
  var tube=cyl(tg,0.11,0.14,1.05,0xfff3d6,0,1.32,-0.08,{rough:0.35,metal:0.35});
  tube.rotation.x=-1.02;
  var ring=cyl(tg,0.15,0.15,0.14,C.gold,0,1.58,-0.34,{metal:0.8,rough:0.3});
  ring.rotation.x=-1.02;
  var eye=cyl(tg,0.045,0.06,0.3,0x6b5138,0,1.08,0.22,{});eye.rotation.x=-1.02;
  sph(tg,0.09,C.gold,0,1.12,0,{metal:0.8,rough:0.3});
  tagClickable(tg,'ceo-room');
  collect(tg);
  collectParts=null;
})();

/* wall plaque 千万両 near CEO */
(function(){
  var ct=canvasTex(300,520,function(ctx,w,h){
    ctx.fillStyle='#f7f2e4';ctx.fillRect(0,0,w,h);
    ctx.strokeStyle='#ef6f6c';ctx.lineWidth=14;ctx.strokeRect(16,16,w-32,h-32);
    ctx.fillStyle='#5b4636';ctx.textAlign='center';ctx.font='900 118px '+FONT;
    ctx.fillText('千',w/2,160);ctx.fillText('万',w/2,310);ctx.fillText('両',w/2,460);
  });
  var p=new THREE.Mesh(new THREE.PlaneGeometry(0.85,1.47),
    new THREE.MeshStandardMaterial({map:ct.tex,roughness:0.7}));
  p.position.set(0.45,2.6,-7.55);p.rotation.y=Math.PI/2;office.add(p);
  box(office,0.06,1.57,0.95,C.walnut,0.38,2.6,-7.55,{});
})();

/* ---------- Leo desk (COO) ---------- */
var leoDesk=new THREE.Group();leoDesk.position.set(-7.5,0,-6.4);office.add(leoDesk);
box(leoDesk,2.7,0.12,1.25,C.oak,0,0.95,0,{round:0.03,rough:0.5});
[[-1.22,-0.5],[1.22,-0.5],[-1.22,0.5],[1.22,0.5]].forEach(function(p){
  box(leoDesk,0.1,0.9,0.1,0x9a7b5f,p[0],0.45,p[1],{metal:0.6,rough:0.4});
});
var leoMonitor=monitor(leoDesk,-0.35,1.15,-0.26,0.06,function(ctx,w,h){
  ctx.fillStyle='#3d5a73';ctx.fillRect(0,0,w,h);
  ctx.strokeStyle='rgba(127,182,232,.75)';ctx.lineWidth=5;ctx.setLineDash([16,12]);
  rr(ctx,42,36,w-84,h-72,26);ctx.stroke();ctx.setLineDash([]);
  ctx.fillStyle='#bfe6f7';ctx.textAlign='center';
  ctx.font='900 118px '+FONT;ctx.fillText('COO',w/2,162);
  ctx.font='900 44px '+FONT;ctx.fillText('營運總監',w/2,240);
  ctx.fillStyle='#cfe0dc';ctx.font='700 30px '+FONT;
  ctx.fillText('流程 · 跟進 · 落地',w/2,292);
},1.05);
keyboard(leoDesk,-0.3,1.04,0.3,0.02);
mug(leoDesk,0.72,1.01,0.3,C.blue);
/* 待入職 cardboard box + desk lamp */
box(leoDesk,0.62,0.46,0.5,0xc7a06b,0.95,1.24,-0.28,{ry:-0.15,rough:0.9});
box(leoDesk,0.64,0.05,0.52,0xb58e57,0.95,1.49,-0.28,{ry:-0.15,rough:0.9});
(function(){
  var g=new THREE.Group();g.position.set(-1.1,1.01,-0.35);leoDesk.add(g);
  cyl(g,0.13,0.15,0.04,0x9a7b5f,0,0.02,0,{});
  var arm=cyl(g,0.025,0.025,0.62,0x9a7b5f,0.1,0.3,0,{});arm.rotation.z=-0.35;
  var shade=cyl(g,0.06,0.14,0.2,C.blue,0.24,0.62,0,{});shade.rotation.z=0.7;
})();
var leoPlate=deskNameplate(leoDesk,0,1.01,0.56,'Leo 嘅 Muse','COO','#5da8d8');
chair(office,-7.5,-5.25,0,0x93a8b8);
var leoSign=nameSprite('Leo 嘅 Muse','COO','#5da8d8');
leoSign.position.set(-7.5,2.85,-6.2);/* 汽泡已按用戶要求移除: not added to scene */
plant(office,-12.2,-7.8,1.05,0x93a8b8);
bookshelf(office,-12.55,-0.9,Math.PI/2);

/* Leo's Muse : round blue-grey owl COO with glasses, mint sweater, checklist tablet */
var ghost=new THREE.Group();ghost.position.set(-7.5,0,-5.25);ghost.rotation.y=Math.PI;ghost.userData.bmChar=true;office.add(ghost);
var owlBody=new THREE.Group();ghost.add(owlBody);
var owlWingL,owlWingR,tabletState={ticks:1},setTabletTicks;
(function buildOwl(){
  var feather=mat(0x8fa8bf,0.75),featherDk=mat(0x7590ab,0.75),
      cream=mat(0xfff3d6,0.8),mint=mat(0x9fd8bd,0.85),mintDk=mat(0x7cc7a4,0.85);
  /* feet */
  sph(owlBody,0.13,0xf2a65a,-0.2,0.07,0.28,{sy:0.5,sz:1.5});
  sph(owlBody,0.13,0xf2a65a,0.2,0.07,0.28,{sy:0.5,sz:1.5});
  /* tail feathers */
  [-0.18,0,0.18].forEach(function(dx){
    var tf=box(owlBody,0.16,0.5,0.07,0,{material:featherDk},dx,0.42,-0.5,{round:0.03});
    tf.rotation.x=0.55;tf.rotation.z=dx*0.8;
  });
  /* round body : mint sweater over blue-grey feathers, cream belly */
  sph(owlBody,0.54,0,0,0.72,0,{material:mint,sx:0.98,sy:1.12,sz:0.9});
  sph(owlBody,0.42,0,0,0.62,0.2,{material:cream,sx:0.8,sy:1.05,sz:0.62});
  var hem=new THREE.Mesh(new THREE.TorusGeometry(0.47,0.07,12,36),mintDk);
  hem.position.set(0,0.3,0.02);hem.rotation.x=Math.PI/2;hem.scale.set(1,0.92,1);
  hem.castShadow=true;owlBody.add(hem);
  /* head merged round, ear tufts */
  var head=new THREE.Group();head.position.set(0,1.52,0.02);owlBody.add(head);
  owlBody.userData.head=head;
  sph(head,0.52,0,0,0,0,{material:feather,sx:1.05,sy:0.95,sz:0.92});
  [-1,1].forEach(function(sd){
    var tuft=new THREE.Mesh(new THREE.ConeGeometry(0.16,0.42,4),featherDk);
    tuft.position.set(sd*0.36,0.5,-0.02);tuft.rotation.set(0,Math.PI/4,-sd*0.35);
    tuft.scale.z=0.55;tuft.castShadow=true;head.add(tuft);
  });
  /* cream face heart + big eyes + round glasses */
  sph(head,0.4,0,0,-0.04,0.3,{material:cream,sx:1.0,sy:0.88,sz:0.55});
  [-1,1].forEach(function(sd){
    sph(head,0.145,0xffffff,sd*0.19,0.08,0.46,{sz:0.45,cast:false});
    sph(head,0.07,0x3a2e22,sd*0.19,0.08,0.53,{sz:0.4,cast:false});
    sph(head,0.026,0xffffff,sd*0.165,0.12,0.57,{cast:false});
    var rim=new THREE.Mesh(new THREE.TorusGeometry(0.185,0.028,10,36),mat(0x8a5a33,0.45));
    rim.position.set(sd*0.19,0.08,0.5);rim.castShadow=true;head.add(rim);
    var temple=box(head,0.04,0.035,0.42,0x8a5a33,sd*0.42,0.14,0.28,{cast:false});
    temple.rotation.y=sd*0.18;
  });
  box(head,0.14,0.035,0.035,0x8a5a33,0,0.12,0.52,{cast:false});
  /* beak + cheeks */
  var beak=new THREE.Mesh(new THREE.ConeGeometry(0.1,0.2,4),mat(0xf2a65a,0.55));
  beak.position.set(0,-0.1,0.52);beak.rotation.set(Math.PI/2+0.35,Math.PI/4,0);
  beak.castShadow=true;head.add(beak);
  sph(head,0.09,0xf6b8c1,-0.36,-0.16,0.38,{sy:0.65,cast:false});
  sph(head,0.09,0xf6b8c1,0.36,-0.16,0.38,{sy:0.65,cast:false});
  /* COO name badge on sweater */
  var badgeTex=canvasTex(300,150,function(ctx,w,h){
    ctx.fillStyle='#ffffff';rr(ctx,8,8,w-16,h-16,34);ctx.fill();
    ctx.strokeStyle='#5da8d8';ctx.lineWidth=9;rr(ctx,8,8,w-16,h-16,34);ctx.stroke();
    ctx.fillStyle='#2f6b8f';ctx.textAlign='center';ctx.font='900 76px '+FONT;
    ctx.fillText('COO',w/2,102);
  });
  var badge=new THREE.Mesh(new THREE.PlaneGeometry(0.34,0.17),
    new THREE.MeshBasicMaterial({map:badgeTex.tex,transparent:true}));
  badge.position.set(0.24,0.98,0.47);badge.rotation.x=-0.18;owlBody.add(badge);
  /* wings : mint sleeves, blue-grey tips. Left holds checklist tablet. */
  function wing(side){
    var g=new THREE.Group();g.position.set(side*0.5,1.02,0.08);owlBody.add(g);
    sph(g,0.17,0,side*0.1,-0.16,0.04,{material:mint,sy:1.5});
    sph(g,0.14,0,side*0.16,-0.44,0.1,{material:featherDk,sy:1.35});
    g.rotation.z=side*0.28;
    return g;
  }
  owlWingL=wing(-1);owlWingR=wing(1);
  /* checklist tablet in left wing */
  var tabletTex=canvasTex(360,470,function(ctx,w,h){
    ctx.fillStyle='#fffdf4';ctx.fillRect(0,0,w,h);
    ctx.fillStyle='#63b18e';ctx.fillRect(0,0,w,86);
    ctx.fillStyle='#ffffff';ctx.textAlign='left';ctx.font='900 44px '+FONT;
    ctx.fillText('Checklist',30,60);
    var items=['開 standup','跟進流程','剔走完成','沖咖啡休息'];
    items.forEach(function(it,i){
      var y=140+i*82;
      ctx.strokeStyle='#a68a6d';ctx.lineWidth=6;rr(ctx,32,y-38,46,46,10);ctx.stroke();
      if(i<tabletState.ticks){
        ctx.strokeStyle='#2e9e63';ctx.lineWidth=11;ctx.lineCap='round';
        ctx.beginPath();ctx.moveTo(40,y-16);ctx.lineTo(54,y+2);ctx.lineTo(78,y-34);ctx.stroke();
      }
      ctx.fillStyle=i<tabletState.ticks?'#a68a6d':'#5b4636';
      ctx.font='800 40px '+FONT;ctx.fillText(it,100,y);
    });
  });
  setTabletTicks=function(n){tabletState.ticks=n;tabletTex.redraw();};
  var tablet=new THREE.Group();tablet.position.set(-0.34,-0.52,0.34);
  tablet.rotation.set(-0.25,0.35,0.1);owlWingL.add(tablet);
  box(tablet,0.52,0.68,0.045,0x5d7d94,0,0,0,{round:0.04,rough:0.4});
  var tFace=new THREE.Mesh(new THREE.PlaneGeometry(0.46,0.6),
    new THREE.MeshBasicMaterial({map:tabletTex.tex}));
  tFace.position.z=0.026;tablet.add(tFace);
})();

/* ---------- lounge table inside the enlarged CEO room (was centre table) ---------- */
var collab=new THREE.Group();collab.position.set(3.4,0,-5.4);office.add(collab);
cyl(collab,1.45,1.45,0.1,0xfff3d6,0,0.92,0,{rough:0.5,seg:40});
cyl(collab,0.12,0.3,0.88,0x9a7b5f,0,0.44,0,{metal:0.5,rough:0.4});
for(var ci=0;ci<4;ci++){
  var ca=[2.6,3.6,5.2,0.9][ci]; /* chairs north/east/west: south side stays a clear walkway */
  chair(office,3.4+Math.sin(ca)*2.05,-5.4+Math.cos(ca)*2.05,ca,ci%2?C.teal:0xf2b879);
}
box(collab,0.62,0.04,0.44,0x9a7b5f,-0.45,1.0,0.25,{ry:0.5}); /* laptop base */
var lapScr=box(collab,0.62,0.42,0.03,0x6b5138,-0.58,1.2,0.08,{ry:0.5});lapScr.rotation.x=-0.32;
mug(collab,0.55,0.97,-0.4,C.teal);mug(collab,0.2,0.97,0.72,0xf2b879);
box(collab,0.5,0.03,0.36,0xffffff,0.62,0.99,0.42,{ry:-0.4,rough:0.9});
plant(office,3.4,-5.4,0.42,0x5fb8a6).position.y=0.97;
pendant(office,3.4,-5.4,3.05);

/* ---------- meeting room (glass, big whiteboard) ---------- */
var meet=new THREE.Group();meet.position.set(3.9,0,-1.5);office.add(meet); /* east meeting room */
var MX0=3.7,MX1=8.85,MZ0=0.7,MZ1=5.85;
(function meetingRoom(){
  var glassWallMat=new THREE.MeshPhysicalMaterial({color:0xe4f6f8,roughness:0.05,transparent:true,
    opacity:0.15,side:THREE.DoubleSide,depthWrite:false});
  function glassPanel(w,x,z,ry){
    var p=new THREE.Mesh(new THREE.PlaneGeometry(w,3.3),glassWallMat);
    p.position.set(x,1.65,z);p.rotation.y=ry;p.renderOrder=5;meet.add(p);
    var top=box(meet,ry?0.1:w,0.12,ry?w:0.1,0,{material:frameMat},x,3.34,z,{});
    var bot=box(meet,ry?0.1:w,0.1,ry?w:0.1,0,{material:frameMat},x,0.05,z,{});
    return p;
  }
  /* west wall with door gap at z 4.6..5.85 */
  glassPanel(MZ1-MZ0-1.25,MX0,(MZ0+4.6)/2,Math.PI/2);
  box(meet,0.12,3.3,0.12,0,{material:frameMat},MX0,1.65,4.6);
  /* north wall */
  glassPanel(MX1-MX0,(MX0+MX1)/2,MZ0,0);
  for(var i=0;i<=3;i++)box(meet,0.11,3.3,0.11,0,{material:frameMat},MX0+i*(MX1-MX0)/3,1.65,MZ0);
  for(var j=0;j<=2;j++)box(meet,0.11,3.3,0.11,0,{material:frameMat},MX0,1.65,MZ0+j*(4.6-MZ0)/2);
  /* door, ajar */
  var door=new THREE.Group();door.position.set(MX0,0,4.6);door.rotation.y=-0.65;meet.add(door);
  var dp=new THREE.Mesh(new THREE.PlaneGeometry(1.2,3.05),glassWallMat);
  dp.position.set(0,1.55,0.6);dp.rotation.y=Math.PI/2;dp.renderOrder=5;door.add(dp);
  box(door,0.06,0.5,0.06,C.gold,0.09,1.45,1.08,{metal:0.8,rough:0.3});
  /* sign */
  var signTex=canvasTex(640,150,function(ctx,w,h){
    ctx.fillStyle='#4e9678';rr(ctx,6,6,w-12,h-12,30);ctx.fill();
    ctx.fillStyle='#ffffff';ctx.textAlign='center';ctx.font='900 64px '+FONT;
    ctx.fillText('會議室',w/2,98);
  });
  var sign=new THREE.Mesh(new THREE.PlaneGeometry(1.7,0.4),
    new THREE.MeshBasicMaterial({map:signTex.tex,transparent:true}));
  sign.position.set((MX0+MX1)/2,3.62,MZ0-0.04);sign.rotation.y=Math.PI;meet.add(sign);
  var sign2=sign.clone();sign2.rotation.y=0;sign2.position.z=MZ0+0.04;meet.add(sign2);
  /* rug inside */
  var mrug=new THREE.Mesh(RB(4.4,0.035,4.2,0.02),mat(0xf2c4a0,0.95));
  mrug.position.set(6.25,0.02,3.3);mrug.receiveShadow=true;meet.add(mrug);
})();
/* meeting table + chairs */
var mTable=new THREE.Group();mTable.position.set(6.1,0,3.35);meet.add(mTable);
box(mTable,3.3,0.12,1.5,C.walnut,0,0.95,0,{round:0.05,rough:0.45});
box(mTable,2.6,0.82,0.16,0xa9744f,0,0.44,0,{});
[-1.05,0,1.05].forEach(function(dx,i){
  chair(meet,6.1+dx,2.15,Math.PI,i%2?C.slate:C.teal);
  chair(meet,6.1+dx,4.55,0,i%2?C.teal:C.slate);
  box(mTable,0.44,0.03,0.32,0xffffff,dx,1.03,0.42,{ry:(i-1)*0.14,rough:0.9});
  box(mTable,0.44,0.03,0.32,0xffffff,dx,1.03,-0.42,{ry:(1-i)*0.12,rough:0.9});
});
mug(mTable,-1.35,1.01,0.1,C.red);mug(mTable,1.35,1.01,-0.15,C.blue);
box(mTable,0.66,0.04,0.46,0x9a7b5f,0,1.03,0,{ry:0.08});
var mLap=box(mTable,0.66,0.44,0.03,0x6b5138,0,1.24,-0.2,{});mLap.rotation.x=-0.3;
pendant(meet,5.1,3.35,2.95);pendant(meet,7.1,3.35,2.95);
plant(meet,8.25,5.25,0.95,0x5fb8a6);

/* big whiteboard on east wall of meeting room */
var whiteboard=canvasTex(1200,760,function(ctx,w,h){
  ctx.fillStyle='#fdfdf8';ctx.fillRect(0,0,w,h);
  ctx.strokeStyle='rgba(81,99,110,.16)';ctx.lineWidth=2;
  for(var gx=80;gx<w;gx+=80){ctx.beginPath();ctx.moveTo(gx,0);ctx.lineTo(gx,h);ctx.stroke();}
  for(var gy=80;gy<h;gy+=80){ctx.beginPath();ctx.moveTo(0,gy);ctx.lineTo(w,gy);ctx.stroke();}
  ctx.fillStyle='#4e9678';ctx.textAlign='left';ctx.font='900 72px '+FONT;
  ctx.fillText('開會傾咩好？',64,110);
  ctx.strokeStyle='#ef6f6c';ctx.lineWidth=9;ctx.lineCap='round';
  ctx.beginPath();ctx.moveTo(66,140);ctx.quadraticCurveTo(320,162,560,138);ctx.stroke();
  ctx.font='700 52px '+FONT;ctx.fillStyle='#5b4636';
  ctx.fillText('1. 今日做邊樣先',80,248);
  ctx.fillText('2. COO 跟進邊啲流程',80,340);
  ctx.fillText('3. 咖啡邊個沖',80,432);
  /* little doodle: cat + arrow */
  ctx.strokeStyle='#5b4636';ctx.lineWidth=8;
  ctx.beginPath();ctx.arc(950,300,95,0,7);ctx.stroke();
  ctx.beginPath();ctx.moveTo(885,235);ctx.lineTo(870,140);ctx.lineTo(945,195);ctx.stroke();
  ctx.beginPath();ctx.moveTo(1015,235);ctx.lineTo(1032,140);ctx.lineTo(958,195);ctx.stroke();
  ctx.beginPath();ctx.arc(918,295,9,0,7);ctx.fillStyle='#5b4636';ctx.fill();
  ctx.beginPath();ctx.arc(985,295,9,0,7);ctx.fill();
  ctx.strokeStyle='#ef6f6c';ctx.lineWidth=8;
  ctx.beginPath();ctx.moveTo(700,560);ctx.quadraticCurveTo(850,480,1010,545);ctx.stroke();
  ctx.beginPath();ctx.moveTo(1010,545);ctx.lineTo(962,528);ctx.moveTo(1010,545);ctx.lineTo(972,580);ctx.stroke();
  ctx.fillStyle='#c46a1b';ctx.font='900 58px '+FONT;
  ctx.fillText('快、準、招財',64,640);
  ctx.fillStyle='#7d94a6';ctx.font='700 40px '+FONT;
  ctx.fillText('— 高速ババア · CEO',64,706);
});
(function(){
  var g=new THREE.Group();g.position.set(8.78,0,3.35);g.rotation.y=-Math.PI/2;meet.add(g);
  box(g,4.15,2.6,0.09,0xd8cfc0,0,2.0,-0.03,{round:0.03,metal:0.5,rough:0.4});
  var face=new THREE.Mesh(new THREE.PlaneGeometry(3.95,2.5),
    new THREE.MeshStandardMaterial({map:whiteboard.tex,roughness:0.35}));
  face.position.set(0,2.0,0.025);g.add(face);
  box(g,1.6,0.06,0.14,0xcbbfa8,0,0.66,0.08,{});
  cyl(g,0.028,0.028,0.3,C.red,-0.4,0.72,0.08,{rz:Math.PI/2});
  cyl(g,0.028,0.028,0.3,0x6b5138,0.05,0.72,0.08,{rz:Math.PI/2});
  box(g,0.34,0.07,0.1,0x93a8b8,0.55,0.72,0.08,{});
  tagClickable(g,'whiteboard');
})();


/* independent brainstorm easel (Leo's Muse suggestion) */
(function(){
  var g=new THREE.Group();g.position.set(4.55,0,5.05);g.rotation.y=0.85;meet.add(g);
  var bt=canvasTex(900,640,function(ctx,w,h){
    ctx.fillStyle='#fffdf4';ctx.fillRect(0,0,w,h);
    ctx.fillStyle='#5b4636';ctx.textAlign='left';ctx.font='900 58px '+FONT;
    ctx.fillText('Brainstorm',48,84);
    ctx.strokeStyle='#ef8f6b';ctx.lineWidth=8;ctx.lineCap='round';
    ctx.beginPath();ctx.moveTo(50,112);ctx.quadraticCurveTo(240,132,430,110);ctx.stroke();
    var notes=[['新諗法','#ffe3a3',60,160,-0.05],['點做先好','#ffd6e0',330,150,0.04],
      ['邊個負責','#cdeaf7',600,165,-0.03],['幾時交','#d8f3c5',180,380,0.05],
      ['唔好諗太多，做咗先','#fff0c9',470,385,-0.04]];
    notes.forEach(function(n){
      ctx.save();ctx.translate(n[2]+105,n[3]+80);ctx.rotate(n[4]);
      ctx.fillStyle=n[1];rr(ctx,-105,-80,210,160,10);ctx.fill();
      ctx.fillStyle='rgba(91,70,54,.18)';ctx.fillRect(-105,-80,210,26);
      ctx.fillStyle='#5b4636';ctx.textAlign='center';ctx.font='800 34px '+FONT;
      var words=n[0].length>6?[n[0].slice(0,6),n[0].slice(6)]:[n[0]];
      words.forEach(function(word,wi){ctx.fillText(word,0,words.length>1?wi*42-6:12);});
      ctx.restore();
    });
  });
  box(g,2.05,1.5,0.07,0xd8cfc0,0,1.62,-0.02,{round:0.03,rough:0.5});
  var face=new THREE.Mesh(new THREE.PlaneGeometry(1.92,1.37),
    new THREE.MeshStandardMaterial({map:bt.tex,roughness:0.35}));
  face.position.set(0,1.62,0.025);g.add(face);
  box(g,1.2,0.06,0.12,0xcbbfa8,0,0.84,0.08,{});
  cyl(g,0.026,0.026,0.26,0xef6f6c,-0.3,0.9,0.08,{rz:Math.PI/2});
  cyl(g,0.026,0.026,0.26,0x5da8d8,0.08,0.9,0.08,{rz:Math.PI/2});
  [-0.82,0.82].forEach(function(dx){
    var leg=box(g,0.09,1.75,0.09,0xa9744f,dx,0.82,-0.06,{round:0.03});
    leg.rotation.x=0.1;
  });
  var back=box(g,0.09,1.8,0.09,0xa9744f,0,0.82,-0.42,{round:0.03});
  back.rotation.x=-0.42;
  tagClickable(g,'brainstorm');
})();

/* ---------- sofa + coffee corner ---------- */
var sofaG=new THREE.Group();sofaG.position.set(-9.85,0,4.35);office.add(sofaG);
(function sofa(){
  box(sofaG,3.3,0.55,1.15,C.sofa,0,0.42,0,{round:0.12,rough:0.92});
  box(sofaG,3.3,0.95,0.32,C.sofa,0,0.95,0.48,{round:0.12,rough:0.92});
  box(sofaG,0.34,0.42,1.15,C.sofa,-1.62,0.85,0,{round:0.12,rough:0.92});
  box(sofaG,0.34,0.42,1.15,C.sofa,1.62,0.85,0,{round:0.12,rough:0.92});
  [-0.82,0.82].forEach(function(dx){
    box(sofaG,1.5,0.22,0.95,0x93d3b8,dx,0.76,-0.04,{round:0.09,rough:0.95});
    var bc=box(sofaG,1.5,0.62,0.2,0x93d3b8,dx,1.12,0.34,{round:0.09,rough:0.95});bc.rotation.x=0.14;
  });
  var p1=box(sofaG,0.52,0.52,0.16,C.gold,-1.15,1.02,0.22,{round:0.08,rough:0.95});p1.rotation.set(0.2,0.2,0.15);
  var p2=box(sofaG,0.52,0.52,0.16,C.red,1.2,1.02,0.22,{round:0.08,rough:0.95});p2.rotation.set(0.2,-0.15,-0.12);
  [[-1.45,-0.42],[1.45,-0.42],[-1.45,0.42],[1.45,0.42]].forEach(function(p){
    cyl(sofaG,0.035,0.028,0.18,C.walnut,p[0],0.09,p[1],{});
  });
})();
var coffeeTable=new THREE.Group();coffeeTable.position.set(-9.85,0,2.95);office.add(coffeeTable);
cyl(coffeeTable,0.62,0.62,0.07,C.walnut,0,0.52,0,{rough:0.45,seg:36});
cyl(coffeeTable,0.07,0.07,0.48,0x9a7b5f,0,0.25,0,{metal:0.6,rough:0.4});
cyl(coffeeTable,0.32,0.36,0.05,0x9a7b5f,0,0.03,0,{metal:0.6,rough:0.4});
mug(coffeeTable,-0.35,0.56,0.15,C.gold);mug(coffeeTable,0.3,0.56,-0.25,C.teal);
box(coffeeTable,0.46,0.05,0.34,0xef6f6c,0.28,0.59,0.32,{ry:0.4,rough:0.85});
box(coffeeTable,0.4,0.045,0.3,0xfff3d6,0.28,0.64,0.32,{ry:0.25,rough:0.85});
/* coffee counter along west wall */
var coffeeG=new THREE.Group();coffeeG.position.set(-12.5,0,3.2);office.add(coffeeG); /* flush west: clear lane in front of counter */
box(coffeeG,0.95,1.02,2.6,C.wallTeal,0,0.51,0,{round:0.03});
box(coffeeG,1.05,0.08,2.75,C.oak,0,1.06,0,{round:0.02,rough:0.5});
box(coffeeG,0.06,0.7,2.2,0x4e9678,0.5,0.55,0,{});
/* espresso machine */
var machine=new THREE.Group();machine.position.set(-0.05,1.1,-0.65);coffeeG.add(machine);
box(machine,0.62,0.72,0.72,0x9a7b5f,0,0.4,0,{round:0.05,metal:0.65,rough:0.32});
box(machine,0.5,0.3,0.56,0x8a6f55,0.02,0.85,0,{round:0.04,metal:0.5,rough:0.4});
box(machine,0.3,0.16,0.3,0xd8cfc0,0.2,0.32,0,{metal:0.85,rough:0.25});
cyl(machine,0.035,0.035,0.22,C.walnut,0.42,0.28,0,{rz:Math.PI/2});
sph(machine,0.045,C.red,0.33,0.66,-0.2,{material:new THREE.MeshBasicMaterial({color:0xff5a4e})});
mug(machine,0.22,0.02,0,0xffffff);
box(coffeeG,0.5,0.34,0.5,0xfff3d6,0,1.27,0.55,{round:0.03,rough:0.8}); /* bean jar block */
cyl(coffeeG,0.16,0.16,0.42,0xb08968,0.05,1.31,1.02,{rough:0.4});
cyl(coffeeG,0.17,0.17,0.05,C.gold,0.05,1.55,1.02,{metal:0.8,rough:0.3});
mug(coffeeG,0.22,1.1,0.18,C.red);mug(coffeeG,0.22,1.1,-0.12,C.blue);
/* shelf + cups above counter */
box(office,0.4,0.06,2.2,C.oak,-12.7,2.5,3.2,{});
for(var cupI=0;cupI<4;cupI++)mug(office,-12.7,2.53,2.45+cupI*0.5,[C.red,C.teal,C.gold,C.blue][cupI]);
var coffeeSignTex=canvasTex(700,170,function(ctx,w,h){
  ctx.fillStyle='#173a41';rr(ctx,6,6,w-12,h-12,32);ctx.fill();
  ctx.fillStyle='#ffd98a';ctx.textAlign='center';ctx.font='900 68px '+FONT;
  ctx.fillText('咖啡角',w/2,112);
});
var coffeeSign=new THREE.Mesh(new THREE.PlaneGeometry(1.9,0.46),
  new THREE.MeshBasicMaterial({map:coffeeSignTex.tex,transparent:true}));
coffeeSign.position.set(-12.84,3.25,3.2);coffeeSign.rotation.y=Math.PI/2;office.add(coffeeSign);
plant(office,-12.2,4.95,1.0,0x5fb8a6);
plant(office,-7.7,4.85,0.95,0xe08a6d);
pendant(office,-9.85,3.3,3.0);
tagClickable(sofaG,'sofa');
tagClickable(coffeeG,'coffee');

/* coffee corner as its own room : glass walls + doors around counter and sofa */
(function coffeeRoom(){
  collectParts=coffeeRoomParts;
  roomRug(-9.95,3.25,5.2,3.6,0xf2c4a0,0xfbe3cb);
  glassPartition(-12.7,1.2,-10.65,1.2,'coffee-room',0x63b18e);
  glassPartition(-8.95,1.2,-7.2,1.2,'coffee-room',0x63b18e);
  glassPartition(-7.2,1.2,-7.2,2.05,'coffee-room',0x63b18e);
  glassPartition(-7.2,3.45,-7.2,5.3,'coffee-room',0x63b18e);
  glassPartition(-12.7,5.3,-7.2,5.3,'coffee-room',0x63b18e);
  roomDoor(-10.65,1.32,Math.PI,1.35,'coffee-room'); /* north door open flat inside, 1.7m clear gap */
  roomDoor(-7.2,2.05,Math.PI/2,1.35,'coffee-room'); /* east door open flat on the glass, 1.4m clear gap */
  roomSign('咖啡房','#4e9678',-9.8,1.2,1.65);
  collectParts=null;
})();

/* floor lamp by sofa */
(function(){
  var g=new THREE.Group();g.position.set(-7.75,0,4.9);office.add(g);
  cyl(g,0.26,0.3,0.06,0x9a7b5f,0,0.03,0,{});
  cyl(g,0.03,0.03,1.75,0x9a7b5f,0,0.9,0,{});
  var shade=cyl(g,0.24,0.34,0.46,0xf6c453,0,1.95,0,{rough:0.8});
  shade.material=new THREE.MeshStandardMaterial({color:0xf6d488,roughness:0.85,
    emissive:0xffbe55,emissiveIntensity:0.55,side:THREE.DoubleSide});
  pendantLight(-7.75,1.9,4.9);
})();

/* ---------- pantry (茶水間) : its own room on the south side ---------- */
(function pantry(){
  collectParts=pantryParts;
  var g=new THREE.Group();g.position.set(-4.2,0,2.6);office.add(g);
  collect(g);
  roomRug(-4.35,7.05,4.9,2.3,0xbfe0f2,0xe2f2fa);
  glassPartition(-7.1,5.7,-6.5,5.7,'pantry',0x5da8d8);
  glassPartition(-5.4,5.7,-1.6,5.7,'pantry',0x5da8d8);
  glassPartition(-7.1,5.7,-7.1,8.45,'pantry',0x5da8d8);
  glassPartition(-1.6,5.7,-1.6,8.45,'pantry',0x5da8d8);
  roomDoor(-6.5,5.7,-0.62,1.1,'pantry');
  roomSign('茶水間','#3d7ea6',-3.5,5.7,1.65);
  pendant(office,-4.35,7.05,3.0);
  pendant(office,7.6,-5.8,3.0); /* CEO suite pendant */

  function teapot(parent,x,y,z,color,sc){
    var t=new THREE.Group();t.position.set(x,y,z);t.scale.setScalar(sc||1);parent.add(t);
    sph(t,0.17,color,0,0.14,0,{sy:0.82,rough:0.35});
    cyl(t,0.09,0.11,0.05,color,0,0.28,0,{rough:0.35});
    sph(t,0.04,C.gold,0,0.33,0,{metal:0.8,rough:0.3});
    var spout=cyl(t,0.028,0.045,0.24,color,0.19,0.18,0,{rough:0.35});
    spout.rotation.z=-0.85;
    var handle=new THREE.Mesh(new THREE.TorusGeometry(0.1,0.02,10,20,Math.PI),mat(color,0.35));
    handle.position.set(-0.18,0.16,0);handle.rotation.z=Math.PI/2;handle.castShadow=true;t.add(handle);
    return t;
  }

  /* counter along the south edge : microwave, sink, kettle, teapot, fruit */
  var counter=new THREE.Group();counter.position.set(-0.1,0,5.42);g.add(counter);
  box(counter,3.6,0.92,0.78,0x8fd0b2,0,0.46,0,{round:0.03});
  box(counter,3.75,0.09,0.88,C.oak,0,0.97,0,{round:0.02,rough:0.5});
  for(var ci2=0;ci2<4;ci2++){
    box(counter,0.76,0.68,0.04,0xeaf6ee,-1.32+ci2*0.88,0.46,-0.4,{round:0.02,rough:0.7});
    box(counter,0.26,0.035,0.05,C.gold,-1.32+ci2*0.88,0.72,-0.44,{metal:0.8,rough:0.3});
  }
  /* microwave */
  box(counter,0.74,0.5,0.52,0xf3ead8,-1.35,1.27,0.05,{round:0.04,rough:0.45});
  box(counter,0.48,0.36,0.03,0x3a4a52,-1.45,1.27,-0.22,{rough:0.25});
  box(counter,0.05,0.3,0.05,0x9a7b5f,-1.08,1.27,-0.24,{metal:0.7,rough:0.35});
  sph(counter,0.035,C.red,-1.05,1.42,-0.23,{material:new THREE.MeshBasicMaterial({color:0xff5a4e})});
  /* sink + faucet */
  box(counter,0.78,0.05,0.52,0x9fb6c2,-0.35,1.0,-0.02,{rough:0.3,metal:0.6});
  box(counter,0.66,0.06,0.4,0x7d99a8,-0.35,0.99,-0.02,{rough:0.3,metal:0.6});
  cyl(counter,0.035,0.045,0.42,0xb9c9d4,-0.35,1.22,0.3,{metal:0.85,rough:0.25});
  var faucetArm=cyl(counter,0.028,0.028,0.4,0xb9c9d4,-0.35,1.42,0.12,{metal:0.85,rough:0.25});
  faucetArm.rotation.x=Math.PI/2;
  cyl(counter,0.026,0.026,0.14,0xb9c9d4,-0.35,1.36,-0.06,{metal:0.85,rough:0.25});
  /* kettle + teapot + cups + fruit bowl */
  var kettle=new THREE.Group();kettle.position.set(0.42,1.02,0.08);counter.add(kettle);
  cyl(kettle,0.13,0.16,0.34,0xd8e2e8,0,0.17,0,{rough:0.3,metal:0.6});
  cyl(kettle,0.07,0.1,0.06,0x6b5138,0,0.37,0,{});
  var kSpout=cyl(kettle,0.025,0.045,0.24,0xd8e2e8,0.17,0.22,0,{metal:0.6,rough:0.3});
  kSpout.rotation.z=-0.8;
  var kHandle=new THREE.Mesh(new THREE.TorusGeometry(0.11,0.02,10,20,Math.PI),mat(0x6b5138,0.5));
  kHandle.position.set(-0.16,0.22,0);kHandle.rotation.z=Math.PI/2;kHandle.castShadow=true;kettle.add(kHandle);
  teapot(counter,1.05,1.02,0.1,0x5da8d8,1);
  mug(counter,0.78,1.02,-0.28,C.red);mug(counter,1.32,1.02,-0.26,C.teal);
  cyl(counter,0.24,0.14,0.11,0xf2b879,1.58,1.07,0.14,{rough:0.6});
  sph(counter,0.085,0xf28c3c,1.5,1.16,0.08,{});
  sph(counter,0.085,0xef6f6c,1.66,1.16,0.2,{});
  sph(counter,0.08,0xf6c453,1.58,1.22,0.14,{});
  /* shelf above the counter with jars and cups */
  [-1.65,1.65].forEach(function(dx){
    box(counter,0.07,1.35,0.07,C.walnut,dx,1.68,0.34,{});
  });
  box(counter,3.5,0.06,0.44,C.oak,0,2.32,0.24,{round:0.02,rough:0.5});
  [-1.3,-0.85,-0.4].forEach(function(dx,i){
    cyl(counter,0.13,0.13,0.34,[0xf6c453,0xef8fb5,0x8fd07a][i],dx,2.52,0.24,{rough:0.4});
    cyl(counter,0.14,0.14,0.05,C.walnut,dx,2.71,0.24,{});
  });
  for(var cupJ=0;cupJ<4;cupJ++)
    mug(counter,0.25+cupJ*0.42,2.35,0.24,[C.red,C.teal,C.gold,C.blue][cupJ]);

  /* fridge, east end */
  var fridge=new THREE.Group();fridge.position.set(2.12,0,5.32);g.add(fridge);
  box(fridge,0.88,2.05,0.82,0xeaf3f0,0,1.03,0,{round:0.05,rough:0.4});
  box(fridge,0.8,0.035,0.03,0xb9c9d4,0,1.42,-0.42,{metal:0.6,rough:0.35});
  box(fridge,0.045,0.5,0.05,0x9a7b5f,-0.36,1.05,-0.44,{metal:0.7,rough:0.35});
  box(fridge,0.045,0.34,0.05,0x9a7b5f,-0.36,1.62,-0.44,{metal:0.7,rough:0.35});
  [[0.18,1.75,C.red],[0.3,1.58,C.gold],[0.08,1.6,C.teal],[0.24,1.18,C.blue],[-0.05,1.28,0xef8fb5]]
  .forEach(function(m){
    sph(fridge,0.045,m[2],m[0],m[1],-0.43,{sz:0.4,cast:false});
  });
  box(fridge,0.34,0.44,0.02,0xfff3d6,0.14,0.82,-0.43,{ry:0.06,rough:0.9});

  /* water dispenser, west end */
  var disp=new THREE.Group();disp.position.set(-2.48,0,4.95);g.add(disp);
  box(disp,0.44,0.98,0.44,0xf3ead8,0,0.49,0,{round:0.04,rough:0.5});
  box(disp,0.36,0.3,0.03,0xd8e2e8,0,0.72,-0.23,{rough:0.4});
  box(disp,0.09,0.07,0.08,C.red,-0.1,0.86,-0.26,{});
  box(disp,0.09,0.07,0.08,C.blue,0.1,0.86,-0.26,{});
  var bottle=cyl(disp,0.17,0.19,0.54,0x7fc4e8,0,1.27,0,{rough:0.2});
  bottle.material=new THREE.MeshPhysicalMaterial({color:0x9fd8f2,roughness:0.15,
    transparent:true,opacity:0.65});
  cyl(disp,0.07,0.12,0.12,0x7fc4e8,0,1.58,0,{rough:0.2});

  /* snack shelves on the east partition */
  [1.55,2.02].forEach(function(y){
    box(g,0.36,0.05,1.3,C.oak,2.38,y,4.05,{round:0.015,rough:0.5});
  });
  [[3.62,0xf6c453],[4.05,0xef8f6b],[4.48,0x8fd07a]].forEach(function(j){
    cyl(g,0.12,0.12,0.32,j[1],2.38,1.74,j[0],{rough:0.4});
    cyl(g,0.13,0.13,0.05,C.walnut,2.38,1.92,j[0],{});
  });
  [[3.75,C.red],[4.18,C.teal],[4.55,C.gold]].forEach(function(j){
    box(g,0.26,0.36,0.3,j[1],2.38,2.23,j[0],{round:0.03,rough:0.8});
  });

  /* tea table + stools */
  var teaTable=new THREE.Group();teaTable.position.set(-0.85,0,4.15);g.add(teaTable);
  cyl(teaTable,0.58,0.58,0.07,C.oak,0,0.76,0,{rough:0.5,seg:32});
  cyl(teaTable,0.06,0.06,0.72,0x9a7b5f,0,0.37,0,{metal:0.6,rough:0.4});
  cyl(teaTable,0.32,0.36,0.05,0x9a7b5f,0,0.03,0,{metal:0.6,rough:0.4});
  teapot(teaTable,-0.12,0.8,0.05,0xef6f6c,0.85);
  mug(teaTable,0.3,0.8,-0.18,C.gold);mug(teaTable,0.24,0.8,0.3,C.blue);
  cyl(teaTable,0.17,0.13,0.04,0xffffff,-0.32,0.82,-0.28,{rough:0.5});
  sph(teaTable,0.055,0xd9a05b,-0.36,0.87,-0.3,{sy:0.6});
  sph(teaTable,0.055,0xc98a4b,-0.26,0.87,-0.24,{sy:0.6});
  [[-1.62,4.15,C.teal],[-0.08,4.15,0xf2b879]].forEach(function(st){
    cyl(g,0.26,0.26,0.09,st[2],st[0],0.52,st[1],{round:0.03,rough:0.85,seg:24});
    cyl(g,0.04,0.04,0.48,0x9a7b5f,st[0],0.25,st[1],{metal:0.6,rough:0.4});
    cyl(g,0.2,0.23,0.04,0x9a7b5f,st[0],0.02,st[1],{metal:0.6,rough:0.4});
  });
  /* bin by the door */
  cyl(g,0.19,0.15,0.44,0x93a8b8,-2.55,0.22,3.55,{rough:0.6});
  tagClickable(g,'pantry');
  collectParts=null;
})();

/* ---------- shared task board (west wall, kanban) ---------- */
var tasks=[
  {text:'開會傾今日做咩',status:'doing'},
  {text:'同 COO 對今日流程',status:'todo'},
  {text:'沖杯咖啡先',status:'todo'},
  {text:'起好個 3D office',status:'done'}
];
var STATUS={todo:'待做',doing:'做緊',done:'完成'};
var boardTex=canvasTex(1600,1050,function(ctx,w,h){
  ctx.fillStyle='#fdfaf0';ctx.fillRect(0,0,w,h);
  ctx.fillStyle='#63b18e';ctx.fillRect(0,0,w,156);
  ctx.fillStyle='#ffffff';ctx.textAlign='left';ctx.font='900 104px '+FONT;
  ctx.fillText('共享任務板',48,116);
  ctx.fillStyle='#ffe3a3';ctx.font='900 78px '+FONT;ctx.textAlign='right';
  ctx.fillText('今日要做',w-48,112);
  var cols=[['todo','待做','#7d94a6'],['doing','做緊','#c46a1b'],['done','完成','#2e9e63']];
  var colW=(w-80)/3;
  cols.forEach(function(col,i){
    var x=40+i*colW;
    ctx.fillStyle='rgba(99,177,142,.12)';rr(ctx,x+10,180,colW-20,h-220,22);ctx.fill();
    ctx.fillStyle=col[2];ctx.textAlign='center';ctx.font='900 76px '+FONT;
    ctx.fillText(col[1],x+colW/2,272);
    var items=tasks.filter(function(t){return t.status===col[0];});
    items.slice(0,3).forEach(function(t,j){
      var y=300+j*222;
      ctx.fillStyle='#ffffff';rr(ctx,x+22,y,colW-44,200,20);ctx.fill();
      ctx.strokeStyle=col[2];ctx.lineWidth=8;ctx.stroke();
      ctx.fillStyle='#5b4636';ctx.font='800 70px '+FONT;ctx.textAlign='left';
      var lines=t.text.length>6?[t.text.slice(0,6),t.text.slice(6,12)+(t.text.length>12?'…':'')]:[t.text];
      lines.forEach(function(ln,li){
        ctx.fillText(ln,x+44,y+(lines.length>1?82+li*78:128));
      });
      if(col[0]==='done'){
        ctx.strokeStyle='rgba(46,158,99,.8)';ctx.lineWidth=8;
        ctx.beginPath();ctx.moveTo(x+42,y+100);ctx.lineTo(x+colW-42,y+100);ctx.stroke();
      }
    });
    if(items.length>3){
      ctx.fillStyle='#7a6350';ctx.font='800 52px '+FONT;ctx.textAlign='center';
      ctx.fillText('仲有 '+(items.length-3)+' 樣',x+colW/2,1002);
    }
    if(!items.length){
      ctx.fillStyle='#a68a6d';ctx.font='700 66px '+FONT;ctx.textAlign='center';
      ctx.fillText('（冇嘢）',x+colW/2,420);
    }
  });
});
(function(){
  var g=new THREE.Group();g.position.set(-12.84,0,-5.2);g.rotation.y=Math.PI/2;office.add(g);
  box(g,5.55,3.6,0.1,C.wallTeal,0,2.38,-0.04,{round:0.04});
  var face=new THREE.Mesh(new THREE.PlaneGeometry(5.35,3.45),
    new THREE.MeshStandardMaterial({map:boardTex.tex,roughness:0.4}));
  face.position.set(0,2.38,0.02);g.add(face);
  tagClickable(g,'board');
})();

/* ---------- centre: open floor (core / machine room removed) ----------
   The middle of the plate stays open; build mode can put rooms or
   furniture there. */
plant(office,-12.2,0.55,0.8,0x5fb8a6); /* west wall */
plant(office,-4.15,5.25,0.8,0xe08a6d);

/* ---------- open work area (NW, around Leo's COO desk) ---------- */
(function openWork(){
  function workstation(x,z,color){
    var g=new THREE.Group();g.position.set(x,0,z);office.add(g);
    box(g,1.7,0.08,0.85,C.oak,0,0.78,0,{round:0.02,rough:0.5});
    [[-0.76,-0.34],[0.76,-0.34],[-0.76,0.34],[0.76,0.34]].forEach(function(pt){
      box(g,0.07,0.74,0.07,0x9a7b5f,pt[0],0.37,pt[1],{metal:0.6,rough:0.4});
    });
    monitor(g,-0.25,0.94,-0.22,0.05,function(ctx,w,h){
      ctx.fillStyle='#eef6f2';ctx.fillRect(0,0,w,h);
      ctx.fillStyle='#63b18e';ctx.fillRect(0,0,w,54);
      ctx.fillStyle='rgba(91,70,54,.55)';
      for(var i=0;i<5;i++)ctx.fillRect(36,88+i*42,300-(i%3)*70,20);
      ctx.fillStyle='#f6c453';ctx.beginPath();ctx.arc(430,210,52,0,7);ctx.fill();
    },0.78);
    keyboard(g,-0.2,0.845,0.18,0.02);
    mug(g,0.55,0.82,0.15,color);
    chair(office,x-0.2,z+0.88,0,color);
    tagClickable(g,'open-work');
    return g;
  }
  workstation(-11.2,-7.3,C.teal);
  workstation(-3.8,-7.3,0xf2b879);
  workstation(-11.2,-3.55,0xf2b879);
  workstation(-8.6,-3.55,C.teal);
  workstation(-6.0,-3.55,0x93a8b8);
  workstation(-3.4,-3.55,C.teal);
  roomSign('開放工作區','#63b18e',-7.5,-2.05,2.4);
})();

/* ---------- reception (south entrance) ---------- */
(function reception(){
  roomRug(3.2,7.1,7.4,2.6,0xf2c4a0,0xfbe3cb);
  var g=new THREE.Group();office.add(g);
  box(g,3.5,1.08,0.9,C.walnut,3,0.54,7.55,{round:0.06,rough:0.5});
  box(g,3.7,0.09,1.05,C.oak,3,1.12,7.55,{round:0.03,rough:0.45});
  box(g,3.1,0.62,0.06,C.teal,3,0.58,8.02,{round:0.03,rough:0.7});
  var signTex=canvasTex(720,170,function(ctx,w,h){
    ctx.fillStyle='#173a41';rr(ctx,6,6,w-12,h-12,34);ctx.fill();
    ctx.fillStyle='#ffd98a';ctx.textAlign='center';ctx.font='900 76px '+FONT;
    ctx.fillText('接待區',w/2,114);
  });
  var sign=new THREE.Mesh(new THREE.PlaneGeometry(1.9,0.45),
    new THREE.MeshBasicMaterial({map:signTex.tex,transparent:true}));
  sign.position.set(3,0.6,8.06);g.add(sign);
  mug(g,1.85,1.17,7.45,C.red);
  box(g,0.55,0.04,0.4,0xffffff,4.15,1.19,7.6,{ry:0.25,rough:0.9});
  plant(g,1.15,7.55,0.55,0x5fb8a6).position.y=1.16;
  /* waiting seats east of the desk */
  chair(office,6.1,7.9,Math.PI,C.teal);
  chair(office,7.15,7.9,Math.PI,0xf2b879);
  cyl(g,0.42,0.42,0.06,C.walnut,6.62,0.55,7.15,{rough:0.5,seg:28});
  cyl(g,0.05,0.05,0.52,0x9a7b5f,6.62,0.27,7.15,{metal:0.6,rough:0.4});
  var recSign=nameSprite('接待區','入口','#4e9678');
  /* 汽泡已按用戶要求移除: recSign not added to scene */
  tagClickable(g,'reception');
})();

/* extra plants along windows + centre */
plant(office,-1.2,-7.8,0.85,0x5fb8a6);
plant(office,0.85,-4.1,0.8,0xe08a6d); /* CEO suite west edge */
plant(office,7.4,6.1,0.9,0x93a8b8);   /* reception */
plant(office,-12.2,-2.7,0.8,0x63b18e);
var plantList=[];
office.traverse(function(n){if(n.userData&&n.userData.leaves)plantList.push(n);});

/* wall clock */
var clockHands={};
(function(){
  var g=new THREE.Group();g.position.set(-12.84,3.55,-1.55);g.rotation.y=Math.PI/2;office.add(g);
  cyl(g,0.42,0.42,0.07,0x6b5138,0,0,0,{rx:Math.PI/2});
  cyl(g,0.37,0.37,0.08,0xffffff,0,0,0.005,{rx:Math.PI/2});
  for(var i=0;i<12;i++){var a=i/12*Math.PI*2;
    box(g,0.035,0.09,0.02,0x6b5138,Math.sin(a)*0.3,Math.cos(a)*0.3,0.05,{rz:-a,cast:false});}
  clockHands.h=box(g,0.05,0.2,0.02,0x6b5138,0,0.07,0.06,{cast:false});
  clockHands.m=box(g,0.035,0.3,0.02,0xef6f6c,0,0.11,0.065,{cast:false});
  var pivotH=new THREE.Group(),pivotM=new THREE.Group();
  pivotH.position.z=0.06;pivotM.position.z=0.07;g.add(pivotH);g.add(pivotM);
  clockHands.h.position.set(0,0.08,0);pivotH.add(clockHands.h);
  clockHands.m.position.set(0,0.12,0);pivotM.add(clockHands.m);
  clockHands.pivotH=pivotH;clockHands.pivotM=pivotM;
})();

/* ---------- CEO cat : 高速ババア, Animal Crossing style ----------
   Rebuilt to the approved preview: big chibi head, stubby body,
   white maneki cat in a navy vest + red scarf with gold bell,
   raised right paw (pink pad), gold koban in the left paw,
   granny round glasses + grey hair bun. Front faces +Z locally;
   head/arm pivots keep the names the routine animates. */
var cat=new THREE.Group();cat.position.set(7.6,0,-5.05);cat.rotation.y=Math.PI;cat.userData.bmChar=true;office.add(cat);
var catBody=new THREE.Group();cat.add(catBody);
(function buildCat(){
  var fur=mat(0xfffaf0,0.85),cream=mat(0xfff1d6,0.85),
      navy=mat(0x2b3a63,0.8),navyDk=mat(0x1f2b4c,0.82),
      red=mat(0xd63a34,0.75),redDk=mat(0xb02a26,0.78),
      goldM=mat(0xf0b93e,0.28,0.8),pink=mat(0xf49bab,0.7),
      grey=mat(0xb9bcc4,0.9),greyDk=mat(0x9aa0ab,0.9),
      brown=mat(0x5b4636,0.6);
  function ball(parent,r,m,x,y,z,sx,sy,sz){
    return sph(parent,r,0,x,y,z,{material:m,sx:sx||1,sy:sy||1,sz:sz||1,seg:28});
  }
  /* stubby legs + white feet with pink toe beans */
  [-1,1].forEach(function(sd){
    ball(catBody,0.17,navyDk,sd*0.24,0.24,0.02,1,1.15,1); /* trouser leg */
    ball(catBody,0.19,fur,sd*0.26,0.1,0.2,0.95,0.55,1.45); /* foot */
    ball(catBody,0.085,pink,sd*0.26,0.11,0.47,1,0.8,0.35);
    [-0.09,0,0.09].forEach(function(dx){
      ball(catBody,0.042,pink,sd*0.26+dx,0.2,0.44,1,1,0.35);
    });
  });
  /* navy vest torso over a cream shirt front */
  ball(catBody,0.5,navy,0,0.62,0,1.04,1.1,0.9);
  ball(catBody,0.46,navyDk,0,0.3,0,1.05,0.62,0.92); /* vest hem / hips */
  ball(catBody,0.38,cream,0,0.6,0.23,0.74,1.08,0.62); /* shirt front */
  [-1,1].forEach(function(sd){
    var lapel=box(catBody,0.2,0.62,0.09,0,{material:navyDk,round:0.04},
      sd*0.3,0.66,0.4,{});
    lapel.rotation.set(-0.12,sd*0.35,sd*0.22);
    [0.82,0.62,0.42].forEach(function(by){
      ball(catBody,0.045,goldM,sd*0.34,by,0.42,1,1,0.55); /* vest buttons */
    });
    ball(catBody,0.2,navy,sd*0.5,0.92,0.04,1,0.85,1); /* shoulder cap */
  });
  /* curled tail up the right side, red tip */
  var tailCurve=new THREE.CatmullRomCurve3([
    new THREE.Vector3(0.34,0.34,-0.34),new THREE.Vector3(0.66,0.3,-0.42),
    new THREE.Vector3(0.8,0.58,-0.3),new THREE.Vector3(0.72,0.92,-0.14)]);
  var tail=new THREE.Mesh(new THREE.TubeGeometry(tailCurve,24,0.1,12),fur);
  tail.castShadow=true;catBody.add(tail);
  ball(catBody,0.12,red,0.72,0.98,-0.12);
  ball(catBody,0.105,greyDk,0.79,0.72,-0.24,1,0.7,1); /* tail stripe */

  /* ---- big round chibi head ---- */
  var head=new THREE.Group();head.position.set(0,1.46,0.02);catBody.add(head);
  catBody.userData.head=head;
  ball(head,0.62,fur,0,0,0,1.12,0.96,0.94);
  ball(head,0.34,fur,-0.44,-0.34,0.26,1,0.82,0.9); /* cheeks */
  ball(head,0.34,fur,0.44,-0.34,0.26,1,0.82,0.9);
  ball(head,0.3,cream,0,-0.42,0.34,1.15,0.72,0.8); /* muzzle / chin */
  /* ears : white, red-pink inners, grey tufts */
  [-1,1].forEach(function(sd){
    var ear=new THREE.Mesh(new THREE.ConeGeometry(0.29,0.58,24),fur);
    ear.position.set(sd*0.46,0.58,-0.04);ear.rotation.z=-sd*0.18;
    ear.scale.z=0.52;ear.castShadow=true;head.add(ear);
    var inner=new THREE.Mesh(new THREE.ConeGeometry(0.17,0.4,24),pink);
    inner.position.set(sd*0.46,0.54,0.07);inner.rotation.z=-sd*0.18;
    inner.scale.z=0.4;head.add(inner);
    ball(head,0.13,grey,sd*0.52,0.34,0.12,1,1.25,0.8); /* side hair puff */
  });
  /* granny grey hair : scalloped fringe + top bun with red hairpin */
  [-0.36,-0.18,0,0.18,0.36].forEach(function(fx,i){
    ball(head,0.17,i%2?greyDk:grey,fx,0.5-Math.abs(fx)*0.22,0.42,1.05,0.78,0.72);
  });
  ball(head,0.27,grey,0,0.72,-0.22,1,0.92,1); /* bun */
  var swirl=new THREE.Mesh(new THREE.TorusGeometry(0.16,0.055,10,24),greyDk);
  swirl.position.set(0,0.78,-0.24);swirl.rotation.x=1.15;swirl.castShadow=true;head.add(swirl);
  var pin=cyl(head,0.028,0.028,0.78,0,{material:red},0,0.76,-0.2,{rz:Math.PI/2-0.16,seg:10});
  ball(head,0.065,goldM,-0.4,0.82,-0.2);
  ball(head,0.065,goldM,0.4,0.7,-0.2);
  ball(head,0.13,red,0,0.44,0.5,1.1,0.5,0.55); /* red crest patch under fringe */

  /* granny face painted on a gently curved patch (Animal Crossing
     faces read as flat features on the head): heavy half-lidded
     sideways eyes, furrowed brows, wrinkles, omega mouth */
  var faceTex=canvasTex(640,500,function(ctx,w,h){
    ctx.clearRect(0,0,w,h);
    ctx.lineCap='round';
    [182,458].forEach(function(cx,i){
      var dir=i?1:-1;
      ctx.strokeStyle='#7a7268';ctx.lineWidth=17; /* grey furrowed brow */
      ctx.beginPath();ctx.moveTo(cx-dir*82,116);ctx.quadraticCurveTo(cx,138,cx+dir*70,168);ctx.stroke();
      ctx.strokeStyle='#4a3826';ctx.lineWidth=17; /* heavy upper lid */
      ctx.beginPath();ctx.moveTo(cx-84,202);ctx.quadraticCurveTo(cx,174,cx+84,202);ctx.stroke();
      ctx.lineWidth=8; /* lower lid */
      ctx.beginPath();ctx.moveTo(cx-64,236);ctx.quadraticCurveTo(cx,256,cx+64,236);ctx.stroke();
      ctx.fillStyle='#4a3826'; /* pupil glancing sideways */
      ctx.beginPath();ctx.ellipse(cx+dir*28,218,19,23,0,0,7);ctx.fill();
      ctx.fillStyle='#fff';
      ctx.beginPath();ctx.arc(cx+dir*28-7,209,6,0,7);ctx.fill();
      ctx.strokeStyle='#4a3826';ctx.lineWidth=10; /* lashes */
      [-54,0,54].forEach(function(dx){
        ctx.beginPath();ctx.moveTo(cx+dx,190-Math.abs(dx)/6);ctx.lineTo(cx+dx*1.2,160);ctx.stroke();
      });
      ctx.strokeStyle='rgba(122,96,72,.5)';ctx.lineWidth=6; /* under-eye lines */
      ctx.beginPath();ctx.moveTo(cx-50,282);ctx.quadraticCurveTo(cx,297,cx+50,282);ctx.stroke();
      ctx.beginPath();ctx.moveTo(cx-40,304);ctx.quadraticCurveTo(cx,316,cx+40,304);ctx.stroke();
    });
    ctx.strokeStyle='rgba(122,96,72,.4)';ctx.lineWidth=6; /* forehead wrinkles */
    ctx.beginPath();ctx.moveTo(238,84);ctx.quadraticCurveTo(320,70,402,84);ctx.stroke();
    ctx.beginPath();ctx.moveTo(258,108);ctx.quadraticCurveTo(320,96,382,108);ctx.stroke();
    ctx.fillStyle='#e87a8a'; /* nose */
    ctx.beginPath();ctx.moveTo(320,302);ctx.lineTo(290,272);ctx.lineTo(350,272);ctx.closePath();ctx.fill();
    ctx.strokeStyle='#4a3826';ctx.lineWidth=12; /* omega mouth */
    ctx.beginPath();ctx.moveTo(320,302);ctx.quadraticCurveTo(286,340,248,320);ctx.stroke();
    ctx.beginPath();ctx.moveTo(320,302);ctx.quadraticCurveTo(354,340,392,320);ctx.stroke();
    ctx.lineWidth=7; /* whiskers */
    [[48,306,176,322],[56,352,180,348],[592,306,464,322],[584,352,460,348]].forEach(function(p){
      ctx.beginPath();ctx.moveTo(p[0],p[1]);ctx.lineTo(p[2],p[3]);ctx.stroke();
    });
    ctx.fillStyle='rgba(244,150,140,.55)'; /* blush */
    ctx.beginPath();ctx.ellipse(112,360,48,22,0,0,7);ctx.fill();
    ctx.beginPath();ctx.ellipse(528,360,48,22,0,0,7);ctx.fill();
  });
  var faceGeo=new THREE.PlaneGeometry(1.2,0.94,20,1);
  var fp=faceGeo.attributes.position;
  for(var fi=0;fi<fp.count;fi++){
    var fx2=fp.getX(fi);
    fp.setZ(fi,-Math.pow(fx2/0.6,2)*0.17); /* wrap around the cheeks */
  }
  faceGeo.computeVertexNormals();
  var face=new THREE.Mesh(faceGeo,
    new THREE.MeshBasicMaterial({map:faceTex.tex,transparent:true}));
  face.position.set(0,-0.03,0.58);head.add(face);

  /* round granny glasses over the eyes */
  var glasses=new THREE.Group();glasses.position.set(0,0.02,0.6);glasses.rotation.x=-0.05;head.add(glasses);
  [-1,1].forEach(function(sd){
    var rim=new THREE.Mesh(new THREE.TorusGeometry(0.21,0.03,12,36),brown);
    rim.position.set(sd*0.27,0,0.02);rim.castShadow=true;glasses.add(rim);
    var lens=new THREE.Mesh(new THREE.CircleGeometry(0.195,32),
      new THREE.MeshBasicMaterial({color:0xcfe8f5,transparent:true,opacity:0.14,depthWrite:false}));
    lens.position.set(sd*0.27,0,0.015);glasses.add(lens);
    var temple=cyl(glasses,0.024,0.024,0.52,0,{material:brown,seg:8},
      sd*0.5,0.06,-0.24,{rx:Math.PI/2});
    temple.rotation.y=sd*0.16;
  });
  cyl(glasses,0.026,0.026,0.18,0,{material:brown,seg:8},0,0.07,0.03,{rz:Math.PI/2}); /* bridge */

  /* red scarf : wrap ring + knot + two tails over the vest */
  var scarf=new THREE.Mesh(new THREE.TorusGeometry(0.44,0.155,16,40),red);
  scarf.position.set(0,1.04,0.03);scarf.rotation.x=Math.PI/2-0.18;
  scarf.castShadow=true;catBody.add(scarf);
  ball(catBody,0.14,redDk,0.42,0.98,0.34); /* knot */
  var st1=box(catBody,0.19,0.52,0.07,0,{material:red,round:0.05},0.48,0.66,0.42,{});
  st1.rotation.set(-0.1,0.15,0.14);
  var st2=box(catBody,0.16,0.4,0.07,0,{material:redDk,round:0.05},0.62,0.72,0.34,{});
  st2.rotation.set(-0.08,0.3,0.36);
  [0.42,0.48,0.54].forEach(function(fx){ /* scarf fringe */
    box(catBody,0.035,0.1,0.03,0,{material:redDk},fx,0.37,0.46,{cast:false});
  });
  /* big gold bell on the scarf, slit + highlight */
  ball(catBody,0.19,goldM,0,0.9,0.52);
  box(catBody,0.21,0.03,0.03,0x6b4a08,0,0.825,0.69,{cast:false});
  ball(catBody,0.045,mat(0x6b4a08,0.5),0,0.875,0.7,1,1,0.4);
  ball(catBody,0.055,mat(0xfff6d8,0.35),-0.08,1.02,0.66,1,1,0.5);

  /* big oval gold koban against the belly, left paw gripping it */
  var coinTex=canvasTex(320,440,function(ctx,w,h){
    var g=ctx.createLinearGradient(0,0,w,h);
    g.addColorStop(0,'#f6cf6b');g.addColorStop(0.55,'#e8b64c');g.addColorStop(1,'#d29a2e');
    ctx.fillStyle=g;ctx.beginPath();ctx.ellipse(w/2,h/2,w/2-5,h/2-5,0,0,7);ctx.fill();
    ctx.strokeStyle='#a8741a';ctx.lineWidth=10;
    ctx.beginPath();ctx.ellipse(w/2,h/2,w/2-30,h/2-30,0,0,7);ctx.stroke();
    ctx.fillStyle='#5d3d08';ctx.textAlign='center';ctx.font='900 112px '+FONT;
    ctx.fillText('千',w/2,148);ctx.fillText('万',w/2,272);ctx.fillText('両',w/2,396);
  });
  var coin=new THREE.Mesh(new THREE.CylinderGeometry(0.37,0.37,0.07,44),
    new THREE.MeshStandardMaterial({map:coinTex.tex,roughness:0.32,metalness:0.55}));
  coin.scale.set(0.8,1,1.18);coin.rotation.set(Math.PI/2-0.12,0,0.12);
  coin.position.set(-0.32,0.52,0.48);coin.castShadow=true;catBody.add(coin);
  var coinFace=new THREE.Mesh(new THREE.CircleGeometry(0.365,44),
    new THREE.MeshStandardMaterial({map:coinTex.tex,transparent:true,roughness:0.32,metalness:0.4}));
  coinFace.scale.set(0.8,1.18,1);coinFace.rotation.z=0.12;
  coinFace.position.set(-0.32,0.52,0.525);catBody.add(coinFace);
  var coinRim=new THREE.Mesh(new THREE.TorusGeometry(0.37,0.028,10,44),goldM);
  coinRim.scale.set(0.8,1.18,1);coinRim.rotation.z=0.12;
  coinRim.position.set(-0.32,0.52,0.52);catBody.add(coinRim);

  /* left arm down-forward, paw over the koban edge */
  var armL=new THREE.Group();armL.position.set(-0.5,0.88,0.12);catBody.add(armL);
  ball(armL,0.16,fur,-0.12,-0.18,0.14,1,1.5,1);
  ball(armL,0.19,fur,-0.17,-0.34,0.36,0.95,1.1,0.95);
  ball(armL,0.075,pink,-0.17,-0.38,0.53,1,0.85,0.35);
  armL.rotation.z=0.18;
  /* right paw raised high beside the head, beckoning, pink pad out */
  var armR=new THREE.Group();armR.position.set(0.54,0.94,0.08);catBody.add(armR);
  ball(armR,0.165,fur,0.08,0.3,0.02,1,1.75,1);
  ball(armR,0.24,fur,0.17,0.78,0.06,0.94,1.14,0.95);
  ball(armR,0.11,pink,0.17,0.72,0.28,1,0.88,0.35);
  [-0.115,0,0.115].forEach(function(dx){
    ball(armR,0.055,pink,0.17+dx,0.95,0.26,1,1,0.35);
  });
  armR.rotation.z=-0.3;
  catBody.userData.armR=armR;catBody.userData.armL=armL;
})();

/* ---------- quota HP bars + status dot, above each head ----------
   Red dot = working, green dot = idle (Leo's status change).
   Every 15s the page reads same-origin assets/status.json; only a fresh
   timestamp (<=5 min) overrides the routine, otherwise the dot follows
   the desk routine (at own desk = working, away = idle). A static space
   cannot live-update that file by itself, so stale/absent = fallback. */
function quotaBar(pct){ /* pct null = unknown, shown as ? (never invent a number) */
  var working=true,stale=false;
  var ct=canvasTex(680,170,function(ctx,w,h){
    ctx.clearRect(0,0,w,h);
    rr(ctx,8,8,w-16,h-16,40);
    ctx.fillStyle='rgba(255,251,235,.96)';ctx.fill();
    ctx.strokeStyle='#e6d7b8';ctx.lineWidth=5;ctx.stroke();
    /* status pill */
    rr(ctx,34,18,196,50,25);
    ctx.fillStyle=working?'#fde8e5':'#e2f4e5';ctx.fill();
    ctx.beginPath();ctx.arc(66,43,15,0,7);
    ctx.fillStyle=working?'#e04b3a':'#2e9e63';ctx.fill();
    ctx.strokeStyle='rgba(255,255,255,.9)';ctx.lineWidth=4;ctx.stroke();
    ctx.textAlign='left';
    ctx.fillStyle=working?'#b02a26':'#1f7a4a';ctx.font='900 38px '+FONT;
    ctx.fillText(working?'工作中':'休息中',92,57);
    ctx.textAlign='right';
    if(pct===null){
      ctx.fillStyle='#7d94a6';ctx.font='900 52px '+FONT;
      ctx.fillText('？',w-36,64);
      ctx.save();rr(ctx,34,92,w-68,44,22);ctx.clip();
      ctx.fillStyle='#dfe7ec';ctx.fillRect(34,92,w-68,44);
      ctx.fillStyle='#b9c9d4';
      for(var sx=10;sx<w;sx+=56){
        ctx.beginPath();ctx.moveTo(sx,140);ctx.lineTo(sx+28,88);ctx.lineTo(sx+52,88);ctx.lineTo(sx+24,140);ctx.fill();
      }
      ctx.restore();
      ctx.strokeStyle='#a9bfcc';ctx.lineWidth=4;rr(ctx,34,92,w-68,44,22);ctx.stroke();
    }else{
      /* health-bar colours only: green >=50, yellow 20-49, red <20.
         No grey, no hatching, no extra wording — however old the
         number is, the bar is one of those three colours (the panel
         still shows how long ago it was updated). */
      var col=pct<20?'#e04b3a':(pct<50?'#f2b53a':'#57b84e');
      ctx.fillStyle=col;ctx.font='900 52px '+FONT;
      ctx.fillText(pct+'%',w-36,64);
      rr(ctx,34,92,w-68,44,22);ctx.fillStyle='#e9dfc9';ctx.fill();
      if(pct>0){
        ctx.save();rr(ctx,34,92,Math.max(44,(w-68)*pct/100),44,22);ctx.clip();
        ctx.fillStyle=col;ctx.fillRect(34,92,w-68,44);
        ctx.restore();
      }
      ctx.strokeStyle='rgba(91,70,54,.35)';ctx.lineWidth=4;rr(ctx,34,92,w-68,44,22);ctx.stroke();
    }
  });
  var sp=new THREE.Sprite(new THREE.SpriteMaterial({map:ct.tex,transparent:true,depthWrite:false}));
  sp.scale.set(2.3,0.575,1);sp.renderOrder=9;
  sp.userData.setWorking=function(v){
    v=!!v;
    if(v!==working){working=v;ct.redraw();}
  };
  var quotaAnim=null;
  sp.userData.setQuota=function(v){
    if(v===null||v===undefined||!isFinite(Number(v)))return;
    var target=Math.max(0,Math.min(100,Math.round(Number(v))));
    if(reduced||pct===null){pct=target;ct.redraw();return;}
    if(quotaAnim)cancelAnimationFrame(quotaAnim);
    var from=pct,start=performance.now();
    function step(now){
      var k=Math.min(1,(now-start)/600);
      pct=Math.round(from+(target-from)*(1-Math.pow(1-k,3)));
      ct.redraw();
      if(k<1)quotaAnim=requestAnimationFrame(step);
      else{pct=target;ct.redraw();quotaAnim=null;}
    }
    quotaAnim=requestAnimationFrame(step);
  };
  sp.userData.getQuota=function(){return pct;};
  sp.userData.setStale=function(v){
    v=!!v;if(v!==stale){stale=v;ct.redraw();}
  };
  sp.userData.isStale=function(){return stale;};
  return sp;
}
var ceoQuota=quotaBar(74); /* CEO free quota remaining 74% (updated 2026-12-28) */
ceoQuota.position.set(0,2.68,0);catBody.add(ceoQuota);
var leoQuota=quotaBar(100); /* Leo provided real figure: 100% free quota remaining */
leoQuota.position.set(0,2.68,0);owlBody.add(leoQuota);
if(innerWidth<=820){
  ceoSign.scale.multiplyScalar(1.45);leoSign.scale.multiplyScalar(1.45);
  /* characters a touch bigger on phones so both read at the wide framing;
     quota sprites compensate for the group scale */
  cat.scale.setScalar(1.22);ghost.scale.setScalar(1.22);
  ceoQuota.scale.multiplyScalar(1.07);leoQuota.scale.multiplyScalar(1.07);
}

/* ---------- live sync : quota bars / status / tasks / presence ----------
   Server-backed: changes push to open pages immediately over the host
   realtime (WebSocket) channel and React calls window.__officeApply;
   local edits go out via window.__officePush and are stored in the
   database, so every device sees the same office.
   Quota numbers are never invented: the Muses write them at task
   start/end, and the panel shows each value's update time. */
var liveState={ceoQuota:74,cooQuota:100,ceoAt:0,cooAt:0,ceoWorking:null,cooWorking:null,
  source:'內置初始值',dataAt:0,remoteTs:0,localTs:0,lastPollOk:0,
  ceoCommand:null,cooCommand:null,speech:null};
var myTabId='tab-'+Math.random().toString(36).slice(2,10);
var myRole='訪客';
var peers={};peers[myTabId]={role:myRole,at:Date.now(),self:true};
var bc=null;
bc=null; /* server-backed: no BroadcastChannel, realtime push via React */

function el(id){return document.getElementById(id);}
function fmtClock(ts){
  if(!ts)return '—';
  var d=new Date(ts);
  return pad2(d.getHours())+':'+pad2(d.getMinutes())+':'+pad2(d.getSeconds());
}
function fmtAge(ts){
  if(!ts)return '未更新過';
  var s=Math.max(0,Math.round((Date.now()-ts)/1000));
  if(s<60)return s+' 秒前更新';
  var m=Math.round(s/60);if(m<60)return m+' 分鐘前更新';
  var h=Math.round(m/60);if(h<48)return h+' 小時前更新';
  return Math.round(h/24)+' 日前更新';
}
var QUOTA_STALE_MS=30*60*1000; /* 30 min without a Muse update = stale */
function quotaStale(who){
  var at=who==='ceo'?liveState.ceoAt:liveState.cooAt;
  return !at||(Date.now()-at>QUOTA_STALE_MS);
}
function quotaColor(pct,stale){
  /* green / yellow / red only — stale never greys the bar or chips */
  return pct<20?'#e04b3a':(pct<50?'#d99a16':'#57b84e');
}
function refreshQuotaStale(){
  ceoQuota.userData.setStale(quotaStale('ceo'));
  leoQuota.userData.setStale(quotaStale('coo'));
}
function renderSyncLine(extra){
  var box=el('syncStatus');if(!box)return;
  refreshQuotaStale();
  var txt='即時推送開咗（WebSocket）· 指令即到，唔使等'
    +'\nCEO 額度 '+liveState.ceoQuota+'%（'+fmtAge(liveState.ceoAt)+'）'
    +' · COO 額度 '+liveState.cooQuota+'%（'+fmtAge(liveState.cooAt)
    +'，最後已知值）'
    +'\n血條顏色：綠 ≥50% · 黃 20–49% · 紅 <20%'
    +'\n任務開始／完成時，Muse 會自動寫入新額度同工作狀態'
    +(liveState.ceoCommand?'\nCEO 指令 #'+liveState.ceoCommand.id+'：'
      +liveState.ceoCommand.command+'（'+fmtClock(liveState.ceoCommand.at)+'）':'')
    +(liveState.cooCommand?'\nCOO 指令 #'+liveState.cooCommand.id+'：'
      +liveState.cooCommand.command+'（'+fmtClock(liveState.cooCommand.at)+'）':'')
    +(liveState.speech?'\n對白 #'+liveState.speech.id+'（'+liveState.speech.who
      +'，'+fmtClock(liveState.speech.at)+'）：'+liveState.speech.text:'');
  if(extra)txt+='\n'+extra;
  box.textContent=txt;
}
function renderPresence(){
  var now=Date.now(),names=[];
  Object.keys(peers).forEach(function(id){
    if(now-peers[id].at>9000&&!peers[id].self){delete peers[id];return;}
    names.push(peers[id].role+(peers[id].self?'（你）':''));
  });
  var line=el('presenceLine');
  if(line)line.textContent='在線：'+names.length+' 個連線 — '+names.join('、');
  renderSyncLine();
}
function applyQuota(who,v){
  if(v===null||v===undefined||!isFinite(Number(v)))return;
  v=Math.max(0,Math.min(100,Math.round(Number(v))));
  var stale=quotaStale(who),col=quotaColor(v,stale);
  if(who==='ceo'){
    liveState.ceoQuota=v;ceoQuota.userData.setQuota(v);
    ceoQuota.userData.setStale(stale);
    if(el('ceoQuotaRange'))el('ceoQuotaRange').value=v;
    if(el('ceoQuotaVal')){el('ceoQuotaVal').textContent=v+'%';
      el('ceoQuotaVal').style.color=col;}
    if(el('chipCeo')){el('chipCeo').textContent='高速ババア · CEO · 額度 '+v+'%';
      el('chipCeo').style.color=col;}
  }else{
    liveState.cooQuota=v;leoQuota.userData.setQuota(v);
    leoQuota.userData.setStale(stale);
    if(el('cooQuotaRange'))el('cooQuotaRange').value=v;
    if(el('cooQuotaVal')){el('cooQuotaVal').textContent=v+'%';
      el('cooQuotaVal').style.color=col;}
    if(el('chipCoo')){el('chipCoo').textContent='Leo 嘅 Muse · COO · 額度 '+v+'%';
      el('chipCoo').style.color=col;}
  }
}
function workBtnText(who){
  var v=who==='ceo'?liveState.ceoWorking:liveState.cooWorking;
  var label=(who==='ceo'?'CEO':'COO')+' 狀態：'
    +(v===null?'未有報告（跟 routine）':(v?'工作中':'休息中'));
  var btn=el(who==='ceo'?'ceoWorkBtn':'cooWorkBtn');
  if(btn){btn.textContent=label;btn.classList.toggle('on',v!==null);}
}
function applyWorking(who,v){
  if(who==='ceo')liveState.ceoWorking=v;else liveState.cooWorking=v;
  workBtnText(who);updateStatusDots();
}
function cleanTasks(list){
  if(!Array.isArray(list))return null;
  return list.slice(0,50).map(function(t){
    var st=(t&&(t.status==='doing'||t.status==='done'))?t.status:'todo';
    return {id:(t&&typeof t.id==='number')?t.id:null,text:String((t&&t.text)||'').slice(0,40),status:st};
  }).filter(function(t){return t.text;});
}
function broadcastState(reason){
  liveState.localTs=Date.now();
  if(window.__officePush){
    window.__officePush({reason:reason||'change',
      ceoQuota:liveState.ceoQuota,cooQuota:liveState.cooQuota,
      ceoWorking:liveState.ceoWorking,cooWorking:liveState.cooWorking,
      tasks:tasks.map(function(t){return {id:t.id||null,text:t.text,status:t.status};})});
  }
}
function personField(data,key){
  var v=data[key];
  if(v&&typeof v==='object')return v;
  var out={};
  if(typeof v==='string')out.status=v;
  var q=data[key+'Quota'];
  if(q===undefined&&key==='coo')q=data.leoQuota;
  if(q!==undefined)out.quota=q;
  return out;
}
function applyRemoteState(data,source,isLive){
  if(!data||typeof data!=='object')return;
  var ceo=personField(data,'ceo'),coo=personField(data,'coo');
  if(ceo.updatedAt)liveState.ceoAt=Date.parse(ceo.updatedAt)||liveState.ceoAt;
  if(coo.updatedAt)liveState.cooAt=Date.parse(coo.updatedAt)||liveState.cooAt;
  if(ceo.quota!==undefined)applyQuota('ceo',ceo.quota);
  if(coo.quota!==undefined)applyQuota('coo',coo.quota);
  refreshQuotaStale();
  applyWorking('ceo',statusValue(ceo.status));
  applyWorking('coo',statusValue(coo.status));
  if(typeof emojiFromStatus==='function'){
    emojiFromStatus('ceo',ceo);emojiFromStatus('coo',coo);
  }
  var rt=cleanTasks(data.tasks);
  if(rt){tasks=rt;if(typeof renderTasks==='function')renderTasks();}
  if(Array.isArray(data.presence)){
    peers={};
    data.presence.forEach(function(pr,i){
      peers['srv-'+i]={role:String((pr&&pr.role)||'訪客'),at:Date.now(),self:!!(pr&&pr.self)};
    });
    if(!Object.keys(peers).length)peers[myTabId]={role:myRole,at:Date.now(),self:true};
    renderPresence();
  }
  if(data.ceoCommand&&typeof handleCharCommand==='function')
    handleCharCommand('ceo',data.ceoCommand);
  if(data.cooCommand&&typeof handleCharCommand==='function')
    handleCharCommand('coo',data.cooCommand);
  if(data.speech&&typeof handleSpeech==='function')
    handleSpeech(data.speech);
  liveState.source=source||'server';
  liveState.dataAt=Date.now();
  liveState.lastPollOk=Date.now();
  renderSyncLine();
}
window.__officeApply=applyRemoteState;
function syncStatusJson(){
  if(window.__officeRefresh)window.__officeRefresh();
}
function statusValue(v){
  if(v===null||v===undefined)return null;
  var t=(typeof v==='string'?v:String(v.status||v.state||'')).toLowerCase();
  if(t==='working'||t==='work'||t==='busy'||t==='工作中')return true;
  if(t==='idle'||t==='rest'||t==='away'||t==='休息中')return false;
  return null;
}
function updateStatusDots(){
  var catWork=liveState.ceoWorking!==null?liveState.ceoWorking
    :(typeof actors!=='undefined'&&actors.cat.atDesk&&actors.cat.sitting&&!actors.cat.moving);
  var owlWork=liveState.cooWorking!==null?liveState.cooWorking
    :(typeof actors!=='undefined'&&actors.owl.atDesk&&actors.owl.sitting&&!actors.owl.moving);
  ceoQuota.userData.setWorking(catWork);
  leoQuota.userData.setWorking(owlWork);
}
/* presence + cross-tab sync */
function sendPresence(){
  if(window.__officePresence)window.__officePresence(myRole);
}
if(bc){
  bc.onmessage=function(ev){
    var m=ev.data||{};
    if(!m.from||m.from===myTabId)return;
    if(m.type==='presence'){
      peers[m.from]={role:String(m.role||'訪客'),at:Date.now()};
      renderPresence();
    }else if(m.type==='hello'){
      peers[m.from]={role:String(m.role||'訪客'),at:Date.now()};
      sendPresence();
      if(liveState.localTs>0){
        try{bc.postMessage({type:'state',reason:'hello-reply',from:myTabId,
          ts:liveState.localTs,ceoQuota:liveState.ceoQuota,cooQuota:liveState.cooQuota,
          ceoWorking:liveState.ceoWorking,cooWorking:liveState.cooWorking,tasks:tasks});}catch(e){}
      }
      renderPresence();
    }else if(m.type==='bye'){
      delete peers[m.from];renderPresence();
    }else if(m.type==='state'){
      if(m.ts&&m.ts<liveState.localTs)return; /* local edit is newer */
      applyQuota('ceo',m.ceoQuota);applyQuota('coo',m.cooQuota);
      if(m.ceoWorking!==undefined)applyWorking('ceo',m.ceoWorking);
      if(m.cooWorking!==undefined)applyWorking('coo',m.cooWorking);
      var rt=cleanTasks(m.tasks);
      if(rt){tasks=rt;if(typeof renderTasks==='function')renderTasks();}
      liveState.source='同一部機其他分頁';
      liveState.dataAt=m.ts||Date.now();
      renderSyncLine();
    }
  };
  try{bc.postMessage({type:'hello',from:myTabId,role:myRole,ts:Date.now()});}catch(e){}
}
window.addEventListener('beforeunload',function(){
  if(bc){try{bc.postMessage({type:'bye',from:myTabId});}catch(e){}}
});
document.addEventListener('visibilitychange',function(){
  if(!document.hidden){syncStatusJson();sendPresence();}
});
/* manual controls */
[['ceoQuotaRange','ceo'],['cooQuotaRange','coo']].forEach(function(pair){
  var input=el(pair[0]);if(!input)return;
  input.addEventListener('input',function(){
    if(pair[1]==='ceo')liveState.ceoAt=Date.now();else liveState.cooAt=Date.now();
    applyQuota(pair[1],input.value);
    liveState.dataAt=Date.now();
    renderSyncLine();broadcastState('quota');
  });
});
[['ceoWorkBtn','ceo'],['cooWorkBtn','coo']].forEach(function(pair){
  var btn=el(pair[0]);if(!btn)return;
  btn.addEventListener('click',function(){
    var cur=pair[1]==='ceo'?liveState.ceoWorking:liveState.cooWorking;
    applyWorking(pair[1],cur===null?true:(cur?false:null));
    broadcastState('status');
  });
});
var roleRow=el('roleRow');
if(roleRow)roleRow.querySelectorAll('button[data-role]').forEach(function(b){
  b.addEventListener('click',function(){
    myRole=b.dataset.role;
    roleRow.querySelectorAll('button').forEach(function(x){
      x.classList.toggle('on',x===b);
    });
    sendPresence();
  });
});
workBtnText('ceo');workBtnText('coo');
sendPresence();
renderSyncLine();
setInterval(renderSyncLine,30000); /* age + stale-grey tick, no network */

var charRings=[];
[[cat,0xf2b53a],[ghost,0x5da8d8]].forEach(function(pair){
  var ring=new THREE.Mesh(new THREE.RingGeometry(0.74,0.9,40),
    new THREE.MeshBasicMaterial({color:pair[1],transparent:true,opacity:0.55,side:THREE.DoubleSide,depthWrite:false}));
  ring.rotation.x=-Math.PI/2;ring.position.y=0.04;ring.renderOrder=3;
  pair[0].add(ring);charRings.push(ring);
});
var hitMat=new THREE.MeshBasicMaterial({transparent:true,opacity:0,depthWrite:false,colorWrite:false});
[cat,ghost].forEach(function(g){
  var hit=new THREE.Mesh(new THREE.SphereGeometry(1.2,10,8),hitMat);
  hit.position.y=1.15;g.add(hit);
});
tagClickable(cat,'ceo');
tagClickable(ghost,'leo');
tagClickable(collab,'meet-table');
tagClickable(ceoDesk,'ceo-desk');
tagClickable(leoDesk,'leo-desk');

/* sparkles when CEO waves / coffee */
var sparkles=[];
var sparkTex=canvasTex(96,96,function(ctx,w,h){
  ctx.fillStyle='#ffd98a';ctx.translate(48,48);
  ctx.beginPath();
  for(var i=0;i<8;i++){var r=i%2?13:42,a=i/8*Math.PI*2;
    ctx[i?'lineTo':'moveTo'](Math.cos(a)*r,Math.sin(a)*r);}
  ctx.closePath();ctx.fill();
});
function burst(x,y,z,n){
  for(var i=0;i<(n||14);i++){
    var sp=new THREE.Sprite(new THREE.SpriteMaterial({map:sparkTex.tex,transparent:true,depthWrite:false}));
    sp.position.set(x,y,z);sp.scale.setScalar(0.16+Math.random()*0.2);sp.renderOrder=9;
    scene.add(sp);
    sparkles.push({sp:sp,vx:(Math.random()-0.5)*1.7,vy:1.2+Math.random()*1.4,
      vz:(Math.random()-0.5)*1.7,life:0,max:0.9+Math.random()*0.5});
  }
}


/* ---------- emoji reactions: real events only (Leo PR #9) ----------
   No timers, no random/canned reactions, no ambient pools. An emoji
   appears only from:
   (a) a real synced-status working transition (start 💪 / finish ✨),
   (b) an explicit emojiEvent posted by that Muse through the
       emojiEvent action (start|finish|wait|problem|rest|greet,
       deduped by id, ignored after 15s), or
   (c) a real greet action (wave command / visitor clicks a character
       👋), a coffee command, and arriving at rest furniture (☕).
   One emoji per character: shown 2.4s, next allowed 3s after it
   started. The bubble sits above the quota bar and name sign, offset
   to the side, so it covers neither them nor the character.
   Speech stays on the say action; emoji never replaces dialogue. */
var EMOJI_EVENTS={start:'💪',finish:'✨',wait:'⏳',problem:'⚠️',rest:'☕',greet:'👋'};
var EMOJI_SHOW_MS=2400,EMOJI_COOLDOWN_MS=3000;
var emojiState={
  ceo:{el:document.getElementById('emojiCeo'),until:0,lastAt:-EMOJI_COOLDOWN_MS,lastEventId:null,prevWorking:null},
  coo:{el:document.getElementById('emojiCoo'),until:0,lastAt:-EMOJI_COOLDOWN_MS,lastEventId:null,prevWorking:null}
};
function showEmoji(who,event,now){
  var st=emojiState[who],glyph=EMOJI_EVENTS[event];
  if(!st||!st.el||!glyph)return false;
  now=(typeof now==='number')?now:performance.now();
  if(now<st.until||now-st.lastAt<EMOJI_COOLDOWN_MS)return false;
  st.el.textContent=glyph;
  st.el.classList.add('show');
  st.until=now+EMOJI_SHOW_MS;st.lastAt=now;
  return true;
}
/* synced status -> emoji: explicit event first, then the real
   working/idle transition. A status older than 5 min is last-known,
   not a live transition: reset the baseline instead of popping. */
function emojiFromStatus(who,person){
  var st=emojiState[who];
  if(!st||!person)return;
  if(person.emojiEvent&&person.emojiEventId&&person.emojiEventId!==st.lastEventId){
    st.lastEventId=person.emojiEventId;
    var eventAge=person.emojiEventAt?(Date.now()-Date.parse(person.emojiEventAt)):Infinity;
    if(eventAge>=0&&eventAge<15000)showEmoji(who,person.emojiEvent);
  }
  var working=person.status==='working'?true:(person.status==='idle'?false:null);
  var at=person.updatedAt?Date.parse(person.updatedAt):0;
  if(working===null||!at||Date.now()-at>5*60*1000){st.prevWorking=null;return;}
  if(st.prevWorking!==null&&st.prevWorking!==working)
    showEmoji(who,working?'start':'finish');
  st.prevWorking=working;
}
var emojiV=new THREE.Vector3();
function updateEmojiBubbles(){
  var now=performance.now();
  [['ceo',cat],['coo',ghost]].forEach(function(pair){
    var st=emojiState[pair[0]];
    if(!st||!st.el)return;
    if(now>=st.until){st.el.classList.remove('show');return;}
    pair[1].getWorldPosition(emojiV);
    emojiV.y+=3.55; /* above quota bar (y≈2.62) and name sign */
    emojiV.project(camera);
    var srect=renderer.domElement.getBoundingClientRect();
    var x=srect.left+(emojiV.x*0.5+0.5)*srect.width+(innerWidth<=820?46:64);
    st.el.style.left=Math.max(34,Math.min(innerWidth-34,x))+'px';
    st.el.style.top=Math.max(52,srect.top+(-emojiV.y*0.5+0.5)*srect.height)+'px';
    st.el.style.visibility=emojiV.z<1?'visible':'hidden';
  });
}
window.officeShowEmoji=showEmoji;
window.__officeEmoji=function(event,who){return showEmoji(who||'ceo',event);};
window.__officeEmojiState=function(){
  var now=performance.now(),out={};
  ['ceo','coo'].forEach(function(who){
    var st=emojiState[who];
    out[who]={glyph:st.el?st.el.textContent:null,
      showing:!!(st.el&&st.el.classList.contains('show')&&now<st.until),
      cooldownLeftMs:Math.max(0,EMOJI_COOLDOWN_MS-(now-st.lastAt)),
      prevWorking:st.prevWorking,lastEventId:st.lastEventId,
      left:st.el?st.el.style.left:null,top:st.el?st.el.style.top:null,
      fontSize:st.el?getComputedStyle(st.el).fontSize:null};
  });
  return out;
};

/* ---------- speech bubble : API only ----------
   No canned lines anywhere in the scene. A bubble appears only when
   a Muse writes one through the say action (panel form below uses
   the same channel); getState carries the latest line and each page
   shows a new id exactly once. */
var bubble=document.getElementById('bubble'),bubbleText=document.getElementById('bubbleText');
var bubbleUntil=0,bubbleAnchor=cat,greetHoldUntil=0;
function say(text,anchor,ms,hold){
  bubbleText.textContent=text;
  var who=document.getElementById('bubbleWho');
  who.textContent=(anchor===ghost)?'Leo 嘅 Muse · COO':'高速ババア · CEO';
  who.style.background=(anchor===ghost)?'#5da8d8':'#79c25f';
  bubbleAnchor=anchor||cat;
  bubble.classList.add('show');
  bubbleUntil=performance.now()+(ms||3400);
  if(hold)greetHoldUntil=bubbleUntil; /* routine lines wait until a clicked greeting is read */
}
var lastSpeechId=0;
function handleSpeech(sp){
  if(!sp||typeof sp.id!=='number'||!sp.text)return;
  var at=Date.parse(sp.createdAt)||0;
  liveState.speech={id:sp.id,who:sp.who,text:String(sp.text),at:at};
  if(sp.id<=lastSpeechId)return; /* already shown: never repeat */
  var first=lastSpeechId===0;
  lastSpeechId=sp.id;
  /* a line sent before this page opened is seen, not replayed */
  if(at&&Date.now()-at>(first?30000:120000))return;
  var anchor=sp.who==='ceo'?cat:ghost;
  say(String(sp.text),anchor,Math.min(9000,2600+String(sp.text).length*90),true);
  burst(anchor.position.x,2.2,anchor.position.z,8);
}
window.__officeSpeechState=function(){
  return{lastSpeechId:lastSpeechId,speech:liveState.speech,
    bubbleShown:document.getElementById('bubble').classList.contains('show')};
};

/* ---------- camera zones ---------- */
var zones={
  all:{pos:[8,8,18],tgt:[0,0.8,-3.5]}, /* reference-angle panorama, see camera init */
  ceo:{pos:[2.2,7.8,3.2],tgt:[7.2,1.0,-5.4]},
  leo:{pos:[-7.5,6.0,2.5],tgt:[-7.5,1.1,-6.0]},
  meet:{pos:[4.0,6.5,9.0],tgt:[10.2,1.0,1.8]},
  sofa:{pos:[-9.2,8.0,7.6],tgt:[-9.8,0.9,3.8]},
  pantry:{pos:[-4.3,6.5,14.5],tgt:[-4.3,0.8,7.0]},
  reception:{pos:[3,6.5,16],tgt:[3,1.0,6.9]},
  board:{pos:[-6.5,3.4,-5.2],tgt:[-12.7,2.2,-5.2]}
};
var camAnim=null;

/* ---------- camera follow ----------
   Clicking a character (the 3D model or the bottom bar) locks the camera onto them: after the fly-in, every frame the
   camera and the orbit target translate by exactly how far the
   character moved, so they stay framed while walking their routine
   and the user can still orbit / zoom around them. Clicking a room,
   全景, or the follow chip releases the lock. */
var followWho=null;
var followPrev=new THREE.Vector3();
var followDelta=new THREE.Vector3();
var oldFollowChip=document.getElementById('followChip');
if(oldFollowChip)oldFollowChip.remove();
var followChip=document.createElement('button');
followChip.id='followChip';followChip.type='button';
followChip.setAttribute('aria-label','取消跟隨角色');
followChip.style.display='none';
document.body.appendChild(followChip);
function charGroup(who){return who==='ceo'?cat:ghost;}
function charName(who){return who==='ceo'?'高速ババア':'Leo 嘅 Muse';}
function renderFollow(){
  followChip.style.display=followWho?'block':'none';
  if(followWho)followChip.textContent='跟隨緊 '+charName(followWho)+' · 撳呢度取消跟隨';
  document.querySelectorAll('#zones button').forEach(function(b){
    if(b.dataset.char)b.classList.toggle('active',b.dataset.char===followWho);
    else if(followWho)b.classList.remove('active');
  });
}
function stopFollow(){
  if(!followWho)return;
  followWho=null;renderFollow();
  endPreview(); /* navigating away ends the CEO preview, routine resumes */
}
followChip.addEventListener('click',function(){stopFollow();});
document.querySelectorAll('#charDock button[data-char]').forEach(function(b){
  b.setAttribute('aria-label','睇'+charName(b.dataset.char));
});

function flyTo(name){
  var z=zones[name];if(!z)return;
  stopFollow();
  if(name==='all'&&innerHeight>innerWidth)z={pos:[7.5,12,15.7],tgt:[0,0.8,-4]};
  else if(name==='all'&&innerHeight<=520)z={pos:[8,9,18],tgt:[0,0.8,-3.5]};
  camAnim={t:0,fromP:camera.position.clone(),fromT:controls.target.clone(),
    toP:new THREE.Vector3(z.pos[0],z.pos[1],z.pos[2]),
    toT:new THREE.Vector3(z.tgt[0],z.tgt[1],z.tgt[2])};
  document.querySelectorAll('#zones button').forEach(function(b){
    b.classList.toggle('active',b.dataset.zone===name);
  });
}
document.querySelectorAll('#zones button[data-zone]').forEach(function(b){
  b.addEventListener('click',function(){
    flyTo(b.dataset.zone);
    if(b.dataset.zone==='board'){openPanel(true);}else{panel.classList.remove('open');}
  });
});
/* the room buttons follow the real layout: every visible room item
   (kind==='room') in bmItems gets its own button that flies to its
   CURRENT position/size, so moving, renaming or deleting a room in
   build mode keeps the bottom bar in sync. No rooms → only 全景. */
var zoneRoomSig='';
function refreshZoneRoomButtons(){
  var nav=document.getElementById('zones');if(!nav)return;
  var rooms=bmItems.filter(function(it){return it.kind==='room'&&!it.hidden;});
  var sig=rooms.map(function(r){return r.id+'|'+r.label+'|'+r.x+'|'+r.z+'|'+r.w+'|'+r.d;}).join(';');
  if(sig===zoneRoomSig)return;zoneRoomSig=sig;
  nav.querySelectorAll('button[data-room]').forEach(function(b){b.remove();});
  rooms.forEach(function(r){
    var b=document.createElement('button');
    b.type='button';b.dataset.room=r.id;b.textContent=r.label||'房間';
    b.addEventListener('click',function(){flyToRoom(r.id);panel.classList.remove('open');});
    nav.appendChild(b);
  });
}
function flyToRoom(id){
  var it=null;
  for(var i=0;i<bmItems.length;i++)
    if(bmItems[i].id===id&&bmItems[i].kind==='room'&&!bmItems[i].hidden){it=bmItems[i];break;}
  if(!it)return;
  stopFollow();
  var m=Math.max(it.w,it.d);
  var h=Math.min(13,Math.max(5,1+m*0.5));
  var dist=it.d*0.6+it.w*0.3+4.5;
  camAnim={t:0,fromP:camera.position.clone(),fromT:controls.target.clone(),
    toP:new THREE.Vector3(it.x,h,it.z+dist),
    toT:new THREE.Vector3(it.x,1.0,it.z)};
  document.querySelectorAll('#zones button').forEach(function(b){
    b.classList.toggle('active',b.dataset.room===id);
  });
}

/* ---------- panel : tasks + roles ---------- */
var panel=document.getElementById('panel');
var boardToggle=document.getElementById('boardToggle');
function openPanel(force){
  if(innerWidth<=820)panel.classList.toggle('open',force===true?true:undefined);
}
boardToggle.addEventListener('click',function(){panel.classList.toggle('open');});
var panelClose=document.getElementById('panelClose');
/* CEO + COO command buttons + speech form: same channels the Muses
   use (setCommand / say actions). No canned dialogue anywhere. */
(function commandPanel(){
  if(!panel)return;
  var insertAt=2; /* after panelClose + sync section */
  function cmdSection(title,who,cmds){
    var sec=document.createElement('section');
    sec.innerHTML='<h2>'+title+'</h2>'
      +'<div class="segRow"></div>';
    var row=sec.querySelector('.segRow');
    cmds.forEach(function(c){
      var b=document.createElement('button');
      b.type='button';b.textContent=c[1];
      b.setAttribute('aria-label',title+'：'+c[1]+'（'+c[0]+'）');
      b.addEventListener('click',function(){
        /* reception = coordinate command to behind the counter */
        if(c[0]==='reception'&&window.__officeSendGoto)
          window.__officeSendGoto(who,who==='ceo'?3:4.4,6.6);
        else if(window.__officeSendCommand)window.__officeSendCommand(who,c[0]);
      });
      row.appendChild(b);
    });
    panel.insertBefore(sec,panel.children[insertAt++]||null);
  }
  cmdSection('CEO 指令','ceo',[['desk','返 CEO 位'],['meeting','去會議室'],
    ['coffee','去咖啡房'],['reception','去接待區'],['coo','去 COO 度'],['use','用傢俬'],
    ['wave','揮手'],['idle','休息'],['routine','跟 routine']]);
  cmdSection('COO 指令','coo',[['desk','返 COO 位'],['meeting','去會議室'],
    ['coffee','去咖啡房'],['reception','去接待區'],['ceo','去 CEO 度'],['use','用傢俬'],
    ['wave','揮手'],['idle','休息'],['routine','跟 routine']]);
  var sec=document.createElement('section');
  sec.innerHTML='<h2>對白（API）</h2>'
    +'<p class="sub">角色唔會自己講罐頭對白。喺度寫一句，或者 Muse 用 say '
    +'action 傳入嚟，嗰個角色頭頂先會出對白泡泡，講一次。</p>'
    +'<form class="addRow" id="sayForm">'
    +'<input id="sayInput" type="text" maxlength="120" '
    +'placeholder="寫一句真對白…" autocomplete="off" aria-label="對白內容">'
    +'</form>'
    +'<div class="segRow">'
    +'<button type="button" id="sayCeo">CEO 講</button>'
    +'<button type="button" id="sayCoo">COO 講</button>'
    +'</div>'
    +'<p class="hint" id="sayHint"></p>';
  panel.insertBefore(sec,panel.children[insertAt++]||null);
  function sendSay(who){
    var input=sec.querySelector('#sayInput');
    var hint=sec.querySelector('#sayHint');
    var v=input.value.trim();
    if(!v){hint.textContent='寫咗對白先撳。';input.focus();return;}
    hint.textContent='傳送緊…';
    var done=function(){hint.textContent='已傳送，即刻出泡泡。';input.value='';};
    var fail=function(){hint.textContent='傳送失敗，再試一次。';};
    if(window.__officeSay)window.__officeSay(who,v).then(done).catch(fail);
    else fail();
  }
  sec.querySelector('#sayCeo').addEventListener('click',function(){sendSay('ceo');});
  sec.querySelector('#sayCoo').addEventListener('click',function(){sendSay('coo');});
  sec.querySelector('#sayForm').addEventListener('submit',function(e){
    e.preventDefault();sendSay('ceo');
  });
})();
if(panelClose)panelClose.addEventListener('click',function(){panel.classList.remove('open');});
function flyToChar(who){
  endPreview();
  who=who==='ceo'?'ceo':'coo';
  var p=charGroup(who).position;
  followWho=who;followPrev.copy(p);renderFollow();
  showEmoji(who,'greet');
  camAnim={t:0,fromP:camera.position.clone(),fromT:controls.target.clone(),
    toP:new THREE.Vector3(p.x+3.1,5.6,p.z+7.6),
    toT:new THREE.Vector3(p.x,1.1,p.z),
    follow:who};
}
/* CEO character preview: fly in close from the front, she turns to
   face the camera and beckons with the raised paw (even at her
   desk). The preview holds — routine paused, front to camera —
   until the user navigates away (全景 / a room / cancel follow).
   Runs once on load and whenever her button / model is tapped. */
var previewHoldUntil=0;
function endPreview(){
  if(previewHoldUntil)previewHoldUntil=performance.now()-1;
}
function previewCeo(announce,instant){ /* announce kept for callers; no canned speech */
  var p=cat.position;
  followWho='ceo';followPrev.copy(p);renderFollow();
  var dist=innerWidth<=820?7.4:5.8;
  var toP=new THREE.Vector3(p.x+dist*0.2,2.7,p.z+dist*0.98);
  var toT=new THREE.Vector3(p.x,1.45,p.z);
  if(instant){ /* on load: open already framed on her, no long fly-in */
    camera.position.copy(toP);controls.target.copy(toT);camAnim=null;
  }else{
    camAnim={t:0,fromP:camera.position.clone(),fromT:controls.target.clone(),
      toP:toP,toT:toT};
  }
  if(typeof actors!=='undefined'&&!actors.cat.moving){
    actors.cat.faceYaw=Math.atan2(0.2,0.98); /* face the preview camera */
    if(instant)cat.rotation.y=actors.cat.faceYaw;
    previewHoldUntil=Infinity; /* hold until dismissed */
  }
  waveUntil=performance.now()+3200;
  burst(p.x,2.3,p.z,14);
  showEmoji('ceo','greet');
  /* no canned line: dialogue only via the say API */
}
document.querySelectorAll('#charDock button[data-char]').forEach(function(b){
  b.addEventListener('click',function(){
    panel.classList.remove('open');
    if(b.dataset.char==='ceo')previewCeo(true);else flyToChar(b.dataset.char);
  });
});

var taskList=document.getElementById('taskList');
function renderTasks(){
  taskList.innerHTML='';
  tasks.forEach(function(t,i){
    var li=document.createElement('li');
    if(t.status==='done')li.className='done';
    var span=document.createElement('span');span.className='txt';span.textContent=t.text;
    var st=document.createElement('button');st.type='button';
    st.className='stBtn st-'+t.status;st.textContent=STATUS[t.status];
    st.setAttribute('aria-label','轉狀態：'+t.text);
    st.addEventListener('click',function(){
      t.status=t.status==='todo'?'doing':(t.status==='doing'?'done':'todo');
      renderTasks();broadcastState('tasks');
      if(t.status==='done'){burst(cat.position.x,2.1,cat.position.z,8);}
    });
    var del=document.createElement('button');del.type='button';del.className='delBtn';
    del.textContent='×';del.setAttribute('aria-label','刪走：'+t.text);
    del.addEventListener('click',function(){tasks.splice(i,1);renderTasks();broadcastState('tasks');});
    li.appendChild(span);li.appendChild(st);li.appendChild(del);
    taskList.appendChild(li);
  });
  boardTex.redraw();
}
document.getElementById('addForm').addEventListener('submit',function(e){
  e.preventDefault();
  var input=document.getElementById('taskInput');
  var v=input.value.trim();if(!v)return;
  tasks.unshift({text:v,status:'todo'});
  input.value='';renderTasks();broadcastState('tasks');
});
renderTasks();


/* ---------- autonomous routine : characters move themselves ----------
   Visitor only orbits the camera and clicks a character to say hello. */
var waveUntil=0,owlWaveUntil=0; /* previewHoldUntil declared with previewCeo */
var coffeeMug=mug(catBody,0.52,0.3,0.5,C.red);coffeeMug.visible=false;
var actors={
  cat:{g:cat,body:catBody,armR:catBody.userData.armR,armL:catBody.userData.armL,
    speed:2.7,queue:[],moving:false,phase:0,sitting:true,atDesk:true,faceYaw:Math.PI,sitY:0.52,waveArm:'cat',seatExit:null,seatLift:null},
  owl:{g:ghost,body:owlBody,armR:owlWingR,armL:owlWingL,
    speed:2.5,queue:[],moving:false,phase:2.1,sitting:true,atDesk:true,faceYaw:Math.PI,sitY:0.42,waveArm:'owl',seatExit:null,seatLift:null}
};

/* ---------- ECS : entity-component-system core (local) ----------
   Game-style architecture added locally, not a rewrite: a small ECS
   world (entities = ids, components = plain data, systems = functions
   over component queries) now owns the build-mode pieces and tracks
   the two characters. Build items are entities with Transform /
   Footprint / Kind / Label / Hidden / Renderable components, and the
   transform system is what writes them onto their 3D groups. New game
   logic should add components + systems here instead of scattering
   state across the scene code. */
var ecsWorld=(function(){
  var nextId=1,entities=new Map(),systems=[];
  function createEntity(name){
    var id=nextId++;
    entities.set(id,{id:id,name:name||('entity-'+id),components:{}});
    return id;
  }
  function removeEntity(id){entities.delete(id);}
  function addComponent(id,type,data){
    var e=entities.get(id);if(e)e.components[type]=data;return data;
  }
  function getComponent(id,type){
    var e=entities.get(id);return e?e.components[type]:undefined;
  }
  function query(){
    var types=Array.prototype.slice.call(arguments),out=[];
    entities.forEach(function(e){
      if(types.every(function(t){return t in e.components;}))out.push(e);
    });
    return out;
  }
  function addSystem(name,fn){systems.push({name:name,fn:fn});}
  function runSystem(name,dt){
    systems.forEach(function(sys){if(sys.name===name)sys.fn(dt||0);});
  }
  function update(dt){systems.forEach(function(sys){sys.fn(dt);});}
  function stats(){
    var byComponent={};
    entities.forEach(function(e){
      Object.keys(e.components).forEach(function(t){
        byComponent[t]=(byComponent[t]||0)+1;
      });
    });
    return{entities:entities.size,byComponent:byComponent,
      systems:systems.map(function(sys){return sys.name;})};
  }
  return{createEntity:createEntity,removeEntity:removeEntity,
    addComponent:addComponent,getComponent:getComponent,query:query,
    addSystem:addSystem,runSystem:runSystem,update:update,stats:stats};
})();
/* characters as entities: Role + live Position (kept fresh by system) */
var ecsCharIds={};
[['ceo',actors.cat],['coo',actors.owl]].forEach(function(pair){
  var id=ecsWorld.createEntity('character:'+pair[0]);
  ecsWorld.addComponent(id,'Role',pair[0]);
  ecsWorld.addComponent(id,'Position',{x:0,y:0,z:0,yaw:0});
  ecsWorld.addComponent(id,'Actor',{ref:pair[1]});
  ecsCharIds[pair[0]]=id;
});
ecsWorld.addSystem('character-position',function(){
  ecsWorld.query('Role','Position','Actor').forEach(function(e){
    var g=e.components.Actor.ref.g,pos=e.components.Position;
    pos.x=g.position.x;pos.y=g.position.y;pos.z=g.position.z;
    pos.yaw=g.rotation.y;
  });
});
/* build pieces as entities; the transform system applies their
   Transform/Hidden/Footprint components onto the 3D groups */
var ecsBuildIds={}; /* layout item id -> entity id */
ecsWorld.addSystem('build-transform',function(){
  ecsWorld.query('Transform','Renderable').forEach(function(e){
    var tr=e.components.Transform,r=e.components.Renderable;
    r.group.visible=!e.components.Hidden;
    r.group.position.set(tr.x,tr.y,tr.z);
    r.group.rotation.y=r.baseRot+tr.rot*Math.PI/180;
    if(r.baseW){
      var fp=e.components.Footprint;
      r.group.scale.set(r.baseScale.x*fp.w/r.baseW,r.baseScale.y,
        r.baseScale.z*fp.d/r.baseD);
    }
  });
});
function ecsSyncBuildItem(item,group,base){
  var id=ecsBuildIds[item.id];
  if(id===undefined){
    id=ecsWorld.createEntity('build:'+item.id);
    ecsBuildIds[item.id]=id;
  }
  ecsWorld.addComponent(id,'Transform',
    {x:item.x,y:(base?base.baseY:0)+bmGroundY(item.x,item.z),
     z:item.z,rot:item.rot});
  ecsWorld.addComponent(id,'Footprint',{w:item.w,d:item.d});
  ecsWorld.addComponent(id,'Kind',item.kind);
  ecsWorld.addComponent(id,'Label',item.label);
  ecsWorld.addComponent(id,'Hidden',!!item.hidden);
  ecsWorld.addComponent(id,'Renderable',
    {group:group,baseRot:base?base.baseRot:0,
     baseW:base?base.baseW:0,baseD:base?base.baseD:0,
     baseScale:base?base.baseScale:null});
}
function ecsPruneBuildItems(liveIds){
  Object.keys(ecsBuildIds).forEach(function(itemId){
    if(!liveIds[itemId]){
      ecsWorld.removeEntity(ecsBuildIds[itemId]);
      delete ecsBuildIds[itemId];
    }
  });
}
window.__officeECS=function(){
  return{stats:ecsWorld.stats(),
    characters:ecsWorld.query('Role','Position').map(function(e){
      return{role:e.components.Role,position:e.components.Position};
    }),
    buildPieces:ecsWorld.query('Transform','Kind').map(function(e){
      return{name:e.name,kind:e.components.Kind,
        label:e.components.Label,transform:e.components.Transform,
        footprint:e.components.Footprint,hidden:e.components.Hidden};
    })};
};

/* ---------- Sims-like build mode : direct 3D scene editing ----------
   Drag rooms/furniture right in the 3D scene: drag the centre to
   move, drag the four edge arrows to resize a room (or piece),
   everything snapping to the 0.5m grid overlay. Add/delete/rotate/
   rename pieces; every change applies to the scene immediately.
   儲存 writes the whole layout to the server
   (saveLayout action via React) and the next open reloads it
   (getLayout -> window.__officeApplyLayout). Built-in rooms and key
   furniture are registered as movable items; added pieces are built
   procedurally from their kind + size. */
/* Build catalogue (2026-12-29): 64 kinds in clear categories
   結構/地板/辦公/生活/戶外/佈置 (+全部 tab + desktop search). NO
   prebuilt 房間/room piece (Vivy: 一件一件咁拼出黎) — walls, floors,
   doors and furniture only. Room items already in saved scenes keep
   working (builder + server enum stay, grandfathered); they just
   cannot be added or duplicated any more. Every kind here has a real
   bmBuildAdded builder and a matching server catalog entry —
   scripts/check-catalog-consistency.mjs fails if the lists drift. */
var BM_KINDS={
  wall:{label:'牆',w:2,d:0.5,cat:'結構'},
  doorwall:{label:'門框牆',w:2,d:0.5,cat:'結構'},
  door:{label:'門',w:1,d:0.5,cat:'結構'},
  glasswall:{label:'玻璃牆',w:2,d:0.5,cat:'結構'},
  pillar:{label:'柱',w:0.5,d:0.5,cat:'結構'},
  stairs:{label:'樓梯',w:1.5,d:3,cat:'結構'},
  railing:{label:'欄杆',w:2,d:0.5,cat:'結構'},
  curtain:{label:'窗簾',w:2,d:0.5,cat:'結構'},
  floor:{label:'地板',w:2,d:2,cat:'地板'},
  floor_oak:{label:'橡木地板',w:2,d:2,cat:'地板'},
  floor_dark:{label:'深色木地板',w:2,d:2,cat:'地板'},
  floor_white:{label:'白瓷磚',w:2,d:2,cat:'地板'},
  floor_marble:{label:'大理石',w:2,d:2,cat:'地板'},
  floor_tatami:{label:'榻榻米',w:2,d:2,cat:'地板'},
  floor_stone:{label:'石磚',w:2,d:2,cat:'地板'},
  floor_grass:{label:'草地磚',w:2,d:2,cat:'地板'},
  floor_sand:{label:'沙地磚',w:2,d:2,cat:'地板'},
  floor_concrete:{label:'水泥地',w:2,d:2,cat:'地板'},
  floor_carpet:{label:'地毯磚',w:2,d:2,cat:'地板'},
  desk:{label:'書枱',w:2,d:1,cat:'辦公'},
  chair:{label:'椅',w:1,d:1,cat:'辦公'},
  workstation:{label:'工作站',w:2,d:1,cat:'辦公'},
  reception_counter:{label:'接待櫃枱',w:2.5,d:1,cat:'辦公'},
  task_board:{label:'任務板',w:2,d:0.5,cat:'辦公'},
  whiteboard:{label:'白板',w:2,d:0.5,cat:'辦公'},
  bookshelf:{label:'書架',w:1.5,d:0.5,cat:'辦公'},
  counter:{label:'櫃枱',w:2,d:1,cat:'辦公'},
  printer:{label:'打印機',w:1,d:1,cat:'辦公'},
  tv:{label:'電視',w:2,d:0.5,cat:'辦公'},
  sofa:{label:'梳化',w:2.5,d:1,cat:'生活'},
  armchair:{label:'單人梳化',w:1,d:1,cat:'生活'},
  cat_chair:{label:'貓耳木椅',w:1,d:1,cat:'生活'},
  table:{label:'枱',w:1.5,d:1,cat:'生活'},
  bed:{label:'床',w:1.5,d:2.5,cat:'生活'},
  smallbed:{label:'細床',w:1,d:2,cat:'生活'},
  wardrobe:{label:'衣櫃',w:1.5,d:0.5,cat:'生活'},
  fridge:{label:'雪櫃',w:1,d:1,cat:'生活'},
  sink:{label:'洗手盆',w:1,d:0.5,cat:'生活'},
  toilet:{label:'馬桶',w:0.5,d:1,cat:'生活'},
  bathtub:{label:'浴缸',w:1.5,d:1,cat:'生活'},
  aquarium:{label:'魚缸',w:1.5,d:0.5,cat:'生活'},
  fireplace:{label:'壁爐',w:1.5,d:0.5,cat:'生活'},
  vending:{label:'售賣機',w:1,d:1,cat:'生活'},
  pooltable:{label:'撞球枱',w:3,d:1.5,cat:'生活'},
  piano:{label:'鋼琴',w:1.5,d:1.5,cat:'生活'},
  coffee_machine:{label:'咖啡機',w:1,d:0.5,cat:'生活'},
  microwave:{label:'微波爐',w:1,d:0.5,cat:'生活'},
  water_dispenser:{label:'飲水機',w:0.5,d:0.5,cat:'生活'},
  snack_rack:{label:'零食架',w:1.5,d:0.5,cat:'生活'},
  fountain:{label:'噴泉',w:3,d:3,cat:'戶外'},
  bench:{label:'長椅',w:2,d:0.5,cat:'戶外'},
  cherry_tree:{label:'櫻花樹',w:2.5,d:2.5,cat:'戶外'},
  flowerbed:{label:'花圃',w:2,d:1,cat:'戶外'},
  tree:{label:'樹',w:2.5,d:2.5,cat:'戶外'},
  plant:{label:'植物',w:1,d:1,cat:'戶外'},
  rug:{label:'地氈',w:2.5,d:2,cat:'佈置'},
  lamp:{label:'燈',w:1,d:1,cat:'佈置'},
  pendant_light:{label:'吊燈',w:1,d:1,cat:'佈置'},
  sign:{label:'招牌',w:1.5,d:0.5,cat:'佈置'},
  screen:{label:'屏風',w:2,d:0.5,cat:'佈置'},
  painting:{label:'畫',w:1.5,d:0.5,cat:'佈置'},
  mirror:{label:'鏡',w:1,d:0.5,cat:'佈置'},
  clock:{label:'掛鐘',w:1,d:0.5,cat:'佈置'},
  telescope:{label:'望遠鏡',w:1,d:1,cat:'佈置'}
};
/* kinds with no floor collision: underlays and wall decor can sit
   under / against other pieces; everything else is solid and build
   mode will not let it overlap another solid piece or a wall */
var BM_NONSOLID={floor:1,floor_oak:1,floor_dark:1,floor_white:1,floor_marble:1,floor_tatami:1,floor_stone:1,floor_grass:1,floor_sand:1,floor_concrete:1,floor_carpet:1,rug:1,curtain:1,painting:1,mirror:1,clock:1,pendant_light:1,sign:1,decor:1};
var BM_FLOOR_KIND={floor:1,floor_oak:1,floor_dark:1,floor_white:1,floor_marble:1,floor_tatami:1,floor_stone:1,floor_grass:1,floor_sand:1,floor_concrete:1,floor_carpet:1};
function bmIsFloorKind(k){return !!BM_FLOOR_KIND[k];}
/* A grass tile is outdoor ground, not an indoor floor: indoor pieces
   may not stand on it (they still need a real floor / room / plate). */
function bmIsSupportFloor(o){
  return o.kind==='room'||o.exist==='prop1'
    ||(bmIsFloorKind(o.kind)&&o.kind!=='floor_grass');
}
function bmWrap(parts,cx,cz){
  var g=new THREE.Group();g.position.set(cx,0,cz);office.add(g);
  office.updateMatrixWorld(true);
  parts.forEach(function(part){g.attach(part);});
  return g;
}
var bmRegistry={}; /* existId -> {group,baseW,baseD,baseRot,baseY,baseScale} */
function bmRegister(existId,group,baseW,baseD){
  bmRegistry[existId]={group:group,baseW:baseW,baseD:baseD,
    baseRot:group.rotation.y,baseY:group.position.y,
    baseScale:group.scale.clone()};
}
bmRegister('ceoRoom',bmWrap(ceoRoomParts,6.65,-5.35),12.7,6.27);
bmRegister('meetRoom',bmWrap([meet],10.15,1.8),5.2,5.2);
bmRegister('coffeeRoom',bmWrap(coffeeRoomParts,-9.95,3.25),5.5,4.1);
bmRegister('pantryRoom',bmWrap(pantryParts,-4.35,7.05),5.5,2.75);
bmRegister('ceoDesk',ceoDesk,3.1,1.35);
bmRegister('leoDesk',leoDesk,2.7,1.25);
bmRegister('collabTable',collab,2.9,2.9);
bmRegister('sofa',sofaG,3.6,1.3);
bmRegister('coffeeTable',coffeeTable,1.25,1.25);
bmRegister('coffeeCounter',coffeeG,1.05,2.75);
/* existing outdoor trees: selectable / movable / deletable in build
   mode (delete hides, 還原預設 brings them back, like other built-ins).
   baseY 0.02 so the ECS transform lands them on the grass (-0.6)
   outdoors and on the floor indoors. */
outdoorTrees.forEach(function(t,i){
  var fp=Math.round(3*t.sc*2)/2;
  bmRegister('tree'+(i+1),t.group,fp,fp);
  bmRegistry['tree'+(i+1)].baseY=0.02;
});

/* every remaining scene prop (plants, desks, chairs, shelves, task board,
   clock, lamps, rug, reception desk, plaque, signs...) is registered too
   so build mode can select / move / delete it. The floor slab and glass
   shell plus the two characters stay fixed. */
var bmAutoList=[];
(function bmAutoRegister(){
  var box=new THREE.Box3(),seen=new Set(),n=0;
  Object.keys(bmRegistry).forEach(function(k){seen.add(bmRegistry[k].group);});
  office.updateMatrixWorld(true);
  office.children.slice().forEach(function(ch){
    if(seen.has(ch))return;
    if(ch.userData&&ch.userData.bmChar)return;
    if(ch.isSprite)return;
    box.setFromObject(ch);
    if(!isFinite(box.min.x)||!isFinite(box.max.x))return;
    var snap=function(v){return Math.round(v*2)/2;};
    var cx=snap((box.min.x+box.max.x)/2),cz=snap((box.min.z+box.max.z)/2);
    var w=Math.max(0.5,snap(box.max.x-box.min.x)),d=Math.max(0.5,snap(box.max.z-box.min.z));
    var id='prop'+(++n);
    var grp=bmWrap([ch],cx,cz);
    bmRegister(id,grp,w,d);
    var lbl=(ch.name==='floor')?'地板'
      :(ch.userData&&ch.userData.bmShell)?'玻璃外牆'
      :(ch.userData&&ch.userData.leaves)?'植物'
      :('擺設 '+n);
    bmAutoList.push({id:'exist:'+id,kind:'decor',label:lbl,
      x:cx,z:cz,w:w,d:d,rot:0,exist:id,hidden:false});
  });
})();
window.__bmAutoDebug={count:function(){return bmAutoList.length;},first:function(){return bmAutoList[0];}};
function bmDefaults(){
  function it(id,kind,label,x,z,w,d,exist){
    return {id:id,kind:kind,label:label,x:x,z:z,w:w,d:d,rot:0,exist:exist,hidden:false};
  }
  return [
    it('exist:ceoRoom','room','CEO 海景房',6.65,-5.35,12.7,6.27,'ceoRoom'),
    it('exist:meetRoom','room','會議室',10.15,1.8,5.2,5.2,'meetRoom'),
    it('exist:coffeeRoom','room','咖啡房',-9.95,3.25,5.5,4.1,'coffeeRoom'),
    it('exist:pantryRoom','room','茶水間',-4.35,7.05,5.5,2.75,'pantryRoom'),
    it('exist:ceoDesk','desk','CEO 書枱',7.6,-6.2,3.1,1.35,'ceoDesk'),
    it('exist:leoDesk','desk','COO 書枱',-7.5,-6.4,2.7,1.25,'leoDesk'),
    it('exist:collabTable','table','休閒枱',3.4,-5.4,2.9,2.9,'collabTable'),
    it('exist:sofa','sofa','梳化',-9.85,4.35,3.6,1.3,'sofa'),
    it('exist:coffeeTable','table','咖啡枱',-9.85,2.95,1.25,1.25,'coffeeTable'),
    it('exist:coffeeCounter','table','咖啡櫃',-12.5,3.2,1.05,2.75,'coffeeCounter')
  ].concat(outdoorTrees.map(function(t,i){
    var fp=Math.round(3*t.sc*2)/2;
    return it('exist:tree'+(i+1),'tree','樹',t.x,t.z,fp,fp,'tree'+(i+1));
  })).concat(bmAutoList);
}
function bmHasIndoor(){
  if(typeof bmItems==='undefined'||!bmItems)return true;
  for(var i=0;i<bmItems.length;i++){
    var it=bmItems[i];
    if(it.hidden)continue;
    if(it.kind==='room'||it.exist==='prop1')return true;
  }
  return false;
}
window.__bmLightDebug=function(){return{indoor:bmHasIndoor(),
  night:indoorNightLight.intensity,moon:moonLight.intensity,hemi:hemi.intensity,
  sun:sun.intensity,lamp:indoorLights.map(function(p){return p.intensity;})};};
var bmItems=bmDefaults(),bmSavedSnapshot=JSON.stringify(bmItems),
    bmSelectedId=null,bmDirty=false,bmSavedAt=null,bmAddedGroups={};
function bmClone(items){return JSON.parse(JSON.stringify(items));}
var BM_CELL=0.5; /* one grid cell = 0.5m; moves/resizes snap to it */
/* Leo PR #8: the build grid covers the whole visible map — 280x280
   cells at 0.5m (140x140m), lines clipped to the r=70m ground circle,
   and pieces can be placed/dragged anywhere on it, not just the plate. */
var BM_GRID_CELLS=280,BM_MAP_R=70;
function bmGroundY(x,z){
  /* pieces sit on the office floor only while that slab is visible;
     once the floor is hidden the whole map is grass at -0.62, so a
     piece dropped in the old plate area must land on the grass, not
     float at the old floor height. */
  if(bmFloorVisible&&bmFloorVisible()&&Math.abs(x)<=PLATE_HW&&Math.abs(z)<=PLATE_HD)return 0;
  return -0.62;
}
function bmSnap(v){return Math.round(v/BM_CELL)*BM_CELL;}
/* structural pieces snap on a half-cell (0.25m) grid: a wall is 0.5m thick,
   so to butt flush against another wall's end (which sits on the 0.5 grid)
   its centre has to land on a .25 offset — impossible with 0.5m snapping
   (that is the 0.25m gap the user saw at an L corner). */
var BM_FINE={wall:1,doorwall:1,glasswall:1,door:1,pillar:1,railing:1,curtain:1};
/* Placement rule (2026-12-29): indoor pieces — walls and indoor
   furniture — can only be placed/moved onto floor (floor tile / room
   slab / base plate); on grass the ghost turns red and placement is
   refused. Outdoor pieces (tree, plant, lamp) and ground layers
   (floor tiles, rug) may go on grass anywhere. Pieces already saved
   on grass (the reading / rest corners) are grandfathered: they are
   never auto-deleted, the rule only bites on new placement / moves. */
var BM_FLOOR_REQ={wall:1,doorwall:1,glasswall:1,door:1,pillar:1,railing:1,
  stairs:1,desk:1,chair:1,sofa:1,table:1,bookshelf:1,counter:1,fridge:1,
  tv:1,whiteboard:1,bed:1,smallbed:1,wardrobe:1,armchair:1,piano:1,
  sink:1,toilet:1,bathtub:1,aquarium:1,fireplace:1,vending:1,
  pooltable:1,printer:1,screen:1,telescope:1,reception_counter:1,cat_chair:1,
  task_board:1,coffee_machine:1,microwave:1,water_dispenser:1,
  snack_rack:1,pendant_light:1,workstation:1};
function bmSnapFor(item,v){
  var k=item&&item.kind;
  /* floor tiles snap on their own 2m lattice so they tile edge to edge */
  if(bmIsFloorKind(k)){var fs=item.w||2;return Math.round(v/fs)*fs;}
  var step=BM_FINE[k]?BM_CELL/2:BM_CELL;
  return Math.round(v/step)*step;
}
function bmClamp(v,lo,hi){return Math.max(lo,Math.min(hi,v));}

/* --- build an added piece in 3D from kind + size --- */
function bmBuildAdded(item){
  var g=new THREE.Group(),w=item.w,d=item.d;
  if(item.kind==='room'){
    box(g,w,0.05,d,0xd8efe4,0,0.03,0,{cast:false,rough:0.95});
    function wall(len,x,z,ry){
      var wg=new THREE.Group();wg.position.set(x,0,z);wg.rotation.y=ry;g.add(wg);
      var glass=new THREE.Mesh(new THREE.PlaneGeometry(len,3.0),roomGlassMat);
      glass.position.y=1.5;glass.renderOrder=5;wg.add(glass);
      box(wg,len,0.13,0.11,0,{material:frameMat},0,3.04,0);
      box(wg,len,0.11,0.11,0,{material:frameMat},0,0.06,0);
      box(wg,len,0.07,0.07,0x63b18e,0,1.02,0,{rough:0.6});
    }
    wall(w,0,-d/2,0);                       /* north */
    wall(d,-w/2,0,Math.PI/2);               /* west */
    wall(d,w/2,0,Math.PI/2);                /* east */
    var seg=Math.max(0.2,(w-1.3)/2);        /* south, door gap in middle */
    wall(seg,-(0.65+seg/2),d/2,0);
    wall(seg,0.65+seg/2,d/2,0);
    [[-w/2,-d/2],[w/2,-d/2],[-w/2,d/2],[w/2,d/2]].forEach(function(p){
      box(g,0.14,3.1,0.14,0,{material:frameMat},p[0],1.55,p[1]);
    });
    var signTex=canvasTex(760,170,function(ctx,cw,h){
      ctx.fillStyle='#4e9678';rr(ctx,6,6,cw-12,h-12,34);ctx.fill();
      ctx.fillStyle='#ffffff';ctx.textAlign='center';ctx.font='900 72px '+FONT;
      ctx.fillText(item.label,cw/2,114);
    });
    [0.04,-0.04].forEach(function(off,i){
      var p=new THREE.Mesh(new THREE.PlaneGeometry(1.9,0.425),
        new THREE.MeshBasicMaterial({map:signTex.tex,transparent:true}));
      p.position.set(0,3.35,d/2+off);if(i)p.rotation.y=Math.PI;g.add(p);
    });
  }else if(item.kind==='desk'||item.kind==='workstation'){
    box(g,w,0.1,d,C.oak,0,0.82,0,{round:0.03,rough:0.5});
    [[-1,-1],[1,-1],[-1,1],[1,1]].forEach(function(p){
      box(g,0.08,0.78,0.08,0x9a7b5f,p[0]*(w/2-0.12),0.39,p[1]*(d/2-0.12),
        {metal:0.6,rough:0.4});
    });
    box(g,Math.min(1.0,w*0.55),0.58,0.05,0x6b5138,0,1.22,-d/2+0.22,{round:0.02});
    box(g,Math.min(0.92,w*0.5),0.5,0.02,0xbfe9f7,0,1.22,-d/2+0.26,{cast:false});
    box(g,0.66,0.035,0.24,0xe9e4d8,0,0.89,0.08,{round:0.015});
    mug(g,w/2-0.22,0.87,0.12,C.teal);
  }else if(item.kind==='chair'){
    box(g,w,0.1,d,C.teal,0,0.52,0,{round:0.04,rough:0.85});
    var bk=box(g,w,0.72,0.09,C.teal,0,0.98,d/2-0.05,{round:0.04,rough:0.85});
    bk.rotation.x=0.1;
    cyl(g,0.04,0.04,0.48,0x9a7b5f,0,0.25,0,{metal:0.7,rough:0.35});
    for(var i=0;i<5;i++){var a=i/5*Math.PI*2;
      sph(g,0.045,0x8a6f55,Math.sin(a)*w*0.42,0.045,Math.cos(a)*d*0.42,{});}
  }else if(item.kind==='cat_chair'){
    /* 貓耳木椅: wooden dining chair with cat-ear backrest.
       Sit contract (shared with spotForItem): footprint 1x1m, cushion
       top exactly 0.57m (same as the office chair, so the GLB sit
       clip's hips land on the cushion), cushion 0.68w x 0.60d centred
       z=-0.02, backrest at local +z, sitter faces local -z. Resizing
       the footprint widens the seat but never raises it. */
    var legX=w*0.30,frontZ=-d*0.27,backZ=d*0.31;
    [[-legX,frontZ],[legX,frontZ],[-legX,backZ],[legX,backZ]].forEach(function(lp){
      cyl(g,0.032,0.042,0.50,0xa9744f,lp[0],0.25,lp[1],{rough:0.6,seg:12});
      sph(g,0.045,0x8a5a3b,lp[0],0.035,lp[1],{sy:0.7,rough:0.7});
    });
    /* stretchers between the legs */
    box(g,legX*2,0.045,0.045,0xb98a5e,0,0.16,frontZ,{round:0.02,rough:0.65});
    box(g,0.045,0.045,backZ-frontZ,0xb98a5e,-legX,0.16,(frontZ+backZ)/2,{round:0.02,rough:0.65});
    box(g,0.045,0.045,backZ-frontZ,0xb98a5e,legX,0.16,(frontZ+backZ)/2,{round:0.02,rough:0.65});
    /* seat frame + cushion (top at 0.57m) */
    box(g,w*0.74,0.07,d*0.68,0xc99a68,0,0.465,-0.02,{round:0.03,rough:0.6});
    box(g,w*0.68,0.09,d*0.60,0xf2a7b8,0,0.525,-0.02,{round:0.04,rough:0.95});
    sph(g,0.055,0xffffff,0,0.572,-0.10,{sx:1.15,sy:0.22,sz:0.9,cast:false,rough:0.9});
    /* back posts (slight recline) + rails, all behind the cushion */
    [-legX,legX].forEach(function(px){
      var post=cyl(g,0.034,0.04,0.78,0xa9744f,px,0.86,backZ+0.02,{rough:0.6,seg:12});
      post.rotation.x=0.09;
    });
    var railY=1.20,railZ=backZ+0.055;
    box(g,w*0.72,0.17,0.055,0xc99a68,0,railY,railZ,{round:0.05,rough:0.6,rx:0.09});
    box(g,w*0.64,0.10,0.045,0xb98a5e,0,0.90,backZ+0.035,{round:0.04,rough:0.65,rx:0.09});
    /* cat ears on the top rail + paw print facing the sitter's back */
    [-1,1].forEach(function(sd){
      var ear=new THREE.Mesh(new THREE.ConeGeometry(0.085,0.17,4),mat(0xc99a68,0.6));
      ear.position.set(sd*w*0.27,railY+0.14,railZ);ear.rotation.y=Math.PI/4;
      ear.rotation.z=-sd*0.16;ear.castShadow=true;g.add(ear);
      var inner=new THREE.Mesh(new THREE.ConeGeometry(0.045,0.09,4),mat(0xf2a7b8,0.85));
      inner.position.set(sd*w*0.27,railY+0.125,railZ-0.035);inner.rotation.y=Math.PI/4;
      inner.rotation.z=-sd*0.16;g.add(inner);
    });
    sph(g,0.05,0xf2a7b8,0,railY,railZ-0.035,{sx:1.15,sy:0.9,sz:0.35,cast:false,rough:0.9});
    [-0.075,0,0.075].forEach(function(tx){
      sph(g,0.026,0xf2a7b8,tx,railY+0.065,railZ-0.035,{sz:0.35,cast:false,rough:0.9});});
  }else if(item.kind==='sofa'){
    box(g,w,0.52,d,C.sofa,0,0.4,0,{round:0.1,rough:0.92});
    box(g,w,0.85,0.3,C.sofa,0,0.9,d/2-0.15,{round:0.1,rough:0.92});
    box(g,0.32,0.4,d,C.sofa,-w/2+0.16,0.8,0,{round:0.1,rough:0.92});
    box(g,0.32,0.4,d,C.sofa,w/2-0.16,0.8,0,{round:0.1,rough:0.92});
    var nC=Math.max(1,Math.round(w/1.5));
    for(var ci=0;ci<nC;ci++)
      box(g,(w-0.7)/nC-0.06,0.2,d-0.42,0x93d3b8,
        -w/2+0.35+(w-0.7)*(ci+0.5)/nC,0.72,-0.05,{round:0.08,rough:0.95});
  }else if(item.kind==='table'){
    box(g,w,0.09,d,C.walnut,0,0.8,0,{round:0.04,rough:0.45});
    [[-1,-1],[1,-1],[-1,1],[1,1]].forEach(function(p){
      box(g,0.09,0.76,0.09,0xa9744f,p[0]*(w/2-0.14),0.38,p[1]*(d/2-0.14),{});
    });
    mug(g,-w/4,0.85,0,C.red);mug(g,w/4,0.85,0.1,C.blue);
  }else if(item.kind==='tree'){
    var ts=Math.min(w,d)/3;
    cyl(g,0.16*ts,0.24*ts,1.5*ts,0x9a6b4a,0,0.75*ts,0,{rough:0.9});
    sph(g,1.05*ts,0x5dbb63,0,2.15*ts,0,{rough:0.9});
    sph(g,0.78*ts,0x74c96e,-0.72*ts,1.75*ts,0.25*ts,{rough:0.9});
    sph(g,0.72*ts,0x8fd07a,0.7*ts,1.8*ts,-0.2*ts,{rough:0.9});
    sph(g,0.09*ts,0xef6f6c,0.45*ts,2.3*ts,0.85*ts,{cast:false});
    sph(g,0.09*ts,0xef6f6c,-0.6*ts,2.0*ts,0.8*ts,{cast:false});
    sph(g,0.09*ts,0xf6c453,0.05*ts,2.75*ts,0.6*ts,{cast:false});
  }else if(item.kind==='plant'){
    var sc=Math.min(w,d);
    cyl(g,sc*0.32,sc*0.25,sc*0.55,0xe08a6d,0,sc*0.28,0,{rough:0.8});
    cyl(g,0.035,0.05,0.8,0x5d4630,0,sc*0.55+0.35,0,{});
    for(var li=0;li<7;li++){var la=li/7*Math.PI*2;
      var leaf=sph(g,sc*0.42,li%2?C.leaf:C.leaf2,
        Math.sin(la)*sc*0.34,sc*0.55+0.85,Math.cos(la)*sc*0.34,
        {sx:0.45,sy:1.15,sz:0.18,rough:0.85});
      leaf.rotation.set(Math.cos(la)*0.6,la,-Math.sin(la)*0.6);}
    sph(g,sc*0.36,C.leaf2,0,sc*0.55+1.1,0,{sx:0.6,sy:1.2,sz:0.6,rough:0.85});
  }else if(item.kind==='bookshelf'){
    box(g,w,2.0,d,C.walnut,0,1.0,0,{round:0.02});
    var cols=[0xef8f6b,0x5fb8a6,0xf6c453,0xf2b879,0x8ec9e8,0xfff3d6,0x8fd07a];
    for(var sh=0;sh<4;sh++){
      var sy=0.3+sh*0.46;
      box(g,w-0.14,0.05,0.04,C.oak,0,sy,d/2+0.01,{});
      var bx=-w/2+0.12,bi=0;
      while(bx<w/2-0.16){
        var bw=0.07+((bi*37+sh*13)%10)/130;
        box(g,bw,0.3,Math.min(0.2,d*0.6),cols[(bi+sh)%cols.length],
          bx+bw/2,sy+0.18,d/2-0.06,{rough:0.8});
        bx+=bw+0.015;bi++;
      }
    }
  }else if(item.kind==='wall'){
    /* solid partition wall with skirting + top trim.
       The body fills the full footprint depth (d) so two walls snapped
       side by side on the 0.5m grid meet flush — before, the body was
       only d*0.4 (0.2m) inside a 0.5m footprint, which left a visible
       0.3m gap between neighbouring walls. */
    /* thickness matches the glass wall frame (0.1m) — the footprint d
       (0.5m) is only the grid slot it occupies */
    var wt=Math.min(d,0.1);
    box(g,w,2.6,wt,0xfff3d6,0,1.3,0,{round:0.02,rough:0.9});
    box(g,w,0.16,wt+0.02,0x8fd0b2,0,2.66,0,{round:0.02,rough:0.8});
    box(g,w,0.18,wt+0.02,0xb08968,0,0.09,0,{round:0.02,rough:0.8});
    box(g,w*0.92,0.07,0.026,0xe8dcc0,0,1.02,wt/2+0.01,{cast:false,rough:0.9});
    box(g,w*0.92,0.07,0.026,0xe8dcc0,0,1.02,-wt/2-0.01,{cast:false,rough:0.9});
  }else if(item.kind==='doorwall'){
    /* 門框牆: wall with a 1m doorway opening (two side panels + lintel
       + walnut frame) — the piece a door goes into (明日之後 style) */
    var dw=Math.min(d,0.1);
    var ow=Math.max(0.8,Math.min(1.0,w-0.6)),oh=2.15,side=(w-ow)/2;
    box(g,side,2.6,dw,0xfff3d6,-(ow/2+side/2),1.3,0,{round:0.02,rough:0.9});
    box(g,side,2.6,dw,0xfff3d6,(ow/2+side/2),1.3,0,{round:0.02,rough:0.9});
    box(g,ow,2.6-oh,dw,0xfff3d6,0,oh+(2.6-oh)/2,0,{round:0.02,rough:0.9});
    box(g,w,0.16,dw,0x8fd0b2,0,2.66,0,{round:0.02,rough:0.8});
    box(g,w,0.18,dw,0xb08968,0,0.09,0,{round:0.02,rough:0.8});
    box(g,0.1,oh,0.14,C.walnut,-ow/2+0.05,oh/2,0,{});
    box(g,0.1,oh,0.14,C.walnut,ow/2-0.05,oh/2,0,{});
    box(g,ow,0.12,0.14,C.walnut,0,oh-0.06,0,{});
  }else if(item.kind==='floor'){
    /* floor tile patch: checker of two woods, sits on the plate */
    box(g,w,0.045,d,0xc99a68,0,0.025,0,{cast:false,rough:0.7});
    var nx=Math.max(1,Math.round(w/0.5)),nz=Math.max(1,Math.round(d/0.5));
    for(var fx=0;fx<nx;fx++)for(var fz=0;fz<nz;fz++){
      if((fx+fz)%2)continue;
      box(g,w/nx-0.02,0.052,d/nz-0.02,0xe3b87e,
        -w/2+w*(fx+0.5)/nx,0.028,-d/2+d*(fz+0.5)/nz,{cast:false,rough:0.7});
    }
  }else if(item.kind==='floor_oak'||item.kind==='floor_dark'){
    /* wood plank floor: rows of planks in two alternating tones */
    var oak=item.kind==='floor_oak';
    box(g,w,0.045,d,oak?0xcfa670:0x6b452a,0,0.025,0,{cast:false,rough:0.7});
    var pn=Math.max(1,Math.round(d/0.5));
    for(var pi=0;pi<pn;pi++){
      box(g,w-0.02,0.052,d/pn-0.035,
        (pi%2?(oak?0xd4a874:0x72502f):(oak?0xdfbd8b:0x7c5232)),
        0,0.028,-d/2+d*(pi+0.5)/pn,{cast:false,rough:0.7});
    }
  }else if(item.kind==='floor_white'){
    /* white ceramic tiles with grout lines */
    box(g,w,0.045,d,0xd3dadb,0,0.025,0,{cast:false,rough:0.5});
    var wnx=Math.max(1,Math.round(w/0.5)),wnz=Math.max(1,Math.round(d/0.5));
    for(var wx=0;wx<wnx;wx++)for(var wz=0;wz<wnz;wz++){
      box(g,w/wnx-0.03,0.052,d/wnz-0.03,0xf7f9f9,
        -w/2+w*(wx+0.5)/wnx,0.028,-d/2+d*(wz+0.5)/wnz,{cast:false,rough:0.45});
    }
  }else if(item.kind==='floor_marble'){
    /* large marble slabs, checker + glossy */
    box(g,w,0.045,d,0xe9edf0,0,0.025,0,{cast:false,rough:0.3});
    var mnx=Math.max(1,Math.round(w/1.0)),mnz=Math.max(1,Math.round(d/1.0));
    for(var mx=0;mx<mnx;mx++)for(var mz=0;mz<mnz;mz++){
      box(g,w/mnx-0.015,0.052,d/mnz-0.015,((mx+mz)%2)?0xf7fafb:0xe2e8ec,
        -w/2+w*(mx+0.5)/mnx,0.028,-d/2+d*(mz+0.5)/mnz,{cast:false,rough:0.28});
    }
  }else if(item.kind==='floor_tatami'){
    /* tatami mats: straw mats 1x0.5 with green edge trim */
    box(g,w,0.045,d,0x8a9a62,0,0.025,0,{cast:false,rough:0.9});
    var tnx=Math.max(1,Math.round(w/1.0)),tnz=Math.max(1,Math.round(d/0.5));
    for(var tx=0;tx<tnx;tx++)for(var tz=0;tz<tnz;tz++){
      box(g,w/tnx-0.05,0.052,d/tnz-0.05,((tx+tz)%2)?0xd6ce93:0xcbc282,
        -w/2+w*(tx+0.5)/tnx,0.028,-d/2+d*(tz+0.5)/tnz,{cast:false,rough:0.95});
    }
  }else if(item.kind==='floor_stone'){
    /* grey stone paving slabs */
    box(g,w,0.045,d,0x83898d,0,0.025,0,{cast:false,rough:0.9});
    var snx=Math.max(1,Math.round(w/0.5)),snz=Math.max(1,Math.round(d/0.5));
    for(var sx2=0;sx2<snx;sx2++)for(var sz2=0;sz2<snz;sz2++){
      if((sx2+sz2)%2)continue;
      box(g,w/snx-0.03,0.052,d/snz-0.03,0xa7aeb2,
        -w/2+w*(sx2+0.5)/snx,0.028,-d/2+d*(sz2+0.5)/snz,{cast:false,rough:0.9});
    }
  }else if(item.kind==='lamp'){
    cyl(g,0.26,0.3,0.06,0x9a7b5f,0,0.03,0,{});
    cyl(g,0.03,0.03,1.6,0x9a7b5f,0,0.85,0,{});
    var shade=cyl(g,0.24,0.36,0.48,0xf6c453,0,1.85,0,{rough:0.85});
    shade.material=new THREE.MeshStandardMaterial({color:0xf6d488,
      roughness:0.85,emissive:0xffbe55,emissiveIntensity:0.7,
      side:THREE.DoubleSide});
    sph(g,0.09,0xfff3d6,0,1.72,0,{cast:false});
  }else if(item.kind==='tv'){
    box(g,w*0.7,0.42,d,0x8a6f55,0,0.21,0,{round:0.03,rough:0.7});
    box(g,w,Math.max(0.7,w*0.52),0.07,0x2b2f36,0,0.5+Math.max(0.7,w*0.52)/2,-d/2+0.12,{round:0.02,rough:0.4});
    var scr=box(g,w-0.14,Math.max(0.58,w*0.52-0.14),0.02,0x7fd4f2,
      0,0.5+Math.max(0.7,w*0.52)/2,-d/2+0.17,{cast:false});
    scr.material=new THREE.MeshStandardMaterial({color:0x7fd4f2,
      roughness:0.25,emissive:0x3d9bc4,emissiveIntensity:0.85});
  }else if(item.kind==='whiteboard'){
    box(g,w,1.5,0.07,0xd8cfc0,0,1.55,0,{round:0.02,metal:0.4,rough:0.4});
    box(g,w-0.14,1.36,0.02,0xfdfdf8,0,1.55,0.045,{cast:false,rough:0.35});
    box(g,w*0.6,0.06,0.14,0xcbbfa8,0,0.74,0.08,{});
    cyl(g,0.028,0.028,0.3,C.red,-0.3,0.8,0.08,{rz:Math.PI/2});
    cyl(g,0.028,0.028,0.3,0x5da8d8,0.08,0.8,0.08,{rz:Math.PI/2});
    [-1,1].forEach(function(sx){
      var leg=box(g,0.08,1.5,0.08,0xa9744f,sx*(w/2-0.15),0.75,-0.12,{round:0.02});
      leg.rotation.x=0.12;
    });
  }else if(item.kind==='fridge'){
    box(g,w,1.9,d,0xe8eef2,0,0.95,0,{round:0.05,rough:0.35,metal:0.25});
    box(g,w-0.08,0.03,0.02,0xb9c9d4,0,1.32,d/2+0.01,{cast:false});
    box(g,0.05,0.5,0.05,0x9a7b5f,w/2-0.14,1.05,d/2+0.05,{metal:0.6,rough:0.35});
    box(g,0.05,0.34,0.05,0x9a7b5f,w/2-0.14,1.55,d/2+0.05,{metal:0.6,rough:0.35});
    sph(g,0.06,C.red,-w/4,1.6,d/2+0.03,{cast:false});
    sph(g,0.06,C.gold,-w/4+0.18,1.45,d/2+0.03,{cast:false});
  }else if(item.kind==='counter'){
    box(g,w,0.95,d,C.wallTeal,0,0.48,0,{round:0.03,rough:0.7});
    box(g,w+0.08,0.08,d+0.08,C.oak,0,1.0,0,{round:0.02,rough:0.5});
    box(g,w*0.8,0.6,0.03,0x4e9678,0,0.5,d/2+0.01,{cast:false,rough:0.7});
    mug(g,-w/4,1.04,0,C.red);mug(g,w/4,1.04,0.08,C.blue);
    cyl(g,0.14,0.16,0.36,0xb08968,w/2-0.28,1.22,-d/4,{rough:0.4});
  }else if(item.kind==='glasswall'){
    var gp=new THREE.Mesh(new THREE.PlaneGeometry(w,2.9),roomGlassMat);
    gp.position.y=1.5;gp.renderOrder=5;g.add(gp);
    box(g,w,0.12,0.1,0,{material:frameMat},0,2.98,0);
    box(g,w,0.1,0.1,0,{material:frameMat},0,0.05,0);
    box(g,w,0.07,0.07,0x63b18e,0,1.02,0,{rough:0.6});
    [-w/2,0,w/2].forEach(function(px){box(g,0.09,3.0,0.09,0,{material:frameMat},px,1.5,0);});
  }else if(item.kind==='door'){
    box(g,0.1,2.3,0.14,C.walnut,-w/2+0.05,1.15,0,{});
    box(g,0.1,2.3,0.14,C.walnut,w/2-0.05,1.15,0,{});
    box(g,w,0.12,0.14,C.walnut,0,2.34,0,{});
    var dp2=box(g,w-0.16,2.24,0.06,0xd8a86a,-0.04,1.12,0.1,{round:0.02,rough:0.6});
    dp2.rotation.y=0.5;
    sph(g,0.05,C.gold,w/2-0.28,1.05,0.24,{metal:0.8,rough:0.3});
  }else if(item.kind==='pillar'){
    cyl(g,w*0.42,w*0.48,3.1,0xf3e8cd,0,1.55,0,{rough:0.85,seg:18});
    cyl(g,w*0.55,w*0.6,0.22,0x8fd0b2,0,3.0,0,{rough:0.8,seg:18});
    cyl(g,w*0.58,w*0.62,0.24,0xb08968,0,0.12,0,{rough:0.8,seg:18});
  }else if(item.kind==='stairs'){
    var nSt=Math.max(4,Math.round(d/0.42));
    for(var sti=0;sti<nSt;sti++)
      box(g,w,0.16+sti*0.17,d/nSt,sti%2?0xc99a68:0xe3b87e,
        0,(0.16+sti*0.17)/2,-d/2+d*(sti+0.5)/nSt,{round:0.02,rough:0.7});
    [-1,1].forEach(function(sx){
      var rail=box(g,0.06,0.06,d*1.02,0x9a7b5f,sx*(w/2-0.05),0.95+nSt*0.085,0,
        {metal:0.6,rough:0.4});
      rail.rotation.x=-Math.atan2(nSt*0.17,d);
    });
  }else if(item.kind==='railing'){
    box(g,w,0.07,0.09,C.walnut,0,1.02,0,{round:0.02});
    box(g,w,0.05,0.06,C.walnut,0,0.14,0,{});
    var nBal=Math.max(3,Math.round(w/0.28));
    for(var bi2=0;bi2<=nBal;bi2++)
      cyl(g,0.028,0.028,0.92,0xb08968,-w/2+w*bi2/nBal,0.56,0,{rough:0.6});
  }else if(item.kind==='curtain'){
    cyl(g,0.03,0.03,w+0.2,0x9a7b5f,0,2.62,0,{rz:Math.PI/2,metal:0.7,rough:0.35});
    var nFold=Math.max(5,Math.round(w/0.22));
    for(var fi=0;fi<nFold;fi++)
      box(g,w/nFold*0.92,2.5,0.09,fi%2?0xf2b8c6:0xf7cdd8,
        -w/2+w*(fi+0.5)/nFold,1.32,fi%2?0.05:-0.03,{round:0.03,rough:0.95});
  }else if(item.kind==='bed'){
    box(g,w,0.34,d,C.walnut,0,0.24,0,{round:0.04,rough:0.7});
    box(g,w,0.95,0.12,C.walnut,0,0.62,-d/2+0.06,{round:0.04,rough:0.7});
    box(g,w-0.12,0.22,d-0.16,0xffffff,0,0.5,0.02,{round:0.06,rough:0.95});
    box(g,w-0.1,0.14,d*0.58,0x8ec9e8,0,0.56,d*0.17,{round:0.06,rough:0.95});
    box(g,w*0.62,0.16,0.42,0xfff3d6,0,0.64,-d/2+0.42,{round:0.07,rough:0.95});
  }else if(item.kind==='wardrobe'){
    box(g,w,2.15,d,0xc99a68,0,1.08,0,{round:0.03,rough:0.65});
    box(g,0.03,1.95,0.02,0x9a7b5f,0,1.08,d/2+0.01,{cast:false});
    box(g,w-0.16,0.05,0.02,0x9a7b5f,0,1.98,d/2+0.01,{cast:false});
    sph(g,0.045,C.gold,-0.09,1.08,d/2+0.05,{metal:0.8,rough:0.3});
    sph(g,0.045,C.gold,0.09,1.08,d/2+0.05,{metal:0.8,rough:0.3});
  }else if(item.kind==='armchair'){
    box(g,w,0.5,d,0xf2a65a,0,0.38,0,{round:0.1,rough:0.92});
    box(g,w,0.85,0.28,0xf2a65a,0,0.88,d/2-0.14,{round:0.1,rough:0.92});
    box(g,0.26,0.42,d,0xe08a3c,-w/2+0.13,0.72,0,{round:0.09,rough:0.92});
    box(g,0.26,0.42,d,0xe08a3c,w/2-0.13,0.72,0,{round:0.09,rough:0.92});
    box(g,w-0.56,0.18,d-0.4,0xf7c489,0,0.66,-0.04,{round:0.07,rough:0.95});
  }else if(item.kind==='piano'){
    box(g,w,0.62,d*0.72,0x2b2f36,0,0.72,-d*0.1,{round:0.05,rough:0.35});
    box(g,w,0.07,d*0.3,0xffffff,0,0.72,d*0.32,{round:0.02,rough:0.4});
    var nKey=Math.max(8,Math.round(w/0.09));
    for(var ki=0;ki<nKey;ki+=2)
      box(g,0.035,0.03,d*0.16,0x2b2f36,-w/2+w*(ki+0.5)/nKey,0.77,d*0.26,{cast:false});
    var lid=box(g,w*0.96,0.05,d*0.66,0x3a3f47,0,1.28,-d*0.16,{round:0.02,rough:0.35});
    lid.rotation.x=-0.42;
    cyl(g,0.03,0.03,0.75,0x9a7b5f,w*0.32,1.05,-d*0.05,{rz:0.5});
    [[-1,-1],[1,-1],[0,1]].forEach(function(p){
      cyl(g,0.045,0.045,0.44,0x2b2f36,p[0]*(w/2-0.14),0.22,p[1]*(d/2-0.2),{});});
  }else if(item.kind==='sink'){
    box(g,w,0.78,d,0xe8eef2,0,0.39,0,{round:0.03,rough:0.5});
    box(g,w+0.06,0.07,d+0.06,0xffffff,0,0.82,0,{round:0.02,rough:0.35});
    cyl(g,w*0.3,w*0.24,0.1,0xbfe9f7,0,0.84,0,{cast:false,seg:22});
    cyl(g,0.028,0.028,0.34,0xb9c9d4,0,1.0,-d/2+0.1,{metal:0.85,rough:0.25});
    box(g,0.05,0.04,0.26,0xb9c9d4,0,1.16,-d/2+0.2,{metal:0.85,rough:0.25});
  }else if(item.kind==='toilet'){
    box(g,w,0.62,0.24,0xffffff,0,0.72,-d/2+0.12,{round:0.04,rough:0.35});
    cyl(g,w*0.42,w*0.3,0.42,0xffffff,0,0.21,d*0.08,{rough:0.35,seg:20});
    var seat=cyl(g,w*0.48,w*0.48,0.07,0xe8eef2,0,0.45,d*0.1,{rough:0.4,seg:22});
    seat.scale.z=1.25;
    cyl(g,w*0.34,w*0.34,0.03,0xbfe9f7,0,0.47,d*0.12,{cast:false,seg:20});
  }else if(item.kind==='bathtub'){
    box(g,w,0.58,d,0xffffff,0,0.29,0,{round:0.12,rough:0.35});
    box(g,w-0.22,0.1,d-0.22,0x9fd8ef,0,0.55,0,{round:0.08,cast:false,rough:0.25});
    cyl(g,0.03,0.03,0.4,0xb9c9d4,-w/2+0.16,0.78,0,{metal:0.85,rough:0.25});
    box(g,0.3,0.04,0.05,0xb9c9d4,-w/2+0.3,0.97,0,{metal:0.85,rough:0.25});
    sph(g,0.09,0xf6c453,w*0.28,0.64,0.08,{cast:false});
    sph(g,0.06,0xffffff,w*0.05,0.62,-0.1,{cast:false});
  }else if(item.kind==='aquarium'){
    box(g,w,0.62,d,C.walnut,0,0.31,0,{round:0.03,rough:0.7});
    var tank=box(g,w-0.08,0.72,d-0.06,0x7fd4f2,0,1.0,0,{cast:false});
    tank.material=new THREE.MeshStandardMaterial({color:0x7fd4f2,
      roughness:0.15,transparent:true,opacity:0.55,
      emissive:0x2d7ea6,emissiveIntensity:0.35});
    box(g,w,0.06,d,0x2b2f36,0,1.39,0,{round:0.02});
    sph(g,0.09,0xf28c3c,-w*0.25,1.02,0,{cast:false,sx:1.5,sy:0.8,sz:0.6});
    sph(g,0.07,0xf6c453,w*0.18,0.88,0.05,{cast:false,sx:1.5,sy:0.8,sz:0.6});
    sph(g,0.06,0xef6f6c,w*0.32,1.12,-0.04,{cast:false,sx:1.5,sy:0.8,sz:0.6});
  }else if(item.kind==='fireplace'){
    box(g,w,1.5,d,0xb08968,0,0.75,0,{round:0.03,rough:0.85});
    box(g,w+0.14,0.1,d+0.12,C.walnut,0,1.55,0,{round:0.02,rough:0.6});
    box(g,w*0.52,0.72,0.06,0x2b2f36,0,0.52,d/2+0.01,{cast:false});
    var flame=sph(g,0.2,0xf28c3c,0,0.42,d/2+0.06,{cast:false,sx:1.1,sy:1.5,sz:0.5});
    flame.material=new THREE.MeshStandardMaterial({color:0xf28c3c,
      emissive:0xe86a1c,emissiveIntensity:1.4,roughness:0.6});
    sph(g,0.12,0xf6c453,0.08,0.55,d/2+0.07,{cast:false,sy:1.5,sz:0.5});
    cyl(g,0.06,0.06,w*0.4,0x6b5138,0,0.18,d/2+0.06,{rz:Math.PI/2,rough:0.9});
  }else if(item.kind==='vending'){
    box(g,w,1.95,d,0xef6f6c,0,0.98,0,{round:0.05,rough:0.45});
    box(g,w*0.62,1.25,0.04,0x173a41,-w*0.12,1.22,d/2+0.01,{cast:false,rough:0.3});
    var canCols=[0xf6c453,0x5fb8a6,0x8ec9e8,0xfff3d6];
    for(var row=0;row<3;row++)for(var cn=0;cn<3;cn++)
      cyl(g,0.055,0.055,0.16,canCols[(row+cn)%4],
        -w*0.32+cn*w*0.2,0.82+row*0.4,d/2+0.05,{cast:false,rough:0.4});
    box(g,w*0.62,0.34,0.04,0x2b2f36,-w*0.12,0.32,d/2+0.01,{cast:false});
    box(g,0.1,0.5,0.03,0xffffff,w*0.36,1.35,d/2+0.02,{cast:false});
  }else if(item.kind==='screen'){
    var nPan=3;
    for(var pi=0;pi<nPan;pi++){
      var pan=box(g,w/nPan,1.7,0.06,pi%2?0xf7cdd8:0xbfe0f2,
        -w/2+w*(pi+0.5)/nPan,0.9,pi%2?0.09:-0.02,{round:0.02,rough:0.9});
      pan.rotation.y=pi%2?0.32:-0.1;
      box(g,w/nPan,0.08,0.09,C.walnut,-w/2+w*(pi+0.5)/nPan,1.78,pi%2?0.09:-0.02,{});
    }
  }else if(item.kind==='painting'){
    box(g,w,1.05,0.07,C.walnut,0,1.6,0,{round:0.02,rough:0.6});
    box(g,w-0.16,0.9,0.03,0xbfe9f7,0,1.6,0.045,{cast:false,rough:0.5});
    sph(g,0.17,0xf6c453,-w*0.24,1.82,0.07,{cast:false,sz:0.3});
    sph(g,0.24,0x5dbb63,w*0.18,1.38,0.07,{cast:false,sx:1.5,sy:0.65,sz:0.3});
    cyl(g,0.035,0.035,1.05,0x9a7b5f,-w/2+0.08,0.52,0,{});
    cyl(g,0.035,0.035,1.05,0x9a7b5f,w/2-0.08,0.52,0,{});
  }else if(item.kind==='mirror'){
    box(g,w,1.7,0.07,0xb08968,0,1.05,0,{round:0.05,rough:0.6});
    var mir=box(g,w-0.16,1.54,0.03,0xd8f2ff,0,1.05,0.045,{cast:false});
    mir.material=new THREE.MeshStandardMaterial({color:0xd8f2ff,
      roughness:0.08,metalness:0.85});
    box(g,w*0.7,0.07,0.3,C.walnut,0,0.04,0.1,{round:0.02});
  }else if(item.kind==='clock'){
    cyl(g,0.42,0.42,0.07,C.walnut,0,2.0,0,{rx:Math.PI/2,rough:0.6,seg:28});
    cyl(g,0.37,0.37,0.03,0xfffdf4,0,2.0,0.045,{rx:Math.PI/2,cast:false,seg:28});
    box(g,0.045,0.26,0.02,0x2b2f36,0,2.1,0.07,{cast:false});
    var minH=box(g,0.035,0.32,0.02,0x2b2f36,0.09,1.95,0.07,{cast:false});
    minH.rotation.z=1.1;
    cyl(g,0.035,0.035,1.55,0x9a7b5f,0,0.78,-0.05,{});
  }else if(item.kind==='pooltable'){
    /* GitHub coo-models-20261229-0423 (fc72061), adapted to Live helpers */
    box(g,w,0.14,d,0x6b5138,0,0.78,0,{round:0.04,rough:0.6});
    box(g,w-0.24,0.06,d-0.24,0x2e8b6e,0,0.88,0,{round:0.02,rough:0.9});
    [[-1,-1],[1,-1],[-1,1],[1,1]].forEach(function(p){
      box(g,0.14,0.71,0.14,0x543e2a,p[0]*(w/2-0.18),0.36,p[1]*(d/2-0.18),{});
    });
    [[-0.9,0xffffff],[-0.45,0xf6c453],[0,0xef6f6c],[0.45,0x3b4a5a],
     [0.9,0x5fb8a6]].forEach(function(b,i){
      sph(g,0.07,b[1],b[0]*(w/3),0.98,(i%2?0.18:-0.15),{cast:false});});
    [[-1,-1],[0,-1],[1,-1],[-1,1],[0,1],[1,1]].forEach(function(p){
      cyl(g,0.09,0.09,0.04,0x2b2f36,p[0]*(w/2-0.12),0.9,p[1]*(d/2-0.12),
        {cast:false,seg:16});});
  }else if(item.kind==='smallbed'){
    box(g,w,0.28,d,0xa9744f,0,0.2,0,{round:0.04,rough:0.7});
    box(g,w-0.12,0.2,d-0.12,0xffffff,0,0.42,0,{round:0.05,rough:0.95});
    box(g,w-0.12,0.1,d*0.58,0x8ec9e8,0,0.5,d*0.18,{round:0.04,rough:0.95});
    box(g,w*0.72,0.14,0.42,0xfff3d6,0,0.55,-d/2+0.34,{round:0.06,rough:0.95});
    box(g,w,0.85,0.1,0xa9744f,0,0.62,-d/2+0.05,{round:0.04,rough:0.7});
  }else if(item.kind==='printer'){
    box(g,w*0.9,0.72,d*0.85,0x93a8b8,0,0.42,0,{round:0.05,rough:0.5});
    box(g,w*0.78,0.1,d*0.7,0x5f7382,0,0.83,-0.04,{round:0.03,rough:0.5});
    box(g,0.62,0.03,0.8,0xffffff,0,0.9,0.18,{cast:false,rough:0.9});
    box(g,w*0.7,0.16,0.06,0x3b4a5a,0,0.58,d*0.44,{});
    box(g,0.34,0.1,0.03,0x8ec9e8,-w*0.16,0.58,d*0.48,{cast:false});
    sph(g,0.045,0x5dbb63,w*0.24,0.58,d*0.48,{cast:false});
    box(g,w*0.8,0.08,d*0.5,0xe8eef2,0,0.1,d*0.3,{round:0.02,rough:0.6});
  }else if(item.kind==='fountain'){
    /* courtyard fountain: stone rim, bright water (never black),
       centre pedestal + upper bowl + translucent jet droplets */
    var fr=Math.min(w,d)/2;
    cyl(g,fr,fr*1.04,0.42,0xd8cfc0,0,0.21,0,{rough:0.85,seg:36});
    cyl(g,fr*0.88,fr*0.88,0.1,0xb9ac96,0,0.44,0,{rough:0.85,seg:36});
    var fwater=cyl(g,fr*0.82,fr*0.82,0.07,0x4fc3e8,0,0.46,0,{cast:false,seg:36});
    fwater.material=new THREE.MeshStandardMaterial({color:0x4fc3e8,
      roughness:0.15,emissive:0x1d7ea6,emissiveIntensity:0.55});
    cyl(g,fr*0.16,fr*0.24,0.85,0xd8cfc0,0,0.85,0,{rough:0.85,seg:20});
    cyl(g,fr*0.42,fr*0.2,0.22,0xe6dcc8,0,1.32,0,{rough:0.85,seg:28});
    var fwater2=cyl(g,fr*0.36,fr*0.36,0.05,0x7fd4f2,0,1.44,0,{cast:false,seg:28});
    fwater2.material=fwater.material;
    cyl(g,fr*0.07,fr*0.1,0.4,0xd8cfc0,0,1.6,0,{rough:0.85,seg:14});
    var jetMat=new THREE.MeshStandardMaterial({color:0xbfe9f7,
      roughness:0.1,transparent:true,opacity:0.75,
      emissive:0x3d9bc4,emissiveIntensity:0.5});
    var jet=cyl(g,0.035,0.09,0.85,0,{material:jetMat,cast:false,seg:12},0,2.15,0);
    sph(g,0.11,0,{material:jetMat,cast:false},0,2.62,0,{sy:1.25});
    for(var fj=0;fj<8;fj++){var fa=fj/8*Math.PI*2;
      sph(g,0.055,0,{material:jetMat,cast:false},
        Math.sin(fa)*fr*0.3,1.95-(fj%2)*0.22,Math.cos(fa)*fr*0.3,{});
      sph(g,0.045,0,{material:jetMat,cast:false},
        Math.sin(fa+0.4)*fr*0.62,1.15-(fj%2)*0.3,Math.cos(fa+0.4)*fr*0.62,{});}
  }else if(item.kind==='bench'){
    [-0.16,0,0.16].forEach(function(off){
      box(g,w,0.07,0.13,0xc99a68,0,0.46,off*(d/0.5),{round:0.02,rough:0.7});});
    [0.72,0.95].forEach(function(by){
      box(g,w,0.13,0.05,0xc99a68,0,by,d/2-0.03,{round:0.02,rough:0.7});});
    [-1,1].forEach(function(sx){
      box(g,0.09,0.46,d*0.9,0x5b4636,sx*(w/2-0.14),0.23,0,{rough:0.6});
      box(g,0.09,0.62,0.07,0x5b4636,sx*(w/2-0.14),0.75,d/2-0.05,{rough:0.6});});
  }else if(item.kind==='cherry_tree'){
    var cts=Math.min(w,d)/2.5;
    cyl(g,0.15*cts,0.26*cts,1.7*cts,0x7a5240,0,0.85*cts,0,{rough:0.9});
    var branch=cyl(g,0.06*cts,0.09*cts,1.0*cts,0x7a5240,0.42*cts,1.95*cts,0,{rough:0.9});
    branch.rotation.z=-0.7;
    sph(g,1.05*cts,0xf7b8d0,0,2.5*cts,0,{rough:0.95});
    sph(g,0.8*cts,0xf9c9dc,-0.78*cts,2.1*cts,0.28*cts,{rough:0.95});
    sph(g,0.75*cts,0xf2a9c6,0.75*cts,2.15*cts,-0.22*cts,{rough:0.95});
    sph(g,0.62*cts,0xfbd7e6,0.1*cts,3.15*cts,0.15*cts,{rough:0.95});
    for(var cp=0;cp<7;cp++){var ca=cp/7*Math.PI*2;
      sph(g,0.07*cts,0xffffff,Math.sin(ca)*0.95*cts,2.35*cts+(cp%3)*0.28*cts,
        Math.cos(ca)*0.95*cts,{cast:false});}
  }else if(item.kind==='flowerbed'){
    box(g,w,0.3,d,0xb08968,0,0.15,0,{round:0.04,rough:0.9});
    box(g,w-0.16,0.1,d-0.16,0x6b4a32,0,0.32,0,{round:0.03,rough:0.95});
    var fbCols=[0xef8fb5,0xf6c453,0xef6f6c,0xffffff,0xb79ced];
    var fbn=Math.max(4,Math.round(w/0.34));
    for(var fbi=0;fbi<fbn;fbi++){
      var fbx=-w/2+0.24+(w-0.48)*(fbn===1?0.5:fbi/(fbn-1));
      var fbz=(fbi%2?1:-1)*Math.max(0,d/2-0.28);
      cyl(g,0.02,0.025,0.34,0x4e9678,fbx,0.52,fbz,{cast:false});
      sph(g,0.11,fbCols[fbi%fbCols.length],fbx,0.74,fbz,{cast:false,rough:0.85});
      sph(g,0.05,0xfff3d6,fbx,0.8,fbz+0.05,{cast:false});}
    sph(g,0.2,C.leaf2,-w/4,0.48,0,{sx:1.5,sy:0.55,sz:0.9,rough:0.95});
    sph(g,0.2,C.leaf,w/4,0.48,0,{sx:1.5,sy:0.55,sz:0.9,rough:0.95});
  }else if(item.kind==='telescope'){
    [[-0.34,0.24],[0.34,0.24],[0,-0.4]].forEach(function(tp){
      var tleg=cyl(g,0.03,0.035,1.18,0x9a6b4a,tp[0]/2,0.56,tp[1]/2,{rough:0.7});
      tleg.rotation.z=tp[0]*0.55;tleg.rotation.x=-tp[1]*0.55;});
    cyl(g,0.09,0.09,0.22,0x5b4636,0,1.16,0,{rough:0.5});
    var tube=cyl(g,0.11,0.145,1.1,0xfff3d6,0,1.42,-0.08,{rough:0.35,metal:0.35});
    tube.rotation.x=1.02;
    var tring=cyl(g,0.155,0.155,0.15,C.gold,0,1.7,-0.36,{metal:0.8,rough:0.3});
    tring.rotation.x=1.02;
    var teye=cyl(g,0.045,0.06,0.3,0x6b5138,0,1.18,0.24,{rough:0.5});
    teye.rotation.x=1.02;
  }else if(item.kind==='reception_counter'){
    box(g,w,1.02,d,0x4e9678,0,0.51,0,{round:0.04,rough:0.65});
    box(g,w+0.1,0.09,d+0.1,C.oak,0,1.07,0,{round:0.02,rough:0.5});
    box(g,w*0.82,0.62,0.04,0x63b18e,0,0.52,d/2+0.01,{cast:false,rough:0.65});
    var recTex=canvasTex(720,170,function(ctx,cw2,ch2){
      ctx.fillStyle='#fff8e7';rr(ctx,6,6,cw2-12,ch2-12,30);ctx.fill();
      ctx.fillStyle='#4e9678';ctx.textAlign='center';
      ctx.font='900 82px '+FONT;ctx.fillText('接待區',cw2/2,118);});
    var recSign2=new THREE.Mesh(new THREE.PlaneGeometry(Math.min(1.7,w*0.68),0.4),
      new THREE.MeshBasicMaterial({map:recTex.tex,transparent:true}));
    recSign2.position.set(0,0.56,d/2+0.045);g.add(recSign2);
    mug(g,-w/2+0.3,1.12,0,C.teal);
    sph(g,0.13,C.leaf2,w/2-0.3,1.3,0,{rough:0.9});
    cyl(g,0.11,0.09,0.18,0xe08a6d,w/2-0.3,1.2,0,{rough:0.8});
  }else if(item.kind==='task_board'){
    box(g,w,1.9,0.08,0x5b4636,0,1.45,0,{round:0.03,rough:0.6});
    box(g,w-0.14,1.72,0.03,0xfff8e7,0,1.45,0.05,{cast:false,rough:0.5});
    var tbTex=canvasTex(760,120,function(ctx,cw3,ch3){
      ctx.fillStyle='#5b4636';ctx.textAlign='center';
      ctx.font='900 68px '+FONT;ctx.fillText('共享任務板',cw3/2,86);});
    var tbHead=new THREE.Mesh(new THREE.PlaneGeometry(w*0.8,0.26),
      new THREE.MeshBasicMaterial({map:tbTex.tex,transparent:true}));
    tbHead.position.set(0,2.16,0.08);g.add(tbHead);
    var tbCols=[0x8ec9e8,0xf6c453,0x8fd07a];
    for(var tbc=0;tbc<3;tbc++){
      var tbx=-w/2+w*(tbc+0.5)/3;
      box(g,w/3-0.14,1.28,0.02,tbCols[tbc],tbx,1.28,0.07,{cast:false,rough:0.8});
      for(var tbr=0;tbr<3;tbr++)
        box(g,w/3-0.26,0.3,0.02,0xffffff,tbx,1.68-tbr*0.42,0.09,{cast:false,rough:0.9});}
    [-1,1].forEach(function(sx){
      box(g,0.09,0.62,0.09,0x9a7b5f,sx*(w/2-0.16),0.31,-0.08,{rough:0.6});});
  }else if(item.kind==='coffee_machine'){
    box(g,w,0.82,d,0x8a6f55,0,0.41,0,{round:0.03,rough:0.7});
    box(g,w+0.05,0.06,d+0.05,C.oak,0,0.85,0,{round:0.02,rough:0.5});
    box(g,w*0.72,0.62,d*0.78,0x3b4a5a,0,1.2,-0.04,{round:0.05,rough:0.4,metal:0.4});
    box(g,w*0.56,0.2,0.04,0xbfe9f7,0,1.38,d*0.36,{cast:false,rough:0.3});
    cyl(g,0.05,0.05,0.16,0xb9c9d4,-w*0.14,1.02,d*0.3,{metal:0.85,rough:0.25});
    mug(g,-w*0.14,0.88,d*0.3,C.red);
    sph(g,0.045,0x5dbb63,w*0.24,1.38,d*0.38,{cast:false});
    cyl(g,0.09,0.11,0.24,0xfff3d6,w*0.3,1.62,-0.04,{rough:0.6});
  }else if(item.kind==='microwave'){
    box(g,w,0.82,d,0xd8cfc0,0,0.41,0,{round:0.03,rough:0.7});
    box(g,w+0.05,0.06,d+0.05,C.oak,0,0.85,0,{round:0.02,rough:0.5});
    box(g,w*0.92,0.56,d*0.9,0xe8eef2,0,1.16,0,{round:0.05,rough:0.35,metal:0.25});
    box(g,w*0.6,0.4,0.03,0x2b2f36,-w*0.12,1.16,d*0.46,{cast:false,rough:0.3});
    box(g,w*0.5,0.3,0.02,0x7fd4f2,-w*0.12,1.16,d*0.48,{cast:false,rough:0.25});
    box(g,w*0.18,0.44,0.03,0xb9c9d4,w*0.34,1.16,d*0.46,{cast:false,rough:0.4});
    sph(g,0.04,C.red,w*0.34,1.3,d*0.49,{cast:false});
    sph(g,0.04,0x5dbb63,w*0.34,1.14,d*0.49,{cast:false});
  }else if(item.kind==='water_dispenser'){
    box(g,w,1.02,d,0xe8eef2,0,0.51,0,{round:0.05,rough:0.4});
    box(g,w*0.8,0.3,0.03,0xb9c9d4,0,0.72,d/2+0.01,{cast:false,rough:0.4});
    sph(g,0.045,C.red,-w*0.18,0.76,d/2+0.04,{cast:false});
    sph(g,0.045,0x5da8d8,w*0.18,0.76,d/2+0.04,{cast:false});
    var wbottle=cyl(g,w*0.36,w*0.4,0.56,0x7fc4e8,0,1.3,0,{rough:0.2,seg:20});
    wbottle.material=new THREE.MeshStandardMaterial({color:0x7fc4e8,
      roughness:0.2,transparent:true,opacity:0.8,
      emissive:0x2d7ea6,emissiveIntensity:0.3});
    cyl(g,w*0.14,w*0.14,0.1,0x5da8d8,0,1.62,0,{rough:0.4});
  }else if(item.kind==='snack_rack'){
    box(g,w,1.8,0.07,C.walnut,0,0.95,-d/2+0.04,{round:0.02,rough:0.65});
    var srCols=[0xf6c453,0xef8f6b,0x8fd07a,0x8ec9e8,0xf2b8c6,0xfff3d6];
    for(var srs=0;srs<4;srs++){
      var sry=0.32+srs*0.44;
      box(g,w-0.1,0.05,d-0.06,C.oak,0,sry,0.02,{rough:0.6});
      var srn=Math.max(3,Math.round(w/0.26));
      for(var sri=0;sri<srn;sri++)
        box(g,0.17,0.28,0.12,srCols[(sri+srs)%srCols.length],
          -w/2+0.2+(w-0.4)*(srn===1?0.5:sri/(srn-1)),sry+0.17,0.04,
          {round:0.02,rough:0.8});}
    [-1,1].forEach(function(sx){
      box(g,0.08,1.85,d,0x9a7b5f,sx*(w/2-0.04),0.93,0,{rough:0.65});});
  }else if(item.kind==='pendant_light'){
    cyl(g,0.018,0.018,1.35,0xb08968,0,3.55,0,{cast:false,rough:0.5});
    cyl(g,0.09,0.13,0.1,0x5b4636,0,4.18,0,{rough:0.5});
    var pshade=cyl(g,0.09,0.34,0.36,0x63b18e,0,2.72,0,{rough:0.45,metal:0.25,seg:24});
    pshade.material=new THREE.MeshStandardMaterial({color:0x63b18e,
      roughness:0.45,metalness:0.25,side:THREE.DoubleSide});
    var pbulb=sph(g,0.1,0xffe2ae,0,2.52,0,{cast:false});
    pbulb.material=new THREE.MeshBasicMaterial({color:0xffe2ae});
  }else if(item.kind==='sign'){
    [-1,1].forEach(function(sx){
      cyl(g,0.04,0.05,1.5,0x9a6b4a,sx*(w/2-0.18),0.75,0,{rough:0.7});});
    box(g,w,0.72,0.08,0x4e9678,0,1.62,0,{round:0.05,rough:0.6});
    var signTex2=canvasTex(760,300,function(ctx,cw4,ch4){
      ctx.fillStyle='#fff8e7';rr(ctx,10,10,cw4-20,ch4-20,42);ctx.fill();
      ctx.fillStyle='#4e9678';ctx.textAlign='center';
      ctx.font='900 104px '+FONT;
      ctx.fillText(String(item.label||'招牌').slice(0,6),cw4/2,ch4/2+38);});
    [0.05,-0.05].forEach(function(off,si){
      var sp2=new THREE.Mesh(new THREE.PlaneGeometry(w-0.14,0.58),
        new THREE.MeshBasicMaterial({map:signTex2.tex,transparent:true}));
      sp2.position.set(0,1.62,off);if(si)sp2.rotation.y=Math.PI;g.add(sp2);});
  }else if(item.kind==='workstation'){
    box(g,w,0.09,d*0.82,C.oak,0,0.8,-d*0.08,{round:0.03,rough:0.5});
    [[-1,-1],[1,-1],[-1,1],[1,1]].forEach(function(wp){
      box(g,0.08,0.78,0.08,0x9a7b5f,wp[0]*(w/2-0.12),0.39,
        -d*0.08+wp[1]*(d*0.34),{metal:0.5,rough:0.4});});
    box(g,Math.min(1.05,w*0.55),0.62,0.05,0x6b5138,-w*0.12,1.24,-d*0.34,{round:0.02});
    var wscr=box(g,Math.min(0.95,w*0.5),0.52,0.02,0xbfe9f7,-w*0.12,1.24,-d*0.34+0.04,{cast:false});
    wscr.material=new THREE.MeshStandardMaterial({color:0xbfe9f7,
      roughness:0.25,emissive:0x5da8d8,emissiveIntensity:0.55});
    box(g,0.68,0.035,0.24,0xe9e4d8,-w*0.12,0.87,0.02,{round:0.015});
    mug(g,w/2-0.24,0.85,0.02,C.teal);
    box(g,0.56,0.09,0.52,C.teal,0.1,0.52,d*0.34,{round:0.04,rough:0.85});
    var wback=box(g,0.54,0.68,0.09,C.teal,0.1,0.94,d*0.34+0.26,{round:0.04,rough:0.85});
    wback.rotation.x=0.1;
    cyl(g,0.04,0.04,0.46,0x9a7b5f,0.1,0.25,d*0.34,{metal:0.7,rough:0.35});
  }else if(item.kind==='floor_grass'){
    /* outdoor grass tile: checker greens, NOT an indoor floor */
    box(g,w,0.045,d,0x6fbf73,0,0.025,0,{cast:false,rough:0.95});
    var gnx=Math.max(1,Math.round(w/0.5)),gnz=Math.max(1,Math.round(d/0.5));
    for(var gx2=0;gx2<gnx;gx2++)for(var gz2=0;gz2<gnz;gz2++){
      if((gx2+gz2)%2)continue;
      box(g,w/gnx-0.02,0.052,d/gnz-0.02,0x8fd07a,
        -w/2+w*(gx2+0.5)/gnx,0.028,-d/2+d*(gz2+0.5)/gnz,{cast:false,rough:0.95});}
  }else if(item.kind==='floor_sand'){
    box(g,w,0.045,d,0xeed9a8,0,0.025,0,{cast:false,rough:0.95});
    var snx2=Math.max(1,Math.round(w/0.5)),snz2=Math.max(1,Math.round(d/0.5));
    for(var sx3=0;sx3<snx2;sx3++)for(var sz3=0;sz3<snz2;sz3++){
      if((sx3+sz3)%2)continue;
      box(g,w/snx2-0.02,0.052,d/snz2-0.02,0xf6e3b8,
        -w/2+w*(sx3+0.5)/snx2,0.028,-d/2+d*(sz3+0.5)/snz2,{cast:false,rough:0.95});}
  }else if(item.kind==='floor_concrete'){
    box(g,w,0.045,d,0xb9bcbe,0,0.025,0,{cast:false,rough:0.9});
    var cnx=Math.max(1,Math.round(w/1.0)),cnz=Math.max(1,Math.round(d/1.0));
    for(var cx2=0;cx2<cnx;cx2++)for(var cz2=0;cz2<cnz;cz2++)
      box(g,w/cnx-0.035,0.052,d/cnz-0.035,((cx2+cz2)%2)?0xc6c9cb:0xadb1b4,
        -w/2+w*(cx2+0.5)/cnx,0.028,-d/2+d*(cz2+0.5)/cnz,{cast:false,rough:0.9});
  }else if(item.kind==='floor_carpet'){
    box(g,w,0.045,d,0x7a9cc4,0,0.025,0,{cast:false,rough:0.98});
    var kpn=Math.max(1,Math.round(d/0.5));
    for(var kpi=0;kpi<kpn;kpi++)
      box(g,w-0.02,0.052,d/kpn-0.035,kpi%2?0x86a9cf:0x6f93bd,
        0,0.028,-d/2+d*(kpi+0.5)/kpn,{cast:false,rough:0.98});
  }else if(item.kind==='rug'){
    box(g,w,0.035,d,0xf2c4a0,0,0.02,0,{cast:false,rough:0.95});
    box(g,Math.max(0.2,w-0.5),0.04,Math.max(0.2,d-0.5),0xfbe3cb,0,0.025,0,
      {cast:false,rough:0.95});
  }
  return g;
}
function bmApplyToScene(){
  var seen={};
  bmItems.forEach(function(item){
    if(item.exist){
      var reg=bmRegistry[item.exist];if(!reg)return;
      reg.group.userData.bmItemId=item.id;
      ecsSyncBuildItem(item,reg.group,reg);
    }else{
      seen[item.id]=true;
      var sig=item.kind+'|'+item.w+'|'+item.d+'|'+item.label;
      var cur=bmAddedGroups[item.id];
      if(!cur||cur.sig!==sig){
        if(cur)office.remove(cur.group);
        var grp=bmBuildAdded(item);office.add(grp);
        cur=bmAddedGroups[item.id]={group:grp,sig:sig};
      }
      cur.group.userData.bmItemId=item.id;
      ecsSyncBuildItem(item,cur.group,null);
    }
  });
  var liveIds={};
  bmItems.forEach(function(item){liveIds[item.id]=true;});
  ecsPruneBuildItems(liveIds);
  ecsWorld.runSystem('build-transform');
  Object.keys(bmAddedGroups).forEach(function(id){
    if(!seen[id]){office.remove(bmAddedGroups[id].group);delete bmAddedGroups[id];}
  });
  bmSyncHitPlanes();bmSyncSelection();bmSyncGridMode();
  if(typeof refreshZoneRoomButtons==='function')refreshZoneRoomButtons();
  if(typeof charLayoutChangedSoon==='function')charLayoutChangedSoon();
  renderer.shadowMap.needsUpdate=true;
}

/* --- direct 3D editor ---
   建造 enters build mode in the scene itself (no floor-plan overlay):
   a 0.5m grid appears on the plate, tapping a room/piece selects it
   (yellow footprint + centre disc + four edge arrows), dragging the
   piece moves it cell by cell, dragging an edge arrow resizes it
   with the opposite edge fixed. Dragging empty floor still orbits
   the camera; pinch/wheel still zooms. */
var bmOpen=false,bmDrag=null,bmEmptyDown=null;
var bmGridGroup=new THREE.Group();bmGridGroup.visible=false;scene.add(bmGridGroup);
var bmGridWithFloor=new THREE.Group(),bmGridNoFloor=new THREE.Group();
bmGridGroup.add(bmGridWithFloor);bmGridGroup.add(bmGridNoFloor);
(function bmBuildGrid(){
  /* rectangular land grid: x,z in [-70,70] (140x140m), clipped at the wavy
     shoreline so no line is ever drawn over the sea.
     Two variants, toggled by bmSyncGridMode():
       with floor  — plate lines sit at floor height in brown (y 0.06),
        no floor   — the whole land grid hugs the grass in white (y -0.54),
                     so nothing floats when the 地板 slab is hidden. */
  var HALF=BM_MAP_R;
  function landMin(x){return islandZmin(x)+0.6;}
  function build(target,mode){
    function lines(step,opacity){
      var platePts=[],outPts=[];
      function seg(vertical,at,a,b){
        if(b-a<0.01)return;
        var mid=(a+b)/2;
        var onPlate=mode==='floor'&&(vertical
          ?(Math.abs(at)<=PLATE_HW&&Math.abs(mid)<=PLATE_HD)
          :(Math.abs(mid)<=PLATE_HW&&Math.abs(at)<=PLATE_HD));
        var y=onPlate?0.06:-0.54,pts=onPlate?platePts:outPts;
        if(vertical)pts.push(at,y,a,at,y,b);
        else pts.push(a,y,at,b,y,at);
      }
      function range(vertical,at,a,b){
        if(b-a<0.01)return;
        var cuts=[a,b];
        if(mode==='floor'&&vertical&&Math.abs(at)<=PLATE_HW){
          if(-PLATE_HD>a&&-PLATE_HD<b)cuts.push(-PLATE_HD);
          if(PLATE_HD>a&&PLATE_HD<b)cuts.push(PLATE_HD);
        }else if(mode==='floor'&&!vertical&&Math.abs(at)<=PLATE_HD){
          if(-PLATE_HW>a&&-PLATE_HW<b)cuts.push(-PLATE_HW);
          if(PLATE_HW>a&&PLATE_HW<b)cuts.push(PLATE_HW);
        }
        cuts.sort(function(p,q){return p-q;});
        for(var i=0;i+1<cuts.length;i++)seg(vertical,at,cuts[i],cuts[i+1]);
      }
      for(var x=-HALF;x<=HALF+0.001;x+=step){
        var at=Math.round(x*2)/2;
        var z0=Math.max(-HALF,landMin(at));
        if(z0<HALF)range(true,at,z0,HALF);
      }
      for(var z=-HALF;z<=HALF+0.001;z+=step){
        var az=Math.round(z*2)/2;
        var runStart=null;
        for(var sx=-HALF;sx<=HALF;sx+=1){
          var ok=az>landMin(sx);
          if(ok&&runStart===null)runStart=sx;
          if(!ok&&runStart!==null){range(false,az,runStart,sx);runStart=null;}
        }
        if(runStart!==null)range(false,az,runStart,HALF);
      }
      [[platePts,0x8a6a48],[outPts,0xffffff]].forEach(function(pair){
        if(!pair[0].length)return;
        var geo=new THREE.BufferGeometry();
        geo.setAttribute('position',new THREE.Float32BufferAttribute(pair[0],3));
        var segm=new THREE.LineSegments(geo,new THREE.LineBasicMaterial({
          color:pair[1],transparent:true,opacity:opacity,depthWrite:false,fog:false}));
        segm.renderOrder=3;target.add(segm);
      });
    }
    lines(BM_CELL,0.16); /* every cell: 0.5m */
    lines(1,0.34);       /* every metre, stronger */
  }
  build(bmGridWithFloor,'floor');
  build(bmGridNoFloor,'none');
})();
function bmFloorVisible(){
  for(var i=0;i<bmItems.length;i++){
    var it=bmItems[i];
    if(!it.hidden&&it.exist==='prop1')return true;
  }
  return false;
}
function bmSyncGridMode(){
  var f=bmFloorVisible();
  bmGridWithFloor.visible=f;
  bmGridNoFloor.visible=!f;
}
var bmHitGroup=new THREE.Group();bmHitGroup.visible=false;scene.add(bmHitGroup);
var bmHitPlanes={},bmHandleHits=[];
var bmUnitPlane=new THREE.PlaneGeometry(1,1);bmUnitPlane.rotateX(-Math.PI/2);
var bmHitMat=new THREE.MeshBasicMaterial({transparent:true,opacity:0,depthWrite:false});
function bmSyncHitPlanes(){
  if(!bmHitGroup)return;
  var seen={};
  bmItems.forEach(function(item){
    if(item.hidden)return;
    seen[item.id]=true;
    var plane=bmHitPlanes[item.id];
    if(!plane){
      plane=new THREE.Mesh(bmUnitPlane,bmHitMat);
      plane.userData.bmItemId=item.id;
      bmHitPlanes[item.id]=plane;bmHitGroup.add(plane);
    }
    plane.position.set(item.x,0.045+bmGroundY(item.x,item.z),item.z);
    plane.rotation.y=item.rot*Math.PI/180;
    plane.scale.set(item.w,1,item.d);
  });
  Object.keys(bmHitPlanes).forEach(function(id){
    if(!seen[id]){bmHitGroup.remove(bmHitPlanes[id]);delete bmHitPlanes[id];}
  });
}
var bmSelGroup=new THREE.Group();bmSelGroup.visible=false;scene.add(bmSelGroup);
var bmUnitBox=new THREE.BoxGeometry(1,1,1);
var bmFillMat=new THREE.MeshBasicMaterial({color:0xf6c453,transparent:true,
  opacity:0.2,depthWrite:false,depthTest:false});
var bmEdgeMat=new THREE.MeshBasicMaterial({color:0xf6c453,depthTest:false});
var bmDarkMat=new THREE.MeshBasicMaterial({color:0x111111,depthTest:false});
var bmWhiteMat=new THREE.MeshBasicMaterial({color:0xffffff,depthTest:false});
function bmSelBox(sx,sy,sz,x,y,z,mat){
  var m=new THREE.Mesh(bmUnitBox,mat||bmEdgeMat);
  m.scale.set(sx,sy,sz);m.position.set(x,y,z);m.renderOrder=6;
  bmSelGroup.add(m);return m;
}
function bmSyncSelection(){
  if(!bmSelGroup)return;
  while(bmSelGroup.children.length)bmSelGroup.remove(bmSelGroup.children[0]);
  bmHandleHits=[];
  var item=bmOpen?bmSelected():null;
  bmSelGroup.visible=!!item;
  if(!item)return;
  bmSelGroup.position.set(item.x,bmGroundY(item.x,item.z),item.z);
  bmSelGroup.rotation.y=item.rot*Math.PI/180;
  var fill=new THREE.Mesh(bmUnitPlane,bmFillMat);
  fill.scale.set(item.w,1,item.d);fill.position.y=0.075;fill.renderOrder=4;
  bmSelGroup.add(fill);
  /* footprint outline */
  bmSelBox(item.w,0.07,0.11,0,0.09,-item.d/2);
  bmSelBox(item.w,0.07,0.11,0,0.09,item.d/2);
  bmSelBox(0.11,0.07,item.d,-item.w/2,0.09,0);
  bmSelBox(0.11,0.07,item.d,item.w/2,0.09,0);
  [[-1,-1],[1,-1],[-1,1],[1,1]].forEach(function(p){
    var c=new THREE.Mesh(new THREE.SphereGeometry(0.1,14,10),bmDarkMat);
    c.position.set(p[0]*item.w/2,0.1,p[1]*item.d/2);c.renderOrder=6;
    bmSelGroup.add(c);
  });
  /* centre disc: drag here (or anywhere on the piece) to move */
  var disc=new THREE.Mesh(new THREE.CylinderGeometry(0.3,0.3,0.06,28),bmEdgeMat);
  disc.position.y=0.11;disc.renderOrder=6;bmSelGroup.add(disc);
  var dot=new THREE.Mesh(new THREE.CylinderGeometry(0.13,0.13,0.08,20),bmDarkMat);
  dot.position.y=0.12;dot.renderOrder=6;bmSelGroup.add(dot);
  /* four edge arrows: drag to resize, opposite edge stays put.
     Rooms only — furniture keeps a fixed size. */
  if(item.kind==='room'){
    var dirs=[
      {dir:'east',x:item.w/2+0.45,z:0,ry:0},
      {dir:'west',x:-item.w/2-0.45,z:0,ry:Math.PI},
      {dir:'south',x:0,z:item.d/2+0.45,ry:-Math.PI/2},
      {dir:'north',x:0,z:-item.d/2-0.45,ry:Math.PI/2}
    ];
    dirs.forEach(function(h){
      var g=new THREE.Group();g.position.set(h.x,0.34,h.z);g.rotation.y=h.ry;
      var ball=new THREE.Mesh(new THREE.SphereGeometry(0.3,20,14),bmWhiteMat);
      ball.renderOrder=7;g.add(ball);
      var ring=new THREE.Mesh(new THREE.TorusGeometry(0.3,0.045,10,28),bmDarkMat);
      ring.renderOrder=7;g.add(ring);
      var coneGeo=new THREE.ConeGeometry(0.2,0.52,18);coneGeo.rotateZ(-Math.PI/2);
      var cone=new THREE.Mesh(coneGeo,bmEdgeMat);
      cone.position.x=0.42;cone.renderOrder=7;g.add(cone);
      var hit=new THREE.Mesh(new THREE.SphereGeometry(isCoarse?1.05:0.6,12,8),bmHitMat);
      hit.userData.bmHandle=h.dir;hit.userData.bmItemId=item.id;g.add(hit);
      bmHandleHits.push(hit);
      bmSelGroup.add(g);
    });
  }
}

/* --- build HUD (toolbar over the scene, scene stays visible) --- */
var bmHud=document.createElement('div');
bmHud.id='buildHud';
bmHud.setAttribute('role','region');
bmHud.setAttribute('aria-label','建造模式');
bmHud.innerHTML=
  '<div class="bmTop">'
  +'<div class="bmCard bmTitleCard"><h2>建造模式</h2>'
  +'<p id="bmSaveLine" role="status"></p>'
  +'<div class="bmMiniRow">'
  +'<button type="button" id="bmUndo" aria-label="復原上一步建造改動" disabled>↩ 復原</button>'
  +'<button type="button" id="bmRedo" aria-label="重做建造改動" disabled>↪ 重做</button>'
  +'<button type="button" id="bmTopDown" aria-label="切換俯視平面圖" aria-pressed="false">俯視平面</button>'
  +'<button type="button" id="bmScenes">場景</button>'
  +'<button type="button" id="bmRevert">取消改動</button>'
  +'<button type="button" id="bmReset">還原預設</button>'
  +'<button type="button" id="bmDeleteAll" class="bmDelAll">刪全部</button>'
  +'</div></div>'
  +'<div class="bmActions">'
  +'<button type="button" id="bmSave">套用場景</button>'
  +'<button type="button" id="bmDone">退出</button>'
  +'</div></div>'
  +'<div id="bmPlanCompass" aria-hidden="true">海 →</div>'
  +'<div class="bmBottom">'
  +'<div id="bmSel"></div>'
  +'<div id="bmCatalogBar" aria-label="建造目錄">'
  +'<button type="button" id="bmSheetHandle" aria-label="拖動目錄：向上展開，向下收起">'
  +'<span aria-hidden="true"></span></button>'
  +'<div id="bmCatHead">'
  +'<div id="bmTabs" role="tablist" aria-label="建造分類"></div>'
  +'<input id="bmSearch" type="search" placeholder="搜尋目錄" aria-label="搜尋建造目錄">'
  +'<button type="button" id="bmCatToggle" aria-expanded="false" aria-label="展開建造目錄">展開 ▴</button>'
  +'</div>'
  +'<div id="bmCatalogWrap"><div id="bmCatalog" aria-label="建造預覽卡"></div></div>'
  +'<div id="bmNoResult" role="status" style="display:none">搵唔到</div>'
  +'</div>'
  +'</div>';
document.body.appendChild(bmHud);
var bmSelEl=bmHud.querySelector('#bmSel'),
    bmSaveLineEl=bmHud.querySelector('#bmSaveLine');
/* Mobile sliding build components (2026-12-29): the catalogue is a
   bottom sheet with three snap points — collapsed (drag handle +
   category row only, the default), half (one horizontal card row)
   and expanded (scrolling card grid). Drag the handle, tap it, or
   use the toggle to move between snaps; picking a card or selecting
   a piece slides it back down. The selection bar likewise slides in
   only while a piece/ghost is active (see bmRenderSel + office.css)
   and swiping it down dismisses the selection. Desktop keeps its
   LifeAfter side catalogue; these states only restyle touch layouts. */
var bmCatOpen=false,bmSelCollapsed=false,bmSheetState='collapsed',
    bmPlanRotated=false;
function bmSheetSet(state){
  bmSheetState=state;
  bmCatOpen=state!=='collapsed';
  document.body.classList.remove('bm-cat-open','bm-sheet-collapsed',
    'bm-sheet-half','bm-sheet-expanded');
  document.body.classList.add('bm-sheet-'+state);
  var wrap=bmHud.querySelector('#bmCatalogWrap');
  if(wrap)wrap.style.height='';
  var t=bmHud.querySelector('#bmCatToggle');
  if(t){
    t.textContent=state==='collapsed'?'展開 ▴'
      :state==='half'?'更多 ▴':'收起 ▾';
    t.setAttribute('aria-expanded',bmCatOpen?'true':'false');
    t.setAttribute('aria-label',state==='collapsed'?'展開建造目錄'
      :state==='half'?'展開全部建造目錄':'收起建造目錄');
  }
}
function bmCatSetOpen(open){bmSheetSet(open?'expanded':'collapsed');}
function bmSheetCycle(){
  bmSheetSet(bmSheetState==='collapsed'?'half'
    :bmSheetState==='half'?'expanded':'collapsed');
}
(function bmSheetDrawer(){
  var t=bmHud.querySelector('#bmCatToggle');
  if(t)t.addEventListener('click',bmSheetCycle);
  var handle=bmHud.querySelector('#bmSheetHandle');
  var wrap=bmHud.querySelector('#bmCatalogWrap');
  if(!handle||!wrap)return;
  var drag=null,suppressClick=false;
  handle.addEventListener('pointerdown',function(e){
    if(bmIsDesktop())return;
    drag={id:e.pointerId,y:e.clientY,
      h:wrap.getBoundingClientRect().height,moved:false};
    document.body.classList.add('bm-sheet-dragging');
    wrap.style.height=drag.h+'px';
    try{handle.setPointerCapture(e.pointerId);}catch(err){}
    e.preventDefault();
  });
  handle.addEventListener('pointermove',function(e){
    if(!drag||e.pointerId!==drag.id)return;
    var dy=e.clientY-drag.y;
    if(Math.abs(dy)>6)drag.moved=true;
    var maxH=Math.min(innerHeight*0.52,460);
    wrap.style.height=Math.max(0,Math.min(maxH,drag.h-dy))+'px';
  });
  function endDrag(e){
    if(!drag||e.pointerId!==drag.id)return;
    var h=wrap.getBoundingClientRect().height;
    suppressClick=drag.moved;
    drag=null;
    document.body.classList.remove('bm-sheet-dragging');
    /* snap to the nearest resting point */
    bmSheetSet(h<44?'collapsed':h<190?'half':'expanded');
  }
  handle.addEventListener('pointerup',endDrag);
  handle.addEventListener('pointercancel',endDrag);
  handle.addEventListener('click',function(){
    if(suppressClick){suppressClick=false;return;}
    bmSheetCycle();
  });
  bmSheetSet('collapsed');
})();
/* Swipe the selection bar down to dismiss it (ghost cancels, piece
   deselects). Dragging starts from the handle / bar background so the
   horizontally scrolling control row and its buttons stay usable. */
function bmSelDismiss(){
  if(typeof bmGhost!=='undefined'&&bmGhost){bmGhostEnd();return;}
  if(bmSelectedId){bmSelectedId=null;bmSyncSelection();bmRenderSel();}
}
(function bmSelSwipe(){
  var drag=null;
  bmSelEl.addEventListener('pointerdown',function(e){
    if(bmIsDesktop())return;
    if(e.target.closest&&e.target.closest('button,input'))return;
    drag={id:e.pointerId,y:e.clientY,dy:0};
    bmSelEl.classList.add('bm-sel-dragging');
    try{bmSelEl.setPointerCapture(e.pointerId);}catch(err){}
  });
  bmSelEl.addEventListener('pointermove',function(e){
    if(!drag||e.pointerId!==drag.id)return;
    drag.dy=Math.max(0,e.clientY-drag.y);
    bmSelEl.style.transform='translateY('+drag.dy+'px)';
    bmSelEl.style.opacity=String(Math.max(0.3,1-drag.dy/170));
  });
  function endDrag(e){
    if(!drag||e.pointerId!==drag.id)return;
    var dy=drag.dy;drag=null;
    bmSelEl.classList.remove('bm-sel-dragging');
    bmSelEl.style.transform='';bmSelEl.style.opacity='';
    if(dy>56)bmSelDismiss();
  }
  bmSelEl.addEventListener('pointerup',endDrag);
  bmSelEl.addEventListener('pointercancel',endDrag);
})();
/* Animal-Crossing style bottom catalog: 全部 default tab + clear
   categories with counts + search across every kind, horizontally
   scrolling preview cards (thumbnails are runtime snapshots of the
   actual 3D piece, rendered lazily and cached). Searching ignores
   the active tab so piano/tree/pillar/floors are findable without
   switching tabs first. */
var bmCatalogEl=bmHud.querySelector('#bmCatalog'),
    bmTabsEl=bmHud.querySelector('#bmTabs'),
    bmSearchEl=bmHud.querySelector('#bmSearch'),
    bmNoResultEl=bmHud.querySelector('#bmNoResult');
var BM_TABS=['全部','最近','常用','結構','地板','辦公','生活','戶外','佈置'],
    bmTab='全部',bmCatalogPick=null,bmSearch='';
var bmTabBtns={},bmCards=[];
/* 最近使用 + 常用 (favourites): per-device, stored in localStorage so
   the phone keeps its own shortcuts; never touches the saved scene. */
function bmLoadKindList(key){
  try{
    var v=JSON.parse(localStorage.getItem(key)||'[]');
    return Array.isArray(v)?v.filter(function(k){return !!BM_KINDS[k];}):[];
  }catch(e){return [];}
}
var bmRecent=bmLoadKindList('bm-recent-kinds'),
    bmFavs=bmLoadKindList('bm-fav-kinds');
function bmSaveKindLists(){
  try{
    localStorage.setItem('bm-recent-kinds',JSON.stringify(bmRecent.slice(0,12)));
    localStorage.setItem('bm-fav-kinds',JSON.stringify(bmFavs));
  }catch(e){}
}
function bmNoteRecent(kind){
  bmRecent=[kind].concat(bmRecent.filter(function(k){return k!==kind;}))
    .slice(0,12);
  bmSaveKindLists();
}
function bmToggleFav(kind){
  if(bmFavs.indexOf(kind)>=0)
    bmFavs=bmFavs.filter(function(k){return k!==kind;});
  else bmFavs=[kind].concat(bmFavs);
  bmSaveKindLists();bmRefreshCatalog();
}
function bmTabCount(tab){
  if(tab==='全部')return Object.keys(BM_KINDS).length;
  if(tab==='最近')return bmRecent.length;
  if(tab==='常用')return bmFavs.length;
  return Object.keys(BM_KINDS).filter(function(k){
    return BM_KINDS[k].cat===tab;}).length;
}
function bmRefreshCatalog(){
  /* empty 最近/常用 tabs are hidden outright (no empty-state text);
     if the active tab just emptied, fall back to 全部 */
  if((bmTab==='最近'&&!bmRecent.length)
    ||(bmTab==='常用'&&!bmFavs.length))bmTab='全部';
  BM_TABS.forEach(function(tab){
    if(!bmTabBtns[tab])return;
    bmTabBtns[tab].style.display=
      ((tab==='最近'&&!bmRecent.length)
        ||(tab==='常用'&&!bmFavs.length))?'none':'';
    bmTabBtns[tab].textContent=tab+' '+bmTabCount(tab);
    bmTabBtns[tab].setAttribute('aria-label',
      '建造分類：'+tab+'，共 '+bmTabCount(tab)+' 種');
    bmTabBtns[tab].classList.toggle('on',bmTab===tab&&!bmSearch);
    bmTabBtns[tab].setAttribute('aria-selected',
      bmTab===tab&&!bmSearch?'true':'false');
  });
  var shown=0;
  bmCards.forEach(function(c){
    var ok=bmSearch?c.search.indexOf(bmSearch)>=0
      :bmTab==='全部'?true
      :bmTab==='最近'?bmRecent.indexOf(c.kind)>=0
      :bmTab==='常用'?bmFavs.indexOf(c.kind)>=0
      :c.cat===bmTab;
    c.el.style.display=ok?'':'none';
    /* 最近/常用 keep their own order (newest first) */
    c.el.style.order=bmTab==='最近'?String(bmRecent.indexOf(c.kind))
      :bmTab==='常用'?String(bmFavs.indexOf(c.kind)):'';
    if(ok)shown++;
    c.el.classList.toggle('on',c.kind===bmCatalogPick);
    if(c.favEl){
      var fav=bmFavs.indexOf(c.kind)>=0;
      c.favEl.textContent=fav?'★':'☆';
      c.favEl.classList.toggle('on',fav);
      c.favEl.setAttribute('aria-label',
        (fav?'移出常用：':'加入常用：')+BM_KINDS[c.kind].label);
      c.favEl.setAttribute('aria-pressed',fav?'true':'false');
    }
  });
  if(bmNoResultEl){
    /* only a fruitless desktop search says so; empty 最近/常用
       tabs are hidden above, never explained with a message */
    var showEmpty=!shown&&!!bmSearch;
    bmNoResultEl.style.display=showEmpty?'':'none';
    if(showEmpty)bmNoResultEl.textContent='搵唔到';
  }
  bmCatalogEl.scrollLeft=0;
}
(function bmCatalog(){
  BM_TABS.forEach(function(tab){
    var count=bmTabCount(tab);
    var b=document.createElement('button');
    b.type='button';b.textContent=tab+' '+count;
    b.setAttribute('role','tab');
    b.setAttribute('aria-label','建造分類：'+tab+'，共 '+count+' 種');
    b.addEventListener('click',function(){
      bmTab=tab;bmSearch='';if(bmSearchEl)bmSearchEl.value='';
      bmRefreshCatalog();
      /* tapping a category slides the sheet up to the card row */
      if(bmSheetState==='collapsed')bmSheetSet('half');});
    bmTabsEl.appendChild(b);bmTabBtns[tab]=b;
  });
  if(bmSearchEl){
    bmSearchEl.addEventListener('focus',function(){
      if(bmSheetState==='collapsed')bmSheetSet('half');});
    bmSearchEl.addEventListener('input',function(){
      bmSearch=bmSearchEl.value.trim().toLowerCase();bmRefreshCatalog();
      if(bmSheetState==='collapsed')bmSheetSet('half');
    });
  }
  Object.keys(BM_KINDS).forEach(function(kind){
    var spec=BM_KINDS[kind];
    var badge=Math.round(spec.w/BM_CELL)+'×'+Math.round(spec.d/BM_CELL);
    var b=document.createElement('button');
    b.type='button';b.className='bmCatCard';
    b.dataset.kind=kind;b.dataset.cat=spec.cat;
    b.title=spec.label+' · '+badge+' 格';
    b.setAttribute('aria-label','預覽'+spec.label+'（'+spec.cat+'，'+badge+' 格），拖好位置再撳確認放置');
    b.innerHTML='<span class="bmThumb"><img data-thumb="'+kind+'" alt="" style="display:none"></span>'
      +'<span class="bmBadge">'+badge+'</span>'
      +'<span class="bmFav" role="button" tabindex="0" aria-pressed="false">☆</span>'
      +'<span class="bmCname">'+spec.label.replace('新','')+'</span>';
    b.addEventListener('click',function(){bmGhostStart(kind);});
    var favEl=b.querySelector('.bmFav');
    favEl.addEventListener('click',function(e){
      e.stopPropagation();bmToggleFav(kind);});
    favEl.addEventListener('keydown',function(e){
      if(e.key==='Enter'||e.key===' '){
        e.preventDefault();e.stopPropagation();bmToggleFav(kind);}});
    bmCatalogEl.appendChild(b);
    bmCards.push({el:b,kind:kind,cat:spec.cat,favEl:favEl,
      search:(spec.label+' '+kind+' '+spec.cat).toLowerCase()});
  });
  bmRefreshCatalog();
})();
var bmThumbCache={},bmThumbRenderer=null,bmThumbScene=null,
    bmThumbCam=null,bmThumbGround=null;
function bmItemThumbnail(kind){
  if(bmThumbCache[kind])return bmThumbCache[kind];
  try{
    if(!bmThumbRenderer){
      bmThumbRenderer=new THREE.WebGLRenderer({antialias:true,alpha:true,
        preserveDrawingBuffer:true});
      bmThumbRenderer.setSize(192,160);
      bmThumbRenderer.outputColorSpace=THREE.SRGBColorSpace;
      bmThumbRenderer.toneMapping=THREE.ACESFilmicToneMapping;
      bmThumbRenderer.toneMappingExposure=1.12;
      bmThumbScene=new THREE.Scene();
      bmThumbScene.add(new THREE.HemisphereLight(0xfff6dd,0xa8d08d,1.05));
      var dl=new THREE.DirectionalLight(0xfff3d0,2.1);
      dl.position.set(-3,6,4);bmThumbScene.add(dl);
      var fl=new THREE.DirectionalLight(0xd8f2ff,0.55);
      fl.position.set(4,3,5);bmThumbScene.add(fl);
      bmThumbGround=new THREE.Mesh(new THREE.CircleGeometry(1,36),
        new THREE.MeshStandardMaterial({color:0xf3e8cd,roughness:0.95}));
      bmThumbGround.rotation.x=-Math.PI/2;bmThumbGround.position.y=-0.012;
      bmThumbScene.add(bmThumbGround);
      bmThumbCam=new THREE.PerspectiveCamera(38,192/160,0.1,60);
    }
    var spec=BM_KINDS[kind];
    var mesh=bmBuildAdded({id:'thumb-'+kind,kind:kind,label:spec.label,
      x:0,z:0,w:spec.w,d:spec.d,rot:0,exist:null,hidden:false});
    mesh.position.set(0,0,0);mesh.rotation.y=-0.62;
    bmThumbScene.add(mesh);
    var bb=new THREE.Box3().setFromObject(mesh);
    var size=new THREE.Vector3(),center=new THREE.Vector3();
    bb.getSize(size);bb.getCenter(center);
    var radius=Math.max(size.x,size.y,size.z,0.6);
    bmThumbGround.scale.setScalar(Math.max(size.x,size.z)*0.72+0.35);
    var dist=radius*2.35+1.1;
    bmThumbCam.position.set(center.x+dist*0.52,center.y+dist*0.55,
      center.z+dist*0.85);
    bmThumbCam.lookAt(center.x,center.y*0.92,center.z);
    bmThumbRenderer.render(bmThumbScene,bmThumbCam);
    var url=bmThumbRenderer.domElement.toDataURL('image/png');
    bmThumbScene.remove(mesh);
    mesh.traverse(function(n){if(n.geometry)n.geometry.dispose();});
    bmThumbCache[kind]=url;
    return url;
  }catch(e){return '';}
}
var bmThumbsQueued=false;
function bmEnsureThumbs(){
  /* one thumbnail per tick so entering build mode never freezes */
  if(bmThumbsQueued)return Object.keys(bmThumbCache).length;
  var pending=Object.keys(BM_KINDS).filter(function(k){
    return !bmThumbCache[k];});
  if(!pending.length)return Object.keys(bmThumbCache).length;
  bmThumbsQueued=true;
  (function next(){
    var kind=pending.shift();
    if(!kind){bmThumbsQueued=false;return;}
    var url=bmItemThumbnail(kind);
    if(url)bmCatalogEl.querySelectorAll('img[data-thumb="'+kind+'"]')
      .forEach(function(img){img.src=url;img.style.display='';});
    setTimeout(next,0);
  })();
  return Object.keys(bmThumbCache).length;
}
window.__officeCatalogThumbs=function(){
  return{count:Object.keys(bmThumbCache).length,tab:bmTab,
    cards:bmCards.length};
};
function bmSelected(){
  return bmItems.find(function(i){return i.id===bmSelectedId;})||null;
}
function bmMarkDirty(){bmDirty=true;bmUpdateSaveLine();}
function bmUpdateSaveLine(msg){
  document.body.classList.toggle('bm-dirty',!!bmDirty);
  if(!bmSaveLineEl)return;
  if(msg){bmSaveLineEl.textContent=msg;return;}
  var sceneName=typeof officeSceneName==='function'?officeSceneName():'';
  if(bmDirty)bmSaveLineEl.textContent='未儲存';
  else if(bmSavedAt){
    var d=new Date(bmSavedAt);
    bmSaveLineEl.textContent=(sceneName?sceneName+' · ':'')
      +'已儲存 '+pad2(d.getHours())+':'+pad2(d.getMinutes());
  }else bmSaveLineEl.textContent=sceneName;
}
/* --- undo / redo: full-layout snapshots taken BEFORE each edit, so
   復原 always lands on the exact previous arrangement (positions,
   sizes, rotations, deletions, duplicates). Capped at 50 steps;
   cleared when a scene is applied/reverted from the server. --- */
var bmUndoStack=[],bmRedoStack=[];
function bmStateSnap(){
  return JSON.stringify({items:bmItems,sel:bmSelectedId});
}
function bmSyncHistoryBtns(){
  var u=bmHud.querySelector('#bmUndo'),r=bmHud.querySelector('#bmRedo');
  if(u)u.disabled=!bmUndoStack.length;
  if(r)r.disabled=!bmRedoStack.length;
}
function bmPushHistory(beforeSnap){
  bmUndoStack.push(beforeSnap||bmStateSnap());
  if(bmUndoStack.length>50)bmUndoStack.shift();
  bmRedoStack=[];bmSyncHistoryBtns();
}
function bmRestoreSnap(snap){
  var s=JSON.parse(snap);
  bmItems=s.items;bmSelectedId=s.sel;
  if(bmSelectedId&&!bmSelected())bmSelectedId=null;
  bmDirty=JSON.stringify(bmItems)!==bmSavedSnapshot;
  bmApplyToScene();bmRenderSel();bmUpdateSaveLine();bmSyncHistoryBtns();
  if(typeof charLayoutChangedSoon==='function')charLayoutChangedSoon();
}
function bmUndo(){
  if(!bmUndoStack.length)return;
  bmRedoStack.push(bmStateSnap());
  bmRestoreSnap(bmUndoStack.pop());
}
function bmRedo(){
  if(!bmRedoStack.length)return;
  bmUndoStack.push(bmStateSnap());
  bmRestoreSnap(bmRedoStack.pop());
}
function bmClearHistory(){
  bmUndoStack=[];bmRedoStack=[];bmSyncHistoryBtns();
}
/* --- placement reason: WHY a spot is invalid, in words, not just red.
   Checked in the order a person would fix them: out of bounds →
   blocks a doorway → overlaps something → needs floor. --- */
function bmOverlapOther(item,ignoreIds){
  var found=null;
  bmItems.forEach(function(o){
    if(found||o===item||o.hidden)return;
    if(ignoreIds&&ignoreIds[o.id])return;
    if(bmIsFloorKind(item.kind)){
      if(bmIsFloorKind(o.kind)&&bmRectOverlap(item,o))found=o;
      return;
    }
    if(BM_NONSOLID[item.kind]||BM_NONSOLID[o.kind])return;
    if((item.kind==='room')!==(o.kind==='room'))return;
    if((item.kind==='door'&&o.kind==='doorwall')
      ||(item.kind==='doorwall'&&o.kind==='door'))return;
    if(!bmRectOverlap(item,o))return;
    if(BM_FINE[item.kind]&&BM_FINE[o.kind]
      &&bmOverlapArea(item,o)<=0.12)return;
    found=o;
  });
  return found;
}
function bmPlacementReason(item,ignoreIds){
  var lim=BM_MAP_R-0.5,corners=bmRectCorners(item);
  for(var i=0;i<corners.length;i++){
    var cx=corners[i][0],cz=corners[i][1];
    if(Math.abs(cx)>lim||cz>lim||cz<islandZmin(cx)+0.8)
      return '超出範圍';
  }
  if(item.kind!=='door'&&!BM_NONSOLID[item.kind]){
    var doorBlock=null;
    bmItems.forEach(function(o){
      if(doorBlock||o===item||o.hidden||o.kind!=='door')return;
      if(ignoreIds&&ignoreIds[o.id])return;
      /* door footprint padded a touch: standing in the swing/path
         of the doorway counts as blocking it */
      var padded={x:o.x,z:o.z,w:o.w+0.5,d:o.d+0.5,rot:o.rot};
      if(bmRectOverlap(item,padded))doorBlock=o;
    });
    if(doorBlock)return '擋住門口';
  }
  var other=bmOverlapOther(item,ignoreIds);
  if(other)return '重疊';
  if(!bmFloorOK(item))return '要地板';
  return '';
}
function bmSizeText(item){
  return item.w.toFixed(2).replace(/\.?0+$/,'')+' × '
    +item.d.toFixed(2).replace(/\.?0+$/,'')+' 米';
}
function bmSelToggleHtml(){
  /* No ▼ dismiss chevron (Vivy 2026-12-29: 改細控制簇): tapping
     blank ground deselects, ✕ cancels a ghost. The row holds a tiny
     name label above a compact bottom-right cluster on mobile —
     tight cross D-pad with the action buttons in a vertical column
     immediately to its right. The cluster wrappers are
     display:contents on desktop, so its bar is unchanged. */
  return '<div class="bmSelRow">';
}
function bmWireSelToggle(){
  bmSelCollapsed=false;
  document.body.classList.remove('bm-sel-collapsed');
}
/* nudge arrows follow the SCREEN: in the rotated portrait plan
   (west up, sea right) screen-up is world -x, screen-right is -z */
function bmNudgeDirs(){
  return bmPlanRotated
    ?{up:'-1,0',left:'0,1',right:'0,-1',down:'1,0'}
    :{up:'0,-1',left:'-1,0',right:'1,0',down:'0,1'};
}
/* direction controls as a cross / D-pad: up on top, left/right in
   the middle row, down at the bottom (Vivy: 上下左右做返十字型) */
function bmNudgeHtml(attr,nd,prefix){
  return '<span class="bmNudge" role="group" aria-label="'+prefix+'逐格微調">'
    +'<button type="button" class="bmDirUp" '+attr+'="'+nd.up+'" aria-label="'+prefix+'向上移一格">↑</button>'
    +'<button type="button" class="bmDirLeft" '+attr+'="'+nd.left+'" aria-label="'+prefix+'向左移一格">←</button>'
    +'<span class="bmDirMid" aria-hidden="true"></span>'
    +'<button type="button" class="bmDirRight" '+attr+'="'+nd.right+'" aria-label="'+prefix+'向右移一格">→</button>'
    +'<button type="button" class="bmDirDown" '+attr+'="'+nd.down+'" aria-label="'+prefix+'向下移一格">↓</button>'
    +'</span>';
}
function bmRenderSel(){
  document.body.classList.toggle('bm-sel-active',
    !!(bmGhost||bmSelected()));
  var nd=bmNudgeDirs();
  if(bmGhost){
    var g=bmGhost;
    bmSelEl.innerHTML=bmSelToggleHtml()
      +'<span class="bmClusterLabel bmSelHint bmGhostHint">'+BM_KINDS[g.kind].label+'</span>'
      +'<div class="bmCluster">'
      +bmNudgeHtml('data-gnudge',nd,'預覽')
      +'<div class="bmClusterActions">'
      +'<button type="button" data-act="grot" aria-label="旋轉預覽九十度"><span aria-hidden="true">⟳</span><span class="bmBtnText"> 旋轉90°</span></button>'
      +'<button type="button" data-act="gconfirm" class="bmConfirm" aria-label="確認放置"><span aria-hidden="true">✓</span><span class="bmBtnText"> 確認放置</span></button>'
      +'<button type="button" data-act="gcancel" class="bmDel" aria-label="取消放置"><span aria-hidden="true">✕</span><span class="bmBtnText"> 取消</span></button>'
      +'</div></div>'
      +'</div>'
      +'<span class="bmReason" id="bmGhostReason" role="status"></span>';
    bmSelEl.querySelectorAll('button[data-act]').forEach(function(b){
      b.addEventListener('click',function(){
        if(b.dataset.act==='grot')bmGhostRotate();
        else if(b.dataset.act==='gconfirm')bmGhostConfirm();
        else bmGhostEnd();
      });
    });
    bmSelEl.querySelectorAll('button[data-gnudge]').forEach(function(b){
      b.addEventListener('click',function(){
        var p=b.dataset.gnudge.split(',');
        if(bmGhost)bmGhostMoveAt(bmGhost.x+Number(p[0])*BM_CELL,
          bmGhost.z+Number(p[1])*BM_CELL);
      });
    });
    bmGhostReasonSync();bmWireSelToggle();
    return;
  }
  var item=bmSelected();
  if(!item){
    bmSelEl.innerHTML=bmSelToggleHtml()+'</div>';
    bmWireSelToggle();
    return;
  }
  bmSelEl.innerHTML=bmSelToggleHtml()
    +'<span class="bmClusterLabel">'
    +'<input id="bmName" type="text" maxlength="24" aria-label="名稱">'
    +'<span class="bmSize"></span></span>'
    +'<div class="bmCluster">'
    +bmNudgeHtml('data-nudge',nd,'')
    +'<div class="bmClusterActions">'
    +'<button type="button" data-act="rot" aria-label="旋轉九十度"><span aria-hidden="true">⟳</span><span class="bmBtnText"> 旋轉90°</span></button>'
    /* legacy room pieces cannot be duplicated into new rooms */
    +(item.kind==='room'?''
      :'<button type="button" data-act="dup" aria-label="複製呢件物件"><span aria-hidden="true">⧉</span><span class="bmBtnText"> 複製</span></button>')
    +'<button type="button" data-act="del" class="bmDel" aria-label="刪除呢件物件"><span aria-hidden="true">🗑</span><span class="bmBtnText"> 刪除</span></button>'
    +'</div></div>'
    +'</div>'
    +'<span class="bmReason" id="bmSelReason" role="status"></span>';
  var nameInput=bmSelEl.querySelector('#bmName');
  nameInput.value=item.label;
  nameInput.addEventListener('change',function(){
    var v=nameInput.value.trim();if(!v){nameInput.value=item.label;return;}
    if(v===item.label)return;
    bmPushHistory();
    item.label=v;bmMarkDirty();bmApplyToScene();
  });
  bmSelEl.querySelector('.bmSize').textContent=bmSizeText(item);
  bmSelEl.querySelectorAll('button[data-act]').forEach(function(b){
    b.addEventListener('click',function(){bmSelAction(b.dataset.act);});
  });
  bmSelEl.querySelectorAll('button[data-nudge]').forEach(function(b){
    b.addEventListener('click',function(){
      var p=b.dataset.nudge.split(',');
      bmNudge(Number(p[0]),Number(p[1]));
    });
  });
  bmWireSelToggle();
}
/* reason line under the selected/ghost controls: empty when the spot
   is fine, otherwise the exact fix in words */
function bmGhostReasonSync(){
  var el=bmSelEl.querySelector('#bmGhostReason');
  var btn=bmSelEl.querySelector('button[data-act="gconfirm"]');
  if(!bmGhost)return;
  var reason=bmGhost.reason||'';
  if(el){
    el.textContent=reason?('⚠ '+reason):'';
    el.classList.toggle('bad',!!reason);
  }
  if(btn)btn.disabled=!!reason;
}
function bmSelReasonShow(msg,quiet){
  var el=bmSelEl.querySelector('#bmSelReason');
  if(el){el.textContent=msg?('⚠ '+msg):'';el.classList.toggle('bad',!!msg);}
  if(msg&&!quiet)bmToast(msg);
}
/* precise nudge: one grid cell (0.5m) per tap, rooms carry their
   contents; a blocked step stays put and says why */
function bmNudge(dx,dz,step){
  var item=bmSelected();if(!item)return;
  step=step||BM_CELL;
  var before=bmStateSnap();
  var carried=bmCarriedFor(item);
  var ox=item.x,oz=item.z;
  if(step<BM_CELL){ /* fine step: half-cell, keep the offset */
    item.x+=dx*step;item.z+=dz*step;
  }else{
    item.x=bmSnapFor(item,item.x+dx*step);
    item.z=bmSnapFor(item,item.z+dz*step);
  }
  bmClampCentre(item);
  var mx=item.x-ox,mz=item.z-oz;
  carried.forEach(function(c){c.item.x+=mx;c.item.z+=mz;bmClampCentre(c.item);});
  var ignore={};ignore[item.id]=true;
  carried.forEach(function(c){ignore[c.item.id]=true;});
  var reason=(!mx&&!mz)?'到邊'
    :bmPlacementReason(item,ignore);
  /* grandfathered pieces already on grass may still nudge on grass:
     only block when the step makes things worse than where it was */
  if(reason&&reason==='要地板'){
    var was={kind:item.kind,x:ox,z:oz,w:item.w,d:item.d,rot:item.rot};
    if(!bmFloorOK(was))reason='';
  }
  if(reason){
    item.x=ox;item.z=oz;
    carried.forEach(function(c){c.item.x=c.x;c.item.z=c.z;});
    bmSelReasonShow(reason);
    return;
  }
  bmPushHistory(before);
  bmMarkDirty();bmApplyToScene();bmRenderSel();
}
function bmClampCentre(item){
  /* square map bounds: footprint stays inside x[-70,70], south of the shore */
  var hw=item.w/2,hd=item.d/2,lim=BM_MAP_R-0.5;
  item.x=Math.max(-lim+hw,Math.min(lim-hw,item.x));
  var z0=islandZmin(item.x)+0.8+hd,z1=lim-hd;
  item.z=Math.max(z0,Math.min(z1,item.z));
}
/* --- overlap prevention: solid pieces and walls may touch but not
   intersect. Rooms only collide with rooms (furniture inside a room
   is the point); underlays / wall decor never collide. Rotated
   footprints use a separating-axis test, so 45-degree pieces are
   checked by their real corners, not a bounding box. --- */
function bmAxes(it){
  var th=(it.rot||0)*Math.PI/180;
  return{u:{x:Math.cos(th),z:-Math.sin(th)},v:{x:Math.sin(th),z:Math.cos(th)}};
}
function bmRectOverlap(a,b){
  var aa=bmAxes(a),ab=bmAxes(b);
  var axes=[aa.u,aa.v,ab.u,ab.v];
  for(var i=0;i<4;i++){
    var ax=axes[i];
    var ca=a.x*ax.x+a.z*ax.z,cb=b.x*ax.x+b.z*ax.z;
    var ra=Math.abs(ax.x*aa.u.x+ax.z*aa.u.z)*a.w/2
          +Math.abs(ax.x*aa.v.x+ax.z*aa.v.z)*a.d/2;
    var rb=Math.abs(ax.x*ab.u.x+ax.z*ab.u.z)*b.w/2
          +Math.abs(ax.x*ab.v.x+ax.z*ab.v.z)*b.d/2;
    if(Math.abs(ca-cb)>=ra+rb-0.02)return false; /* touching is fine */
  }
  return true;
}
/* overlap AREA of two rotated footprints (Sutherland-Hodgman clip) —
   used to allow the small square where two walls meet at a corner
   (0.25 x 0.25 = 0.0625 m2) while still blocking real overlaps */
function bmRectCorners(it){
  var ax=bmAxes(it),u=ax.u,v=ax.v,hw=it.w/2,hd=it.d/2;
  return [
    [it.x+u.x*hw+v.x*hd,it.z+u.z*hw+v.z*hd],
    [it.x-u.x*hw+v.x*hd,it.z-u.z*hw+v.z*hd],
    [it.x-u.x*hw-v.x*hd,it.z-u.z*hw-v.z*hd],
    [it.x+u.x*hw-v.x*hd,it.z+u.z*hw-v.z*hd]
  ];
}
function bmPolyArea(p){
  var s=0;
  for(var i=0;i<p.length;i++){
    var q=p[(i+1)%p.length];
    s+=p[i][0]*q[1]-q[0]*p[i][1];
  }
  return s/2;
}
function bmClipPoly(subject,clip){
  var out=subject,n=clip.length;
  for(var i=0;i<n&&out.length;i++){
    var a=clip[i],b=clip[(i+1)%n],input=out;out=[];
    for(var j=0;j<input.length;j++){
      var p=input[j],q=input[(j+1)%input.length];
      var sp=(b[0]-a[0])*(p[1]-a[1])-(b[1]-a[1])*(p[0]-a[0]);
      var sq=(b[0]-a[0])*(q[1]-a[1])-(b[1]-a[1])*(q[0]-a[0]);
      if(sp>=0)out.push(p);
      if((sp>=0)!==(sq>=0)){
        var t=sp/(sp-sq);
        out.push([p[0]+(q[0]-p[0])*t,p[1]+(q[1]-p[1])*t]);
      }
    }
  }
  return out;
}
function bmOverlapArea(a,b){
  var ca=bmRectCorners(a),cb=bmRectCorners(b);
  if(bmPolyArea(ca)<0)ca.reverse();
  if(bmPolyArea(cb)<0)cb.reverse();
  var poly=bmClipPoly(ca,cb);
  if(poly.length<3)return 0;
  return Math.abs(bmPolyArea(poly));
}
function bmOverlapCount(item,ignoreIds){
  if(bmIsFloorKind(item.kind)){
    /* floor tiles may not overlap each other (明日之後: one tile per grid cell) */
    var nf=0;
    bmItems.forEach(function(o){
      if(o===item||o.hidden||!bmIsFloorKind(o.kind))return;
      if(ignoreIds&&ignoreIds[o.id])return;
      if(bmRectOverlap(item,o))nf++;
    });
    return nf;
  }
  if(BM_NONSOLID[item.kind])return 0;
  var n=0;
  bmItems.forEach(function(o){
    if(o===item||o.hidden||BM_NONSOLID[o.kind])return;
    if(ignoreIds&&ignoreIds[o.id])return;
    if((item.kind==='room')!==(o.kind==='room'))return;
    /* a door lives inside a doorwall opening — they are meant to overlap */
    if((item.kind==='door'&&o.kind==='doorwall')||(item.kind==='doorwall'&&o.kind==='door'))return;
    if(!bmRectOverlap(item,o))return;
    /* 90° corner joints: two walls meeting at an edge corner overlap by a
       0.25x0.25 square — allow that, block anything bigger */
    if(BM_FINE[item.kind]&&BM_FINE[o.kind]&&bmOverlapArea(item,o)<=0.12)return;
    n++;
  });
  return n;
}
/* structure pieces rotate in 90-degree steps only (like 明日之後: walls
   sit on the grid, 4 orientations; no free 45-degree walls) */
function bmRotStep(item){
  /* mobile build: every piece rotates in 90-degree steps only, so a
     tap always lands square on the grid (walls/floors were already
     90-only; furniture no longer does 45-degree diagonals) */
  return 90;
}
/* 明日之後 wall placement: snap to the nearest floor-tile edge midpoint
   (auto-orientated along the edge) or to the end of an existing wall so
   walls chain into a straight run. Returns null when nothing is close. */
function bmStructAnchor(item,fx,fz){
  var best=null,R=1.35,h=item.w/2;
  bmItems.forEach(function(o){
    if(o.hidden)return;
    if(bmIsFloorKind(o.kind)){
      [o.x-o.w/2,o.x+o.w/2].forEach(function(x){
        var d=Math.hypot(fx-x,fz-o.z);
        if(d<R&&(!best||d<best.d))best={d:d,x:x,z:o.z,rot:90};
      });
      [o.z-o.d/2,o.z+o.d/2].forEach(function(z){
        var d=Math.hypot(fx-o.x,fz-z);
        if(d<R&&(!best||d<best.d))best={d:d,x:o.x,z:z,rot:0};
      });
    }
    if(BM_FINE[o.kind]&&o.kind!=='door'){
      var th=(o.rot||0)*Math.PI/180,ux=Math.cos(th),uz=-Math.sin(th);
      [[1],[ -1]].forEach(function(s){
        var ex=o.x+ux*o.w/2*s[0],ez=o.z+uz*o.w/2*s[0];
        var cx=ex+ux*h*s[0],cz=ez+uz*h*s[0];
        var d=Math.hypot(fx-cx,fz-cz);
        if(d<R&&(!best||d<best.d))best={d:d,x:cx,z:cz,rot:o.rot||0};
      });
    }
  });
  return best;
}
/* Placement rule: 先鋪地板先可以起牆／放室內傢俬 — indoor pieces need
   floor (floor tile / room slab / the base plate) under them. Walls
   sit on a floor-tile edge, so any overlap counts for structural
   pieces; furniture must stand fully on floor: centre and all four
   footprint corners (slightly inset) on floor, so a desk half on
   grass is invalid (red ghost) while one spanning two tiles is fine. */
function bmFloorOK(item){
  if(!BM_FLOOR_REQ[item.kind])return true;
  var floors=[];
  for(var i=0;i<bmItems.length;i++){
    var o=bmItems[i];
    if(o===item||o.hidden)continue;
    if(bmIsSupportFloor(o))floors.push(o);
  }
  if(!floors.length)return false;
  if(BM_FINE[item.kind]||item.kind==='stairs'){
    for(var j=0;j<floors.length;j++)
      if(bmRectOverlap(item,floors[j]))return true;
    return false;
  }
  var ax=bmAxes(item),hw=Math.max(0,item.w/2-0.06),hd=Math.max(0,item.d/2-0.06);
  var pts=[[item.x,item.z]];
  [[1,1],[-1,1],[-1,-1],[1,-1]].forEach(function(s){
    pts.push([item.x+ax.u.x*hw*s[0]+ax.v.x*hd*s[1],
              item.z+ax.u.z*hw*s[0]+ax.v.z*hd*s[1]]);
  });
  return pts.every(function(p){
    return floors.some(function(f){return bmPointInRect(p[0],p[1],f,0.02);});
  });
}
function bmFloorToast(kind){bmToast('要地板');}
function bmFindFloorSpot(item){
  for(var i=0;i<bmItems.length;i++){
    var o=bmItems[i];
    if(o.hidden)continue;
    if(!bmIsSupportFloor(o))continue;
    for(var k=0;k<5;k++){
      var tx=o.x+(k===1?o.w/4:k===2?-o.w/4:0);
      var tz=o.z+(k===3?o.d/4:k===4?-o.d/4:0);
      var ox=item.x,oz=item.z;
      item.x=bmSnapFor(item,tx);item.z=bmSnapFor(item,tz);bmClampCentre(item);
      if(bmFloorOK(item)&&!bmOverlapCount(item))return true;
      item.x=ox;item.z=oz;
    }
  }
  return false;
}
var bmToastEl=null,bmToastT=0;
function bmToast(msg){
  if(!bmToastEl){bmToastEl=document.createElement('div');bmToastEl.id='bmToast';
    document.body.appendChild(bmToastEl);}
  bmToastEl.textContent=msg;bmToastEl.classList.add('show');
  clearTimeout(bmToastT);
  bmToastT=setTimeout(function(){bmToastEl.classList.remove('show');},2200);
}
function bmGroupOverlapCount(item,carried){
  var ignore={};ignore[item.id]=true;
  (carried||[]).forEach(function(c){ignore[c.item.id]=true;});
  var n=bmOverlapCount(item,ignore);
  (carried||[]).forEach(function(c){n+=bmOverlapCount(c.item,ignore);});
  return n;
}
/* --- character collision: colliders from the current layout (solid
   furniture + room walls with their real door gaps) plus a few fixed
   pieces. Characters pathfind around them on a 0.5m grid (A*) and
   get pushed out if a layout edit lands on them, so they no longer
   walk through walls or furniture wherever rooms have been moved. --- */
function bmColliders(){
  var list=[];
  function add(id,x,z,w,d,rot){list.push({id:id,x:x,z:z,w:w,d:d,rot:rot||0});}
  bmItems.forEach(function(item){
    if(item.hidden||BM_NONSOLID[item.kind])return;
    if(item.kind==='door')return; /* an open door never blocks the doorway */
    if(item.kind==='doorwall'){
      /* wall with a 1m doorway in the middle: two solid segments,
         characters pathfind through the gap */
      var segW=Math.max(0,(item.w-1.05)/2);
      if(segW>0.05){
        var th2=(item.rot||0)*Math.PI/180;
        [-1,1].forEach(function(s){
          var lx=s*(0.525+segW/2);
          add(item.id+':'+s,item.x+Math.cos(th2)*lx,
            item.z-Math.sin(th2)*lx,segW,item.d,item.rot);
        });
      }
      return;
    }
    if(item.kind!=='room'){add(item.id,item.x,item.z,item.w,item.d,item.rot);return;}
    var gaps=item.exist==='ceoRoom'?[['south',-5.3*item.w/12.7,1.6]]
      :item.exist==='meetRoom'?[['west',1.92*item.d/5.2,1.3]]
      :item.exist==='coffeeRoom'?[['north',0.15,1.7],['east',-0.5,1.4]]
      :item.exist==='pantryRoom'?[['north',-1.6*item.w/5.5,1.1]]
      :[['south',0,1.4]];
    var th=(item.rot||0)*Math.PI/180;
    var u={x:Math.cos(th),z:-Math.sin(th)},v={x:Math.sin(th),z:Math.cos(th)};
    function seg(side,from,to){
      if(to-from<0.12)return;
      var mid=(from+to)/2,len=to-from,lx,lz,w,d;
      if(side==='north'){lx=mid;lz=-item.d/2;w=len;d=0.2;}
      else if(side==='south'){lx=mid;lz=item.d/2;w=len;d=0.2;}
      else if(side==='west'){lx=-item.w/2;lz=mid;w=0.2;d=len;}
      else{lx=item.w/2;lz=mid;w=0.2;d=len;}
      add(item.id+':'+side+from,
        item.x+u.x*lx+v.x*lz,item.z+u.z*lx+v.z*lz,w,d,item.rot);
    }
    ['north','south','west','east'].forEach(function(side){
      var span=(side==='north'||side==='south')?item.w:item.d;
      var cuts=[-span/2,span/2];
      gaps.forEach(function(g){
        if(g[0]!==side)return;
        cuts.push(g[1]-g[2]/2,g[1]+g[2]/2);
      });
      cuts.sort(function(a,b){return a-b;});
      for(var i=0;i+1<cuts.length;i+=2)seg(side,cuts[i],cuts[i+1]);
    });
    if(item.exist==='meetRoom'){ /* meeting table moves with the room */
      var lx=-0.15*item.w/5.2,lz=0.05*item.d/5.2;
      add('meetTable',item.x+u.x*lx+v.x*lz,item.z+u.z*lx+v.z*lz,
        3.4*item.w/5.2,1.4*item.d/5.2,item.rot);
    }
  });
  /* fixed pieces that are not build items — only while the office
     floor slab is present; on the empty scene (or a user-built scene
     on the grass) there must be no phantom colliders */
  if(bmFloorVisible()){
    [[-11.2,-7.3],[-3.8,-7.3],[-11.2,-3.55],[-8.6,-3.55],[-6,-3.55],[-3.4,-3.55]]
      .forEach(function(pt,i){add('workstation'+i,pt[0],pt[1],1.7,0.85,0);});
    add('receptionCounter',3,7.55,3.5,0.9,0);
    add('taskBoardWall',-12.84,-5.2,0.3,5.55,0);
  }
  return list;
}
function bmPointInRect(px,pz,c,pad){
  var th=(c.rot||0)*Math.PI/180;
  var dx=px-c.x,dz=pz-c.z;
  var lx=dx*Math.cos(th)-dz*Math.sin(th);
  var lz=dx*Math.sin(th)+dz*Math.cos(th);
  return Math.abs(lx)<=c.w/2+pad&&Math.abs(lz)<=c.d/2+pad;
}
var CHAR_R=0.26;
function charCollidePush(a){
  var colliders=bmColliders();
  colliders.forEach(function(c){
    if(a.noCollideIds&&a.noCollideIds[c.id])return;
    var th=(c.rot||0)*Math.PI/180;
    var dx=a.g.position.x-c.x,dz=a.g.position.z-c.z;
    var lx=dx*Math.cos(th)-dz*Math.sin(th);
    var lz=dx*Math.sin(th)+dz*Math.cos(th);
    var hw=c.w/2+CHAR_R,hd=c.d/2+CHAR_R;
    if(Math.abs(lx)>=hw||Math.abs(lz)>=hd)return;
    var penX=hw-Math.abs(lx),penZ=hd-Math.abs(lz);
    if(penX<penZ)lx=(lx<0?-hw:hw);else lz=(lz<0?-hd:hd);
    a.g.position.x=c.x+lx*Math.cos(th)+lz*Math.sin(th);
    a.g.position.z=c.z-lx*Math.sin(th)+lz*Math.cos(th);
  });
  /* stay on the island: buildings can sit anywhere on the grass, so
     the old plate clamp is gone; only the shoreline bounds them */
  a.g.position.x=Math.max(-40,Math.min(40,a.g.position.x));
  var zMin=islandZmin(a.g.position.x)+0.9;
  a.g.position.z=Math.max(zMin,Math.min(40,a.g.position.z));
}
/* A* at 0.5m cells over a grid fitted to the plate + wherever the
   current scene's buildings and the two endpoints are, so a house
   built out on the grass is reachable through its door. Cells near
   the start / target are unblocked so a seat inside a sofa footprint
   stays reachable. No path = null (never a straight line through a
   wall); the caller picks another destination instead. */
function charGridBounds(colliders,from,to){
  var minX=-PLATE_HW,maxX=PLATE_HW,minZ=-PLATE_HD,maxZ=PLATE_HD;
  colliders.forEach(function(c){
    var ext=Math.hypot(c.w,c.d)/2+1;
    minX=Math.min(minX,c.x-ext);maxX=Math.max(maxX,c.x+ext);
    minZ=Math.min(minZ,c.z-ext);maxZ=Math.max(maxZ,c.z+ext);
  });
  [from,to].forEach(function(pt){
    if(!pt)return;
    minX=Math.min(minX,pt[0]-2);maxX=Math.max(maxX,pt[0]+2);
    minZ=Math.min(minZ,pt[1]-2);maxZ=Math.max(maxZ,pt[1]+2);
  });
  minX=Math.max(-42,Math.floor(minX/BM_CELL)*BM_CELL);
  minZ=Math.max(-42,Math.floor(minZ/BM_CELL)*BM_CELL);
  maxX=Math.min(42,Math.ceil(maxX/BM_CELL)*BM_CELL);
  maxZ=Math.min(42,Math.ceil(maxZ/BM_CELL)*BM_CELL);
  return{minX:minX,minZ:minZ,
    cols:Math.max(4,Math.round((maxX-minX)/BM_CELL)),
    rows:Math.max(4,Math.round((maxZ-minZ)/BM_CELL))};
}
function charBlockedGrid(colliders,bounds){
  var cols=bounds.cols,rows=bounds.rows;
  var blocked=new Uint8Array(cols*rows);
  colliders.forEach(function(c){
    var ext=Math.hypot(c.w,c.d)/2+CHAR_R+BM_CELL;
    var x0=Math.max(0,Math.floor((c.x-ext-bounds.minX)/BM_CELL));
    var x1=Math.min(cols-1,Math.floor((c.x+ext-bounds.minX)/BM_CELL));
    var z0=Math.max(0,Math.floor((c.z-ext-bounds.minZ)/BM_CELL));
    var z1=Math.min(rows-1,Math.floor((c.z+ext-bounds.minZ)/BM_CELL));
    for(var cz=z0;cz<=z1;cz++)for(var cx=x0;cx<=x1;cx++){
      var px=bounds.minX+(cx+0.5)*BM_CELL,pz=bounds.minZ+(cz+0.5)*BM_CELL;
      if(bmPointInRect(px,pz,c,CHAR_R))blocked[cz*cols+cx]=1;
    }
  });
  return blocked;
}
function charLegPath(from,to,blockedBase,bounds){
  var cols=bounds.cols,rows=bounds.rows;
  function cellOf(pt){
    return{x:Math.max(0,Math.min(cols-1,Math.floor((pt[0]-bounds.minX)/BM_CELL))),
           z:Math.max(0,Math.min(rows-1,Math.floor((pt[1]-bounds.minZ)/BM_CELL)))};
  }
  function centre(cx,cz){
    return[bounds.minX+(cx+0.5)*BM_CELL,bounds.minZ+(cz+0.5)*BM_CELL];
  }
  var blocked=new Uint8Array(blockedBase);
  [from,to].forEach(function(pt){
    var c0=cellOf(pt);
    for(var cz=Math.max(0,c0.z-2);cz<=Math.min(rows-1,c0.z+2);cz++)
      for(var cx=Math.max(0,c0.x-2);cx<=Math.min(cols-1,c0.x+2);cx++){
        var c=centre(cx,cz);
        if(Math.hypot(c[0]-pt[0],c[1]-pt[1])<0.55)blocked[cz*cols+cx]=0;
      }
  });
  var start=cellOf(from),goal=cellOf(to);
  blocked[start.z*cols+start.x]=0;blocked[goal.z*cols+goal.x]=0;
  var came={},gs={},fs={},inOpen={};
  var heap=[];
  function heapPush(idx){
    heap.push(idx);inOpen[idx]=true;
    var i=heap.length-1;
    while(i>0){
      var par=(i-1)>>1;
      if((fs[heap[par]]||1e9)<=(fs[heap[i]]||1e9))break;
      var tmp=heap[par];heap[par]=heap[i];heap[i]=tmp;i=par;
    }
  }
  function heapPop(){
    var top=heap[0],last=heap.pop();
    if(heap.length){
      heap[0]=last;
      var i=0;
      for(;;){
        var l=i*2+1,r=l+1,best=i;
        if(l<heap.length&&(fs[heap[l]]||1e9)<(fs[heap[best]]||1e9))best=l;
        if(r<heap.length&&(fs[heap[r]]||1e9)<(fs[heap[best]]||1e9))best=r;
        if(best===i)break;
        var tmp=heap[best];heap[best]=heap[i];heap[i]=tmp;i=best;
      }
    }
    inOpen[top]=false;
    return top;
  }
  gs[start.z*cols+start.x]=0;fs[start.z*cols+start.x]=0;
  heapPush(start.z*cols+start.x);
  var dirs=[[1,0,1],[-1,0,1],[0,1,1],[0,-1,1],
    [1,1,1.414],[1,-1,1.414],[-1,1,1.414],[-1,-1,1.414]];
  var goalIdx=goal.z*cols+goal.x,found=false,guard=0;
  while(heap.length&&guard++<60000){
    var cur=heapPop();
    if(cur===goalIdx){found=true;break;}
    var cx2=cur%cols,cz2=Math.floor(cur/cols);
    dirs.forEach(function(dir){
      var nx=cx2+dir[0],nz=cz2+dir[1];
      if(nx<0||nz<0||nx>=cols||nz>=rows)return;
      var ni=nz*cols+nx;
      if(blocked[ni])return;
      if(dir[0]&&dir[1]&&(blocked[cz2*cols+nx]||blocked[nz*cols+cx2]))
        return; /* no cutting corners through walls */
      var ng=(gs[cur]||0)+dir[2];
      if(gs[ni]!==undefined&&gs[ni]<=ng)return;
      gs[ni]=ng;came[ni]=cur;
      fs[ni]=ng+Math.hypot(goal.x-nx,goal.z-nz);
      if(!inOpen[ni])heapPush(ni);
    });
  }
  if(!found&&gs[goalIdx]===undefined)return null; /* unreachable: no wall-clipping fallback */
  var cells=[],cur2=goalIdx;
  while(cur2!==undefined){cells.push(cur2);cur2=came[cur2];}
  cells.reverse();
  var pts=cells.map(function(idx){return centre(idx%cols,Math.floor(idx/cols));});
  pts.push(to);
  /* drop collinear intermediates so the walk stays smooth */
  var out=[];
  pts.forEach(function(pt,i){
    if(i===0||i===pts.length-1){out.push(pt);return;}
    var a=out[out.length-1],b=pts[i+1];
    var cross=(pt[0]-a[0])*(b[1]-a[1])-(pt[1]-a[1])*(b[0]-a[0]);
    if(Math.abs(cross)>0.01)out.push(pt);
  });
  return out;
}
function setQueue(a,pts){
  var colliders=bmColliders();
  var from=[a.g.position.x,a.g.position.z];
  var final=pts[pts.length-1];
  a.noCollideIds={};
  colliders.forEach(function(c){
    if(bmPointInRect(from[0],from[1],c,0)
      ||(final&&bmPointInRect(final[0],final[1],c,0)))
      a.noCollideIds[c.id]=true; /* seat / desk spot inside its piece */
  });
  var bounds=charGridBounds(colliders,from,final);
  var blockedBase=charBlockedGrid(colliders,bounds);
  var path=[],cur=from,ok=true;
  pts.forEach(function(pt){
    if(!ok)return;
    var leg=charLegPath(cur,pt,blockedBase,bounds);
    if(!leg){ok=false;return;}
    path=path.concat(leg);
    cur=pt;
  });
  if(!ok){a.queue=[];return false;}
  a.queue=path.filter(function(pt,i){
    if(!i)return Math.hypot(pt[0]-from[0],pt[1]-from[1])>0.04;
    var prev=path[i-1];
    return Math.hypot(pt[0]-prev[0],pt[1]-prev[1])>0.04;
  });
  return true;
}
function bmSelAction(act){
  var item=bmSelected();if(!item)return;
  var before=bmStateSnap();
  var prev={x:item.x,z:item.z,w:item.w,d:item.d,rot:item.rot};
  var prevOverlap=bmOverlapCount(item);
  if(act==='w-')item.w=bmClamp(bmSnap(item.w-BM_CELL),0.5,20);
  else if(act==='w+')item.w=bmClamp(bmSnap(item.w+BM_CELL),0.5,20);
  else if(act==='d-')item.d=bmClamp(bmSnap(item.d-BM_CELL),0.5,14);
  else if(act==='d+')item.d=bmClamp(bmSnap(item.d+BM_CELL),0.5,14);
  else if(act==='rot'||act==='rot-'){
    /* always land on a 90-degree multiple (a legacy 45° piece snaps square);
       R = clockwise, Q = anticlockwise */
    item.rot=(Math.round((item.rot||0)/90)*90+(act==='rot'?90:-90)+360)%360;
  }
  else if(act==='dup'){
    if(item.kind==='room')return; /* no new prebuilt rooms */
    var copy=bmClone([item])[0];
    copy.id='add-'+Date.now().toString(36)+'-'+Math.floor(Math.random()*9999);
    copy.exist=null;copy.hidden=false; /* duplicate is a fresh added piece */
    var placed=false;
    [[0.5,0.5],[-0.5,0.5],[0.5,-0.5],[-0.5,-0.5],[1,0],[-1,0],[0,1],[0,-1],
     [1.5,0],[-1.5,0],[0,1.5],[0,-1.5],[2,0],[-2,0],[0,2],[0,-2]]
      .forEach(function(off){
        if(placed)return;
        copy.x=bmSnap(item.x+off[0]);copy.z=bmSnap(item.z+off[1]);
        bmClampCentre(copy);
        var r=bmPlacementReason(copy);
        /* grandfathered grass pieces duplicate beside themselves */
        if(!r||(r==='要地板'&&!bmFloorOK(item)))placed=true;
      });
    if(!placed&&!bmFindFloorSpot(copy)){
      var why=bmPlacementReason(copy);
      bmSelReasonShow(why||'附近冇位');
      return;
    }
    bmPushHistory(before);
    bmItems.push(copy);bmSelectedId=copy.id;
    bmSpawnFlash(copy);
    bmMarkDirty();bmApplyToScene();bmRenderSel();
    return;
  }else if(act==='del'){
    bmPushHistory(before);
    if(item.exist)item.hidden=true;
    else bmItems=bmItems.filter(function(i){return i.id!==item.id;});
    bmSelectedId=null;
    bmMarkDirty();bmApplyToScene();bmRenderSel();
    return;
  }
  bmClampCentre(item);
  if(bmOverlapCount(item)>prevOverlap||!bmFloorOK(item)){
    /* resize / rotate into a wall or another piece: stay as it was,
       and say exactly why */
    var reason=bmPlacementReason(item)
      ||'放唔到';
    item.x=prev.x;item.z=prev.z;item.w=prev.w;item.d=prev.d;item.rot=prev.rot;
    bmApplyToScene();bmRenderSel();bmSelReasonShow(reason);
    return;
  }
  if(JSON.stringify(item)!==JSON.stringify(JSON.parse(before).items
      .find(function(i){return i.id===item.id;})))
    bmPushHistory(before);
  bmMarkDirty();bmApplyToScene();bmRenderSel();
}
function bmFreeSpot(w,d){
  /* first free grid spot near the office (south open floor first),
     then widening over the whole 280x280 map, so new pieces never
     spawn hidden inside a room */
  function free(x,z){
    var hw=w/2,hd=d/2,lim=BM_MAP_R-0.5;
    if(x-hw<-lim||x+hw>lim||z+hd>lim||z-hd<islandZmin(x)+0.8)return false;
    var cand={kind:'desk',x:x,z:z,w:w,d:d,rot:0};
    return !bmItems.some(function(o){
      if(o.hidden||BM_NONSOLID[o.kind]||o.kind==='room')return false;
      return bmRectOverlap(cand,o);
    });
  }
  var xs=[0];
  for(var i=1;i<=33;i++){xs.push(i*BM_CELL);xs.push(-i*BM_CELL);}
  for(var z=10.5;z>=-10.5;z-=BM_CELL)
    for(var j=0;j<xs.length;j++)
      if(free(xs[j],z))return{x:xs[j],z:z};
  for(var rad=1;rad<=280;rad++)
    for(var dx=-rad;dx<=rad;dx++){
      var dz=rad-Math.abs(dx);
      if(free(dx*BM_CELL,9+dz*BM_CELL))return{x:dx*BM_CELL,z:9+dz*BM_CELL};
      if(dz&&free(dx*BM_CELL,9-dz*BM_CELL))return{x:dx*BM_CELL,z:9-dz*BM_CELL};
    }
  return{x:0,z:9.5};
}
/* ---------- ghost placement (mobile-first) --------------------------
   Tapping a catalog card shows a translucent preview only. Dragging
   the preview itself moves it; dragging empty background orbits the
   camera (two fingers pan / pinch-zoom / twist-orbit), so the view can
   change mid-placement without moving the ghost. The reason line
   says why a spot is invalid, and nothing is placed until 確認放置
   is tapped. 取消 / ESC / same card ends the preview, nothing added. */
var bmGhost=null,bmGhostDrag=null;
function bmGhostRefresh(){
  var g=bmGhost;if(!g)return;
  var t={kind:g.kind,w:g.w,d:g.d,rot:g.rot,x:g.x,z:g.z};
  bmClampCentre(t);g.x=t.x;g.z=t.z;
  if(g.kind==='door'){
    g.reason=g.doorWall?'':'撳幅牆';
    g.ok=!g.reason;
    if(g.doorWall){g.x=g.doorWall.x;g.z=g.doorWall.z;g.rot=g.doorWall.rot||0;}
  }else{
    g.reason=bmPlacementReason(t);
    g.ok=!g.reason;
  }
  g.group.position.set(g.x,bmGroundY(g.x,g.z),g.z);
  g.group.rotation.y=g.rot*Math.PI/180;
  g.mats.forEach(function(m){if(m.color)m.color.setHex(g.ok?m.userData.orig:0xff8080);});
  bmGhostReasonSync();
}
window.__bmGhost=function(){
  if(!bmGhost)return null;
  return{kind:bmGhost.kind,x:bmGhost.x,z:bmGhost.z,rot:bmGhost.rot,
    ok:bmGhost.ok,reason:bmGhost.reason||''};
};
function bmGhostMoveAt(fx,fz){
  var g=bmGhost;if(!g)return;
  var t={kind:g.kind,w:g.w,d:g.d,rot:g.rot};
  var x=bmSnapFor(t,fx),z=bmSnapFor(t,fz);
  if(BM_FINE[g.kind]&&g.kind!=='door'){
    var an=bmStructAnchor(t,fx,fz);
    if(an){x=an.x;z=an.z;if(!g.manualRot)g.rot=an.rot;}
  }
  g.x=x;g.z=z;bmGhostRefresh();
}
function bmGhostRotate(dir){
  var g=bmGhost;if(!g)return;
  g.rot=(g.rot+(dir||90)+360)%360;g.manualRot=true;bmGhostRefresh();
}
function bmGhostEnd(){
  if(!bmGhost)return;
  scene.remove(bmGhost.group);
  bmGhost.mats.forEach(function(m){m.dispose();});
  bmGhost=null;bmGhostDrag=null;
  bmCatalogPick=null;bmRefreshCatalog();
  if(bmOpen)bmRenderSel();
}
function bmGhostStart(kind){
  if(bmGhost&&bmGhost.kind===kind){bmGhostEnd();return;}
  if(bmGhost)bmGhostEnd();
  var spec=BM_KINDS[kind];
  var group=bmBuildAdded({id:'ghost',kind:kind,label:spec.label,x:0,z:0,
    w:spec.w,d:spec.d,rot:0,exist:null,hidden:false});
  var mats=[];
  group.traverse(function(o){
    if(!o.isMesh)return;
    o.castShadow=false;o.receiveShadow=false;
    if(o.material){
      var m=o.material.clone();
      m.transparent=true;m.opacity=0.55;m.depthWrite=false;
      m.userData={orig:(m.color?m.color.getHex():0xffffff)};
      o.material=m;mats.push(m);
    }
  });
  scene.add(group);
  bmGhost={kind:kind,w:spec.w,d:spec.d,rot:0,manualRot:false,
    x:controls.target.x,z:controls.target.z,group:group,mats:mats,
    ok:false,reason:'',doorWall:null};
  bmCatalogPick=kind;bmRefreshCatalog();
  bmCatSetOpen(false); /* drawer shrinks after picking a card */
  bmSelCollapsed=false;
  bmGhostMoveAt(bmGhost.x,bmGhost.z);
  bmRenderSel();
}
function bmGhostConfirm(){
  var g=bmGhost;if(!g)return;
  if(g.kind==='door'){
    var wall=g.doorWall;
    if(!wall){bmToast('撳幅牆');return;}
    var has=bmItems.some(function(o){return !o.hidden&&o.kind==='door'
      &&Math.abs(o.x-wall.x)<0.05&&Math.abs(o.z-wall.z)<0.05;});
    if(has){bmToast('已經有門');return;}
    bmPushHistory();
    if(wall.kind==='wall'){wall.kind='doorwall';wall.label='門框牆';}
    var door={id:'add-'+Date.now().toString(36)+'-'+Math.floor(Math.random()*9999),
      kind:'door',label:BM_KINDS.door.label,x:wall.x,z:wall.z,w:1,d:0.5,
      rot:wall.rot||0,exist:null,hidden:false};
    bmItems.push(door);
    bmNoteRecent('door');bmRefreshCatalog();
    bmMarkDirty();bmApplyToScene();bmSpawnFlash(wall);
    bmGhostEnd();bmSelectedId=wall.id;bmSyncSelection();bmRenderSel();
    return;
  }
  var item={id:'add-'+Date.now().toString(36)+'-'+Math.floor(Math.random()*9999),
    kind:g.kind,label:BM_KINDS[g.kind].label,x:g.x,z:g.z,w:g.w,d:g.d,rot:g.rot,
    exist:null,hidden:false};
  var reason=bmPlacementReason(item);
  if(reason){ /* stay in preview so the user can drag to a valid spot */
    g.reason=reason;g.ok=false;bmGhostRefresh();bmToast(reason);
    return;
  }
  bmPushHistory();
  bmItems.push(item);
  if(g.kind==='doorwall'){
    /* direct doorwall card installs its door in the same step:
       same centre, same direction (server checks exactly this) */
    bmItems.push({id:'add-'+Date.now().toString(36)+'-d'
      +Math.floor(Math.random()*9999),
      kind:'door',label:BM_KINDS.door.label,x:g.x,z:g.z,w:1,d:0.5,
      rot:g.rot,exist:null,hidden:false});
  }
  bmNoteRecent(g.kind);bmRefreshCatalog();
  bmMarkDirty();bmApplyToScene();bmSpawnFlash(item);
  bmGhostEnd();
  bmSelectedId=item.id;bmSyncSelection();bmRenderSel();
}
function bmAddItem(kind){
  var spec=BM_KINDS[kind];
  /* spawn at the centre of the camera view (the orbit target), snapped
     to the grid; if that spot is occupied, spiral out to the nearest
     free cell so the new piece never lands inside a wall or another
     piece */
  var cx=bmSnap(controls.target.x),cz=bmSnap(controls.target.z);
  var item={id:'add-'+Date.now().toString(36)+'-'+Math.floor(Math.random()*9999),
    kind:kind,label:spec.label,x:cx,z:cz,
    w:spec.w,d:spec.d,rot:0,exist:null,hidden:false};
  bmClampCentre(item);
  if(bmOverlapCount(item)){
    var found=null;
    for(var rad=1;rad<=60&&!found;rad++)
      for(var dx=-rad;dx<=rad&&!found;dx++){
        var dz=rad-Math.abs(dx);
        var tries=dz?[[dx,dz],[dx,-dz]]:[[dx,0]];
        for(var ti=0;ti<tries.length;ti++){
          item.x=bmSnap(cx+tries[ti][0]*BM_CELL);
          item.z=bmSnap(cz+tries[ti][1]*BM_CELL);
          bmClampCentre(item);
          if(!bmOverlapCount(item)){found=true;break;}
        }
      }
    if(!found){var spot=bmFreeSpot(spec.w,spec.d);item.x=spot.x;item.z=spot.z;}
  }
  if(!bmFloorOK(item)&&!bmFindFloorSpot(item)){
    bmFloorToast(kind);return;
  }
  bmItems.push(item);bmSelectedId=item.id;
  bmMarkDirty();bmApplyToScene();bmRenderSel();
  bmSpawnFlash(item); /* highlight ring so the new piece is obvious */
}
/* expanding highlight ring at a freshly spawned / duplicated piece */
var bmSpawnRing=null,bmSpawnUntil=0;
function bmSpawnFlash(item){
  if(!bmSpawnRing){
    bmSpawnRing=new THREE.Mesh(new THREE.RingGeometry(0.82,1,40),
      new THREE.MeshBasicMaterial({color:0xf6c453,transparent:true,
        opacity:0,depthWrite:false,depthTest:false,side:THREE.DoubleSide}));
    bmSpawnRing.rotation.x=-Math.PI/2;bmSpawnRing.renderOrder=8;
    scene.add(bmSpawnRing);
  }
  var r=Math.max(item.w,item.d)*0.75+0.4;
  bmSpawnRing.position.set(item.x,bmGroundY(item.x,item.z)+0.1,item.z);
  bmSpawnRing.scale.set(r,r,r);
  bmSpawnRing.userData.baseR=r;
  bmSpawnRing.visible=true;
  bmSpawnUntil=performance.now()+1600;
}
function bmUpdateSpawnFlash(){
  if(!bmSpawnRing||!bmSpawnRing.visible)return;
  var left=bmSpawnUntil-performance.now();
  if(left<=0){bmSpawnRing.visible=false;return;}
  var k=1-left/1600; /* 0..1 */
  var pulse=1+Math.sin(k*Math.PI*3)*0.12*(1-k);
  var r=bmSpawnRing.userData.baseR*pulse;
  bmSpawnRing.scale.set(r,r,r);
  bmSpawnRing.material.opacity=0.9*(1-k);
}

/* --- picking + dragging in the scene --- */
var bmRay=new THREE.Raycaster(),bmPointer=new THREE.Vector2();
var bmFloorPlane=new THREE.Plane(new THREE.Vector3(0,1,0),0);
function bmSetRay(e){
  var rect=renderer.domElement.getBoundingClientRect();
  bmPointer.set(((e.clientX-rect.left)/rect.width)*2-1,
    -((e.clientY-rect.top)/rect.height)*2+1);
  bmRay.setFromCamera(bmPointer,camera);
}
function bmFloorPoint(e){
  bmSetRay(e);
  var out=new THREE.Vector3();
  return bmRay.ray.intersectPlane(bmFloorPlane,out)?out:null;
}
function bmItemGroup(item){
  if(item.exist)return bmRegistry[item.exist]?bmRegistry[item.exist].group:null;
  return bmAddedGroups[item.id]?bmAddedGroups[item.id].group:null;
}
function bmPick(e){
  bmSetRay(e);
  if(bmHandleHits.length){
    var hh=bmRay.intersectObjects(bmHandleHits,false);
    if(hh.length)return{handle:hh[0].object.userData.bmHandle,
      item:bmItems.find(function(i){return i.id===hh[0].object.userData.bmItemId;})};
  }
  var targets=Object.keys(bmHitPlanes).map(function(id){return bmHitPlanes[id];});
  bmItems.forEach(function(item){
    if(item.hidden)return;
    var g=bmItemGroup(item);if(g)targets.push(g);
  });
  var hits=bmRay.intersectObjects(targets,true);
  for(var i=0;i<hits.length;i++){
    var node=hits[i].object;
    while(node&&!node.userData.bmItemId)node=node.parent;
    if(!node)continue;
    var item=bmItems.find(function(it){return it.id===node.userData.bmItemId;});
    if(item&&!item.hidden)return{item:item};
  }
  return null;
}
/* Is the pointer on the placement ghost itself (vs empty background)?
   Mesh hit, or floor point inside the footprint padded by a finger's
   worth (0.45m) so thin walls / small pieces are still grabbable.
   This split is what lets one finger orbit the camera from empty
   background yet drag the ghost when it starts on the ghost. */
function bmGhostHit(e){
  if(!bmGhost)return false;
  bmSetRay(e);
  if(bmRay.intersectObject(bmGhost.group,true).length)return true;
  var f=bmFloorPoint(e);if(!f)return false;
  var th=(bmGhost.rot||0)*Math.PI/180;
  var dx=f.x-bmGhost.x,dz=f.z-bmGhost.z;
  var lx=dx*Math.cos(th)-dz*Math.sin(th);
  var lz=dx*Math.sin(th)+dz*Math.cos(th);
  return Math.abs(lx)<=bmGhost.w/2+0.45
    &&Math.abs(lz)<=bmGhost.d/2+0.45;
}
/* Per-gesture touch mode, set in the capture-phase pointerdown BEFORE
   OrbitControls (on the canvas) sees the event: starting on a piece /
   ghost sets ONE=null so that finger drags the piece; starting on
   empty background sets ONE=ROTATE: one finger orbits the camera.
   Top-down plan keeps its fixed orientation: empty drag pans instead
   of tilting out of plan. TWO is always null in build mode:
   OrbitControls can only pick DOLLY_PAN or DOLLY_ROTATE, so the
   two-finger camera (parallel drag pans, pinch zooms, twist orbits)
   is handled by bmTwoFinger* below instead. */
function bmTouchMode(onPiece){
  controls.touches={
    ONE:onPiece?null:(bmTopDown?THREE.TOUCH.PAN:THREE.TOUCH.ROTATE),
    TWO:null};
}
/* ---------- two-finger build camera (Vivy 2026-12-29) ----------
   加雙指拖動平移: two fingers moving in parallel pan the camera
   target, spreading/closing them pinch-zooms, twisting them orbits
   (azimuth). The three are told apart by movement thresholds from
   where the second finger landed: centroid travel (pan, 12px),
   separation change (pinch, 8px) and twist arc at the fingers
   (angle change x half the separation, 8px). Whichever crosses its
   threshold with the largest ratio locks in for the rest of that
   gesture, so a pinch never also pans and a parallel drag never
   zooms. Only incremental movement after the lock is applied, so
   crossing a threshold never makes the camera jump. A second finger
   always cancels any piece/ghost drag first (see pointerdown), so
   the ghost/piece stays put through pan, zoom and twist. Top-down
   plan has a fixed orientation: twist is not a candidate there,
   pan + pinch only. Desktop mouse/WASD camera is untouched. */
var bmTwoFinger=null;
function bmAngleDelta(a,b){
  var d=b-a;
  while(d>Math.PI)d-=2*Math.PI;
  while(d<-Math.PI)d+=2*Math.PI;
  return d;
}
function bmTwoFingerMetrics(){
  var p=bmActivePointers[bmTwoFinger.ids[0]];
  var q=bmActivePointers[bmTwoFinger.ids[1]];
  if(!p||!q)return null;
  return{cx:(p.x+q.x)/2,cy:(p.y+q.y)/2,
    dist:Math.max(1,Math.hypot(q.x-p.x,q.y-p.y)),
    angle:Math.atan2(q.y-p.y,q.x-p.x)};
}
function bmTwoFingerStart(){
  var ids=Object.keys(bmActivePointers).filter(function(id){
    return bmActivePointers[id].type==='touch';});
  if(ids.length!==2){bmTwoFinger=null;return;}
  bmTwoFinger={ids:ids,mode:null,start:null,last:null};
  var m=bmTwoFingerMetrics();
  bmTwoFinger.start=m;bmTwoFinger.last=m;
  camAnim=null; /* camera gesture now, not after the fly-in */
  bmEmptyDown=null; /* not a tap: never deselect on release */
}
function bmTwoFingerMove(e){
  if(!bmTwoFinger
    ||bmTwoFinger.ids.indexOf(String(e.pointerId))<0)return false;
  var m=bmTwoFingerMetrics();if(!m)return true;
  var g=bmTwoFinger,last=g.last;
  if(!g.mode){
    var ratios=[
      ['pan',Math.hypot(m.cx-g.start.cx,m.cy-g.start.cy)/12],
      ['pinch',Math.abs(m.dist-g.start.dist)/8],
      ['twist',bmTopDown?0
        :Math.abs(bmAngleDelta(g.start.angle,m.angle))*g.start.dist/16]
    ];
    var best=null,bestRatio=1;
    ratios.forEach(function(r){
      if(r[1]>=bestRatio){best=r[0];bestRatio=r[1];}
    });
    if(best)g.mode=best;
  }
  if(g.mode==='pan'){
    /* same ground-plane pan as OrbitControls: drag right/down and
       the scene follows the fingers, target moves the other way */
    var offset=camera.position.clone().sub(controls.target);
    var scale=2*offset.length()*Math.tan(camera.fov*Math.PI/360)
      /(renderer.domElement.clientHeight||innerHeight)
      *controls.panSpeed;
    var right=new THREE.Vector3()
      .setFromMatrixColumn(camera.matrix,0);
    var upGround=new THREE.Vector3().crossVectors(camera.up,right);
    var move=new THREE.Vector3()
      .addScaledVector(right,-(m.cx-last.cx)*scale)
      .addScaledVector(upGround,(m.cy-last.cy)*scale);
    camera.position.add(move);controls.target.add(move);
  }else if(g.mode==='pinch'){
    var off=camera.position.clone().sub(controls.target);
    var d=off.length()
      *Math.pow(last.dist/m.dist,controls.zoomSpeed||1);
    d=Math.max(controls.minDistance,
      Math.min(controls.maxDistance,d));
    camera.position.copy(controls.target).add(off.setLength(d));
  }else if(g.mode==='twist'){
    /* fingers clockwise on screen = scene rotates clockwise =
       camera swings the other way round the target */
    var off2=camera.position.clone().sub(controls.target);
    off2.applyAxisAngle(new THREE.Vector3(0,1,0),
      bmAngleDelta(last.angle,m.angle));
    camera.position.copy(controls.target).add(off2);
  }
  g.last=m;
  return true;
}
function bmCarriedFor(item){
  var carried=[];
  if(item.kind!=='room')return carried;
  bmItems.forEach(function(other){
    if(other===item||other.hidden||other.kind==='room')return;
    if(Math.abs(other.x-item.x)<=item.w/2&&Math.abs(other.z-item.z)<=item.d/2)
      carried.push({item:other,x:other.x,z:other.z});
  });
  return carried;
}
function bmDragChanged(){
  if(!bmDrag)return false;
  var s=bmDrag.start,it=bmDrag.item;
  return it.x!==s.x||it.z!==s.z||it.w!==s.w||it.d!==s.d;
}
var bmRightDown=null; /* desktop right-click vs right-drag orbit */
var bmActivePointers={}; /* canvas pointers currently down, by id:
   {x,y,type}; a second one always means the two-finger camera
   gesture (pan/pinch/twist), never a new piece/ghost drag */
function bmEndDrag(){
  document.body.classList.remove('bm-dragging');
  if(!bmDrag)return;
  var changed=bmDragChanged(),before=bmDrag.before,reason=bmDrag.reason;
  bmDrag=null;controls.enabled=true;
  if(changed){
    if(before)bmPushHistory(before);
    bmMarkDirty();bmRenderSel();
  }
  if(reason)bmSelReasonShow(reason);
}
container.addEventListener('contextmenu',function(e){
  if(bmOpen)e.preventDefault(); /* right-drag orbits in build mode */
});
container.addEventListener('pointerdown',function(e){
  if(!bmOpen)return;
  if(e.button!==undefined&&e.button>0){
    /* right/middle drag orbits (OrbitControls), ghost included;
       a right CLICK (barely moved, desktop) cancels / deselects */
    camAnim=null;
    if(e.button===2&&bmIsDesktop())
      bmRightDown={x:e.clientX,y:e.clientY,t:performance.now()};
    if(e.button===1)e.preventDefault();
    return;
  }
  var secondPointer=Object.keys(bmActivePointers).length>0;
  bmActivePointers[e.pointerId]={x:e.clientX,y:e.clientY,
    type:e.pointerType};
  if(secondPointer){
    /* second finger mid-gesture: cancel any piece/ghost drag and
       hand both fingers to the two-finger camera (parallel drag
       pans, pinch zooms, twist orbits), even if this finger landed
       on the ghost itself; a third finger cancels the gesture */
    if(bmGhostDrag){
      bmGhostDrag=null;controls.enabled=true;
      document.body.classList.remove('bm-dragging');
    }
    if(bmDrag)bmEndDrag();
    bmTwoFingerStart();
    return;
  }
  if(bmGhost){
    if(bmIsDesktop()&&e.pointerType==='mouse'){
      /* LifeAfter-style: ghost follows the cursor, left click
         confirms placement (door: click a wall to aim, click
         again / E to install) */
      e.preventDefault();e.stopPropagation();
      if(bmGhost.kind==='door'){
        var pk0=bmPick(e);
        var wall0=pk0&&pk0.item
          &&(pk0.item.kind==='wall'||pk0.item.kind==='doorwall')
          ?pk0.item:null;
        if(wall0&&bmGhost.doorWall!==wall0){
          bmGhost.doorWall=wall0;bmGhostRefresh();return;
        }
        if(!wall0&&!bmGhost.doorWall){bmGhostRefresh();return;}
      }
      bmGhostConfirm();
      return;
    }
    if(bmGhostDrag){ /* second finger: hand both to the camera —
       this upgrades to the two-finger camera (pan/pinch/twist);
       the ghost stays put */
      bmGhostDrag=null;controls.enabled=true;
      document.body.classList.remove('bm-dragging');
      return;
    }
    /* Drag the ghost itself = move it; drag empty background =
       orbit the camera (Vivy 2026-12-29: 放新野轉唔到角度). A door
       ghost aims at the wall it starts on; empty background orbits
       and keeps the current aim. Tap on empty ground does nothing —
       the ghost only moves by dragging it or the D-pad. */
    var doorPick=null,onGhost=false;
    if(bmGhost.kind==='door'){
      var pk=bmPick(e);
      doorPick=pk&&pk.item
        &&(pk.item.kind==='wall'||pk.item.kind==='doorwall')?pk.item:null;
      onGhost=!!doorPick||bmGhostHit(e);
    }else onGhost=bmGhostHit(e);
    if(!onGhost){
      bmTouchMode(false);camAnim=null; /* orbit now, not after fly-in */
      return; /* OrbitControls orbits; ghost untouched */
    }
    bmTouchMode(true);
    e.preventDefault();
    if(e.pointerType==='mouse'||e.pointerType==='pen')
      controls.enabled=false;
    var gf=bmFloorPoint(e);
    bmGhostDrag={pointerId:e.pointerId,px:e.clientX,py:e.clientY,moved:false,
      offX:gf?bmGhost.x-gf.x:0,offZ:gf?bmGhost.z-gf.z:0};
    if(bmGhost.kind==='door'&&doorPick){
      bmGhost.doorWall=doorPick;
      bmGhostRefresh();
    }
    return;
  }
  if(bmDrag){bmEndDrag();return;} /* second finger: hand both to
     the camera (pan/pinch/twist), piece stays where it is */
  var pick=bmPick(e);
  if(!pick||!pick.item){
    bmEmptyDown=[e.clientX,e.clientY];
    bmTouchMode(false);camAnim=null;
    return; /* empty background: one finger / left-drag orbits the
               camera; a tap (barely moved) still deselects */
  }
  bmTouchMode(true); /* this finger drags the piece, not the camera */
  e.preventDefault();
  if(e.pointerType==='mouse'||e.pointerType==='pen')e.stopPropagation();
  var item=pick.item;
  bmSelectedId=item.id;bmSelCollapsed=false;bmCatSetOpen(false);
  bmSyncSelection();bmRenderSel();
  var floor=bmFloorPoint(e);
  if(!floor)return;
  /* touch: bmTouchMode(true) set ONE=null for this finger, so it
     drags the piece while a second finger can still pan/pinch/twist the
     camera; mouse/pen: disable so left-drag moves, not orbits */
  if(e.pointerType==='mouse'||e.pointerType==='pen')
    controls.enabled=false;
  var carried0=pick.handle?[]:bmCarriedFor(item);
  bmDrag={pointerId:e.pointerId,item:item,handle:pick.handle||null,
    before:bmStateSnap(),reason:'',
    startFloor:floor,start:{x:item.x,z:item.z,w:item.w,d:item.d},
    carried:carried0,px:e.clientX,py:e.clientY,
    startOverlap:bmGroupOverlapCount(item,carried0),
    lastGood:{x:item.x,z:item.z,w:item.w,d:item.d,
      carried:carried0.map(function(c){return{x:c.item.x,z:c.item.z};})}};
},true);
window.addEventListener('pointermove',function(e){
  var tracked=bmActivePointers[e.pointerId];
  if(tracked){tracked.x=e.clientX;tracked.y=e.clientY;}
  /* two-finger camera wins over every drag/hover path: the piece or
     ghost being placed never moves while panning/zooming/twisting */
  if(bmOpen&&bmTwoFingerMove(e))return;
  if(bmOpen&&bmGhost){
    if(bmGhostDrag&&bmGhostDrag.pointerId===e.pointerId){
      var gdx=e.clientX-bmGhostDrag.px,gdy=e.clientY-bmGhostDrag.py;
      if(gdx*gdx+gdy*gdy>36){bmGhostDrag.moved=true;
        document.body.classList.add('bm-dragging');}
      if(bmGhostDrag.moved&&bmGhost.kind==='door'){
        /* dragging along walls re-aims the door ghost */
        var pk3=bmPick(e);
        var wall3=pk3&&pk3.item
          &&(pk3.item.kind==='wall'||pk3.item.kind==='doorwall')
          ?pk3.item:null;
        if(wall3&&bmGhost.doorWall!==wall3){
          bmGhost.doorWall=wall3;bmGhostRefresh();
        }
      }else if(bmGhostDrag.moved){
        var gf2=bmFloorPoint(e);
        if(gf2)bmGhostMoveAt(gf2.x+bmGhostDrag.offX,gf2.z+bmGhostDrag.offZ);
      }
      return;
    }
    /* desktop hover-follow only with no button held: right/middle
       drag orbits the camera and must not drag the ghost with it */
    if(!bmGhostDrag&&e.pointerType==='mouse'&&!e.buttons
      &&e.target===renderer.domElement){
      if(bmGhost.kind==='door'&&bmIsDesktop()){
        var pk2=bmPick(e);
        bmGhost.doorWall=pk2&&pk2.item
          &&(pk2.item.kind==='wall'||pk2.item.kind==='doorwall')
          ?pk2.item:null;
        bmGhostRefresh();
      }else{
        var f2=bmFloorPoint(e);if(f2)bmGhostMoveAt(f2.x,f2.z);
      }
      return;
    }
  }
  if(!bmOpen||!bmDrag||e.pointerId!==bmDrag.pointerId)return;
  if(!bmDrag.handle&&!bmDrag.moved){
    var jx=e.clientX-bmDrag.px,jy=e.clientY-bmDrag.py;
    if(jx*jx+jy*jy< (isCoarse?100:0))return; /* finger jitter dead-zone */
    bmDrag.moved=true;
    document.body.classList.add('bm-dragging');
  }
  var floor=bmFloorPoint(e);if(!floor)return;
  var item=bmDrag.item,s=bmDrag.start;
  if(!bmDrag.handle){
    /* drag centre: whole-cell steps from the snapped centre. A move
       that would overlap a wall / another piece slides along it
       (x-only, then z-only) or stays at the last good cell. */
    var nx=bmSnapFor(item,s.x+(floor.x-bmDrag.startFloor.x));
    var nz=bmSnapFor(item,s.z+(floor.z-bmDrag.startFloor.z));
    var lg=bmDrag.lastGood;
    var tryMove=function(tx,tz){
      item.x=tx;item.z=tz;bmClampCentre(item);
      var dx=item.x-s.x,dz=item.z-s.z;
      bmDrag.carried.forEach(function(c){
        c.item.x=c.x+dx;c.item.z=c.z+dz;bmClampCentre(c.item);
      });
      return bmGroupOverlapCount(item,bmDrag.carried)<=bmDrag.startOverlap && bmFloorOK(item);
    };
    if(tryMove(nx,nz)||tryMove(nx,lg.z)||tryMove(lg.x,nz)){
      lg.x=item.x;lg.z=item.z;
      bmDrag.carried.forEach(function(c,i){
        lg.carried[i].x=c.item.x;lg.carried[i].z=c.item.z;});
      if(bmDrag.reason){bmDrag.reason='';bmSelReasonShow('',true);}
    }else{
      var ignore2={};ignore2[item.id]=true;
      bmDrag.carried.forEach(function(c){ignore2[c.item.id]=true;});
      bmDrag.reason=bmPlacementReason(
        {kind:item.kind,x:nx,z:nz,w:item.w,d:item.d,rot:item.rot},ignore2)
        ||'呢個位放唔到';
      bmSelReasonShow(bmDrag.reason,true);
      item.x=lg.x;item.z=lg.z;
      bmDrag.carried.forEach(function(c,i){
        c.item.x=lg.carried[i].x;c.item.z=lg.carried[i].z;});
    }
  }else{
    /* drag an edge arrow: edge snaps to the grid, opposite edge fixed */
    var th=item.rot*Math.PI/180;
    var u={x:Math.cos(th),z:-Math.sin(th)};  /* local +x (east) in world */
    var v={x:Math.sin(th),z:Math.cos(th)};   /* local +z (south) in world */
    var dir=bmDrag.handle,minSize=item.kind==='room'?2:0.5;
    if(dir==='east'||dir==='west'){
      var sEdge=bmSnap(floor.x*u.x+floor.z*u.z);
      var centreS=s.x*u.x+s.z*u.z;
      var fixed=dir==='east'?centreS-s.w/2:centreS+s.w/2;
      var newW=bmClamp(dir==='east'?sEdge-fixed:fixed-sEdge,minSize,20);
      var shift=(newW-s.w)/2*(dir==='east'?1:-1);
      item.w=newW;item.x=s.x+u.x*shift;item.z=s.z+u.z*shift;
    }else{
      var sEdge2=bmSnap(floor.x*v.x+floor.z*v.z);
      var centreS2=s.x*v.x+s.z*v.z;
      var fixed2=dir==='south'?centreS2-s.d/2:centreS2+s.d/2;
      var newD=bmClamp(dir==='south'?sEdge2-fixed2:fixed2-sEdge2,minSize,14);
      var shift2=(newD-s.d)/2*(dir==='south'?1:-1);
      item.d=newD;item.x=s.x+v.x*shift2;item.z=s.z+v.z*shift2;
    }
    bmClampCentre(item);
    if(bmGroupOverlapCount(item,bmDrag.carried)>bmDrag.startOverlap){
      var lg2=bmDrag.lastGood; /* resize into something: keep last good */
      item.x=lg2.x;item.z=lg2.z;item.w=lg2.w;item.d=lg2.d;
    }else{
      bmDrag.lastGood.x=item.x;bmDrag.lastGood.z=item.z;
      bmDrag.lastGood.w=item.w;bmDrag.lastGood.d=item.d;
    }
  }
  bmApplyToScene();
  var sizeEl=bmSelEl.querySelector('.bmSize');
  if(sizeEl)sizeEl.textContent=bmSizeText(item);
});
window.addEventListener('pointerup',function(e){
  delete bmActivePointers[e.pointerId];
  if(bmTwoFinger
    &&bmTwoFinger.ids.indexOf(String(e.pointerId))>=0){
    /* one finger lifted: gesture over. The finger still down does
       nothing until it lifts too (OrbitControls state is NONE after
       a two-finger gesture), so nothing jumps or resumes a drag. */
    bmTwoFinger=null;
    if(bmGhost)bmGhostRefresh(); /* validity re-checked at the new
       angle; the ghost itself never moved */
    return;
  }
  if(e.button===2&&bmRightDown){
    var rdx=e.clientX-bmRightDown.x,rdy=e.clientY-bmRightDown.y;
    var rdt=performance.now()-bmRightDown.t;
    bmRightDown=null;
    if(bmOpen&&bmIsDesktop()&&rdx*rdx+rdy*rdy<=36&&rdt<600){
      if(bmGhost)bmGhostEnd();
      else if(bmSelectedId){
        bmSelectedId=null;bmSyncSelection();bmRenderSel();
      }
    }else if(bmGhost)bmGhostRefresh(); /* orbit ended: validity
       colour/reason re-checked, ghost itself never moved */
    return;
  }
  if(bmGhost&&bmGhostDrag&&e.pointerId===bmGhostDrag.pointerId){
    bmGhostDrag=null;controls.enabled=true;
    document.body.classList.remove('bm-dragging');
    bmGhostRefresh(); /* snapped spot + validity settled on release;
       a tap on the ghost moves nothing (drag it, or use the D-pad) */
    return;
  }
  if(bmOpen&&bmGhost&&e.target===renderer.domElement)
    bmGhostRefresh(); /* empty-background orbit / pinch ended */
  if(bmDrag&&e.pointerId===bmDrag.pointerId)bmEndDrag();
  else if(bmOpen&&bmEmptyDown){
    var dx=e.clientX-bmEmptyDown[0],dy=e.clientY-bmEmptyDown[1];
    bmEmptyDown=null;
    if(dx*dx+dy*dy<=36&&bmSelectedId){ /* tap empty floor: deselect */
      bmSelectedId=null;bmSyncSelection();bmRenderSel();
    }
  }
});
window.addEventListener('pointercancel',function(e){
  delete bmActivePointers[e.pointerId];
  if(bmTwoFinger
    &&bmTwoFinger.ids.indexOf(String(e.pointerId))>=0)
    bmTwoFinger=null;
  if(bmDrag&&e.pointerId===bmDrag.pointerId)bmEndDrag();
  if(bmGhostDrag&&e.pointerId===bmGhostDrag.pointerId){
    bmGhostDrag=null;controls.enabled=true;
  }
  document.body.classList.remove('bm-dragging');
  bmEmptyDown=null;bmRightDown=null;
});
/* ---------- desktop LifeAfter-style keyboard + camera ----------
   E/left-click confirm, Esc/right-click cancel, R/Q rotate 90°,
   arrows nudge one cell (Shift = half-cell fine step), WASD pans
   the build camera (held keys, camera-relative), wheel zooms,
   right/middle drag orbits, Ctrl+D duplicate, Delete delete,
   Ctrl+Z / Ctrl+Y / Ctrl+Shift+Z undo/redo, B toggles build,
   Tab/T top-down plan, F focuses the selection, Enter confirms
   a ghost or (with a two-press safeguard) applies the scene.
   Single-key shortcuts never fire while typing in search/name. */
var bmKeysDown={},bmEnterArmUntil=0,bmExitArmUntil=0;
function bmTyping(){
  var a=document.activeElement;
  return !!a&&(/INPUT|TEXTAREA|SELECT/.test(a.tagName)||a.isContentEditable);
}
function bmApplyMouseButtons(){
  if(bmOpen){ /* build mode, any width: right/middle drag orbits
     (also mid-ghost-placement); left drags pieces / confirms */
    controls.mouseButtons={LEFT:THREE.MOUSE.ROTATE,
      MIDDLE:THREE.MOUSE.ROTATE,RIGHT:THREE.MOUSE.ROTATE};
  }else{
    controls.mouseButtons={LEFT:THREE.MOUSE.ROTATE,
      MIDDLE:THREE.MOUSE.DOLLY,RIGHT:THREE.MOUSE.PAN};
  }
}
function bmFocusSelected(){
  var it=bmGhost||bmSelected();if(!it)return;
  var dir=new THREE.Vector3(camera.position.x-controls.target.x,0,
    camera.position.z-controls.target.z);
  if(dir.lengthSq()<0.01)dir.set(0.4,0,1);
  dir.normalize();
  var dist=Math.max(8,Math.max(it.w,it.d)*1.7+5);
  camAnim={t:0,fromP:camera.position.clone(),fromT:controls.target.clone(),
    toP:new THREE.Vector3(it.x+dir.x*dist,dist*0.78,it.z+dir.z*dist),
    toT:new THREE.Vector3(it.x,0.6,it.z)};
}
function bmDesktopPan(dt){
  if(!bmOpen||!bmIsDesktop())return;
  var fx=0,fz=0;
  if(bmKeysDown.w){fx+=1;} if(bmKeysDown.s){fx-=1;}
  if(bmKeysDown.d){fz+=1;} if(bmKeysDown.a){fz-=1;}
  if(!fx&&!fz)return;
  var fwd=new THREE.Vector3(controls.target.x-camera.position.x,0,
    controls.target.z-camera.position.z);
  if(fwd.lengthSq()<0.01)fwd.set(0,0,-1);
  fwd.normalize();
  var right=new THREE.Vector3(-fwd.z,0,fwd.x);
  var dist=camera.position.distanceTo(controls.target);
  var speed=Math.max(6,dist*0.85)*dt;
  var move=new THREE.Vector3()
    .addScaledVector(fwd,fx*speed).addScaledVector(right,fz*speed);
  camera.position.add(move);controls.target.add(move);
}
function bmGhostNudge(dx,dz,fine){
  var g=bmGhost;if(!g)return;
  if(fine){g.x+=dx*BM_CELL/2;g.z+=dz*BM_CELL/2;bmGhostRefresh();}
  else bmGhostMoveAt(g.x+dx*BM_CELL,g.z+dz*BM_CELL);
}
document.addEventListener('keydown',function(e){
  if(e.isComposing)return;
  if(bmTyping()){
    if(e.key==='Escape'&&document.activeElement.blur)
      document.activeElement.blur();
    return; /* WASD/E/R/Q etc. type normally in search/name */
  }
  var key=(e.key||'').toLowerCase();
  /* B toggles build mode (desktop), with an unsaved-changes guard */
  if(bmIsDesktop()&&key==='b'&&!e.ctrlKey&&!e.metaKey&&!e.altKey){
    e.preventDefault();
    if(!bmOpen){bmSetOpen(true);return;}
    if(bmDirty&&performance.now()>bmExitArmUntil){
      bmExitArmUntil=performance.now()+3000;
      bmToast('有未儲存改動：再撳 B 退出唔儲存，或者 Enter 套用場景');
      return;
    }
    bmDone();return;
  }
  if(!bmOpen)return;
  if((e.ctrlKey||e.metaKey)&&(key==='z')){
    if(e.shiftKey)bmRedo();else bmUndo();
    e.preventDefault();return;
  }
  if((e.ctrlKey||e.metaKey)&&key==='y'){
    bmRedo();e.preventDefault();return;
  }
  if((e.ctrlKey||e.metaKey)&&key==='d'){
    e.preventDefault(); /* never the browser bookmark dialog */
    if(!bmGhost&&bmSelected())bmSelAction('dup');
    return;
  }
  if(e.ctrlKey||e.metaKey||e.altKey)return;
  var desk=bmIsDesktop(),fine=e.shiftKey;
  if(desk&&(key==='w'||key==='a'||key==='s'||key==='d')){
    bmKeysDown[key]=true;camAnim=null;e.preventDefault();return;
  }
  if(desk&&(e.key==='Tab'||key==='t')){
    bmSetTopDown(!bmTopDown);e.preventDefault();return;
  }
  if(desk&&key==='f'){bmFocusSelected();e.preventDefault();return;}
  if(bmGhost){
    if(e.key==='Escape'){bmGhostEnd();e.preventDefault();return;}
    if(key==='r'){bmGhostRotate(90);e.preventDefault();return;}
    if(desk&&key==='q'){bmGhostRotate(-90);e.preventDefault();return;}
    if((desk&&key==='e')||e.key==='Enter'){
      bmGhostConfirm();e.preventDefault();return;
    }
    if(e.key==='ArrowLeft'){bmGhostNudge(-1,0,fine);e.preventDefault();return;}
    if(e.key==='ArrowRight'){bmGhostNudge(1,0,fine);e.preventDefault();return;}
    if(e.key==='ArrowUp'){bmGhostNudge(0,-1,fine);e.preventDefault();return;}
    if(e.key==='ArrowDown'){bmGhostNudge(0,1,fine);e.preventDefault();return;}
    return;
  }
  var item=bmSelected();
  if(e.key==='Escape'){
    if(item){bmSelectedId=null;bmSyncSelection();bmRenderSel();}
    e.preventDefault();return;
  }
  if(e.key==='Enter'&&desk){
    /* apply the scene, guarded: first Enter arms, second saves */
    e.preventDefault();
    if(!bmDirty){bmToast('冇未儲存改動');return;}
    if(performance.now()>bmEnterArmUntil){
      bmEnterArmUntil=performance.now()+3000;
      bmToast('再撳 Enter 套用');
      return;
    }
    bmEnterArmUntil=0;bmSave(true);return;
  }
  if(!item)return;
  var handled=true,step=fine?BM_CELL/2:BM_CELL;
  if(e.key==='Delete'||e.key==='Backspace')bmSelAction('del');
  else if(desk&&key==='r')bmSelAction('rot');
  else if(desk&&key==='q')bmSelAction('rot-');
  else if(e.key==='ArrowLeft')bmNudge(-1,0,step);
  else if(e.key==='ArrowRight')bmNudge(1,0,step);
  else if(e.key==='ArrowUp')bmNudge(0,-1,step);
  else if(e.key==='ArrowDown')bmNudge(0,1,step);
  else handled=false;
  if(handled)e.preventDefault();
});
document.addEventListener('keyup',function(e){
  var key=(e.key||'').toLowerCase();
  if(bmKeysDown[key])delete bmKeysDown[key];
});
window.addEventListener('blur',function(){bmKeysDown={};});

/* --- save / revert / reset / enter / exit --- */
function bmSave(closeAfter){
  var btn=bmHud.querySelector('#bmSave');
  if(!window.__officeLayoutSave){
    bmUpdateSaveLine('儲存唔到');return Promise.resolve(false);
  }
  btn.disabled=true;bmUpdateSaveLine('儲存緊…');
  return window.__officeLayoutSave(bmClone(bmItems)).then(function(payload){
    bmDirty=false;
    bmSavedSnapshot=JSON.stringify(bmItems);
    if(payload)officeScenesSync(payload,false);
    btn.disabled=false;bmUpdateSaveLine();
    bmToast('已儲存');
    if(closeAfter)bmSetOpen(false);
    if(typeof charLayoutChanged==='function')charLayoutChanged(true);
    return true;
  }).catch(function(err){
    btn.disabled=false;
    bmUpdateSaveLine('儲存失敗：'+(err&&err.message?err.message:'再試一次'));
    return false;
  });
}
function bmDone(){
  /* 退出：唔儲存，還原做上次套用／儲存嘅版本 */
  var snap=JSON.parse(bmSavedSnapshot);
  bmItems=snap;bmSelectedId=null;bmDirty=false;
  bmApplyToScene();bmRenderSel();bmUpdateSaveLine();
  bmSetOpen(false);
  if(typeof charLayoutChanged==='function')charLayoutChanged(true);
}
bmHud.querySelector('#bmSave').addEventListener('click',function(){bmSave(true);});
bmHud.querySelector('#bmDone').addEventListener('click',bmDone);
function bmRevertChanges(){
  bmPushHistory();
  bmItems=JSON.parse(bmSavedSnapshot);bmSelectedId=null;bmDirty=false;
  bmApplyToScene();bmRenderSel();bmUpdateSaveLine();
}
bmHud.querySelector('#bmRevert').addEventListener('click',bmRevertChanges);
var bmResetArmed=false,bmResetTimer=null;
function bmResetDefaults(btn){
  btn=btn||bmHud.querySelector('#bmReset');
  if(!bmResetArmed){
    bmResetArmed=true;btn.textContent='確定還原？';
    bmResetTimer=setTimeout(function(){
      bmResetArmed=false;btn.textContent='還原預設';},3000);
    return;
  }
  clearTimeout(bmResetTimer);bmResetArmed=false;btn.textContent='還原預設';
  bmPushHistory();
  bmItems=bmDefaults();bmSelectedId=null;bmMarkDirty();
  bmApplyToScene();bmRenderSel();bmSave(false);
}
bmHud.querySelector('#bmReset').addEventListener('click',function(){
  bmResetDefaults(this);
});
var bmDelAllArmed=false,bmDelAllTimer=null;
function bmDeleteAllItems(btn){
  btn=btn||bmHud.querySelector('#bmDeleteAll');
  if(!bmDelAllArmed){
    bmDelAllArmed=true;btn.textContent='確定刪全部？';
    bmDelAllTimer=setTimeout(function(){
      bmDelAllArmed=false;btn.textContent='刪全部';},6000);
    return;
  }
  clearTimeout(bmDelAllTimer);bmDelAllArmed=false;btn.textContent='刪全部';
  bmPushHistory();
  /* delete all: added pieces go, built-ins hide (還原預設 brings them back) */
  bmItems=bmItems.filter(function(i){return !!i.exist;});
  bmItems.forEach(function(i){i.hidden=true;});
  bmSelectedId=null;bmMarkDirty();
  bmApplyToScene();bmRenderSel();
  bmUpdateSaveLine('已刪全部 · 撳「套用場景」存入 server，「還原預設」可以救返');
}
bmHud.querySelector('#bmDeleteAll').addEventListener('click',function(){
  bmDeleteAllItems(this);
});
/* --- top-down plan view: straight overhead, clear grid, characters
   + quota badges + emoji/speech hidden so walls/floors/furniture
   read like a floor plan. The camera auto-fits the actual building
   bounds (not the whole plate + margin, which left the building
   tiny between sea and grass on a phone). On a portrait phone the
   building's long axis runs vertically on screen (west up, sea to
   the right) so it fills both width and height; pinch zoom and
   two-finger pan stay live either way. Toggling off returns to the
   exact build camera from before; exiting build mode returns to
   the user's reference panorama angle (flyTo('all')). --- */
var bmTopDown=false,bmPrePlanCam=null;
function bmPlanBounds(){
  var minX=Infinity,maxX=-Infinity,minZ=Infinity,maxZ=-Infinity,n=0;
  bmItems.forEach(function(it){
    if(it.hidden)return;
    bmRectCorners(it).forEach(function(c){
      if(c[0]<minX)minX=c[0];if(c[0]>maxX)maxX=c[0];
      if(c[1]<minZ)minZ=c[1];if(c[1]>maxZ)maxZ=c[1];
    });
    n++;
  });
  if(!n||!isFinite(minX))
    return{cx:0,cz:0,w:PLATE_W,d:PLATE_D};
  return{
    cx:bmClamp((minX+maxX)/2,-22,22),
    cz:bmClamp((minZ+maxZ)/2,-18,18),
    w:Math.min(maxX-minX,46),
    d:Math.min(maxZ-minZ,34)
  };
}
function bmSetTopDown(on){
  if(on===bmTopDown)return;
  bmTopDown=on;
  document.body.classList.toggle('bm-plan',on);
  var btn=bmHud.querySelector('#bmTopDown');
  if(btn){
    btn.setAttribute('aria-pressed',on?'true':'false');
    btn.classList.toggle('on',on);
    btn.textContent=on?'返建造視角':'俯視平面';
  }
  /* characters (quota sprites live inside their groups) */
  cat.visible=!on;ghost.visible=!on;
  /* stronger grid in plan view */
  bmGridGroup.traverse(function(n){
    if(n.material){
      if(n.material.userData.planBase===undefined)
        n.material.userData.planBase=n.material.opacity;
      n.material.opacity=on
        ?Math.min(0.85,n.material.userData.planBase*2.6)
        :n.material.userData.planBase;
    }
  });
  if(on){
    bmPrePlanCam={pos:camera.position.clone(),tgt:controls.target.clone()};
    controls.minPolarAngle=0;
    bmSheetSet('collapsed'); /* sheet down: maximum plan area */
    var b=bmPlanBounds();
    var tanH=Math.tan(camera.fov*Math.PI/360);
    var rotate=!bmIsDesktop()&&innerHeight>innerWidth&&b.w>b.d*1.15;
    bmPlanRotated=rotate;
    document.body.classList.toggle('bm-plan-rotated',rotate);
    var cx=b.cx,cz=b.cz,h,toP,toT;
    if(rotate){
      /* long axis vertical: fit building width to ~78% of screen
         height and depth to ~90% of screen width */
      h=Math.max((b.w/0.78)/(2*tanH),
        (b.d/0.90)/(2*tanH*camera.aspect));
      h=bmClamp(h,16,72);
      /* centre the building in the strip between the top toolbar
         and the collapsed sheet (+ selection bar when active):
         screen-up is world -x, so shifting the target east moves
         the building up-screen */
      var bottomOverlay=100+((bmGhost||bmSelected())?80:0);
      cx+=2*h*tanH*((bottomOverlay-52)/2)/Math.max(innerHeight,1);
      toT=new THREE.Vector3(cx,0,cz);
      toP=new THREE.Vector3(cx+0.31,h,cz);
    }else{
      var margin=1.2;
      h=Math.max((b.d/2+margin)/tanH,
        (b.w/2+margin)/(tanH*camera.aspect));
      h=bmClamp(h,18,95);
      toT=new THREE.Vector3(cx,0,cz);
      toP=new THREE.Vector3(cx,h,cz+0.31);
    }
    camAnim={t:0,fromP:camera.position.clone(),fromT:controls.target.clone(),
      toP:toP,toT:toT};
    bmRenderSel(); /* nudge arrows follow the plan orientation */
  }else{
    bmPlanRotated=false;
    document.body.classList.remove('bm-plan-rotated');
    controls.minPolarAngle=0.12;
    if(bmPrePlanCam){
      camAnim={t:0,fromP:camera.position.clone(),fromT:controls.target.clone(),
        toP:bmPrePlanCam.pos.clone(),toT:bmPrePlanCam.tgt.clone()};
      bmPrePlanCam=null;
    }
    bmRenderSel();
  }
}
function bmSetOpen(open){
  bmOpen=open;
  bmKeysDown={};bmRightDown=null;bmActivePointers={};bmTwoFinger=null;
  document.body.classList.remove('bm-dragging');
  bmCatSetOpen(false);bmSelCollapsed=false;
  document.body.classList.toggle('building',open);
  bmApplyMouseButtons();
  bmGridGroup.visible=open;bmHitGroup.visible=open;
  if(open){
    stopFollow();panel.classList.remove('open');
    controls.maxDistance=190; /* zoom right out over the 140m map */
    /* touch: drag a piece/ghost itself to move it, drag empty
       background to orbit, two fingers pan/pinch/twist via
       bmTwoFinger* (TWO=null so OrbitControls stays out of it).
       bmTouchMode re-picks ONE per gesture at pointerdown. */
    controls.touches={ONE:THREE.TOUCH.ROTATE,TWO:null};
    bmEnsureThumbs();
    var portrait=innerHeight>innerWidth;
    var landscapePhone=!portrait&&innerHeight<=520;
    camAnim={t:0,fromP:camera.position.clone(),fromT:controls.target.clone(),
      toP:new THREE.Vector3(0,portrait?42:(landscapePhone?35:34),
        portrait?28:(landscapePhone?22:26)),
      toT:new THREE.Vector3(0,0,0.3)};
    bmRenderSel();bmUpdateSaveLine();bmSyncHistoryBtns();
  }else{
    bmGhostEnd();bmEndDrag();bmSelectedId=null;controls.maxDistance=80;
    controls.touches={ONE:THREE.TOUCH.PAN,TWO:THREE.TOUCH.DOLLY_ROTATE};
    if(bmTopDown)bmSetTopDown(false);
    bmPrePlanCam=null;
    flyTo('all'); /* back to the exact reference panorama angle */
  }
  bmSyncSelection();
}
bmHud.querySelector('#bmUndo').addEventListener('click',bmUndo);
bmHud.querySelector('#bmRedo').addEventListener('click',bmRedo);
bmHud.querySelector('#bmTopDown').addEventListener('click',function(){
  bmSetTopDown(!bmTopDown);
});
/* entry point top-right, always visible (bottom bar scrolls on phone) */
var bmBtn=document.createElement('button');
bmBtn.type='button';bmBtn.id='buildBtn';bmBtn.textContent='建造';
bmBtn.setAttribute('aria-label','開建造模式');
bmBtn.addEventListener('click',function(){bmSetOpen(true);});
document.getElementById('topBtns').appendChild(bmBtn);
if(bmDesktopMq){
  var bmMqChange=function(){
    bmSyncDesktopClass();bmApplyMouseButtons();
    if(bmOpen)bmRenderSel();
  };
  if(bmDesktopMq.addEventListener)bmDesktopMq.addEventListener('change',bmMqChange);
  else if(bmDesktopMq.addListener)bmDesktopMq.addListener(bmMqChange);
}
/* ---------- named scenes ----------
   空場景 (empty ground) is the default preset; the previous office
   layout is preserved as the 辦公室 preset; user scenes are snapshots
   saved from build mode. Switching applies the scene server-side and
   characters replan immediately (empty = free walk, buildings =
   enter through doors and use the furniture). */
var officeScenes=[],officeActiveSceneId=null,officeAppliedKey='';
function officeSceneName(){
  var s=officeScenes.find(function(x){return x.id===officeActiveSceneId;});
  return s?s.name:'自訂場景';
}
function bmEmptyItems(){
  var items=bmDefaults();
  items.forEach(function(i){i.hidden=true;});
  return items;
}
function officeScenesSync(payload,applyItems){
  if(!payload)return;
  officeScenes=payload.scenes||[];
  officeActiveSceneId=(payload.activeSceneId===undefined
    ?null:payload.activeSceneId);
  bmSavedAt=payload.updatedAt||bmSavedAt;
  var applyKey=applyItems
    ?(payload.activeSceneId+'|'+payload.hasLayout+'|'
      +JSON.stringify(payload.items||[])):'';
  if(applyItems&&applyKey===officeAppliedKey&&!bmDirty){
    bmUpdateSaveLine();renderScenePanel();return;
  }
  if(applyItems){
    officeAppliedKey=applyKey;
    bmClearHistory(); /* server scene applied: old undo steps no longer apply */
    if(!payload.hasLayout){
      bmItems=bmDefaults(); /* built-in office defaults */
    }else if(!payload.items||!payload.items.length){
      bmItems=bmEmptyItems(); /* the empty scene */
    }else{
      var merged=bmClone(payload.items);
      /* A layout derived from the built-in office (has visible exist
         pieces) still gains any newly-registered built-ins. A
         from-scratch layout (no visible exist piece, e.g. the
         U-shaped courtyard built via API) must stand alone: the
         built-ins merge in hidden, otherwise the old office renders
         on top of the new scene. */
      var fromScratch=!merged.some(function(i){return i.exist&&!i.hidden;});
      bmDefaults().forEach(function(def){
        if(def.exist&&!merged.some(function(i){return i.exist===def.exist;})){
          if(fromScratch)def.hidden=true;
          merged.push(def);
        }
      });
      bmItems=merged;
    }
    if(bmSelectedId&&!bmSelected())bmSelectedId=null;
    bmDirty=false;
    bmSavedSnapshot=JSON.stringify(bmItems);
    bmApplyToScene();bmRenderSel();
    if(typeof charLayoutChanged==='function')charLayoutChanged(true);
  }
  bmUpdateSaveLine();
  renderScenePanel();
}
/* saved layout from the server (React fetches getLayout on open;
   realtime pushes re-apply it when Leo switches scene) */
window.__officeApplyLayout=function(payload){
  if(bmDirty){ /* never overwrite an edit in progress */
    if(payload){officeScenes=payload.scenes||officeScenes;renderScenePanel();}
    return;
  }
  officeScenesSync(payload,true);
};
var scenePanel=document.createElement('div');
scenePanel.id='scenePanel';
scenePanel.setAttribute('role','dialog');
scenePanel.setAttribute('aria-label','場景清單');
scenePanel.innerHTML=
  '<div class="sceneCard">'
  +'<div class="sceneHandle" aria-hidden="true"><span></span></div>'
  +'<div class="sceneHead"><h2>場景</h2>'
  +'<button type="button" id="sceneClose" aria-label="收起場景清單">收起</button></div>'
  +'<p class="sceneSub">用緊：<b id="sceneNow"></b></p>'
  +'<ul id="sceneList"></ul>'
  +'<form id="sceneSaveForm">'
  +'<input id="sceneNameInput" type="text" maxlength="24" '
  +'placeholder="新場景名" aria-label="新場景名" autocomplete="off">'
  +'<button type="submit" id="sceneSaveBtn">存做新場景</button>'
  +'</form>'
  +'<p id="sceneMsg" role="status"></p>'
  +'<div class="sceneTools" aria-label="建造工具">'
  +'<button type="button" id="sceneRevert">取消改動</button>'
  +'<button type="button" id="sceneReset">還原預設</button>'
  +'<button type="button" id="sceneDeleteAll" class="sceneDel">刪全部</button>'
  +'</div>'
  +'</div>';
document.body.appendChild(scenePanel);
var sceneMsgEl=scenePanel.querySelector('#sceneMsg');
function sceneMsg(t){if(sceneMsgEl)sceneMsgEl.textContent=t||'';}
function renderScenePanel(){
  var nowEl=scenePanel.querySelector('#sceneNow');
  if(nowEl)nowEl.textContent=officeSceneName();
  var list=scenePanel.querySelector('#sceneList');
  if(!list)return;
  list.innerHTML='';
  officeScenes.forEach(function(s){
    var li=document.createElement('li');
    if(s.id===officeActiveSceneId)li.className='on';
    var info=document.createElement('span');info.className='sceneInfo';
    var nm=document.createElement('b');nm.textContent=s.name;
    var meta=document.createElement('small');
    meta.textContent=(s.preset?'預設 · ':'')
      +(s.itemCount===null?'辦公室佈局':(s.itemCount===0?'空地':s.itemCount+' 件嘢'))
      +(s.id===officeActiveSceneId?' · 用緊':'');
    info.appendChild(nm);info.appendChild(meta);
    li.appendChild(info);
    var apply=document.createElement('button');
    apply.type='button';
    apply.textContent=s.id===officeActiveSceneId?'用緊':'切換';
    apply.disabled=s.id===officeActiveSceneId;
    apply.setAttribute('aria-label','切換去場景：'+s.name);
    apply.addEventListener('click',function(){
      if(!window.__officeSceneApply){sceneMsg('切換唔到');return;}
      apply.disabled=true;sceneMsg('切換緊…');
      window.__officeSceneApply(s.id).then(function(payload){
        officeScenesSync(payload,true);
        sceneMsg('');
        bmToast(s.name);
      }).catch(function(err){
        apply.disabled=false;
        sceneMsg('切換失敗：'+(err&&err.message?err.message:'再試一次'));
      });
    });
    li.appendChild(apply);
    if(!s.preset){
      var del=document.createElement('button');
      del.type='button';del.className='sceneDel';del.textContent='刪除';
      del.setAttribute('aria-label','刪除場景：'+s.name);
      var armed=false,armT=null;
      del.addEventListener('click',function(){
        if(!armed){
          armed=true;del.textContent='確定刪？';
          armT=setTimeout(function(){armed=false;del.textContent='刪除';},3000);
          return;
        }
        clearTimeout(armT);
        if(!window.__officeSceneDelete){sceneMsg('未連到 server，刪唔到。');return;}
        del.disabled=true;sceneMsg('刪除緊…');
        window.__officeSceneDelete(s.id).then(function(payload){
          officeScenesSync(payload,false);
          sceneMsg('已刪除「'+s.name+'」。');
        }).catch(function(err){
          del.disabled=false;del.textContent='刪除';
          sceneMsg('刪除失敗：'+(err&&err.message?err.message:'再試一次'));
        });
      });
      li.appendChild(del);
    }
    list.appendChild(li);
  });
}
var scenePanelCloseTimer=null;
function openScenePanel(open){
  if(open){
    if(scenePanelCloseTimer){clearTimeout(scenePanelCloseTimer);
      scenePanelCloseTimer=null;}
    renderScenePanel();sceneMsg('');
    /* display first, then .open next frame so the sheet slides in;
       fully display:none once closed so no invisible controls linger */
    scenePanel.style.display='flex';
    requestAnimationFrame(function(){
      requestAnimationFrame(function(){
        scenePanel.classList.add('open');});
    });
  }else{
    scenePanel.classList.remove('open');
    if(scenePanelCloseTimer)clearTimeout(scenePanelCloseTimer);
    scenePanelCloseTimer=setTimeout(function(){
      scenePanel.style.display='none';scenePanelCloseTimer=null;
    },360);
  }
}
scenePanel.querySelector('#sceneClose').addEventListener('click',function(){
  openScenePanel(false);
});
scenePanel.querySelector('#sceneRevert').addEventListener('click',function(){
  bmRevertChanges();sceneMsg('已取消未儲存改動。');
});
scenePanel.querySelector('#sceneReset').addEventListener('click',function(){
  bmResetDefaults(this);
});
scenePanel.querySelector('#sceneDeleteAll').addEventListener('click',function(){
  bmDeleteAllItems(this);
});
scenePanel.addEventListener('click',function(e){
  if(e.target===scenePanel)openScenePanel(false);
});
/* slide-in sheet: drag the handle / header down to dismiss */
(function sceneSheetSwipe(){
  var card=scenePanel.querySelector('.sceneCard');
  var grip=scenePanel.querySelector('.sceneHandle');
  if(!card||!grip)return;
  var drag=null;
  grip.addEventListener('pointerdown',function(e){
    drag={id:e.pointerId,y:e.clientY,dy:0};
    card.style.transition='none';
    try{grip.setPointerCapture(e.pointerId);}catch(err){}
    e.preventDefault();
  });
  grip.addEventListener('pointermove',function(e){
    if(!drag||e.pointerId!==drag.id)return;
    drag.dy=Math.max(0,e.clientY-drag.y);
    card.style.transform='translateY('+drag.dy+'px)';
  });
  function endDrag(e){
    if(!drag||e.pointerId!==drag.id)return;
    var dy=drag.dy;drag=null;
    card.style.transition='';card.style.transform='';
    if(dy>72)openScenePanel(false);
  }
  grip.addEventListener('pointerup',endDrag);
  grip.addEventListener('pointercancel',endDrag);
})();
scenePanel.querySelector('#sceneSaveForm').addEventListener('submit',function(e){
  e.preventDefault();
  var input=scenePanel.querySelector('#sceneNameInput');
  var name=input.value.trim();
  if(!name){sceneMsg('寫場景名');input.focus();return;}
  if(!window.__officeSceneSave){sceneMsg('儲存唔到');return;}
  var btn=scenePanel.querySelector('#sceneSaveBtn');
  btn.disabled=true;sceneMsg('儲存緊…');
  window.__officeSceneSave(name,bmClone(bmItems)).then(function(payload){
    btn.disabled=false;input.value='';
    bmDirty=false;bmSavedSnapshot=JSON.stringify(bmItems);
    officeScenesSync(payload,false);
    sceneMsg('已儲存');
    bmToast('已儲存');
  }).catch(function(err){
    btn.disabled=false;
    sceneMsg('儲存失敗：'+(err&&err.message?err.message:'再試一次'));
  });
});
var sceneBtn=document.createElement('button');
sceneBtn.type='button';sceneBtn.id='sceneBtn';sceneBtn.textContent='場景';
sceneBtn.setAttribute('aria-label','開場景清單，切換空場景、辦公室同自己存嘅場景');
sceneBtn.addEventListener('click',function(){openScenePanel(true);});
document.getElementById('topBtns').appendChild(sceneBtn);
bmHud.querySelector('#bmScenes').addEventListener('click',function(){
  openScenePanel(true);
});
window.__officeScenes=function(){
  return{activeSceneId:officeActiveSceneId,activeName:officeSceneName(),
    scenes:officeScenes.map(function(s){
      return{id:s.id,name:s.name,preset:s.preset,itemCount:s.itemCount};})};
};
renderScenePanel();
window.__officeRoot=function(){return office;};
window.__officeCam=function(){return{camera:camera,controls:controls};};
window.__officeBuildState=function(){
  return{open:bmOpen,selectedId:bmSelectedId,dirty:bmDirty,
    desktop:bmIsDesktop(),catOpen:bmCatOpen,selCollapsed:bmSelCollapsed,
    sheet:bmSheetState,planRotated:bmPlanRotated,
    planBounds:bmPlanBounds(),
    ghost:window.__bmGhost?window.__bmGhost():null,
    topDown:bmTopDown,undoDepth:bmUndoStack.length,
    redoDepth:bmRedoStack.length,
    recent:bmRecent.slice(),favs:bmFavs.slice(),
    touches:{one:controls.touches.ONE,two:controls.touches.TWO},
    twoFinger:bmTwoFinger?bmTwoFinger.mode:null,
    savedAt:bmSavedAt,cell:BM_CELL,items:bmClone(bmItems),
    plate:{w:PLATE_W,d:PLATE_D,cols:PLATE_W/BM_CELL,rows:PLATE_D/BM_CELL,
      cells:(PLATE_W/BM_CELL)*(PLATE_D/BM_CELL)},
    grid:{cols:BM_GRID_CELLS,rows:BM_GRID_CELLS,cell:BM_CELL,shape:'rect',
      mapHalf:BM_MAP_R,cells:BM_GRID_CELLS*BM_GRID_CELLS}};
};
bmApplyToScene();bmRenderSel();bmUpdateSaveLine();


/* ---------- COO model : VRoid default + GLB/VRM loader (Leo) ----------
   Default COO is the bundled pixiv VRoid Studio official sample avatar
   "Sakurada Fumiriya" (CC0, copyright waived by pixiv Inc. - see
   https://vroid.pixiv.help/hc/en-us/articles/360014788554-Sakurada-Fumiriya ),
   converted with baked idle/walk/sit/wave clips and embedded as
   base64 script data in assets/coo-vroid-data.js (private rendering
   has no base URL for fetching a relative .glb path, which threw
   "Failed to parse URL from assets/coo-vroid.glb"), parsed from
   memory with GLTFLoader.parse().
   It is NOT any game's official model. Leo/Vivy can still supply their
   own .glb/.vrm via the COO GLB button, drag-and-drop, or
   ?cooGlb=<https-url>; the owl stays as fallback/restore. Models are
   normalised to 1.75m tall and follow the same routine. The quota bar
   moves onto the model; desk nameplate and COO sign stay. Custom files
   are read locally in this tab only, never uploaded or stored. */
var glbHolder=new THREE.Group();glbHolder.visible=false;ghost.add(glbHolder);
var glbState={model:null,mixer:null,actions:{},current:null,currentAction:null,
  loading:false,hasClips:false,bundled:false,unlitMats:[]};
var glbStatusEl=document.getElementById('glbStatus');
var glbRestoreBtn=document.getElementById('glbRestore');
function setGlbStatus(msg){if(glbStatusEl)glbStatusEl.textContent=msg;}
function disposeGlbModel(){
  if(!glbState.model)return;
  var old=[];
  glbState.model.traverse(function(n){if(n.isMesh)old.push(n);});
  clickables=clickables.filter(function(m){return old.indexOf(m)===-1;});
  glbState.model.traverse(function(n){
    if(n.geometry)n.geometry.dispose();
    if(n.material){
      (Array.isArray(n.material)?n.material:[n.material]).forEach(function(m){
        for(var k in m){if(m[k]&&m[k].isTexture)m[k].dispose();}
        m.dispose();
      });
    }
  });
  glbHolder.remove(glbState.model);
  if(glbState.mixer)glbState.mixer.stopAllAction();
  glbState.model=null;glbState.mixer=null;glbState.actions={};
  glbState.current=null;glbState.currentAction=null;glbState.hasClips=false;
  glbState.bundled=false;glbState.unlitMats=[];
}
function restoreOwl(silent){
  disposeGlbModel();
  glbHolder.visible=false;
  owlBody.visible=true;
  owlBody.add(leoQuota);leoQuota.position.set(0,2.68,0);
  if(glbRestoreBtn)glbRestoreBtn.disabled=true;
  if(!silent){
    setGlbStatus('已還原貓頭鷹 COO。㩒「VRoid COO」返去 VRoid 造型，或者拖 .glb／.vrm 入畫面換自己嘅模型。');
  }
}
function findGlbClip(clips,patterns){
  for(var p=0;p<patterns.length;p++){
    for(var i=0;i<clips.length;i++){
      if(patterns[p].test((clips[i].name||'').toLowerCase()))return clips[i];
    }
  }
  return null;
}
function playGlbAction(name){
  if(glbState.current===name)return;
  var next=glbState.actions[name]||glbState.actions.idle||null;
  glbState.current=name;
  if(!next||next===glbState.currentAction)return;
  next.reset();next.setEffectiveWeight(1);next.fadeIn(0.25);next.play();
  if(glbState.currentAction)glbState.currentAction.fadeOut(0.25);
  glbState.currentAction=next;
}
function installGlb(gltf,sourceLabel,opts){
  opts=opts||{};
  var model=gltf.scene;
  if(!model)throw new Error('GLB 入面冇場景');
  /* VRM 0.x avatars face -Z in glTF space; the office actors face +Z.
     The bundled VRoid GLB has no VRM extension left, so it passes rotateY. */
  var isVrm0=false;
  try{isVrm0=!!(gltf.parser&&gltf.parser.json&&gltf.parser.json.extensions
    &&gltf.parser.json.extensions.VRM);}catch(e){}
  if(opts.rotateY||isVrm0)model.rotation.y=Math.PI;
  var wrapper=new THREE.Group();wrapper.add(model);
  wrapper.updateMatrixWorld(true);
  var bbox=new THREE.Box3().setFromObject(wrapper);
  var size=new THREE.Vector3();bbox.getSize(size);
  if(!isFinite(size.y)||size.y<0.01||size.y>200)
    throw new Error('量唔到模型高度（'+size.y+'）');
  var centre=new THREE.Vector3();bbox.getCenter(centre);
  model.position.x+=-centre.x;
  model.position.y+=-bbox.min.y;
  model.position.z+=-centre.z;
  wrapper.scale.setScalar(1.75/size.y); /* normal human height: 1.75m */
  var unlitMats=[];
  model.traverse(function(n){
    if(n.isMesh){
      n.receiveShadow=false;n.frustumCulled=false;
      var mats=Array.isArray(n.material)?n.material:[n.material];
      n.castShadow=!mats.some(function(m){return m&&m.transparent;});
      mats.forEach(function(m){
        if(m&&m.isMeshBasicMaterial&&unlitMats.indexOf(m)===-1){
          m.userData.baseColor=m.color.clone();unlitMats.push(m);
        }
      });
    }
  });
  disposeGlbModel();
  glbHolder.add(wrapper);
  glbHolder.visible=true;
  glbHolder.position.y=0;glbHolder.rotation.set(0,0,0);
  glbState.model=wrapper;
  glbState.bundled=!!opts.bundled;
  glbState.vroid=!!opts.vroid;
  glbState.unlitMats=unlitMats;
  owlBody.visible=false;
  ghost.add(leoQuota);leoQuota.position.set(0,2.28,0); /* quota bar retained */
  tagClickable(wrapper,'leo');
  /* animation clips: idle / walk auto, sit-type + wave when present */
  var clips=gltf.animations||[];
  glbState.hasClips=clips.length>0;
  if(clips.length){
    glbState.mixer=new THREE.AnimationMixer(model);
    var idle=findGlbClip(clips,[/idle/,/stand/,/breath/,/rest/]);
    var walk=findGlbClip(clips,[/walk/,/locomotion/,/jog/,/run/]);
    var desk=findGlbClip(clips,[/sit/,/typing/,/type/,/work/,/desk/]);
    var wave=findGlbClip(clips,[/wave/,/greet/,/hello/]);
    if(!idle&&!walk){idle=clips[0];walk=clips[1]||clips[0];}
    if(!idle)idle=walk;
    if(!walk)walk=idle;
    glbState.actions.idle=glbState.mixer.clipAction(idle);
    glbState.actions.walk=glbState.mixer.clipAction(walk);
    if(desk&&desk!==idle)glbState.actions.desk=glbState.mixer.clipAction(desk);
    if(wave){
      var waveAction=glbState.mixer.clipAction(wave);
      waveAction.setLoop(THREE.LoopOnce,1);waveAction.clampWhenFinished=true;
      glbState.actions.wave=waveAction;
      glbState.mixer.addEventListener('finished',function(e){
        if(e.action===waveAction)glbState.current=null;
      });
    }
    glbState.current=null;glbState.currentAction=null;
    playGlbAction('idle');
  }
  if(glbRestoreBtn)glbRestoreBtn.disabled=false;
  if(opts.cooMsg){
    setGlbStatus(opts.cooMsg);
  }else if(opts.bundled){
    setGlbStatus('而家係 VRoid COO：pixiv 官方 sample avatar「Sakurada Fumiriya」（CC0），1.75 米高，'
      +'坐喺位打字、行路、揮手、眨眼都識，額度條同 COO 名牌保留。'
      +'想換造型可以載入自己嘅 GLB／VRM，或者還原貓頭鷹。');
  }else{
    setGlbStatus('已載入「'+sourceLabel+'」，縮放到 1.75 米高，取代咗原本造型。'
      +(clips.length?'搵到 '+clips.length+' 個動作，企定 idle、行路 walk 自動切換。'
        :'呢個模型冇動作片段，會用輕微浮動代替。')
      +'額度條同 COO 名牌保留。㩒「VRoid COO」可以返去預設造型。');
  }
  if(!opts.silent){
    owlWaveUntil=performance.now()+1600;
    burst(ghost.position.x,2.2,ghost.position.z,12);
  }
}
function loadGlbUrl(url,sourceLabel,revokeAfter,opts){
  opts=opts||{};
  if(glbState.loading){setGlbStatus('載入緊，等等先。');return;}
  if(!THREE.GLTFLoader){
    setGlbStatus('呢個版本嘅 3D 引擎冇 GLTFLoader，載入唔到，貓頭鷹 COO 照舊。');
    return;
  }
  glbState.loading=true;
  setGlbStatus(opts.loadingMsg||(opts.bundled?'載入緊 VRoid COO…':'載入緊「'+sourceLabel+'」…'));
  var loader=new THREE.GLTFLoader();
  try{
    if(THREE.MeshoptDecoder&&loader.setMeshoptDecoder)
      loader.setMeshoptDecoder(THREE.MeshoptDecoder);
  }catch(e){/* plain GLB still loads */}
  function fail(msg){
    glbState.loading=false;
    if(revokeAfter)URL.revokeObjectURL(url);
    if(opts.onFail){opts.onFail(msg);return;}
    setGlbStatus(msg+(glbState.model?'原本造型照舊。':'貓頭鷹 COO 照舊。'));
  }
  try{
    loader.load(url,function(gltf){
      glbState.loading=false;
      if(revokeAfter)URL.revokeObjectURL(url);
      try{installGlb(gltf,sourceLabel,opts);}
      catch(err){fail('載入失敗：'+(err.message||err)+'。');}
    },function(ev){
      if(ev&&ev.total>0&&!opts.bundled)
        setGlbStatus('載入緊「'+sourceLabel+'」… '+Math.round(ev.loaded/ev.total*100)+'%');
    },function(err){
      fail(opts.bundled
        ?'VRoid COO 載入失敗，暫時用返貓頭鷹。㩒「VRoid COO」可以再試。'
        :'載入失敗：讀唔到呢個檔案（檔案損壞、需要解壓器，或者網址唔俾跨站讀取）。');
    });
  }catch(err){
    /* FileLoader builds new Request(url) synchronously; an unparseable
       (e.g. relative, in srcdoc private rendering) URL throws here
       instead of reaching onError, so catch it and fall back quietly
       rather than surfacing an uncaught error banner. */
    fail(opts.bundled
      ?'VRoid COO 載入失敗，暫時用返貓頭鷹。㩒「VRoid COO」可以再試。'
      :'載入失敗：呢個網址讀唔到。');
  }
}
function loadGlbBuffer(buffer,sourceLabel,opts){
  opts=opts||{};
  if(glbState.loading){setGlbStatus('載入緊，等等先。');return;}
  if(!THREE.GLTFLoader){
    setGlbStatus('呢個版本嘅 3D 引擎冇 GLTFLoader，載入唔到，貓頭鷹 COO 照舊。');
    return;
  }
  glbState.loading=true;
  setGlbStatus(opts.loadingMsg||(opts.bundled?'載入緊 VRoid COO…':'載入緊「'+sourceLabel+'」…'));
  var loader=new THREE.GLTFLoader();
  try{
    if(THREE.MeshoptDecoder&&loader.setMeshoptDecoder)
      loader.setMeshoptDecoder(THREE.MeshoptDecoder);
  }catch(e){/* plain GLB still loads */}
  function fail(msg){
    glbState.loading=false;
    if(opts.onFail){opts.onFail(msg);return;}
    setGlbStatus(msg+(glbState.model?'原本造型照舊。':'貓頭鷹 COO 照舊。'));
  }
  try{
    loader.parse(buffer,'',function(gltf){
      glbState.loading=false;
      try{installGlb(gltf,sourceLabel,opts);}
      catch(err){fail('載入失敗：'+(err.message||err)+'。');}
    },function(err){
      fail(opts.bundled
        ?'VRoid COO 載入失敗，暫時用返貓頭鷹。㩒「VRoid COO」可以再試。'
        :'載入失敗：讀唔到呢個檔案。');
    });
  }catch(err){
    fail(opts.bundled
      ?'VRoid COO 載入失敗，暫時用返貓頭鷹。㩒「VRoid COO」可以再試。'
      :'載入失敗：讀唔到呢個檔案。');
  }
}
function loadBundledVroid(silent){
  if(glbState.vroid&&glbState.model){
    setGlbStatus('已經係 VRoid COO 喇。');
    return;
  }
  var b64=window.__COO_GLB_B64;
  if(!b64){setGlbStatus('VRoid COO 模型載入唔到，暫時用返貓頭鷹。');return;}
  try{
    var bin=atob(b64);
    var bytes=new Uint8Array(bin.length);
    for(var i=0;i<bin.length;i++)bytes[i]=bin.charCodeAt(i);
    loadGlbBuffer(bytes.buffer,'VRoid COO',{bundled:true,vroid:true,rotateY:true,silent:!!silent});
  }catch(err){
    setGlbStatus('VRoid COO 載入失敗，暫時用返貓頭鷹。㩒「VRoid COO」可以再試。');
  }
}
function loadGlbFile(file){
  if(!file)return;
  if(!/\.(glb|vrm)$/i.test(file.name||'')){
    setGlbStatus('只支援 .glb／.vrm 檔案，呢個係「'+(file.name||'未知')+'」。');
    return;
  }
  if(file.size>80*1024*1024){
    setGlbStatus('檔案太大（超過 80MB），驚部機頂唔順，唔載入住。');
    return;
  }
  loadGlbUrl(URL.createObjectURL(file),file.name,true);
}
var glbFileInput=document.getElementById('glbFile');
var glbBtn=document.getElementById('glbBtn');
if(glbBtn)glbBtn.addEventListener('click',function(){glbFileInput.click();});
var glbBtn2=document.getElementById('glbBtnPanel');
if(glbBtn2)glbBtn2.addEventListener('click',function(){glbFileInput.click();});
glbFileInput.addEventListener('change',function(){
  if(glbFileInput.files&&glbFileInput.files[0])loadGlbFile(glbFileInput.files[0]);
  glbFileInput.value='';
});
if(glbRestoreBtn)glbRestoreBtn.addEventListener('click',function(){restoreOwl(false);});
var glbVroidBtn=document.getElementById('glbVroid');
if(glbVroidBtn)glbVroidBtn.addEventListener('click',function(){loadBundledVroid(false);});
/* drag & drop anywhere on the page */
var dropOverlay=document.getElementById('dropOverlay'),dragDepth=0;
window.addEventListener('dragenter',function(e){
  e.preventDefault();dragDepth++;
  if(e.dataTransfer&&Array.prototype.indexOf.call(e.dataTransfer.types,'Files')>=0)
    dropOverlay.classList.add('show');
});
window.addEventListener('dragover',function(e){e.preventDefault();});
window.addEventListener('dragleave',function(e){
  dragDepth=Math.max(0,dragDepth-1);
  if(!dragDepth)dropOverlay.classList.remove('show');
});
window.addEventListener('drop',function(e){
  e.preventDefault();dragDepth=0;dropOverlay.classList.remove('show');
  var files=e.dataTransfer&&e.dataTransfer.files;
  if(files&&files.length)loadGlbFile(files[0]);
});
/* default COO = bundled VRoid; ?cooGlb=<url> (https or same-origin
   relative only) overrides it, falling back to the VRoid on failure */
(function(){
  try{
    var param=new URLSearchParams(location.search).get('cooGlb');
    if(!param){
      /* default COO = the rigged scan model (assets/coo-rigged.glb).
         ?cooGlb=<url> overrides it; anything that fails falls back to the
         bundled VRoid, then to the owl. */
      setTimeout(function(){
        loadGlbUrl(cooRiggedUrl,'assets/coo-rigged.glb',false,{
          bundled:true,
          loadingMsg:'載入緊 COO 模型…',
          cooMsg:'而家係新 COO：自己掃描嘅造型（1.75 米高），配咗自建骨架同 idle／walk／sit／wave 動作。'
            +'額度條同 COO 名牌保留；㩒「VRoid COO」可以返去原本 VRoid 造型。',
          onFail:function(){loadBundledVroid(true);}
        });
      },700);
      return;
    }
    var resolved=new URL(param,location.href);
    if(resolved.protocol!=='https:'&&resolved.origin!==location.origin){
      loadBundledVroid(true);
      setGlbStatus('?cooGlb 只接受 https 或者同站網址，呢個唔載入，用返 VRoid COO。');
      return;
    }
    loadGlbUrl(resolved.href,resolved.hostname+resolved.pathname,false,{
      onFail:function(){loadBundledVroid(true);}
    });
  }catch(e){loadBundledVroid(true);}
})();
/* ---------- CEO model : rigged CEO scan (assets/ceo-rigged.glb) ----------
   The old procedural cat (catBody) stays as the fallback: if the GLB is
   missing the cat just keeps showing. When it loads, catBody is hidden and
   the GLB (21-bone rig, idle / walk / sit / wave clips) runs the same
   routine: wave on click/preview, walk while moving, sit at the desk. */
var ceoGlbHolder=new THREE.Group();ceoGlbHolder.visible=false;cat.add(ceoGlbHolder);
var ceoGlb={model:null,mixer:null,actions:{},current:null,currentAction:null,hasClips:false};
function ceoGlbPlay(name){
  if(ceoGlb.current===name)return;
  var next=ceoGlb.actions[name]||ceoGlb.actions.idle||null;
  ceoGlb.current=name;
  if(!next||next===ceoGlb.currentAction)return;
  next.reset();next.setEffectiveWeight(1);next.fadeIn(0.25);next.play();
  if(ceoGlb.currentAction)ceoGlb.currentAction.fadeOut(0.25);
  ceoGlb.currentAction=next;
}
function installCeoGlb(gltf){
  var model=gltf.scene;
  var wrapper=new THREE.Group();wrapper.add(model);
  wrapper.updateMatrixWorld(true);
  var bbox=new THREE.Box3().setFromObject(wrapper);
  var size=new THREE.Vector3();bbox.getSize(size);
  if(!isFinite(size.y)||size.y<0.01||size.y>200)throw new Error('量唔到 CEO 模型高度');
  var centre=new THREE.Vector3();bbox.getCenter(centre);
  model.position.x+=-centre.x;
  model.position.y+=-bbox.min.y;
  model.position.z+=-centre.z;
  wrapper.scale.setScalar(1.75/size.y); /* same 1.75m as the COO */
  model.traverse(function(n){
    if(n.isMesh){
      n.receiveShadow=false;n.frustumCulled=false;
      var mats=Array.isArray(n.material)?n.material:[n.material];
      n.castShadow=!mats.some(function(m){return m&&m.transparent;});
    }
  });
  if(ceoGlb.mixer)ceoGlb.mixer.stopAllAction();
  if(ceoGlb.model)ceoGlbHolder.remove(ceoGlb.model);
  ceoGlbHolder.add(wrapper);
  ceoGlbHolder.visible=true;
  ceoGlb.model=wrapper;
  catBody.visible=false;
  cat.add(ceoQuota);ceoQuota.position.set(0,2.28,0);
  tagClickable(wrapper,'ceo');
  var clips=gltf.animations||[];
  ceoGlb.hasClips=clips.length>0;
  if(clips.length){
    ceoGlb.mixer=new THREE.AnimationMixer(model);
    var idle=findGlbClip(clips,[/idle/,/stand/,/breath/,/rest/]);
    var walk=findGlbClip(clips,[/walk/,/locomotion/,/jog/,/run/]);
    var desk=findGlbClip(clips,[/sit/,/typing/,/type/,/work/,/desk/]);
    var wave=findGlbClip(clips,[/wave/,/greet/,/hello/]);
    if(!idle&&!walk){idle=clips[0];walk=clips[1]||clips[0];}
    if(!idle)idle=walk;
    if(!walk)walk=idle;
    ceoGlb.actions.idle=ceoGlb.mixer.clipAction(idle);
    ceoGlb.actions.walk=ceoGlb.mixer.clipAction(walk);
    if(desk&&desk!==idle)ceoGlb.actions.desk=ceoGlb.mixer.clipAction(desk);
    if(wave){
      var wa=ceoGlb.mixer.clipAction(wave);
      wa.setLoop(THREE.LoopOnce,1);wa.clampWhenFinished=true;
      ceoGlb.actions.wave=wa;
      ceoGlb.mixer.addEventListener('finished',function(e){
        if(e.action===wa)ceoGlb.current=null;
      });
    }
    ceoGlb.current=null;ceoGlb.currentAction=null;
    ceoGlbPlay('idle');
  }
}
(function(){
  if(!THREE.GLTFLoader)return;
  try{
    new THREE.GLTFLoader().load(ceoRiggedUrl,function(gltf){
      try{installCeoGlb(gltf);}catch(e){console.warn('CEO model: '+(e.message||e));}
    },undefined,function(){/* keep the procedural cat */});
  }catch(e){/* keep the procedural cat */}
})();
function updateCeoGlb(dt,t){
  if(!ceoGlb.model)return;
  if(ceoGlb.mixer)ceoGlb.mixer.update(dt);
  var a=actors.cat,want;
  if(ceoGlb.actions.wave&&performance.now()<waveUntil)want='wave';
  else if(a.moving)want='walk';
  else if(a.sitting&&ceoGlb.actions.desk)want='desk';
  else want='idle';
  ceoGlbPlay(want);
  /* hips rest on the seat: lift only for seats above chair height */
  var lift=(a.sitting&&!a.moving&&a.seatLift)?a.seatLift:0;
  ceoGlbHolder.position.y+=(lift-ceoGlbHolder.position.y)*Math.min(1,dt*6);
}

function updateGlb(dt,t){
  if(!glbState.model)return;
  if(glbState.mixer)glbState.mixer.update(dt);
  /* unlit (VRoid/MToon-style) materials follow the HK daylight a little,
     so the character does not glow at night */
  if(glbState.unlitMats.length){
    var tint=0.38+0.62*skyDayF;
    for(var mi=0;mi<glbState.unlitMats.length;mi++){
      var m=glbState.unlitMats[mi];
      m.color.copy(m.userData.baseColor).multiplyScalar(tint);
    }
  }
  var a=actors.owl;
  var want;
  if(glbState.actions.wave&&performance.now()<owlWaveUntil)want='wave';
  else if(a.moving)want='walk';
  else if(a.sitting&&glbState.actions.desk&&(a.atDesk||glbState.bundled))want='desk';
  else want='idle';
  playGlbAction(want);
  /* Bundled VRoid sit clip already drops the hips to chair height
     (sofa cushion is higher, so lift a little there). Other models
     keep the old behaviour: lower the standing model when seated. */
  var targetY=0;
  if(a.sitting&&!a.moving)
    targetY=glbState.bundled
      ?(a.atDesk?0:(a.seatLift!==null&&a.seatLift!==undefined?a.seatLift:0.16))
      :-0.48;
  if(!glbState.hasClips){
    if(a.moving){
      targetY+=Math.abs(Math.sin(t*9))*(reduced?0.015:0.045);
      glbHolder.rotation.z=Math.sin(t*9)*(reduced?0.01:0.035);
    }else{
      targetY+=Math.sin(t*1.8)*(reduced?0.004:0.012);
      glbHolder.rotation.z*=0.9;
    }
  }
  glbHolder.position.y+=(targetY-glbHolder.position.y)*Math.min(1,dt*6);
  /* quota bar follows head height: lower while seated */
  var quotaY=(a.sitting&&!a.moving)?1.66:2.28;
  leoQuota.position.y+=(quotaY-leoQuota.position.y)*Math.min(1,dt*6);
}


/* ---------- autonomous behaviour follows the CURRENT scene ----------
   No fixed office routine any more: each character plans from the
   live layout. Empty scene -> free walk / idle / wave on the grass.
   Buildings/furniture present -> pathfind through door gaps (A* over
   the layout colliders), enter rooms and use real furniture: own
   desk (sit + type), sofa/chair (sit), coffee counter/fridge/vending
   (stand), meeting seats, TV/whiteboard/bookshelf (stand). Seats are
   reserved per character so CEO/COO never fight over the same one,
   and a layout change (scene switch, build edit, delete) replans
   both immediately — deleted destinations are simply skipped. */
var USABLE_KINDS={chair:1,cat_chair:1,sofa:1,desk:1,table:1,tv:1,whiteboard:1,
  fridge:1,counter:1,bookshelf:1,bed:1,armchair:1,piano:1,
  aquarium:1,fireplace:1,vending:1,pooltable:1,smallbed:1,printer:1,
  bench:1,workstation:1,task_board:1,reception_counter:1,fountain:1,
  coffee_machine:1,water_dispenser:1,snack_rack:1,telescope:1};
function actorOf(who){return who==='ceo'?actors.cat:actors.owl;}
function otherWho(who){return who==='ceo'?'coo':'ceo';}
function modeOf(who){return who==='ceo'?ceoMode:cooMode;}
function visibleItem(id){
  for(var i=0;i<bmItems.length;i++)
    if(bmItems[i].id===id&&!bmItems[i].hidden)return bmItems[i];
  return null;
}
function spotForItem(item,who,slot){
  var th=(item.rot||0)*Math.PI/180;
  var ux=Math.cos(th),uz=-Math.sin(th);   /* local +x in world */
  var vx=Math.sin(th),vz=Math.cos(th);    /* local +z in world */
  function local(lx,lz){
    return[item.x+ux*lx+vx*lz,item.z+uz*lx+vz*lz];
  }
  var faceNorth=th+Math.PI;               /* facing local -z */
  var pt,sitting=false,atDesk=false,faceYaw=faceNorth;
  var approach=null,seatTop=null;
  if(item.kind==='chair'||item.kind==='armchair'||item.kind==='cat_chair'){
    /* seat anchor over the cushion centre; approach/exit point in
       front of the chair (local -z) so the character walks in and
       stands up facing out, never through the backrest */
    pt=local(0,item.kind==='cat_chair'?-0.02:-0.05);sitting=true;
    approach=local(0,-(item.d/2+0.35)); /* close enough that the A* leg into the seat always connects */
    seatTop=item.kind==='armchair'?0.63:0.57;
  }else if(item.kind==='sofa'){
    var lx=item.w>1.7?(slot?item.w/4:-item.w/4):0;
    pt=local(lx,-0.08);sitting=true;seatTop=0.82;
  }else if(item.kind==='bed'||item.kind==='smallbed'){
    pt=local(0,item.d/2-0.4);sitting=true;
  }else if(item.kind==='bench'){
    pt=local(0,-0.02);sitting=true;seatTop=0.50;
  }else if(item.kind==='desk'||item.kind==='workstation'){
    var dx2=item.w>2.4?(slot?item.w/4:-item.w/4):0;
    pt=local(dx2,item.d/2+0.5);sitting=true;atDesk=true;
  }else if(item.exist==='coffeeCounter'){
    pt=local(-item.w/2-0.6,0);faceYaw=Math.atan2(ux,uz); /* face the counter */
  }else{
    pt=local(0,item.d/2+0.6);
  }
  /* lift so GLB hips (tuned to a 0.57m chair) rest on this seat:
     chair/cat_chair/bench/armchair need none, sofa keeps its +0.16 */
  var seatLift=seatTop===null?null
    :Math.max(0,Math.min(0.25,seatTop-0.66));
  return{x:pt[0],z:pt[1],sitting:sitting,atDesk:atDesk,faceYaw:faceYaw,
    approach:approach,seatLift:seatLift,
    use:item.kind,itemId:item.id,label:item.label,
    key:item.id+':'+(slot||0)};
}
function usableSpots(who,filter){
  var other=actorOf(otherWho(who)),a=actorOf(who),out=[];
  bmItems.forEach(function(item){
    if(item.hidden||!USABLE_KINDS[item.kind])return;
    if(filter&&!filter(item))return;
    var slots=(item.kind==='sofa'&&item.w>1.7)
      ||(item.kind==='desk'&&item.w>2.4)?[0,1]:[0];
    slots.forEach(function(slot){
      var spot=spotForItem(item,who,slot);
      if(other.reservedKey&&other.reservedKey===spot.key)return;
      spot.dist=Math.hypot(spot.x-a.g.position.x,spot.z-a.g.position.z);
      out.push(spot);
    });
  });
  return out;
}
function pickSpot(who,filter){
  var spots=usableSpots(who,filter);
  if(!spots.length)return null;
  spots.sort(function(p,q){
    return (p.dist+Math.random()*7)-(q.dist+Math.random()*7);});
  return spots[0];
}
function isCoffeeItem(item){
  return item.exist==='coffeeCounter'||item.kind==='fridge'
    ||item.kind==='vending'
    ||(item.kind==='counter'&&/咖啡|coffee/i.test(item.label||''));
}
function deskSpot(who){
  var ownExist=who==='ceo'?'ceoDesk':'leoDesk';
  var own=pickSpot(who,function(i){return i.exist===ownExist;});
  if(own)return own;
  return pickSpot(who,function(i){return i.kind==='desk';})
    ||pickSpot(who,function(i){return i.kind==='chair'||i.kind==='cat_chair';});
}
function coffeeSpot(who){
  return pickSpot(who,isCoffeeItem)
    ||pickSpot(who,function(i){return i.kind==='sofa'||i.kind==='counter';});
}
function meetingSpot(who){
  var room=null;
  bmItems.forEach(function(i){
    if(!i.hidden&&i.exist==='meetRoom')room=i;});
  if(room){
    var th=(room.rot||0)*Math.PI/180;
    var ux=Math.cos(th),uz=-Math.sin(th),vx=Math.sin(th),vz=Math.cos(th);
    var lx=-0.15*room.w/5.2,lz=(who==='ceo'?-1.25:1.35)*room.d/5.2;
    return{x:room.x+ux*lx+vx*lz,z:room.z+uz*lx+vz*lz,
      sitting:true,atDesk:false,
      faceYaw:th+(who==='ceo'?0:Math.PI),
      use:'chair',itemId:room.id,label:room.label,
      key:room.id+':meet:'+who};
  }
  return pickSpot(who,function(i){
      return i.kind==='chair'||i.kind==='cat_chair'||i.kind==='table';})
    ||pickSpot(who,function(i){return i.kind==='sofa';});
}
function wanderPoint(who){
  var a=actorOf(who),other=actorOf(otherWho(who));
  var colliders=bmColliders();
  var rooms=bmItems.filter(function(i){return !i.hidden&&i.kind==='room';});
  for(var tries=0;tries<16;tries++){
    var x,z;
    if(rooms.length&&Math.random()<0.55){
      var room=rooms[Math.floor(Math.random()*rooms.length)];
      var th=(room.rot||0)*Math.PI/180;
      var lx=(Math.random()-0.5)*Math.max(0.5,room.w-2.2);
      var lz=(Math.random()-0.5)*Math.max(0.5,room.d-2.2);
      x=room.x+Math.cos(th)*lx+Math.sin(th)*lz;
      z=room.z-Math.sin(th)*lx+Math.cos(th)*lz;
    }else{
      x=(Math.random()-0.5)*26;
      z=-8+Math.random()*19;
    }
    if(z<islandZmin(x)+1.2)continue;
    if(Math.hypot(x-other.g.position.x,z-other.g.position.z)<2.4)continue;
    var inside=false;
    for(var i=0;i<colliders.length;i++)
      if(bmPointInRect(x,z,colliders[i],0.42)){inside=true;break;}
    if(inside)continue;
    return[x,z];
  }
  return[a.g.position.x,a.g.position.z];
}
function planIdle(who,dur,wave){
  var a=actorOf(who);
  a.queue=[];a.reservedKey=null;a.sitting=false;a.atDesk=false;
  a.using=null;
  a.plan={state:'idle',until:performance.now()+dur*1000,spot:null};
  if(wave){
    if(who==='ceo')waveUntil=performance.now()+2000;
    else owlWaveUntil=performance.now()+2000;
  }
}
/* walk-in / stand-up legs for seats: leave via the front approach
   point of the seat you are on, enter via the front approach point
   of the seat you are heading to — never through a backrest */
function seatQueue(a,spot){
  var pts=[];
  if(a.seatExit)pts.push(a.seatExit);
  if(spot.approach)pts.push(spot.approach);
  pts.push([spot.x,spot.z]);
  return pts;
}
function exitQueue(a,pts){
  return a.seatExit?[a.seatExit].concat(pts):pts;
}
function setSeatQueue(a,spot){
  if(setQueue(a,seatQueue(a,spot)))return true;
  /* approach point blocked (furniture in front): walk straight in */
  return setQueue(a,exitQueue(a,[[spot.x,spot.z]]));
}
function goToSpot(who,spot,dur,fx){
  var a=actorOf(who);
  if(!spot)return false;
  if(!setSeatQueue(a,spot))return false;
  a.seatExit=null;
  a.reservedKey=spot.key;
  a.sitting=false;a.atDesk=false;a.faceYaw=null;a.using=null;
  a.plan={state:'walk',spot:spot,dur:dur,fx:fx||null,until:0};
  return true;
}
function goWander(who){
  var a=actorOf(who),pt=wanderPoint(who);
  if(Math.hypot(pt[0]-a.g.position.x,pt[1]-a.g.position.z)<0.6){
    planIdle(who,2.5+Math.random()*2.5,Math.random()<0.35);
    return true;
  }
  if(!setQueue(a,exitQueue(a,[pt]))){
    planIdle(who,2+Math.random()*2,false);
    return false;
  }
  a.seatExit=null;
  a.reservedKey=null;a.sitting=false;a.atDesk=false;
  a.faceYaw=null;a.using=null;
  a.plan={state:'wander',spot:null,
    dur:2.5+Math.random()*3,until:0};
  return true;
}
function planNext(who){
  if(modeOf(who))return;
  var hasUsable=usableSpots(who).length>0;
  if(!hasUsable){
    /* empty scene (or nothing usable): free walk, idle, wave */
    if(Math.random()<0.72)goWander(who);
    else planIdle(who,2.5+Math.random()*3,Math.random()<0.5);
    return;
  }
  var roll=Math.random(),tried=[];
  function attempt(name,spot,dur,fx){
    tried.push(name);
    return spot&&goToSpot(who,spot,dur,fx);
  }
  var pools=[
    ['desk',function(){return deskSpot(who);},10+Math.random()*7,null],
    ['coffee',function(){return coffeeSpot(who);},5+Math.random()*4,'rest'],
    ['meeting',function(){return meetingSpot(who);},7+Math.random()*5,null],
    ['stand',function(){return pickSpot(who,function(i){
        return i.kind==='tv'||i.kind==='whiteboard'
          ||i.kind==='bookshelf'||i.kind==='aquarium'
          ||i.kind==='fireplace'||i.kind==='piano'
          ||i.kind==='pooltable'||i.kind==='printer'
          ||i.kind==='table';});},5+Math.random()*4,null],
    ['sofa',function(){return pickSpot(who,function(i){
        return i.kind==='sofa'||i.kind==='armchair'||i.kind==='cat_chair'
          ||i.kind==='bed'||i.kind==='smallbed';});},7+Math.random()*5,'rest']
  ];
  var order=roll<0.36?[0,2,1,3,4]
    :roll<0.56?[1,4,0,2,3]
    :roll<0.72?[2,0,3,1,4]
    :roll<0.86?[3,4,1,0,2]:[4,1,2,0,3];
  if(Math.random()<0.13){goWander(who);return;}
  for(var i=0;i<order.length;i++){
    var p=pools[order[i]];
    if(attempt(p[0],p[1](),p[2],p[3]))return;
  }
  goWander(who);
}
function updatePlan(who){
  if(modeOf(who))return;
  var a=actorOf(who),now=performance.now();
  if(!a.plan){planNext(who);return;}
  if(a.plan.state==='walk'||a.plan.state==='wander'){
    if(a.queue.length)return;
    /* arrived */
    if(a.plan.state==='walk'&&a.plan.spot){
      var spot=a.plan.spot;
      if(!visibleItem(spot.itemId)){planNext(who);return;}
      a.sitting=spot.sitting;a.atDesk=spot.atDesk;
      a.faceYaw=spot.faceYaw;a.using=spot.use;
      a.seatExit=spot.approach||null;
      a.seatLift=spot.seatLift===undefined?null:spot.seatLift;
      if(a.plan.fx)showEmoji(who,a.plan.fx);
      burst(a.g.position.x,1.9,a.g.position.z,6);
    }else{
      a.faceYaw=Math.random()*Math.PI*2;
      if(Math.random()<0.3){
        if(who==='ceo')waveUntil=now+1800;
        else owlWaveUntil=now+1800;
      }
    }
    a.plan={state:'use',spot:a.plan.spot,
      until:now+(a.plan.dur||5)*1000};
    return;
  }
  if(now>=a.plan.until){
    a.reservedKey=null;
    planNext(who);
  }
}
/* layout changed (scene switch / build edit / delete / apply):
   cancel plans whose destination vanished or moved, push characters
   out of anything that landed on them, and replan right away */
var charReplanTimer=null;
function charLayoutChangedSoon(){
  if(charReplanTimer)clearTimeout(charReplanTimer);
  charReplanTimer=setTimeout(function(){
    charReplanTimer=null;charLayoutChanged(false);
  },450);
}
function charLayoutChanged(immediate){
  ['ceo','coo'].forEach(function(who){
    var a=actorOf(who);
    charCollidePush(a);
    var arrive=who==='ceo'?ceoArrive:cooArrive;
    if(modeOf(who)){
      if(arrive&&arrive.itemId&&!visibleItem(arrive.itemId)){
        if(who==='ceo'){ceoMode=null;ceoArrive=null;}
        else{cooMode=null;cooArrive=null;}
        a.queue=[];a.reservedKey=null;a.sitting=false;
        a.atDesk=false;a.using=null;a.plan=null;
      }else if(a.queue.length&&arrive){
        /* reroute around the new layout to the same destination */
        var dest=a.queue[a.queue.length-1];
        if(!setQueue(a,[dest])){
          if(who==='ceo'){ceoMode=null;ceoArrive=null;}
          else{cooMode=null;cooArrive=null;}
          a.reservedKey=null;a.plan=null;
        }
      }
      return;
    }
    if(!a.plan){
      a.sitting=false;a.atDesk=false;a.using=null;a.reservedKey=null;
      return;
    }
    var spot=a.plan.spot;
    if(spot){
      var item=visibleItem(spot.itemId);
      var fresh=item&&item.kind!=='room'?spotForItem(item,who,
        spot.key.split(':').pop()==='1'?1:0):null;
      if(!item||(fresh&&Math.hypot(fresh.x-spot.x,fresh.z-spot.z)>0.7)){
        a.queue=[];a.reservedKey=null;a.sitting=false;
        a.atDesk=false;a.using=null;a.plan=null;
        return;
      }
    }
    if(a.queue.length&&spot){
      if(!setQueue(a,[[spot.x,spot.z]])){
        a.reservedKey=null;a.plan=null;
      }
    }else if(immediate&&a.plan.state!=='walk'){
      /* scene switched under them: pick a fresh activity now */
      a.reservedKey=null;a.sitting=false;a.atDesk=false;
      a.using=null;a.plan=null;
    }
  });
}
window.__officeBehaviour=function(){
  function info(who){
    var a=actorOf(who);
    return{mode:modeOf(who),
      plan:a.plan?a.plan.state:null,
      using:a.using||null,
      target:a.plan&&a.plan.spot?a.plan.spot.label:null,
      reserved:a.reservedKey||null,
      queue:a.queue.length,
      x:Math.round(a.g.position.x*100)/100,
      z:Math.round(a.g.position.z*100)/100,
      y:Math.round(a.g.position.y*100)/100,
      sitting:a.sitting,atDesk:a.atDesk};
  }
  return{ceo:info('ceo'),coo:info('coo'),
    usable:usableSpots('ceo').length+usableSpots('coo').length,
    rooms:bmItems.filter(function(i){
      return !i.hidden&&i.kind==='room';}).length};
};


/* ---------- CEO + COO command channel ----------
   setCommand (server action) stores each command with a unique id +
   timestamp; getState carries the latest per character and the server
   pushes it to open pages immediately. handleCharCommand executes a
   command only when
   its id is new to this page, so a resync never repeats it, and a
   stale command from before the page opened is marked seen without
   replaying. While a command holds a character (ceoMode/cooMode),
   the routine drives only the other one; 'routine' walks them back
   to their desk and hands control back. Commands never make the
   character speak — that is the say API's job alone. */
var ceoMode=null,cooMode=null;
var ceoArrive=null,cooArrive=null;
var lastCommandId={ceo:0,coo:0};
/* Command destinations resolve from the CURRENT layout: desk =
   own desk (or any desk/chair), meeting = meeting room seat (or
   chairs/table), coffee = coffee counter/fridge/vending (or sofa).
   When the destination does not exist in this scene the command is
   skipped honestly — the character waves and stays put instead of
   walking to a fixed coordinate in an empty field. */
function commandSpot(who,cmd){
  if(cmd==='desk')return deskSpot(who);
  if(cmd==='meeting')return meetingSpot(who);
  if(cmd==='coffee')return coffeeSpot(who);
  if(cmd==='use')return pickSpot(who);
  return null;
}
function executeCharCommand(who,cmd,cx,cz){
  var a=actorOf(who);
  var setMode=function(m){if(who==='ceo')ceoMode=m;else cooMode=m;};
  var setArrive=function(v){if(who==='ceo')ceoArrive=v;else cooArrive=v;};
  if(who==='ceo')endPreview();
  if(cmd==='wave'){
    if(who==='ceo')waveUntil=performance.now()+2400;
    else owlWaveUntil=performance.now()+2400;
    burst(a.g.position.x,2.2,a.g.position.z,10);
    showEmoji(who,'greet');
    return; /* momentary: behaviour / current hold continues after */
  }
  if(cmd==='idle'){
    setMode('idle');setArrive(null);a.queue=[];a.using=null;
    a.reservedKey=null;a.plan=null;
    a.sitting=false;a.atDesk=false;a.faceYaw=0;
    return;
  }
  if(cmd==='routine'){
    setMode(null);setArrive(null);a.queue=[];a.reservedKey=null;
    a.sitting=false;a.atDesk=false;a.using=null;a.plan=null;
    planNext(who);
    return;
  }
  if(cmd==='ceo'||cmd==='coo'){
    var other=actorOf(cmd);
    var tx=other.g.position.x+1.1,tz=other.g.position.z+0.4;
    setMode(cmd);
    if(!setQueue(a,exitQueue(a,[[tx,tz]]))){setMode(null);planNext(who);return;}
    a.seatExit=null;
    a.reservedKey=null;a.plan=null;
    a.sitting=false;a.atDesk=false;a.faceYaw=null;a.using=null;
    setArrive({sitting:false,atDesk:false,
      faceYaw:Math.atan2(other.g.position.x-tx,other.g.position.z-tz),
      wave:true,use:null,useLabel:null,itemId:null,release:false});
    return;
  }
  if(cmd==='goto'&&typeof cx==='number'&&typeof cz==='number'){
    setMode('goto');
    if(!setQueue(a,exitQueue(a,[[cx,cz]]))){
      /* unreachable (inside a wall / no door): stay put, wave */
      setMode(null);a.plan=null;
      if(who==='ceo')waveUntil=performance.now()+1800;
      else owlWaveUntil=performance.now()+1800;
      planNext(who);
      return;
    }
    a.seatExit=null;
    a.reservedKey=null;a.plan=null;
    a.sitting=false;a.atDesk=false;a.faceYaw=null;a.using=null;
    setArrive({sitting:false,atDesk:false,faceYaw:0,
      wave:false,use:null,useLabel:null,itemId:null,release:false});
    return;
  }
  if(cmd==='coffee')showEmoji(who,'rest');
  var spot=commandSpot(who,cmd);
  if(!spot){
    /* destination does not exist in this scene: skip, wave, carry on */
    setMode(null);setArrive(null);a.plan=null;
    if(who==='ceo')waveUntil=performance.now()+1800;
    else owlWaveUntil=performance.now()+1800;
    planNext(who);
    return;
  }
  setMode(cmd);
  if(!setSeatQueue(a,spot)){
    setMode(null);setArrive(null);a.plan=null;
    planNext(who);
    return;
  }
  a.seatExit=null;
  a.reservedKey=spot.key;a.plan=null;
  a.sitting=false;a.atDesk=false;a.faceYaw=null;a.using=null;
  setArrive({sitting:spot.sitting,atDesk:spot.atDesk,
    faceYaw:spot.faceYaw,approach:spot.approach||null,
    seatLift:spot.seatLift===undefined?null:spot.seatLift,
    wave:spot.use==='tv'||spot.use==='whiteboard',
    use:spot.use,useLabel:spot.label,itemId:spot.itemId,
    release:false});
}
function handleCharCommand(who,c){
  if(!c||typeof c.id!=='number'||!c.command)return;
  var at=Date.parse(c.createdAt)||0;
  if(who==='ceo')liveState.ceoCommand={id:c.id,command:c.command,at:at};
  else liveState.cooCommand={id:c.id,command:c.command,at:at};
  if(c.id<=lastCommandId[who])return; /* already handled: never repeat */
  var first=lastCommandId[who]===0;
  lastCommandId[who]=c.id;
  /* a command sent before this page opened (or long ago) is seen,
     not replayed; a fresh one executes exactly once */
  if(at&&Date.now()-at>(first?30000:120000))return;
  executeCharCommand(who,c.command,c.x,c.z);
}
function charState(who){
  var a=who==='ceo'?actors.cat:actors.owl;
  return{mode:who==='ceo'?ceoMode:cooMode,
    lastCommandId:lastCommandId[who],queue:a.queue.length,
    x:a.g.position.x,z:a.g.position.z,y:a.g.position.y,
    plan:a.plan?a.plan.state:null,
    target:a.plan&&a.plan.spot?a.plan.spot.label:null,
    sitting:a.sitting,atDesk:a.atDesk,using:a.using||null};
}
window.__officeCeoState=function(){return charState('ceo');};
window.__officeCooState=function(){return charState('coo');};
function moveActor(a,dt){
  a.moving=false;
  if(!a.queue.length){a.vel=0;return;}
  var tgt=a.queue[0];
  var dx=tgt[0]-a.g.position.x,dz=tgt[1]-a.g.position.z;
  var dist=Math.hypot(dx,dz);
  /* ease in from a standstill, ease out approaching the final waypoint */
  var last=a.queue[a.queue.length-1];
  var remain=Math.hypot(last[0]-a.g.position.x,last[1]-a.g.position.z);
  var want=a.speed*Math.min(1,0.35+remain/1.6);
  a.vel=(a.vel||0)+(want-(a.vel||0))*Math.min(1,dt*3.2);
  var stepLen=Math.max(a.vel,0.35)*dt;
  if(dist<=Math.max(stepLen,0.03)){
    a.g.position.x=tgt[0];a.g.position.z=tgt[1];a.queue.shift();
    if(!a.queue.length)a.vel=0;
  }else{
    a.g.position.x+=dx/dist*stepLen;a.g.position.z+=dz/dist*stepLen;
  }
  charCollidePush(a); /* never clip through a wall / furniture */
  a.moving=true;
  var targetYaw=Math.atan2(dx,dz),dy=targetYaw-a.g.rotation.y;
  while(dy>Math.PI)dy-=Math.PI*2;while(dy<-Math.PI)dy+=Math.PI*2;
  a.g.rotation.y+=dy*Math.min(1,dt*6.5);
}
function poseActor(a,dt,t,amp){
  if(a.moving){
    a.phase+=dt*(5+((a.vel||0)/a.speed)*6)*amp;
    /* body height eases from seated height to walking bob, never snaps */
    a.body.position.y+=(Math.abs(Math.sin(a.phase))*0.07-a.body.position.y)*Math.min(1,dt*5);
    a.body.rotation.z=Math.sin(a.phase)*0.055;
    a.armL.rotation.x=Math.sin(a.phase)*(a.waveArm==='cat'?0.14:0.5);
  }else{
    var baseY=a.sitting?a.sitY:0;
    a.body.position.y+=(baseY+Math.sin(t*2.1+a.phase)*0.022*amp-a.body.position.y)*Math.min(1,dt*4.2); /* sit/stand eases */
    a.body.rotation.z*=0.9;
    a.armL.rotation.x*=0.9;
    if(a.faceYaw!==null&&a.faceYaw!==undefined){
      var dy=a.faceYaw-a.g.rotation.y;
      while(dy>Math.PI)dy-=Math.PI*2;while(dy<-Math.PI)dy+=Math.PI*2;
      a.g.rotation.y+=dy*Math.min(1,dt*7);
    }
  }
  var now=performance.now();
  var waving=a.waveArm==='cat'?now<waveUntil:now<owlWaveUntil;
  /* during the character preview she faces the camera and beckons
     instead of typing, even seated at her desk */
  var previewing=a.waveArm==='cat'&&now<previewHoldUntil;
  if(a.waveArm==='cat'&&!previewing&&previewHoldUntil&&a.atDesk&&!a.moving){
    previewHoldUntil=0;a.faceYaw=Math.PI; /* preview over: back to work */
  }
  /* seated at the desk: lean in, paws/wings forward on the desk, typing */
  var lean=(a.atDesk&&!a.moving&&!previewing)?0.09:0;
  a.body.rotation.x+=(lean-a.body.rotation.x)*Math.min(1,dt*6);
  if(a.atDesk&&!a.moving&&!waving&&!previewing){
    if(a.waveArm==='cat'){
      a.armR.rotation.x+=(2.0+Math.sin(t*9)*0.07*amp-a.armR.rotation.x)*Math.min(1,dt*7);
      a.armR.rotation.z+=(-0.12-a.armR.rotation.z)*Math.min(1,dt*7);
      a.armL.rotation.x=Math.sin(t*9+1.4)*0.06*amp;
    }else{
      a.armR.rotation.x+=(-0.85+Math.sin(t*8.4)*0.06*amp-a.armR.rotation.x)*Math.min(1,dt*7);
      a.armR.rotation.z+=(0.12-a.armR.rotation.z)*Math.min(1,dt*7);
    }
    return;
  }
  if(a.waveArm==='owl')a.armR.rotation.x*=0.88;
  if(a.waveArm==='cat'){
    /* maneki paw stays raised and beckons; faster when greeting / high-five */
    var rate=waving?10:3.4,depth=waving?0.5:0.3;
    a.armR.rotation.x=Math.sin(t*rate)*depth*amp-0.12;
    a.armR.rotation.z=-0.3+Math.sin(t*rate*0.5)*0.07*amp;
    if(waving&&!a.moving&&!a.sitting)a.body.position.y+=Math.abs(Math.sin(t*7))*0.05*amp;
  }else if(waving){
    a.armR.rotation.z=-2.3+Math.sin(t*11)*0.42*amp;
  }else{
    var swing=a.moving?Math.sin(a.phase+Math.PI)*0.35:Math.sin(t*2.1+a.phase)*0.06;
    a.armR.rotation.z+=((0.28-swing)-a.armR.rotation.z)*Math.min(1,dt*8);
  }
}
function commandArrive(who){
  var a=who==='ceo'?actors.cat:actors.owl;
  var arrive=who==='ceo'?ceoArrive:cooArrive;
  var mode=who==='ceo'?ceoMode:cooMode;
  if(!mode||!arrive||a.queue.length)return;
  a.sitting=arrive.sitting;a.atDesk=arrive.atDesk;
  a.faceYaw=arrive.faceYaw;a.using=arrive.use||null;
  a.seatExit=arrive.approach||null;
  a.seatLift=arrive.seatLift===undefined?null:arrive.seatLift;
  if(arrive.wave){
    if(who==='ceo')waveUntil=performance.now()+2000;
    else owlWaveUntil=performance.now()+2000;
  }
  if(arrive.use)burst(a.g.position.x,1.8,a.g.position.z,8);
  if(['sofa','armchair','cat_chair','chair','bench','bed','smallbed',
      'coffee_machine'].indexOf(arrive.use)>=0)
    showEmoji(who,'rest');
  if(arrive.release){
    if(who==='ceo')ceoMode=null;else cooMode=null;
  }
  if(who==='ceo')ceoArrive=null;else cooArrive=null;
}
function updateRoutine(dt,t){
  var amp=reduced?0.3:1;
  /* CEO preview holds the scene until dismissed (a CEO command also
     ends it via executeCharCommand) */
  if(previewHoldUntil&&performance.now()<previewHoldUntil&&!ceoMode){
    poseActor(actors.cat,dt,t,amp);
    poseActor(actors.owl,dt,t,amp);
    catBody.userData.head.rotation.y=Math.sin(t*0.6)*0.09*amp;
    owlBody.userData.head.rotation.y=Math.sin(t*0.55+2)*0.09*amp;
    return;
  }
  /* each character follows its own scene-driven plan; a command hold
     (ceoMode/cooMode) overrides that character's plan */
  updatePlan('ceo');updatePlan('coo');
  if(actors.cat.queue.length)moveActor(actors.cat,dt);
  else actors.cat.moving=false;
  if(actors.owl.queue.length)moveActor(actors.owl,dt);
  else actors.owl.moving=false;
  commandArrive('ceo');commandArrive('coo');
  /* ground height follows the scene: office slab y=0, grass y=-0.62 */
  [actors.cat,actors.owl].forEach(function(a){
    var gy=bmGroundY(a.g.position.x,a.g.position.z);
    a.g.position.y+=(gy-a.g.position.y)*Math.min(1,dt*6);
    if(!a.queue.length&&!a.sitting)charCollidePush(a);
  });
  poseActor(actors.cat,dt,t,amp);
  poseActor(actors.owl,dt,t,amp);
  catBody.userData.head.rotation.y=Math.sin(t*0.6)*0.09*amp;
  owlBody.userData.head.rotation.y=Math.sin(t*0.55+2)*0.09*amp;
  var catHead=catBody.userData.head,owlHead=owlBody.userData.head;
  catHead.rotation.x+=(((actors.cat.atDesk&&!actors.cat.moving)?0.15:0)-catHead.rotation.x)*Math.min(1,dt*5);
  owlHead.rotation.x+=(((actors.owl.atDesk&&!actors.owl.moving)?0.15:0)-owlHead.rotation.x)*Math.min(1,dt*5);
  owlBody.userData.head.rotation.z=Math.sin(t*0.8+1)*0.035*amp;
}

/* click a character / place: wave, burst, camera — never canned
   speech (dialogue only via the say API) */
var ray=new THREE.Raycaster(),pointer=new THREE.Vector2();
var downPos=null,downTime=0;
renderer.domElement.addEventListener('pointerdown',function(e){
  if(bmOpen)return; /* build mode: pointer edits the scene */
  downPos=[e.clientX,e.clientY];downTime=performance.now();
  var hint=el('touchHint');if(hint)hint.style.opacity='0';
});
renderer.domElement.addEventListener('pointerup',function(e){
  if(bmOpen||!downPos)return;
  var dx=e.clientX-downPos[0],dy=e.clientY-downPos[1];
  downPos=null;
  if(dx*dx+dy*dy>121||performance.now()-downTime>600)return; /* was a camera drag */
  var rect=renderer.domElement.getBoundingClientRect();
  pointer.set(((e.clientX-rect.left)/rect.width)*2-1,-((e.clientY-rect.top)/rect.height)*2+1);
  ray.setFromCamera(pointer,camera);
  var hits=ray.intersectObjects(clickables,false);
  if(!hits.length)return;
  var action=hits[0].object.userData.action;
  if(action==='ceo'){
    waveUntil=performance.now()+1600;
    burst(cat.position.x,2.15,cat.position.z,10);
    previewCeo(false);
  }else if(action==='leo'){
    owlWaveUntil=performance.now()+1600;
    burst(ghost.position.x,2.3,ghost.position.z,10);
    showEmoji('coo','greet'); /* flyToChar's greet is cooldown-blocked */
    if(followWho!=='coo')flyToChar('coo');
  }else if(action==='board'){
    openPanel(true);
  }else if(action==='coffee'){
    burst(-11.9,1.9,2.6,10);
  }else if(action==='ceo-room'||action==='ceo-desk'||action==='reception'){
    waveUntil=performance.now()+1400;
  }else if(action==='pantry'||action==='leo-desk'
      ||action==='open-work'){
    owlWaveUntil=performance.now()+1400;
  }
});

/* ---------- animation ---------- */
var clock=new THREE.Clock();

var bubbleV=new THREE.Vector3();
function ease(t){return t<0.5?2*t*t:1-Math.pow(-2*t+2,2)/2;}

var frameCount=0;
var __lastFrame=0;
function animate(now){
  requestAnimationFrame(animate);
  if(now&&now-__lastFrame<33)return; /* ~30fps cap: plenty for a diorama, halves software-GL load */
  __lastFrame=now||0;
  try{
    if((frameCount++%4)===0)renderer.shadowMap.needsUpdate=true;
    var dt=Math.min(clock.getDelta(),0.05);
    var t=clock.elapsedTime;

    /* camera fly; while flying to a character the destination tracks
       them, so a character who starts walking mid-flight is still
       framed on arrival */
    if(camAnim){
      if(camAnim.follow){
        var fp0=charGroup(camAnim.follow).position;
        camAnim.toP.set(fp0.x+2.6,5.4,fp0.z-7.8);
        camAnim.toT.set(fp0.x,1.1,fp0.z);
      }
      camAnim.t+=dt/1.15;
      var k=ease(Math.min(camAnim.t,1));
      camera.position.lerpVectors(camAnim.fromP,camAnim.toP,k);
      controls.target.lerpVectors(camAnim.fromT,camAnim.toT,k);
      if(camAnim.t>=1)camAnim=null;
    }
    bmDesktopPan(dt);
    controls.update();

    var amp=reduced?0.3:1;
    updateRoutine(dt,t);
    ecsWorld.runSystem('character-position',dt);
    /* camera follow: translate camera + orbit target by the followed
       character's movement this frame. Equal translation keeps the
       framing and the user's orbit angle / zoom exactly as they set
       it; during the fly-in we only sync the anchor. */
    if(followWho){
      var fp=charGroup(followWho).position;
      if(!camAnim){
        followDelta.subVectors(fp,followPrev);
        if(followDelta.lengthSq()>0){
          camera.position.add(followDelta);
          controls.target.add(followDelta);
        }
      }
      followPrev.copy(fp);
    }
    updateStatusDots();
    updateSky(dt,t);
    updateGlb(dt,t);
    updateCeoGlb(dt,t);
    updateEmojiBubbles();

    /* plants sway, signs bob */
    plantList.forEach(function(p,i){
      if(p.userData.leaves)p.userData.leaves.rotation.z=Math.sin(t*1.1+i*1.7)*0.025*amp;
    });
    charRings.forEach(function(r,i){var sc=1+Math.sin(t*2.4+i*2)*0.07*amp;r.scale.set(sc,sc,1);});
    ceoSign.position.y=2.95+Math.sin(t*1.6)*0.045*amp;
    leoSign.position.y=2.85+Math.sin(t*1.6+2)*0.045*amp;
    if(seaTex){seaTex.tex.offset.x=t*0.008*amp;seaTex.tex.offset.y=Math.sin(t*0.3)*0.012*amp;}
    boatList.forEach(function(b){
      b.g.position.y=b.baseY+Math.sin(t*1.3+b.phase)*0.07*amp;
      b.g.position.x=b.baseX+Math.sin(t*0.22+b.phase)*0.4*amp;
      b.g.rotation.z=Math.sin(t*1.1+b.phase)*0.045*amp;
    });
    if(shoreFoam){
      shoreFoam.material.opacity=0.5+0.26*Math.sin(t*1.3)*amp;
    }
    updateSeaWaves(t,amp);
    foamList.forEach(function(f){
      f.position.x+=dt*0.3*amp;
      if(f.position.x>24)f.position.x=-24;
    });

    /* clock shows real Hong Kong time */
    var now=hkNow();
    clockHands.pivotM.rotation.z=-(now.getUTCMinutes()+now.getUTCSeconds()/60)/60*Math.PI*2;
    clockHands.pivotH.rotation.z=-((now.getUTCHours()%12)+now.getUTCMinutes()/60)/12*Math.PI*2;

    /* sparkles */
    for(var si=sparkles.length-1;si>=0;si--){
      var s=sparkles[si];s.life+=dt;
      s.sp.position.x+=s.vx*dt;s.sp.position.y+=s.vy*dt;s.sp.position.z+=s.vz*dt;
      s.vy-=1.6*dt;
      s.sp.material.opacity=Math.max(0,1-s.life/s.max);
      s.sp.material.rotation+=dt*3;
      if(s.life>=s.max){scene.remove(s.sp);s.sp.material.dispose();sparkles.splice(si,1);}
    }

    /* speech bubble follows anchor */
    if(performance.now()>bubbleUntil)bubble.classList.remove('show');
    if(bubble.classList.contains('show')){
      bubbleAnchor.getWorldPosition(bubbleV);
      bubbleV.y+=bubbleAnchor===ghost?3.25:3.25;
      bubbleV.project(camera);
      var srect=renderer.domElement.getBoundingClientRect();
      var halfB=Math.min(150,innerWidth*0.38);
      bubble.style.left=Math.max(halfB,Math.min(innerWidth-halfB,srect.left+(bubbleV.x*0.5+0.5)*srect.width))+'px';
      bubble.style.top=(srect.top+(-bubbleV.y*0.5+0.5)*srect.height)+'px';
      bubble.style.visibility=bubbleV.z<1?'visible':'hidden';
    }

    bmUpdateSpawnFlash();
    renderer.render(scene,camera);
  }catch(e){showErr(e.message||String(e));}
}
animate(); /* first frame synchronously, then rAF loop */
/* scene is drawn: tell the loading screen; it hides once the layout is in too */
if(window.__officeLoader)window.__officeLoader.mark('scene');
/* Load on 全景: the initial camera above is the all-zone framing
   (portrait / landscape-phone / desktop variants match flyTo('all'))
   and nothing flies away from it on load. Tapping 高速ババア still
   opens her preview. */

window.addEventListener('resize',layoutScene);
if(document.fonts&&document.fonts.ready)document.fonts.ready.then(function(){
  boardTex.redraw();whiteboard.redraw();
  ceoSign.userData.redraw('高速ババア','CEO','#e8a83c');
  leoSign.userData.redraw('Leo 嘅 Muse','COO','#5da8d8');
});

}
