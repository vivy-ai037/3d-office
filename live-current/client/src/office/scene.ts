// @ts-nocheck
/* Synced from the GitHub local package (main f0c7d73, scene.js)
   so Live matches local exactly: latest rigged CEO/COO GLB models only
   (old procedural/sample characters deleted, no fallback character),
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
import { vivySeatPose, vivyPelvisContact, fitVivyJoints, refineVivyWeights, harmonizeVivyProportions } from "./vivySeatPose.js";
import { staffLayer } from "./staffLayer.js";
import { staffSeatKinds, staffDeskKinds, staffSeatSignature } from "./staffSeatState.js";
import { workstationDock, keyboardAt, dockSweepClear } from "./workstationAnchors.js";
import { GLTFLoader } from "three/addons/loaders/GLTFLoader.js";
import { RoundedBoxGeometry } from "three/addons/geometries/RoundedBoxGeometry.js";
import { paintCoastalGrass, paintCoastalSea, buildCoastalFurniture, buildCoastalTree } from "./coastalArt.js";
import { buildCoastalOfficeFurniture, isCoastalOfficeFurniture } from "./coastalOfficeArt.js";
import { buildCoastalPantryFurniture, isCoastalPantryFurniture, buildCoastalLamp } from "./coastalPantryArt.js";
/* CEO/COO/Vivy GLBs embedded in the bundle as gzip+base64
   (Leo 2026-12-30 urgent: blob iframe cannot fetch ./assets).
   Vivy's textures are 1024x1024 JPEG like CEO/COO (owner decision
   2026-12-30): GLB 1,822,340 bytes, sha256 2160856b…b689, geometry
   byte-identical to the 4096 original kept unbundled in
   backups/vivy-original-4096.glb (28,783,868 bytes, bfee6b62…3071).
   No asset fetch anywhere in character loading. */
import { CEO_RIGGED_DATA_BYTES, CEO_RIGGED_DATA_GZIP_B64 } from "../assets/ceo-rigged-data";
import { COO_RIGGED_DATA_BYTES, COO_RIGGED_DATA_GZIP_B64 } from "../assets/coo-rigged-data";
/* Dock avatars (Leo-supplied files) embedded as data URIs —
   same blob-iframe reason as the GLBs: no ./assets fetch. */
import { CEO_AVATAR, COO_AVATAR, CCO_VIVY_AVATAR } from "../assets/avatars-data";
/* Data/engine split (2026-12-30): pure appearance, catalogue,
   character-definition and default-layout data lives in palette.ts /
   catalog.ts / actors.ts / default-layout.ts (no engine/Three/DOM
   imports there); this file is the engine and only imports the data. */
import { OFFICE_PALETTE as C, SKY_STOPS as skyStops } from "./palette";
import {
  BM_KINDS, BM_NONSOLID, BM_FLOOR_KIND, BM_TABS,
  BM_FINE, BM_FLOOR_REQ, BM_DESK_PROP
} from "./catalog";
import { ACTOR_DEFS } from "./actors";
import { DEFAULT_LAYOUT_ITEMS } from "./default-layout";
import {
  SEAT_KIND_SPECS, isSeatKind, seatSlotCount, seatSlotX,
  seatOwnerOf, seatZoneOwner, canSitOn, seatZoneName, seatScore, seatPoseFor,
  seatFacesAway, seatVisualYaw, seatServeTarget,
  playerSeatOwner, assignSeatOwner, isOwnershipKind, seatOwnerLabel,
  seatLiftFor, seatForwardFor, CHAR_SEAT_CALIBRATION
} from "./seats";
import {
  FI_PEOPLE, classifyInteraction, interactionEligibility,
  lampEffectiveLevel, lampOverrideExpired, nextLampOverride,
  doorManualToggle, toiletGender
} from "./furniture-interaction";
/* Vivy's GLB arrives over the actions channel (server bundle
   gzip+base64, one 6MB slice at 1024 textures); the client bundle
   cannot hold it and ./assets fetches fail in the blob iframe. */
const VIVY_DATA_BYTES = 1822340;
const CHARACTER_GLB_EMBEDDED = {
  ceo: { bytes: CEO_RIGGED_DATA_BYTES, b64: CEO_RIGGED_DATA_GZIP_B64 },
  coo: { bytes: COO_RIGGED_DATA_BYTES, b64: COO_RIGGED_DATA_GZIP_B64 },
  vivy: { bytes: VIVY_DATA_BYTES, b64: null },
};
const VIVY_GLB_BYTES = VIVY_DATA_BYTES;
const VIVY_GLB_SHA256 =
  '2160856b7e8bea13df853a3e7df4d358ef4f5349efd3585c4b8637add257b689';

const THREE = { ...THREE_NS, OrbitControls, GLTFLoader, RoundedBoxGeometry };

import { ensureBaseMaps } from './baseMaps.js';
import { touchCamera, isGroundKind, pointerRoute, resolveFloorPick } from './camera.js';
import { dashboard, quotaColor as selectedColor } from './dashboard.js';
import { guestLayer } from './guests.js';
import { wardrobe } from './wardrobe.js';
import { createVivyTrial, isVivyTrial, trialLookAllowed } from './vivyTrial.js';
import { assetLibrary } from './assetLibrary.js';
import { getCharacterGender, chooseToiletDestination } from './characterGender.js';
import { floorBatches } from './floorBatches.js';
import { OFFICE_STYLE as STYLE, floorMeshFor, doubleDoorLeafSpecs }
  from './floorStyle.js';
import { fitAvatar } from './autoRig.js';
import { bindHumanoidRig, measureSeatContact, motionName, playMotion } from './humanoidRig.js';
import { drawFloorPattern } from './floorPatterns.js';
import { createStructureGlbs } from './structureGlbs.js';
import { createFinishLighting } from './finishLighting.js';
import { createMaterialLibrary } from './materialLibrary.js';
import { createCinematicQuality } from './cinematicQuality.js';
import { createSunShafts } from './sunShafts.js';
import { createRenderQuality, createFrameMonitor } from './renderQuality.js';
/* Door/window attachments (Leo 2026-12-31, 明日之後式): door attaches
   to an existing wall, wall geometry digs the hole, leaf animates
   independently. Pure logic in doorAttach.js + wallSystem.js. */
import { attach as attachOpening, detach as detachOpening,
  attachmentsOf, wallPanels, wallPanes, worldColliders,
  doorItemFor, syncDoorItems, migrateLegacy, isWallKind }
  from './doorAttach.js';
import { WALL_STYLES, buildWall } from './wallSystem.js';
import { FLOOR_STYLES, LEGACY_FLOOR_KIND_STYLE, buildFloor,
  groupFloorTiles } from './floorSystem.js';
import { WALL_TEXTURE_DATA } from '../assets/wall-textures-data';
/* Cream style (Leo 2027-01-01): central colour mapping — every
   procedural material, wall-texture pixel, floor palette and
   catalogue thumbnail/ghost colour routes through creamStyle.js;
   furniture GLBs remap in assetLibrary.js. Characters, health
   bars, UI and screen content never pass through it. */
import { CREAM_STYLE_VERSION, CREAM_WALL_CONTEXT, CREAM_GRASS,
  creamRemapHex, creamRemapRgb, creamRemapCss, creamPatternContrast }
  from './creamStyle.js';
import { BEHAVIOUR, pickBehaviour, behaviourDuration,
  pickDeskActivity, departureAllowed, routeJitter } from './behaviour.js';
export function initOffice(api) {
const looks=wardrobe({});

var errBox=document.getElementById('err');
function showErr(m){errBox.style.display='block';errBox.textContent='出咗少少問題：'+m;
  if(window.__officeLoader)window.__officeLoader.hide();}
window.addEventListener('error',function(e){showErr(e.message||'未知錯誤');});

var reduced=window.matchMedia&&window.matchMedia('(prefers-reduced-motion: reduce)').matches;
var FONT='"PingFang HK","PingFang TC","Microsoft JhengHei","Noto Sans TC",system-ui,sans-serif';

/* ---------- renderer / scene / camera ---------- */
var container=document.getElementById('scene');
var renderer=new THREE.WebGLRenderer({antialias:false});
/* Pixel clarity (2026-12-30): initial ratio uses the full device
   capability up to cap 2. Adaptive degradation (adaptRenderQuality
   below) sheds shadow refresh + frame rate FIRST (step 1 keeps the
   ratio untouched), then caps ratio at the 1.5 soft floor (step 2,
   the lowest a phone/tablet normally reaches), and only under
   extreme sustained slowness — or a software rasteriser — drops to
   the 1.25 absolute floor (step 3). Ratio never goes below
   min(devicePixelRatio, 1.25): the old steps [1.5,1.25,1,0.75] with
   a one-frame >400ms jump to 0.75 and no recovery left phones
   permanently pixelated after a single load hitch. */
var PIXEL_RATIO_CAP=2;
var PIXEL_RATIO_SOFT_FLOOR=1.5;
var PIXEL_RATIO_FLOOR=1.25;
var QUALITY_RATIO_CAPS=[null,null,PIXEL_RATIO_SOFT_FLOOR,PIXEL_RATIO_FLOOR];
var QUALITY_SHADOW_EVERY=[4,8,12,16];
var QUALITY_FRAME_MS=[33,50,50,100];
var qualityStep=0,shadowEvery=QUALITY_SHADOW_EVERY[0],
  frameIntervalMs=QUALITY_FRAME_MS[0];
function pixelRatioForStep(step){
  var dpr=window.devicePixelRatio||1;
  var cap=QUALITY_RATIO_CAPS[step]||PIXEL_RATIO_CAP;
  return Math.max(Math.min(dpr,cap),Math.min(dpr,PIXEL_RATIO_FLOOR));
}
function applyPixelRatio(){
  /* Backing store = container CSS size x ratio, always re-applied
     together so resize / rotation / DPR change never stretches. */
  renderer.setPixelRatio(pixelRatioForStep(qualityStep));
  renderer.setSize(container.clientWidth||innerWidth,
    container.clientHeight||innerHeight);
}
renderer.setPixelRatio(pixelRatioForStep(0));
renderer.setSize(innerWidth,innerHeight);
renderer.shadowMap.enabled=true;
renderer.shadowMap.type=THREE.PCFShadowMap;
renderer.shadowMap.autoUpdate=false; /* refreshed on the current quality cadence or a layout change */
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
controls.rotateSpeed=0.62;
function takeCamera(){camAnim=null;stopFollow();downPos=null;}
const touch=touchCamera(THREE,renderer.domElement,camera,controls,takeCamera);
renderer.domElement.addEventListener('pointerdown',function(e){
  if(e.pointerType!=='touch')return;
  e.stopImmediatePropagation();
  /* Self-heal a stuck touch state (missed pointerup left mode
     'hold'/'piece'): a fresh press must orbit, never be swallowed
     by a dead gesture. onPiece only when THIS pointer owns the
     piece/ghost drag, not merely because a drag object exists. */
  if(touch.mode==='hold')touch.reset();
  var onPiece=!!(bmOpen&&((bmDrag&&bmDrag.pointerId===e.pointerId)
    ||(bmGhostDrag&&bmGhostDrag.pointerId===e.pointerId)));
  touch.start(e,onPiece,bmOpen&&bmTopDown);
  downPos=(!bmOpen&&!touch.moved)?[e.clientX,e.clientY]:null;
  downTime=performance.now();
},true);
window.addEventListener('pointermove',e=>touch.move(e),true);
window.addEventListener('pointerup',e=>touch.end(e),true);
window.addEventListener('pointercancel',e=>{touch.end(e);downPos=null},true);
window.addEventListener('blur',function(){
  touch.reset();downPos=null;bmActivePointers={};bmEmptyDown=null;
  bmEndDrag();bmGhostDrag=null;controls.enabled=true;bmKeysDown={};
});
controls.touches={ONE:null,TWO:null};
controls.minDistance=4.5;controls.maxDistance=80;
controls.maxPolarAngle=Math.PI*0.495;controls.minPolarAngle=0.12;
controls.enablePan=true;controls.panSpeed=0.7;
/* Camera controls on every device (desktop/tablet/mobile, build
   mode included): zoom in/out step smoothly along the current
   offset from the existing target, clamped to the existing
   min/max distance; reset returns to Vivy's reference panorama
   via flyTo('all') (portrait/landscape variants included).
   Keyboard: + / - zoom, 0 resets — never while typing, and
   Ctrl/Cmd/Alt combos (browser zoom etc.) are left alone.
   Any drag/pinch/wheel cancels a running zoom step at once, so
   the existing orbit/pinch/wheel handling is untouched. */
(function zoomCtl(){
  var wrap=document.getElementById('zoomCtl');if(!wrap)return;
  var zoomRaf=0,zoomFrom=0,zoomTo=0,zoomStart=0,zoomDesired=null;
  function cancelZoom(){
    if(zoomRaf)cancelAnimationFrame(zoomRaf);
    zoomRaf=0;zoomDesired=null;
  }
  function setDistance(d){
    var off=camera.position.clone().sub(controls.target);
    if(off.lengthSq()<0.0001)off.set(0,0.4,1);
    camera.position.copy(controls.target).add(off.setLength(d));
    controls.update();
  }
  function zoomBy(k){
    camAnim=null; /* a zoom step takes over from any camera fly */
    var cur=camera.position.distanceTo(controls.target);
    var base=zoomDesired===null?cur:zoomDesired;
    zoomTo=Math.max(controls.minDistance,
      Math.min(controls.maxDistance,base*k));
    zoomDesired=zoomTo;
    if(reduced){cancelZoom();setDistance(zoomTo);return;}
    zoomFrom=cur;zoomStart=performance.now();
    if(zoomRaf)cancelAnimationFrame(zoomRaf);
    var step=function(now){
      var t=Math.min(1,(now-zoomStart)/240);
      var e=1-Math.pow(1-t,3); /* ease-out cubic */
      setDistance(zoomFrom+(zoomTo-zoomFrom)*e);
      if(t<1){zoomRaf=requestAnimationFrame(step);}
      else{zoomRaf=0;zoomDesired=null;}
    };
    zoomRaf=requestAnimationFrame(step);
  }
  function resetView(){
    cancelZoom();
    /* leaving the top-down plan first restores characters/grid/
       polar limits; flyTo then overrides its return flight */
    if(typeof bmTopDown!=='undefined'&&bmTopDown)bmSetTopDown(false);
    flyTo('all',reduced);
  }
  var zi=document.getElementById('zoomIn'),
      zo=document.getElementById('zoomOut'),
      zr=document.getElementById('zoomReset');
  if(zi)zi.addEventListener('click',function(){zoomBy(0.78);});
  if(zo)zo.addEventListener('click',function(){zoomBy(1.28);});
  if(zr)zr.addEventListener('click',resetView);
  document.addEventListener('keydown',function(e){
    if(e.isComposing||e.ctrlKey||e.metaKey||e.altKey)return;
    var a=document.activeElement;
    if(a&&(/INPUT|TEXTAREA|SELECT/.test(a.tagName)||a.isContentEditable))
      return; /* typing in search/name/task fields keeps its keys */
    if(e.key==='+'||e.key==='='){zoomBy(0.78);e.preventDefault();}
    else if(e.key==='-'||e.key==='_'){zoomBy(1.28);e.preventDefault();}
    else if(e.key==='0'){resetView();e.preventDefault();}
  });
  /* drag/pinch/wheel anywhere else cancels the zoom step so the
     gesture owns the camera from its first movement */
  document.addEventListener('pointerdown',function(e){
    if(!(e.target&&e.target.closest&&e.target.closest('#zoomCtl')))
      cancelZoom();
  },true);
  renderer.domElement.addEventListener('wheel',cancelZoom,
    {passive:true});
  /* desktop camera layer below stops wheel propagation (zoom to
     cursor), so it cancels a running zoom step through here */
  window.__officeCancelZoomStep=cancelZoom;
})();
/* ---------- desktop mouse camera (Leo 2026-12-30) ----------
   Pan: right-drag / middle-drag / Shift+left-drag (right button
   never opens the context menu on the canvas). Rotate: left-drag,
   but only after a 6px threshold so a short click (character /
   chair pick) never nudges the camera. Wheel: zoom toward the
   cursor's ground point, distance clamped to controls min/max,
   target clamped to the office bounds so the camera cannot fly
   away or sink through the floor, and the page never scrolls.
   Vivy's southeast panorama preset + reset (flyTo('all')) are
   untouched. Touch/pen gestures are untouched: this layer only
   intercepts pointerType 'mouse'; OrbitControls keeps touch
   (ONE pan / TWO dolly-rotate, build-mode two-finger camera).
   Build mode: left-drag still drags pieces / confirms ghosts /
   orbits from empty background exactly as before; right/middle/
   Shift+left pan there too, and a short right CLICK still
   cancels the ghost / deselects (the old build behaviour).
   Pure helpers between the CAMERA markers are extracted and run
   headless by scripts/check-desktop-camera.mjs. */
/* CAMERA-PURE-BEGIN */
var CAM_ROTATE_THRESHOLD_PX=6;
var CAM_TARGET_BOUNDS={minX:-28,maxX:28,minZ:-22,maxZ:22,minY:0,maxY:3};
function camClampNum(v,lo,hi){return Math.max(lo,Math.min(hi,v));}
function camClampTarget(t,bounds){
  var b=bounds||CAM_TARGET_BOUNDS;
  return{x:camClampNum(t.x,b.minX,b.maxX),
    y:camClampNum(t.y,b.minY,b.maxY),
    z:camClampNum(t.z,b.minZ,b.maxZ)};
}
/* Which desktop gesture a mouse press starts. Build mode left
   (no Shift) returns null: the existing build handlers own it. */
function camGestureMode(button,shiftKey,buildOpen){
  if(button===2||button===1)return'pan';
  if(button===0&&shiftKey)return'pan';
  if(button===0&&!buildOpen)return'rotate-pending';
  return null;
}
function camDragCrossed(dx,dy,threshold){
  var t=threshold===undefined?CAM_ROTATE_THRESHOLD_PX:threshold;
  return dx*dx+dy*dy>t*t;
}
/* Zoom toward an anchor point: camera and target both scale
   around the anchor by the same ratio, so the anchor stays under
   the cursor; distance is clamped first, target clamped after
   (camera shifts by the clamp delta, preserving the offset). */
function camZoomStep(cam,tgt,anchor,desiredDist,minDist,maxDist,bounds){
  var dx=cam.x-tgt.x,dy=cam.y-tgt.y,dz=cam.z-tgt.z;
  var dist=Math.hypot(dx,dy,dz)||1;
  var next=camClampNum(desiredDist,minDist,maxDist);
  var ratio=next/dist;
  var nCam={x:anchor.x+(cam.x-anchor.x)*ratio,
    y:anchor.y+(cam.y-anchor.y)*ratio,
    z:anchor.z+(cam.z-anchor.z)*ratio};
  var nTgt={x:anchor.x+(tgt.x-anchor.x)*ratio,
    y:anchor.y+(tgt.y-anchor.y)*ratio,
    z:anchor.z+(tgt.z-anchor.z)*ratio};
  var clamped=camClampTarget(nTgt,bounds);
  nCam.x+=clamped.x-nTgt.x;nCam.y+=clamped.y-nTgt.y;
  nCam.z+=clamped.z-nTgt.z;
  if(nCam.y<0.5){var lift=0.5-nCam.y;nCam.y+=lift;clamped.y+=lift;}
  return{camera:nCam,target:clamped,ratio:ratio,
    distance:Math.hypot(nCam.x-clamped.x,nCam.y-clamped.y,
      nCam.z-clamped.z)};
}
/* Orbit offset rotation with OrbitControls sign conventions:
   drag right (dx>0) decreases theta, drag down (dy>0) decreases
   phi; phi is clamped to the polar limits so the camera never
   goes under the floor or flips over the top. */
function camRotateOffset(off,dTheta,dPhi,minPolar,maxPolar){
  var r=Math.hypot(off.x,off.y,off.z)||1;
  var phi=Math.acos(camClampNum(off.y/r,-1,1));
  var theta=Math.atan2(off.x,off.z);
  phi=camClampNum(phi+dPhi,minPolar,maxPolar);
  theta+=dTheta;
  var sp=Math.sin(phi);
  return{x:r*sp*Math.sin(theta),y:r*Math.cos(phi),
    z:r*sp*Math.cos(theta)};
}
/* CAMERA-PURE-END */
controls.mouseButtons={LEFT:THREE.MOUSE.ROTATE,
  MIDDLE:THREE.MOUSE.PAN,RIGHT:THREE.MOUSE.PAN};
var camGesture=null; /* {mode,pointerId,button,startX,startY,lastX,lastY,t0,build} */
function camApplyTargetClamp(){
  var c=camClampTarget(controls.target);
  var dx=c.x-controls.target.x,dy=c.y-controls.target.y,
    dz=c.z-controls.target.z;
  if(dx||dy||dz){
    controls.target.set(c.x,c.y,c.z);
    camera.position.x+=dx;camera.position.y+=dy;
    camera.position.z+=dz;
  }
}
function camPanBy(dx,dy){
  /* grab-the-world ground pan, same math as the two-finger build
     camera: drag right/down and the scene follows the cursor */
  var offset=camera.position.clone().sub(controls.target);
  var scale=2*offset.length()*Math.tan(camera.fov*Math.PI/360)
    /(renderer.domElement.clientHeight||innerHeight)*controls.panSpeed;
  var right=new THREE.Vector3().setFromMatrixColumn(camera.matrix,0);
  var upGround=new THREE.Vector3().crossVectors(camera.up,right);
  var move=new THREE.Vector3()
    .addScaledVector(right,-dx*scale)
    .addScaledVector(upGround,dy*scale);
  move.y=0; /* pan stays on the ground plane: no sinking/flying */
  camera.position.add(move);controls.target.add(move);
  camApplyTargetClamp();
  controls.update();
}
function camRotateBy(dx,dy){
  var h=renderer.domElement.clientHeight||innerHeight;
  var off=camera.position.clone().sub(controls.target);
  var next=camRotateOffset(off,
    -2*Math.PI*dx/h*controls.rotateSpeed,
    -2*Math.PI*dy/h*controls.rotateSpeed,
    controls.minPolarAngle,controls.maxPolarAngle);
  camera.position.set(controls.target.x+next.x,
    controls.target.y+next.y,controls.target.z+next.z);
  controls.update();
}
container.addEventListener('contextmenu',function(e){
  /* right-drag pans on desktop: never pop the browser menu over
     the scene (build mode already prevented it; now everywhere) */
  if(e.target===renderer.domElement)e.preventDefault();
},true);
/* Start a rotate-pending gesture from the build handlers too:
   build empty/floor/room/rug drags and desktop ghost drags rotate
   through this same layer instead of relying on OrbitControls
   (whose enabled flag a piece drag can leave false). A short
   click (never crossed the threshold) runs shortClick instead:
   select the tapped piece, or confirm/aim the ghost. */
function camStartRotate(e,build,shortClick){
  camGesture={mode:'rotate-pending',pointerId:e.pointerId,
    button:e.button,startX:e.clientX,startY:e.clientY,
    lastX:e.clientX,lastY:e.clientY,
    t0:performance.now(),build:!!build,moved:false,
    shortClick:shortClick||null};
  e.stopPropagation();
}
container.addEventListener('pointerdown',function(e){
  if((e.pointerType!=='mouse'&&e.pointerType!=='pen')
    ||e.target!==renderer.domElement)return;
  /* self-heal: a stale gesture / disabled OrbitControls from a
     missed pointerup must not kill the next drag-rotate */
  if(camGesture&&camGesture.pointerId!==e.pointerId)camGesture=null;
  if(!(typeof bmDrag!=='undefined'&&bmDrag)
    &&!(typeof bmGhostDrag!=='undefined'&&bmGhostDrag))
    controls.enabled=true;
  var build=typeof bmOpen!=='undefined'&&!!bmOpen;
  var mode=camGestureMode(e.button,e.shiftKey,build);
  if(!mode)return; /* build left-drag: build handler routes it
     (piece drag, or camStartRotate for empty/floor/ghost) */
  camGesture={mode:mode,pointerId:e.pointerId,button:e.button,
    startX:e.clientX,startY:e.clientY,
    lastX:e.clientX,lastY:e.clientY,
    t0:performance.now(),build:build,moved:false,shortClick:null};
  if(mode==='pan'){
    camAnim=null;stopFollow();
    e.preventDefault();e.stopPropagation();
    try{renderer.domElement.setPointerCapture(e.pointerId);}catch(err){}
  }else{
    /* rotate-pending: suppress OrbitControls (it would rotate from
       the first pixel) but keep the short-click path alive by
       seeding the click handler's downPos/downTime exactly as its
       own pointerdown would have */
    downPos=[e.clientX,e.clientY];downTime=performance.now();
    var hint=document.getElementById('touchHint');
    if(hint)hint.style.opacity='0';
    e.stopPropagation();
  }
},true);
window.addEventListener('pointermove',function(e){
  var g=camGesture;
  if(!g||e.pointerId!==g.pointerId)return;
  var dx=e.clientX-g.lastX,dy=e.clientY-g.lastY;
  if(g.mode==='rotate-pending'){
    if(!camDragCrossed(e.clientX-g.startX,e.clientY-g.startY))return;
    g.mode='rotate';g.moved=true;camAnim=null;stopFollow();
    downPos=null; /* a drag, not a click: chair/character pick off */
    g.lastX=e.clientX;g.lastY=e.clientY;
    try{renderer.domElement.setPointerCapture(e.pointerId);}catch(err){}
    return; /* first applied delta starts at the threshold point */
  }
  g.lastX=e.clientX;g.lastY=e.clientY;
  if(camDragCrossed(e.clientX-g.startX,e.clientY-g.startY))g.moved=true;
  if(g.mode==='pan')camPanBy(dx,dy);
  else if(g.mode==='rotate')camRotateBy(dx,dy);
},true);
function camGestureEnd(e){
  var g=camGesture;
  if(!g||e.pointerId!==g.pointerId)return;
  camGesture=null;
  /* short click in build mode: select / confirm / aim, no rotate */
  if(g.shortClick&&!g.moved)g.shortClick(e);
  /* self-heal: a piece/ghost drag that ended off-window must not
     leave OrbitControls disabled for the next empty-ground drag */
  if(typeof bmDrag==='undefined'||!bmDrag){
    if(typeof bmGhostDrag==='undefined'||!bmGhostDrag)
      controls.enabled=true;
  }
  /* build mode short right-click still cancels/deselects, exactly
     as before right-drag became pan */
  if(g.build&&g.button===2&&!g.moved
    &&performance.now()-g.t0<600&&typeof bmOpen!=='undefined'&&bmOpen){
    if(typeof bmGhost!=='undefined'&&bmGhost)bmGhostEnd();
    else if(typeof bmSelectedId!=='undefined'&&bmSelectedId){
      bmSelectedId=null;bmSyncSelection();bmRenderSel();
    }
  }
  if(g.build&&typeof bmGhost!=='undefined'&&bmGhost&&g.moved)
    bmGhostRefresh(); /* pan ended: ghost validity re-checked */
}
window.addEventListener('pointerup',camGestureEnd,true);
window.addEventListener('pointercancel',function(e){
  if(camGesture&&e.pointerId===camGesture.pointerId)camGesture=null;
},true);
container.addEventListener('wheel',function(e){
  if(e.target!==renderer.domElement)return;
  /* zoom-to-cursor owns the wheel over the canvas: no page scroll,
     no OrbitControls dolly-to-target, no browser ctrl-zoom */
  e.preventDefault();e.stopPropagation();
  camAnim=null;stopFollow();
  if(window.__officeCancelZoomStep)window.__officeCancelZoomStep();
  var delta=e.deltaY*(e.deltaMode===1?33:(e.deltaMode===2?400:1));
  var factor=Math.exp(camClampNum(delta,-240,240)*0.0016);
  var dist=camera.position.distanceTo(controls.target);
  var desired=dist*factor;
  /* anchor: cursor ray onto the target-height ground plane */
  var rect=renderer.domElement.getBoundingClientRect();
  var ndc=new THREE.Vector2(
    ((e.clientX-rect.left)/rect.width)*2-1,
    -((e.clientY-rect.top)/rect.height)*2+1);
  var raycaster=new THREE.Raycaster();
  raycaster.setFromCamera(ndc,camera);
  var anchor=null;
  var dir=raycaster.ray.direction,origin=raycaster.ray.origin;
  if(Math.abs(dir.y)>0.0001){
    var t=(controls.target.y-origin.y)/dir.y;
    if(t>0&&t<300)anchor=origin.clone().addScaledVector(dir,t);
  }
  if(!anchor)anchor=controls.target.clone();
  var step=camZoomStep(camera.position,controls.target,anchor,
    desired,controls.minDistance,controls.maxDistance);
  camera.position.set(step.camera.x,step.camera.y,step.camera.z);
  controls.target.set(step.target.x,step.target.y,step.target.z);
  controls.update();
},{capture:true,passive:false});
window.__officeCameraDebug=function(){
  return{position:{x:camera.position.x,y:camera.position.y,
      z:camera.position.z},
    target:{x:controls.target.x,y:controls.target.y,
      z:controls.target.z},
    distance:camera.position.distanceTo(controls.target),
    minDistance:controls.minDistance,
    maxDistance:controls.maxDistance,
    mouseButtons:{left:controls.mouseButtons.LEFT,
      middle:controls.mouseButtons.MIDDLE,
      right:controls.mouseButtons.RIGHT},
    touches:{one:controls.touches.ONE,two:controls.touches.TWO},
    gesture:camGesture?camGesture.mode:null,
    controlsEnabled:controls.enabled,
    selectedId:typeof bmSelectedId!=='undefined'?bmSelectedId:null,
    ghost:typeof bmGhost!=='undefined'&&!!bmGhost,
    buildOpen:typeof bmOpen!=='undefined'&&!!bmOpen};
};
var lastLayout='';
function layoutScene(){
  var top=0,bottom=0; /* cards are transparent: scene runs full-screen behind them */
  container.style.top=top+'px';container.style.bottom=bottom+'px';
  var w=container.clientWidth||innerWidth,h=container.clientHeight||innerHeight;
  /* DPR in the key: browser zoom, moving across monitors or a
     rotation that keeps CSS size must still re-align the backing
     store (CSS size x current ratio) instead of stretching. */
  var key=top+'/'+bottom+'/'+w+'/'+h+'/'+(window.devicePixelRatio||1)
    +'/'+qualityStep;
  if(key===lastLayout)return;lastLayout=key;
  camera.aspect=w/h;
  camera.fov=(innerWidth>innerHeight&&innerHeight<=520)?54:((innerHeight>innerWidth&&innerWidth<=560)?76:(innerWidth<=820?66:46));
  camera.updateProjectionMatrix();
  applyPixelRatio();
}
layoutScene();

/* ---------- lights ---------- */
var hemi=new THREE.HemisphereLight(0xfff6dd,0xa9d97e,0.95);scene.add(hemi); /* ground bounce: cream-green lawn */
var sun=new THREE.DirectionalLight(0xfff3d0,2.2);
sun.position.set(-10,20,-12);sun.castShadow=true;
sun.shadow.mapSize.set(1024,1024);
sun.shadow.camera.left=-28;sun.shadow.camera.right=28;
sun.shadow.camera.top=24;sun.shadow.camera.bottom=-24;
sun.shadow.camera.far=85;sun.shadow.bias=-0.0004;
scene.add(sun);
var fill=new THREE.DirectionalLight(0xffe9c9,0.5); /* cream style: warm fill */fill.position.set(10,9,13);scene.add(fill);
var moonLight=new THREE.DirectionalLight(0xa9c4ff,0);scene.add(moonLight);
const frameMonitor=createFrameMonitor();
const finishes=createFinishLighting(THREE);
const materialLibrary=createMaterialLibrary(THREE);
const cinematic=createCinematicQuality(THREE,renderer,scene,camera);
const sunlightVolumes=createSunShafts(THREE,scene);
const structures=createStructureGlbs(THREE);
const visualQuality=createRenderQuality(THREE,renderer,sun,{
  device:()=>({width:innerWidth,height:innerHeight,
    touch:window.matchMedia?.('(pointer:coarse)').matches||navigator.maxTouchPoints>1,
    cores:navigator.hardwareConcurrency,memory:navigator.deviceMemory,
    maxTextureSize:renderer.capabilities.maxTextureSize,software:!!qualityPinned}),
  contactOpacity:v=>{
    if(contactShadowBatch)contactShadowBatch.material.opacity=v;
  }
});
/* ---------- lamp fixtures: every 燈具 gets real light at night ----------
   All lamp fixtures register here: the built-in office pendants, the
   floor lamp and desk lamp, and every build-catalogue 燈 (lamp) /
   吊燈 (pendant_light) piece. A fixture carries a bulb material, a
   shade material and a glow sprite, all driven by lampLevel (0 in
   daytime .. 1 at night, from the Hong Kong sun elevation in
   updateSky), so every lamp visibly glows after dark and is plainly
   off in the day. Real illumination comes from a capped pool of
   PointLights (no per-lamp shadows) reassigned a few times a second
   to the visible fixtures nearest the camera target, so a scene with
   dozens of lamps still shades with a fixed light count. Fixtures in
   hidden/deleted groups drop out of the pool automatically. */
var LAMP_POOL_N=6; /* nearest fixtures get real light; the rest glow.
   Six keeps the fragment shader cheap on phones (and software WebGL)
   while covering every lamp in the current scene. */
var lampFixtures=[],lampPool=[],lampLevel=0,lampPoolTimer=0;
/* Manual lamp toggles (Leo 2026-12-31): itemId -> {on,phase}
   override of the day/night auto level, expiring at the next
   day/night phase switch (furniture-interaction.ts rules). */
var lampOverrides={};
function lampFixtureEffective(f){
  return lampEffectiveLevel(lampLevel,
    f.itemId?lampOverrides[f.itemId]:null);
}
function refreshLampFixtures(){
  for(var i=0;i<lampFixtures.length;i++)
    lampFixtureState(lampFixtures[i],lampLevel);
  lampPoolTimer=1; /* pool reassignment on the next sky update */
}
var lampVisibleCount=0,lampPoolActive=0;
var _lampGlowTex=null,_lampWorld=new THREE.Vector3();
function lampGlowTexture(){
  if(_lampGlowTex)return _lampGlowTex;
  var cv=document.createElement('canvas');cv.width=cv.height=128;
  var ctx=cv.getContext('2d');
  var g=ctx.createRadialGradient(64,64,4,64,64,64);
  g.addColorStop(0,'rgba(255,240,200,.95)');
  g.addColorStop(0.35,'rgba(255,214,140,.42)');
  g.addColorStop(1,'rgba(255,214,140,0)');
  ctx.fillStyle=g;ctx.fillRect(0,0,128,128);
  _lampGlowTex=new THREE.CanvasTexture(cv);
  _lampGlowTex.colorSpace=THREE.SRGBColorSpace;
  return _lampGlowTex;
}
function lampFixtureState(f,level){
  /* per-fixture effective level: manual override beats auto */
  level=lampEffectiveLevel(level,f.itemId?lampOverrides[f.itemId]:null);
  if(f.bulbMat)f.bulbMat.color.copy(f.bulbOff).lerp(f.bulbOn,level);
  if(f.shadeMat&&f.shadeMat.emissive)
    f.shadeMat.emissiveIntensity=f.shadeEmissive*level;
  if(f.glow){
    f.glow.material.opacity=0.6*level;
    f.glow.visible=level>0.02;
  }
}
function registerLampFixture(parent,x,y,z,opts){
  opts=opts||{};
  var anchor=new THREE.Object3D();
  anchor.position.set(x,y,z);parent.add(anchor);
  var glow=new THREE.Sprite(new THREE.SpriteMaterial({
    map:lampGlowTexture(),transparent:true,opacity:0,
    depthWrite:false,blending:THREE.AdditiveBlending,color:0xffd9a0}));
  glow.scale.setScalar(opts.glowScale||1.7);
  glow.renderOrder=7;glow.visible=false;anchor.add(glow);
  if(opts.shadeMat&&opts.shadeMat.emissive)
    opts.shadeMat.emissive.setHex(0xffbe55);
  var f={anchor:anchor,glow:glow,kind:opts.kind||'lamp',
    itemId:opts.itemId||null,
    bulbMat:opts.bulbMat||null,shadeMat:opts.shadeMat||null,
    shadeEmissive:opts.shadeEmissive===undefined?0.85:opts.shadeEmissive,
    bulbOff:new THREE.Color(0xd8d2c4),bulbOn:new THREE.Color(0xffe9bb),
    intensity:opts.intensity||22,distance:opts.distance||11,
    world:new THREE.Vector3(),distSq:0,visible:false,seenInScene:false};
  lampFixtures.push(f);
  lampFixtureState(f,lampLevel);
  lampPoolTimer=1; /* reassign the pool on the next sky update */
  return f;
}
function setLampLevel(level){
  level=Math.max(0,Math.min(1,level));
  /* manual overrides expire at the day/night phase switch */
  var expired=false;
  Object.keys(lampOverrides).forEach(function(id){
    if(lampOverrideExpired(lampOverrides[id],level)){
      delete lampOverrides[id];expired=true;
    }
  });
  if(!expired&&Math.abs(level-lampLevel)<0.002&&lampFixtures.length)return;
  lampLevel=level;
  for(var i=0;i<lampFixtures.length;i++)
    lampFixtureState(lampFixtures[i],level);
}
for(var lampPoolI=0;lampPoolI<LAMP_POOL_N;lampPoolI++){
  var lampPoolLight=new THREE.PointLight(0xffd9a0,0,11,1.8);
  lampPoolLight.castShadow=false;
  scene.add(lampPoolLight);lampPool.push(lampPoolLight);
}
function lampFixtureVisible(f){
  var node=f.anchor;
  while(node){
    if(node.visible===false)return false;
    if(node===scene)return true;
    node=node.parent;
  }
  return false;
}
function updateLampPool(){
  var visible=[];
  for(var j=lampFixtures.length-1;j>=0;j--){
    var f=lampFixtures[j];
    f.visible=lampFixtureVisible(f);
    if(f.visible)f.seenInScene=true;
    /* prune fixtures whose group left the scene for good (deleted or
       rebuilt build pieces); hidden built-ins stay registered */
    else if(f.seenInScene){
      var root=f.anchor;while(root.parent)root=root.parent;
      if(root!==scene){lampFixtures.splice(j,1);continue;}
    }
    if(!f.visible)continue;
    f.anchor.getWorldPosition(f.world);
    var dx=f.world.x-controls.target.x,dy=f.world.y-controls.target.y,
      dz=f.world.z-controls.target.z;
    f.distSq=dx*dx+dy*dy+dz*dz;
    visible.push(f);
  }
  lampVisibleCount=visible.length;
  visible.forEach(function(f){f.eff=lampFixtureEffective(f);});
  /* lit fixtures (night auto or manual-on) claim the pool before
     dark ones, nearest first within each group */
  visible.sort(function(a,b){
    return ((b.eff>0.01)-(a.eff>0.01))||(a.distSq-b.distSq);});
  lampPoolActive=0;
  for(var k=0;k<lampPool.length;k++){
    var light=lampPool[k],fix=visible[k];
    if(fix&&fix.eff>0.01){
      light.position.copy(fix.world);
      light.distance=fix.distance;
      light.intensity=fix.intensity*fix.eff;
      lampPoolActive++;
    }else light.intensity=0;
  }
}
window.__officeLampDebug=function(){
  return{level:lampLevel,fixtures:lampFixtures.length,
    visible:lampVisibleCount,poolSize:lampPool.length,
    poolActive:lampPoolActive,
    poolIntensities:lampPool.map(function(p){
      return Math.round(p.intensity*10)/10;}),
    kinds:lampFixtures.filter(function(f){return f.visible;})
      .map(function(f){return f.kind;})};
};

/* ---------- helpers ---------- */
/* Every procedural model colour routes through the cream mapping
   here (box/cyl/sph all build via mat), so no furniture/structure
   kind can keep a teal/black/saturated colour by accident. Direct
   MeshStandardMaterial constructions below either use an already
   cream colour or a documented functional exception (screen
   faces, water, flame, indicator lights). */
function mat(c,r,m){return new THREE.MeshStandardMaterial({color:creamRemapHex(c),roughness:r===undefined?0.72:r,metalness:m||0});}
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
  var tx=new THREE.CanvasTexture(cv);tx.colorSpace=THREE.SRGBColorSpace;
  tx.anisotropy=Math.min(8,renderer.capabilities.getMaxAnisotropy()||1);
  return {canvas:cv,ctx:ctx,tex:tx,redraw:function(){ctx.clearRect(0,0,w,h);draw(ctx,w,h);tx.needsUpdate=true;}};
}
function rr(ctx,x,y,w,h,r){ctx.beginPath();ctx.moveTo(x+r,y);ctx.arcTo(x+w,y,x+w,y+h,r);ctx.arcTo(x+w,y+h,x,y+h,r);ctx.arcTo(x,y+h,x,y,r);ctx.arcTo(x,y,x+w,y,r);ctx.closePath();}

var clickables=[]; /* {obj, action} */
function tagClickable(root,action){root.traverse(function(n){if(n.isMesh){n.userData.action=action;clickables.push(n);}});}

/* ---------- palette: data in palette.ts (imported as C) ---------- */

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
var grassTex=canvasTex(512,512,function(ctx,w,h){
  paintCoastalGrass(ctx,w,h,CREAM_GRASS.base);
});
grassTex.tex.wrapS=grassTex.tex.wrapT=THREE.RepeatWrapping;
grassTex.tex.repeat.set(1/9,1/9);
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
    var kIn=0.05+ph*2.8,kOut=kIn+0.22+0.20*Math.sin(Math.PI*ph);
    var op=Math.sin(Math.PI*ph)*0.36*amp;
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
  seaTex=canvasTex(512,512,paintCoastalSea);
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
  islandBand(-2.6,-0.05,0xf2dfb6,1,-0.604);
  islandBand(0.05,7.0,0x8cd5d3,0.24,-0.576);
  islandBand(0.05,3.8,0xb3e4d8,0.28,-0.575);
  shoreFoam=islandBand(-0.12,0.42,0xfffbed,0.66,-0.572);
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
        new THREE.MeshStandardMaterial({color:creamRemapHex(sailCol),roughness:0.85,side:THREE.DoubleSide}));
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
/* skyStops: data in palette.ts (SKY_STOPS) */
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
var lastSkySecond=-1,skyDayF=1,skyElevNow=30;
/* Debug only (?skyElev=25 / -10, or __officeSkyDebug.setElev): forces
   the sun elevation so day/night lamp behaviour can be verified on
   demand. Normal opens always follow real Hong Kong time. */
var skyElevOverride=null;
try{
  var skyElevParam=new URLSearchParams(location.search).get('skyElev');
  if(skyElevParam!==null&&isFinite(parseFloat(skyElevParam)))
    skyElevOverride=parseFloat(skyElevParam);
}catch(e){}
window.__officeSkyDebug={
  setElev:function(v){skyElevOverride=(v===null||v===undefined)?null:v;},
  get:function(){return{elev:skyElevNow,override:skyElevOverride,
    lampLevel:lampLevel,dayF:skyDayF};}
};
function updateSky(dt,t){
  var s=solarHK();
  var elev=skyElevOverride===null?s.elev:skyElevOverride,cloud=wxState.cloud;
  skyElevNow=elev;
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
  renderer.toneMappingExposure=1.06+0.06*dayF-cloud*0.05; /* ACES ~1.12 day, 1.06 night */

  /* sun direction: north = -Z, east = +X */
  var azR=s.az*Math.PI/180,elR=Math.max(elev,-4)*Math.PI/180;
  var sx=Math.sin(azR)*Math.cos(elR),sy=Math.sin(elR),sz=-Math.cos(azR)*Math.cos(elR);
  sun.position.set(sx*34,Math.max(sy,0.03)*34+4,sz*34);
  sun.intensity=Math.max(0,Math.sin(Math.max(elev,0)*Math.PI/180))*2.2*(1-cloud*0.72)
    +golden*0.35*(1-cloud*0.6);
  sun.color.setHex(0xfff3d0).lerp(_c2.setHex(0xff9a4d),golden*0.85);
  sunSprite.position.set(sx*95,Math.max(sy,-0.02)*95+3,sz*95);
  sunSprite.material.opacity=clamp01((elev+2)/6)*(1-cloud*0.85)*0.95;
  sunSprite.material.color.setHex(0xfff0b8).lerp(_c2.setHex(0xffa050),golden);

  hemi.intensity=(0.42+0.53*dayF)*(1-cloud*0.22)+nightF*0.05; /* day ~0.95, night floor ~0.47 so GLB characters stay lit */
  hemi.color.setHex(0xfff6dd).lerp(_c2.setHex(0x8fa8d8),nightF*0.85)
    .lerp(_c2.setHex(0xffc9a0),golden*0.4);
  hemi.groundColor.setHex(0xa9d97e).lerp(_c2.setHex(0x24382e),nightF*0.85);
  fill.intensity=0.22+0.28*dayF*(1-cloud*0.4); /* day 0.5, night floor 0.22 */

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

  /* Lamp fixtures: on at night, off in the day, by Hong Kong sun
     elevation — fully off once the sun is 2.5° up, fully on by
     3.5° below the horizon, easing through dusk/dawn. Every
     registered fixture (built-in pendants/floor/desk lamp and every
     catalogue 燈/吊燈 piece) glows; the capped pool in
     updateLampPool gives the nearest ones real PointLight pools. */
  setLampLevel(clamp01((2.5-elev)/6));
  lampPoolTimer+=dt;
  if(lampPoolTimer>0.25){lampPoolTimer=0;updateLampPool();}
  /* moon fill: keep it high in the sky so flat ground actually gets
     light (a low directional light barely lights the grass). It stays
     on at night whether or not a building stands — switching it off
     indoors left characters outside the old lamp pools as textureless
     silhouettes. */
  moonLight.position.set(moonGroup.position.x*0.35,68,moonGroup.position.z*0.35);
  moonLight.intensity=0.1+nightF*0.8+golden*0.12;
  if(typeof glassMat!=='undefined'){
    glassMat.opacity=0.13+nightF*0.09;
    glassMat.color.setHex(0xf6efdd).lerp(_c2.setHex(0xffe0b0),nightF*0.55); /* cream glass */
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
      else if(!/暴雨/.test(warnText))wxState.rain=0; /* measured 0 mm everywhere: no rain particles */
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
const instanceFloors=floorBatches(THREE,office,bmIsFloorKind);
const library=assetLibrary(THREE,api,decodeEmbeddedGlbBytes,()=>{bmApplyToScene();bmRefreshToiletPreviews();},(g,k)=>materialLibrary.decorate(g,k));
let batchingEnabled=true;
try{batchingEnabled=localStorage.getItem('office.batchFloors')!=='off'}catch{}
var FW=PLATE_W,FD=PLATE_D,WH=4.2; /* overall plate w/d (m), slab-to-slab height */
var PLATE=[[-18,-12],[13,-12],[18,-7],[18,12],[-13,12],[-13,9],[-18,9]];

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
/* Office style (2026-12-31): the plate reads as grey carpet tile
   under the saved floor pieces; wood zones come from the wood
   floor pieces themselves (merged vertex-colour planks). */
var floor=plateMesh(1,0.5,mat(STYLE.plateCarpet,0.98),-0.5);
floor.name='floor';
finishes.apply(floor.material,'floor','carpet');
plateMesh(1.025,0.34,mat(STYLE.skirting,0.85),-0.84); /* plinth */

/* frameless floor-to-ceiling glass around the plate (no mullion grid:
   dense posts made the building look fenced in). South side is cut
   away low for the dollhouse view. */
var glassMat=new THREE.MeshPhysicalMaterial({color:0xf6efdd, /* cream glass */roughness:0.06,metalness:0,
  transparent:true,opacity:0.13,side:THREE.DoubleSide,depthWrite:false});
/* Aluminium partition/door frame (office style 2026-12-31): every
   frameMat consumer — curtain wall, glass partitions, glasswall,
   room doors — reads as brushed aluminium instead of cream paint.
   Near-wall fade clones it per unit, so sharing stays safe. */
var frameMat=mat(STYLE.alu,0.4,0.35);
/* Frosted glass for the wall top band + door leaves: translucent
   enough to read as glass, opaque enough to read as frosted.
   Base opacity < 0.5, so near-wall fade treats it as glass. */
var frostedGlassMat=new THREE.MeshPhysicalMaterial({color:0xf3ead8,
  roughness:0.38,metalness:0,transparent:true,opacity:0.42,
  side:THREE.DoubleSide,depthWrite:false});
var doorGlassMat=new THREE.MeshPhysicalMaterial({color:0xf6efdd,
  roughness:0.22,metalness:0,transparent:true,opacity:0.36,
  side:THREE.DoubleSide,depthWrite:false});
[glassMat,frostedGlassMat,doorGlassMat].forEach(function(m){finishes.apply(m,'glass');});
/* Near-wall fade (owner approved 2026-12-30; deepened same day
   after the owner screenshot "透明咗但仲係睇唔到隻人"): only
   building shell pieces on the camera side of the orbit target
   fade by camera distance (Leo 2026-12-31: near 20%, mid 50%,
   far 100% opacity) so zooming in opens the shell up and
   zooming out restores the solid building. Solid wall/pillar/
   door leaf -> distance opacity below; glass scales toward
   base x 0.09 at the near anchor. Walls, glass, doorwalls,
   wall pillars and
   door leaves all register — the saved building is mostly
   glasswall + 44 pillars, so leaving pillars/doors solid made
   the fade read as "not in Live" (CEO report 2026-12-30).
   Far shell, floors, furniture and characters stay solid and
   untouched. The target factor is a smoothstep of how far the
   unit centre sits toward the camera, and the current factor
   lerps toward it every frame, so orbiting swaps the faded side
   gradually with no flash and leaving the camera side restores
   full opacity + depthWrite. While faded, depthWrite is off so
   the transparent shell can never depth-occlude the characters
   or furniture behind it. A piece selected in build mode
   returns to solid for alignment/seam checks, and the top-down
   plan view keeps every shell piece solid (its near-vertical
   camera offset would otherwise fade half the building).
   Materials are cloned per unit at registration
   (frameMat/roomGlassMat are shared, so fading a shared
   material would fade every wall at once).
   scripts/check-near-wall-distance.mjs checks the anchors. */
var NEAR_WALL_MIN=0.20; /* near-anchor opacity (20%) */
var NEAR_GLASS_MIN=0.09; /* glass factor at full fade (see above) */
/* Camera-distance opacity anchors (Leo 2026-12-31): near <=12m
   -> 20%, mid 20m (around the reference panorama) -> 50%,
   far >=32m -> 100%. Smoothstep between anchors, no steps. */
function nearWallDistanceOpacity(dist){
  function seg(a,b,oa,ob){
    var t=Math.max(0,Math.min(1,(dist-a)/(b-a)));
    t=t*t*(3-2*t);return oa+(ob-oa)*t;
  }
  if(dist<=12)return 0.20;
  if(dist<20)return seg(12,20,0.20,0.50);
  if(dist<32)return seg(20,32,0.50,1.00);
  return 1.00;
}
var nearWallUnits=[]; /* {group,root,id,cur,mats:[{mesh,mat,baseOp,baseTr,baseDw,baseCast}]} */
var nearWallTmp=new THREE.Vector3();
function nearWallRegister(group,root,id){
  /* tex-v15 guardrail: characters can never enter the fade set,
     even if a future caller registers a mixed group — walk the
     ancestors for the bmChar tag the three character roots carry */
  for(var anc=group;anc;anc=anc.parent){
    if(anc.userData&&anc.userData.bmChar)return;
  }
  /* room pieces register each glass wall segment separately so the
     room floor/sign inside the same group never fade */
  var subs=[];
  group.traverse(function(n){if(n.userData.nearWallSub)subs.push(n);});
  (subs.length?subs:[group]).forEach(function(unit){
    var mats=[];
    unit.traverse(function(n){
      /* descendant guard: a character mesh inside a mixed group
         keeps its authored material, never cloned or faded */
      for(var a2=n;a2;a2=a2.parent){
        if(a2.userData&&a2.userData.bmChar)return;
        if(a2===unit)break;
      }
      if(n.isMesh&&n.material&&n.material.clone){
        n.material=finishes.clone(n.material);
        mats.push({mesh:n,mat:n.material,baseOp:n.material.opacity,
          baseTr:n.material.transparent,baseDw:n.material.depthWrite,
          baseCast:n.castShadow});
      }
    });
    if(mats.length)nearWallUnits.push(
      {group:unit,root:root||group,id:id||null,cur:1,mats:mats});
  });
}
function updateNearWalls(dt){
  if(!nearWallUnits.length)return;
  var ox=camera.position.x-controls.target.x,
      oz=camera.position.z-controls.target.z;
  var olen=Math.hypot(ox,oz);if(olen<0.001)return;
  ox/=olen;oz/=olen;
  var distOpacity=nearWallDistanceOpacity(
    camera.position.distanceTo(controls.target));
  var k=Math.min(1,dt*6);
  nearWallUnits.forEach(function(u){
    u.group.getWorldPosition(nearWallTmp);
    var signed=(nearWallTmp.x-controls.target.x)*ox
      +(nearWallTmp.z-controls.target.z)*oz;
    /* solid at <=1m toward camera, fully faded at >=5m */
    var t=Math.max(0,Math.min(1,(signed-1)/4));
    t=t*t*(3-2*t);
    var target=1-(1-distOpacity)*t;
    if(typeof bmTopDown!=='undefined'&&bmTopDown)target=1;
    if(typeof bmOpen!=='undefined'&&bmOpen
      &&typeof bmSelectedId!=='undefined'&&bmSelectedId
      &&(u.id===bmSelectedId||u.ownerId===bmSelectedId))
      target=1;
    u.cur+=(target-u.cur)*k;
    if(Math.abs(target-u.cur)<0.002)u.cur=target;
    var faded=u.cur<0.999;
    /* glass panes (already transparent, base opacity well under
       0.5) follow the same distance curve proportionally:
       near anchor -> NEAR_GLASS_MIN, far -> authored opacity */
    var fadeT=Math.max(0,Math.min(1,(1-u.cur)/(1-NEAR_WALL_MIN)));
    var glassCur=1-(1-NEAR_GLASS_MIN)*fadeT;
    u.mats.forEach(function(m){
      if(faded){
        m.mat.transparent=true;m.mat.depthWrite=false;
        m.mat.opacity=m.baseOp*(m.baseOp<0.5?glassCur:u.cur);
        m.mesh.castShadow=m.baseCast&&u.cur>0.6;
      }else{
        m.mat.transparent=m.baseTr;m.mat.depthWrite=m.baseDw;
        m.mat.opacity=m.baseOp;m.mesh.castShadow=m.baseCast;
      }
    });
  });
}
/* Live evidence for the fade (probe/QA, no UI): per-unit factor and
   the actual material opacities currently applied. */
window.__officeNearWallDebug=function(){
  return{units:nearWallUnits.length,
    faded:nearWallUnits.filter(function(u){return u.cur<0.999;}).length,
    min:NEAR_WALL_MIN,glassMin:NEAR_GLASS_MIN,
    cameraDistance:Math.round(
      camera.position.distanceTo(controls.target)*100)/100,
    distanceOpacity:nearWallDistanceOpacity(
      camera.position.distanceTo(controls.target)),
    sample:nearWallUnits.slice(0,400).map(function(u){
      u.group.getWorldPosition(nearWallTmp);
      return{id:u.id,ownerId:u.ownerId||null,
        x:Math.round(nearWallTmp.x*100)/100,
        z:Math.round(nearWallTmp.z*100)/100,
        cur:Math.round(u.cur*1000)/1000,
        opacities:u.mats.slice(0,3).map(function(m){
          return Math.round(m.mat.opacity*10000)/10000;})};
    })};
};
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
  nearWallRegister(g,null,null);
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
  ctx.strokeStyle='#d98a72';ctx.lineWidth=7;ctx.strokeRect(26,26,w-52,h-52);
  ctx.strokeStyle='rgba(154,170,128,.60)'; /* sage */ctx.lineWidth=3;ctx.strokeRect(52,52,w-104,h-104);
  ctx.fillStyle='rgba(154,170,128,.38)';
  for(var i=0;i<8;i++)for(var j=0;j<8;j++){ctx.beginPath();ctx.arc(84+i*50,84+j*50,6,0,7);ctx.fill();}
});
var rug=new THREE.Mesh(new THREE.CircleGeometry(2.55,44),
  new THREE.MeshStandardMaterial({map:rugTex.tex,roughness:0.95}));
rug.rotation.x=-Math.PI/2;rug.position.set(3.4,0.05,-5.4);rug.receiveShadow=true;office.add(rug);

/* ---------- furniture builders ---------- */
/* Work chair (built-in office): rounded two-tone seat cushion
   (top 0.57m, the seat contract in seats.ts), split backrest with
   lumbar pad + headrest, padded armrests, gas lift and a 5-star
   caster base — all inside the original ~0.86m footprint. Sitter
   faces local -z; backrest at local +z. */
function chair(parent,x,z,ry,color){
  var g=new THREE.Group();g.position.set(x,0,z);g.rotation.y=ry;parent.add(g);
  box(g,0.56,0.07,0.52,0x6b5138,0,0.47,0,{round:0.03,rough:0.6});
  box(g,0.62,0.11,0.58,color,0,0.515,0,{round:0.05,rough:0.9});
  box(g,0.5,0.035,0.44,0xffffff,0,0.552,-0.02,{round:0.015,rough:0.95,cast:false});
  var back=box(g,0.58,0.62,0.1,color,0,1.02,0.31,{round:0.05,rough:0.9});back.rotation.x=0.1;
  var lumbar=box(g,0.44,0.2,0.07,0xffffff,0,0.82,0.27,{round:0.03,rough:0.95});lumbar.rotation.x=0.1;
  var head=box(g,0.4,0.2,0.09,color,0,1.44,0.36,{round:0.04,rough:0.9});head.rotation.x=0.12;
  cyl(g,0.028,0.028,0.22,0x9a7b5f,0,1.3,0.35,{metal:0.7,rough:0.35,rx:0.12});
  [-1,1].forEach(function(sd){
    cyl(g,0.026,0.026,0.24,0x9a7b5f,sd*0.34,0.64,0.1,{metal:0.7,rough:0.35});
    box(g,0.09,0.045,0.42,color,sd*0.34,0.78,0.02,{round:0.02,rough:0.9});
  });
  cyl(g,0.045,0.055,0.42,0xb9c9d4,0,0.28,0,{metal:0.85,rough:0.25});
  cyl(g,0.09,0.11,0.07,0x9a7b5f,0,0.1,0,{metal:0.7,rough:0.35});
  for(var i=0;i<5;i++){var a=i/5*Math.PI*2+0.3;
    var leg=box(g,0.06,0.04,0.4,0x9a7b5f,Math.sin(a)*0.19,0.07,Math.cos(a)*0.19,{metal:0.7,rough:0.35});
    leg.rotation.y=a;
    var wheel=sph(g,0.055,0x3b4a5a,Math.sin(a)*0.37,0.055,Math.cos(a)*0.37,{sy:0.85,rough:0.5});
    wheel.rotation.y=a;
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
  registerLampFixture(g,0,y-0.2,0,{kind:'pendant',bulbMat:bulb.material,
    shadeMat:shade.material,shadeEmissive:0.3,intensity:26,distance:11,
    glowScale:1.8});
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
    function fitFont(text,px){ctx.font='900 '+px+'px '+FONT;
      var tw=ctx.measureText(text).width;
      if(tw>w-64){px=Math.floor(px*(w-64)/tw);ctx.font='900 '+px+'px '+FONT;}}
    ctx.fillStyle='#5b4636';fitFont(main,54);
    ctx.fillText(main,w/2,92,w-66);
    ctx.fillStyle=accent;fitFont(sub,42);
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
    ctx.fillStyle='#5b4636';ctx.font='900 56px '+FONT;ctx.fillText(main,w/2,80,w-66);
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
/* Animated doors (Vivy approved): every real door leaf — built-in room
   glass doors and build-mode 門 pieces — registers hinge/handle data
   here / on its group, and the door system below drives a
   closed -> opening -> open -> closing state machine per door. */
var builtinDoors=[]; /* {pivot,handle,len,closed,parts,exist} */
function collect(obj){if(collectParts)collectParts.push(obj);}
var roomGlassMat=new THREE.MeshPhysicalMaterial({color:0xf6efdd,roughness:0.05,
  transparent:true,opacity:0.16,side:THREE.DoubleSide,depthWrite:false});
finishes.apply(roomGlassMat,'glass');
/* One leaf of the double glass meeting door (Leo picked style 2,
   2026-12-31): aluminium stiles/rails, frosted glass, long vertical
   pull handle on both faces near the centre seam, hinge barrels on
   the post edge. The pivot sits ON the hinge; geometry extends
   dir*leafW toward the seam, so doorApplyAngle's per-leaf dirSign
   swings both leaves the same way in sync. Shared by build-mode
   door pieces and the built-in room doors. */
function glassDoorLeaf(parent,spec,height,handleY,leafMat,frameCol){
  var pivot=new THREE.Group();pivot.position.set(spec.hingeX,0,0);
  parent.add(pivot);
  var flip=new THREE.Group();pivot.add(flip);
  var dir=spec.dir,leafW=spec.leafW,cx=dir*leafW/2;
  var glass=new THREE.Mesh(
    new THREE.PlaneGeometry(Math.max(0.05,leafW-0.07),height-0.16),
    leafMat||doorGlassMat);
  glass.position.set(cx,height/2,0);glass.renderOrder=5;flip.add(glass);
  /* stiles + rails (frame colour follows door style; legacy alu) */
  var frame=frameCol!=null?frameCol:STYLE.alu;
  box(flip,0.055,height,0.055,frame,dir*0.028,height/2,0,
    {metal:0.35,rough:0.35});
  box(flip,0.055,height,0.055,frame,dir*(leafW-0.028),height/2,0,
    {metal:0.35,rough:0.35});
  box(flip,leafW,0.07,0.055,frame,cx,height-0.035,0,
    {metal:0.35,rough:0.35});
  box(flip,leafW,0.16,0.055,frame,cx,0.08,0,
    {metal:0.35,rough:0.35});
  if(height>1.6)box(flip,leafW,0.045,0.05,frame,cx,1.02,0,
    {metal:0.35,rough:0.35});
  /* long pull handles, both faces, near the seam */
  var handle=null,handleH=Math.min(0.78,height*0.36);
  [1,-1].forEach(function(face){
    var pull=cyl(flip,0.021,0.021,handleH,STYLE.aluDark,
      dir*(leafW-0.11),handleY,face*0.085,{metal:0.45,rough:0.28});
    [handleY-handleH/2+0.05,handleY+handleH/2-0.05].forEach(function(my){
      cyl(flip,0.014,0.014,0.07,STYLE.aluDark,dir*(leafW-0.11),my,
        face*0.05,{rx:Math.PI/2,metal:0.45,rough:0.28});
    });
    if(!handle)handle=pull;
  });
  [0.45,height/2,height-0.4].forEach(function(hy){
    cyl(flip,0.03,0.03,0.15,STYLE.aluDark,0,hy,0,
      {metal:0.35,rough:0.35});
  });
  return {pivot:pivot,flip:flip,dir:dir,leafW:leafW,
    hingeX:spec.hingeX,handle:handle,flipped:false};
}
function glassPartition(x1,z1,x2,z2,action,accent){
  var dx=x2-x1,dz=z2-z1,len=Math.hypot(dx,dz);
  var g=new THREE.Group();g.position.set((x1+x2)/2,0,(z1+z2)/2);
  g.rotation.y=Math.atan2(-dz,dx);office.add(g);
  /* Office partition (2026-12-31): warm-white panel below the
     1.02m rail, clear glass above, aluminium frame + mullions,
     grey skirting; the room accent survives as a thin rail strip. */
  box(g,len,1.02,0.09,STYLE.warmWhite,0,0.51,0,{rough:0.9});
  box(g,len,0.16,0.115,STYLE.skirting,0,0.08,0,{rough:0.7,metal:0.3});
  var glass=new THREE.Mesh(new THREE.PlaneGeometry(len,2.28),roomGlassMat);
  glass.position.y=2.16;glass.renderOrder=5;g.add(glass);
  box(g,len,0.13,0.11,0,{material:frameMat},0,3.34,0);
  box(g,len,0.09,0.11,0,{material:frameMat},0,1.02,0);
  box(g,len,0.035,0.12,accent||0x63b18e,0,1.09,0,{rough:0.6});
  var n=Math.max(1,Math.round(len/1.45));
  for(var i=0;i<=n;i++){
    box(g,0.1,3.3,0.1,0,{material:frameMat},-len/2+i*len/n,1.65,0);
    if(i>0&&i<n)[1,-1].forEach(function(face){
      box(g,0.025,0.86,0.012,STYLE.panelLine,-len/2+i*len/n,0.55,
        face*0.051,{cast:false,rough:0.9});
    });
  }
  if(action)tagClickable(g,action);
  nearWallRegister(g,null,null);
  collect(g);
  return g;
}
/* A double glass room door (style 2): the group origin is one post
   of the wall gap, theta is the CLOSED yaw (leaves filling the
   gap), and two leaves hinge at both posts with handles meeting at
   the centre seam. The door system swings both leaves in sync by
   up to ~100 degrees when a character passes, then closes them. */
function roomDoor(x,z,theta,len,action){
  var g=new THREE.Group();g.position.set(x,0,z);g.rotation.y=theta;office.add(g);
  box(g,len,0.1,0.1,0,{material:frameMat},len/2,3.12,0);
  box(g,len,0.03,0.14,STYLE.aluDark,len/2,0.015,0,{metal:0.35,rough:0.4});
  box(g,0.09,3.05,0.1,0,{material:frameMat},0.045,1.56,0);
  box(g,0.09,3.05,0.1,0,{material:frameMat},len-0.045,1.56,0);
  var leaves=doubleDoorLeafSpecs(len,0.09).map(function(spec){
    /* specs are centred on 0; this group starts at the post */
    return glassDoorLeaf(g,{hingeX:spec.hingeX+len/2,dir:spec.dir,
      leafW:spec.leafW},3.05,1.45);
  });
  if(action)tagClickable(g,action);
  nearWallRegister(g,null,null);
  collect(g);
  builtinDoors.push({pivot:g,handle:leaves[0].handle,len:len,closed:theta,
    leaves:leaves,parts:collectParts,exist:null});
  return g;
}
function roomSign(text,bg,x,z,w){
  /* cream style: cream plate, the room accent survives as a soft
     sage/apricot border, ink-brown text stays readable */
  var accent=creamRemapCss(bg);
  var ct=canvasTex(760,170,function(ctx,cw,h){
    ctx.fillStyle='#fff9e8';rr(ctx,6,6,cw-12,h-12,34);ctx.fill();
    ctx.strokeStyle=accent;ctx.lineWidth=10;rr(ctx,11,11,cw-22,h-22,30);ctx.stroke();
    ctx.fillStyle='#5b4636';ctx.textAlign='center';ctx.font='900 72px '+FONT;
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
  roomDoor(1.35,-2.23,0,1.55,'ceo-room'); /* south door, closed leaf fills the 1.35..2.95 gap */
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
    ctx.strokeStyle='#d98a72';ctx.lineWidth=14;ctx.strokeRect(16,16,w-32,h-32);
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
  shade.material=new THREE.MeshStandardMaterial({color:creamRemapHex(C.blue),
    roughness:0.5,side:THREE.DoubleSide});
  var bulb=sph(g,0.045,0xffe2ae,0.3,0.56,0,{cast:false,
    material:new THREE.MeshBasicMaterial({color:0xffe2ae})});
  registerLampFixture(g,0.32,0.52,0,{kind:'desk_lamp',
    bulbMat:bulb.material,shadeMat:shade.material,shadeEmissive:0.35,
    intensity:7,distance:5.5,glowScale:0.85});
})();
var leoPlate=deskNameplate(leoDesk,0,1.01,0.56,'Leo 嘅 Muse','COO','#5da8d8');
chair(office,-7.5,-5.25,0,0x93a8b8);
var leoSign=nameSprite('Leo 嘅 Muse','COO','#5da8d8');
leoSign.position.set(-7.5,2.85,-6.2);/* 汽泡已按用戶要求移除: not added to scene */
plant(office,-12.2,-7.8,1.05,0x93a8b8);
bookshelf(office,-12.55,-0.9,Math.PI/2);

/* Leo's Muse (COO) root: the character is the latest rigged GLB only
   (assets/coo-rigged.glb, loaded in the character-model section below).
   cooBody is an empty pose group the routine animates (sit height, lean,
   arm pivots); there is no procedural fallback character any more. */
var cooRoot=new THREE.Group();cooRoot.position.set(ACTOR_DEFS.coo.startX,0,ACTOR_DEFS.coo.startZ);cooRoot.rotation.y=ACTOR_DEFS.coo.faceYaw;cooRoot.userData.bmChar=true;office.add(cooRoot);
var cooBody=new THREE.Group();cooRoot.add(cooBody);
var cooArmL=new THREE.Group(),cooArmR=new THREE.Group();
cooArmL.position.set(-0.5,1.02,0.08);cooArmR.position.set(0.5,1.02,0.08);
cooBody.add(cooArmL);cooBody.add(cooArmR);
var cooHead=new THREE.Group();cooHead.position.set(0,1.52,0.02);cooBody.add(cooHead);
cooBody.userData.head=cooHead;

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
  var glassWallMat=new THREE.MeshPhysicalMaterial({color:0xf6efdd,roughness:0.05,transparent:true,
    opacity:0.15,side:THREE.DoubleSide,depthWrite:false});
  finishes.apply(glassWallMat,'glass');
  function glassPanel(w,x,z,ry){
    /* office partition: warm-white lower panel, glass above,
       aluminium rails, grey skirting (same as glassPartition) */
    var p=new THREE.Mesh(new THREE.PlaneGeometry(w,2.28),glassWallMat);
    p.position.set(x,2.16,z);p.rotation.y=ry;p.renderOrder=5;meet.add(p);
    box(meet,ry?0.09:w,1.02,ry?w:0.09,STYLE.warmWhite,x,0.51,z,{rough:0.9});
    box(meet,ry?0.115:w,0.16,ry?w:0.115,STYLE.skirting,x,0.08,z,
      {rough:0.7,metal:0.3});
    box(meet,ry?0.1:w,0.12,ry?w:0.1,0,{material:frameMat},x,3.34,z,{});
    box(meet,ry?0.11:w,0.09,ry?w:0.11,0,{material:frameMat},x,1.02,z,{});
    return p;
  }
  /* west wall with door gap at z 4.6..5.85 */
  glassPanel(MZ1-MZ0-1.25,MX0,(MZ0+4.6)/2,Math.PI/2);
  box(meet,0.12,3.3,0.12,0,{material:frameMat},MX0,1.65,4.6);
  /* north wall */
  glassPanel(MX1-MX0,(MX0+MX1)/2,MZ0,0);
  for(var i=0;i<=3;i++)box(meet,0.11,3.3,0.11,0,{material:frameMat},MX0+i*(MX1-MX0)/3,1.65,MZ0);
  for(var j=0;j<=2;j++)box(meet,0.11,3.3,0.11,0,{material:frameMat},MX0,1.65,MZ0+j*(4.6-MZ0)/2);
  /* double glass door: origin at the west post (z 4.6), leaves
     along local +x; closed yaw -PI/2 points them +z, filling the
     4.6..5.85 gap. The door system swings both leaves in sync
     ~100 degrees for passers-by. */
  var door=new THREE.Group();door.position.set(MX0,0,4.6);
  door.rotation.y=-Math.PI/2;meet.add(door);
  box(door,1.2,0.1,0.1,0,{material:frameMat},0.6,3.12,0);
  box(door,1.2,0.03,0.14,STYLE.aluDark,0.6,0.015,0,{metal:0.35,rough:0.4});
  box(door,0.09,3.05,0.1,0,{material:frameMat},0.045,1.56,0);
  box(door,0.09,3.05,0.1,0,{material:frameMat},1.155,1.56,0);
  var meetLeaves=doubleDoorLeafSpecs(1.2,0.09).map(function(spec){
    return glassDoorLeaf(door,{hingeX:spec.hingeX+0.6,dir:spec.dir,
      leafW:spec.leafW},3.05,1.45);
  });
  builtinDoors.push({pivot:door,handle:meetLeaves[0].handle,len:1.2,
    closed:-Math.PI/2,leaves:meetLeaves,parts:null,exist:'meetRoom'});
  /* sign */
  var signTex=canvasTex(640,150,function(ctx,w,h){
    ctx.fillStyle='#fff9e8';rr(ctx,6,6,w-12,h-12,30);ctx.fill();
    ctx.strokeStyle='#b7c4a4';ctx.lineWidth=9;rr(ctx,10,10,w-20,h-20,26);ctx.stroke();
    ctx.fillStyle='#5b4636';ctx.textAlign='center';ctx.font='900 64px '+FONT;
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
  ctx.fillStyle='#7a8b5f';ctx.textAlign='left';ctx.font='900 72px '+FONT; /* sage ink */
  ctx.fillText('開會傾咩好？',64,110);
  ctx.strokeStyle='#d98a72';ctx.lineWidth=9;ctx.lineCap='round';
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
  ctx.strokeStyle='#d98a72';ctx.lineWidth=8;
  ctx.beginPath();ctx.moveTo(700,560);ctx.quadraticCurveTo(850,480,1010,545);ctx.stroke();
  ctx.beginPath();ctx.moveTo(1010,545);ctx.lineTo(962,528);ctx.moveTo(1010,545);ctx.lineTo(972,580);ctx.stroke();
  ctx.fillStyle='#b57a52';ctx.font='900 58px '+FONT;
  ctx.fillText('快、準、招財',64,640);
  ctx.fillStyle='#a98f6f';ctx.font='700 40px '+FONT;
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
    ctx.strokeStyle='#d98a72';ctx.lineWidth=8;ctx.lineCap='round';
    ctx.beginPath();ctx.moveTo(50,112);ctx.quadraticCurveTo(240,132,430,110);ctx.stroke();
    var notes=[['新諗法','#f6e3b8',60,160,-0.05],['點做先好','#f2d7c9',330,150,0.04],
      ['邊個負責','#dde3cc',600,165,-0.03],['幾時交','#e4ead2',180,380,0.05],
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
    box(sofaG,1.5,0.22,0.95,0x93d3b8,dx,0.71,-0.04,{round:0.09,rough:0.95});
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
  ctx.fillStyle='#fff9e8';rr(ctx,6,6,w-12,h-12,32);ctx.fill();
  ctx.strokeStyle='#d9b98f';ctx.lineWidth=8;rr(ctx,10,10,w-20,h-20,28);ctx.stroke();
  ctx.fillStyle='#5b4636';ctx.textAlign='center';ctx.font='900 68px '+FONT;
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
  roomDoor(-10.65,1.2,0,1.65,'coffee-room'); /* north door, closed leaf fills the -10.65..-8.95 gap */
  roomDoor(-7.2,2.05,-Math.PI/2,1.35,'coffee-room'); /* east door, closed leaf fills the z 2.05..3.45 gap */
  roomSign('咖啡房','#4e9678',-9.8,1.2,1.65);
  collectParts=null;
})();

/* floor lamp by sofa */
(function(){
  var g=new THREE.Group();g.position.set(-7.75,0,4.9);office.add(g);
  cyl(g,0.26,0.3,0.06,0x9a7b5f,0,0.03,0,{});
  cyl(g,0.03,0.03,1.75,0x9a7b5f,0,0.9,0,{});
  var shade=cyl(g,0.24,0.34,0.46,0xf6c453,0,1.95,0,{rough:0.8});
  shade.material=new THREE.MeshStandardMaterial({color:creamRemapHex(0xf6d488),roughness:0.85,
    emissive:0xffbe55,emissiveIntensity:0.55,side:THREE.DoubleSide});
  registerLampFixture(g,0,1.9,0,{kind:'floor_lamp',
    shadeMat:shade.material,shadeEmissive:0.95,intensity:20,distance:10,
    glowScale:1.7});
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
  roomDoor(-6.5,5.7,0,1.05,'pantry'); /* closed leaf fills the -6.5..-5.4 gap */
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
  bottle.material=new THREE.MeshPhysicalMaterial({color:0xcfe0d8,roughness:0.15,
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
  ctx.fillStyle='#c9d2b8';ctx.fillRect(0,0,w,156); /* sage header */
  ctx.fillStyle='#5b4636';ctx.textAlign='left';ctx.font='900 104px '+FONT;
  ctx.fillText('共享任務板',48,116);
  ctx.fillStyle='#8a6f55';ctx.font='900 78px '+FONT;ctx.textAlign='right';
  ctx.fillText('今日要做',w-48,112);
  var cols=[['todo','待做','#a98f6f'],['doing','做緊','#c99068'],['done','完成','#7a8b5f']]; /* status hues softened, still distinct */
  var colW=(w-80)/3;
  cols.forEach(function(col,i){
    var x=40+i*colW;
    ctx.fillStyle='rgba(201,210,184,.25)';rr(ctx,x+10,180,colW-20,h-220,22);ctx.fill();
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
        ctx.strokeStyle='rgba(122,139,95,.85)';ctx.lineWidth=8;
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
    ctx.fillStyle='#fff9e8';rr(ctx,6,6,w-12,h-12,34);ctx.fill();
    ctx.strokeStyle='#d9b98f';ctx.lineWidth=8;rr(ctx,10,10,w-20,h-20,30);ctx.stroke();
    ctx.fillStyle='#5b4636';ctx.textAlign='center';ctx.font='900 76px '+FONT;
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

/* ---------- CEO root : 高速ババア ----------
   The character is the latest rigged GLB only (assets/ceo-rigged.glb,
   loaded in the character-model section below). ceoBody is an empty
   pose group the routine animates; the old procedural character was
   deleted and there is no fallback character. Front faces +Z locally. */
var ceoRoot=new THREE.Group();ceoRoot.position.set(ACTOR_DEFS.ceo.startX,0,ACTOR_DEFS.ceo.startZ);ceoRoot.rotation.y=ACTOR_DEFS.ceo.faceYaw;ceoRoot.userData.bmChar=true;office.add(ceoRoot);
var ceoBody=new THREE.Group();ceoRoot.add(ceoBody);
var ceoArmL=new THREE.Group(),ceoArmR=new THREE.Group();
ceoArmL.position.set(-0.5,0.94,0.08);ceoArmR.position.set(0.54,0.94,0.08);
ceoArmR.rotation.z=-0.3;
ceoBody.add(ceoArmL);ceoBody.add(ceoArmR);
var ceoHead=new THREE.Group();ceoHead.position.set(0,1.46,0.02);ceoBody.add(ceoHead);
ceoBody.userData.head=ceoHead;
ceoBody.userData.armR=ceoArmR;ceoBody.userData.armL=ceoArmL;

/* ---------- Vivy root : GAME LEO's Muse (third character) ----------
   Model = assets/vivy.glb with 1024 JPEG textures like CEO/COO
   (1,822,340 bytes, sha256 2160856b…b689; geometry byte-identical
   to Leo's 4096 original in backups/). The GLB file has NO skin
   and NO animation clips, so a real 19-bone skeleton is built
   after load (rigVivySkeleton) and walk/idle/sit/wave/door-reach
   pose those bones in updateVivyGlb; the holder carries root
   height only. No overhead nameplate (owner 2026-12-30: the pink
   plate is deleted, same as CEO/COO — identity is in the dock).
   Quota bar only (quota unknown = 未有數據 until GAME LEO's Muse
   reports a real figure). Starts in the courtyard; the routine
   takes over from there. Front faces +Z locally, same as CEO/COO. */
var vivyRoot=new THREE.Group();vivyRoot.position.set(ACTOR_DEFS.vivy.startX,0,ACTOR_DEFS.vivy.startZ);vivyRoot.rotation.y=ACTOR_DEFS.vivy.faceYaw;vivyRoot.userData.bmChar=true;office.add(vivyRoot);
var vivyBody=new THREE.Group();vivyRoot.add(vivyBody);
var vivyArmL=new THREE.Group(),vivyArmR=new THREE.Group();
vivyArmL.position.set(-0.5,1.0,0.08);vivyArmR.position.set(0.5,1.0,0.08);
vivyBody.add(vivyArmL);vivyBody.add(vivyArmR);
var vivyHead=new THREE.Group();vivyHead.position.set(0,1.5,0.02);vivyBody.add(vivyHead);
vivyBody.userData.head=vivyHead;
vivyBody.userData.armR=vivyArmR;vivyBody.userData.armL=vivyArmL;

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
      /* No data written yet (Vivy quota=null in the DB): say so in
         words, bar stays an empty grey track — no fake %, no
         hatched full-width fill that reads as a full bar. A real
         value written later flips straight to the branch below. */
      ctx.fillStyle='#7d94a6';ctx.font='900 44px '+FONT;
      ctx.fillText('未有數據',w-36,64);
      rr(ctx,34,92,w-68,44,22);ctx.fillStyle='#e3e8ec';ctx.fill();
      ctx.strokeStyle='#a9bfcc';ctx.lineWidth=4;rr(ctx,34,92,w-68,44,22);ctx.stroke();
    }else{
      /* health-bar colours only: green >=50, yellow 20-49, red <20.
         No grey, no hatching, no extra wording — however old the
         number is, the bar is one of those three colours (the panel
         still shows how long ago it was updated). */
      var col=selectedColor(pct);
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
    if(v===null||v===undefined||!isFinite(Number(v))){
      /* unknown quota (no value written yet): 未有數據 bar */
      if(pct!==null){pct=null;ct.redraw();}
      return;
    }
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
  sp.userData.refreshColor=()=>ct.redraw();
  sp.userData.getQuota=function(){return pct;};
  sp.userData.setStale=function(v){
    v=!!v;if(v!==stale){stale=v;ct.redraw();}
  };
  sp.userData.isStale=function(){return stale;};
  return sp;
}
/* All three start as 未有數據; the server snapshot (getState)
   writes the real values in on load — CEO 60 / COO 62 as of
   2026-12-30 00:40 HKT, Vivy still null (never written). No
   hard-coded figure may pose as current data. */
var ceoQuota=quotaBar(null);
ceoQuota.position.set(0,2.28,0);ceoRoot.add(ceoQuota);
var leoQuota=quotaBar(null);
leoQuota.position.set(0,2.28,0);cooRoot.add(leoQuota);
var vivyQuota=quotaBar(null); /* Vivy: no real quota reported yet */
vivyQuota.position.set(0,2.28,0);vivyRoot.add(vivyQuota);
if(innerWidth<=820){
  ceoSign.scale.multiplyScalar(1.45);leoSign.scale.multiplyScalar(1.45);
  /* Keep avatar world size identical across device viewports. */
  ceoQuota.scale.multiplyScalar(1.07);leoQuota.scale.multiplyScalar(1.07);
  vivyQuota.scale.multiplyScalar(1.07);
}

/* ---------- viewport clamp for projected character HUD ----------
   The quota sprite (health bar + status dot/pill) is a billboard
   anchored above each head; near a screen edge (CEO at the right on
   mobile) half of it used to clip outside the viewport. Every frame
   the sprite centre is projected, its on-screen half-extents are
   computed from the projection matrix, and the centre is clamped so
   the whole sprite stays inside the viewport with an 8px safe
   margin on all four sides. The shift is applied in the camera
   plane (right/up), so the bar slides along the edge instead of
   detaching in depth. If a close-up zoom would make the sprite
   wider/taller than the viewport itself, it scales down just
   enough to fit. Emoji and speech bubbles (DOM, same projection)
   are clamped with the same margin in their update code below. */
var HUD_MARGIN=8;
/* Distance scale clamp (2026-12-30 readability polish): a fixed world
   size means the bar balloons on close zoom (covering furniture) and
   shrinks to illegible at panorama/phone distance. Partially
   compensate: factor=(dist/REF)^0.55 clamped to [0.62,1.55], so the
   default framing (dist≈REF) is unchanged, close-ups shrink up to
   38%, far views grow up to 55%. Display scale only — text, quota
   values/colours and the camera angle are untouched. */
var HUD_DIST_REF=22,HUD_DIST_MIN=0.62,HUD_DIST_MAX=1.55;
function hudDistanceFactor(dist){
  return Math.max(HUD_DIST_MIN,Math.min(HUD_DIST_MAX,
    Math.pow(Math.max(dist,0.1)/HUD_DIST_REF,0.55)));
}
function clampHud(v,lo,hi){
  if(lo>hi)return (lo+hi)/2; /* element bigger than viewport: centre it */
  return Math.max(lo,Math.min(hi,v));
}
/* No nameplates here: ceoSign/leoSign were removed from the scene
   at the user's request (never added) and Vivy's pink plate was
   deleted outright 2026-12-30 — only the three quota bars ride
   above heads; identity is in the character dock. */
var hudSprites=[{who:'ceo',sp:ceoQuota},{who:'coo',sp:leoQuota},
  {who:'vivy',sp:vivyQuota}];
hudSprites.forEach(function(h){
  h.basePos=h.sp.position.clone();
  h.baseScale=h.sp.scale.clone();
});
var hudDebugState={};
var _hudView=new THREE.Vector3(),_hudRight=new THREE.Vector3(),
  _hudUp=new THREE.Vector3(),_hudScale=new THREE.Vector3();
function clampCharacterHud(){
  var rect=renderer.domElement.getBoundingClientRect();
  var W=rect.width||innerWidth,H=rect.height||innerHeight;
  camera.updateMatrixWorld();
  var m=camera.projectionMatrix.elements;
  var marginNdcX=2*HUD_MARGIN/W,marginNdcY=2*HUD_MARGIN/H;
  hudSprites.forEach(function(h){
    var sp=h.sp,parent=sp.parent;
    if(!parent)return;
    parent.updateWorldMatrix(true,false);
    var baseWorld=parent.localToWorld(h.basePos.clone());
    _hudView.copy(baseWorld).applyMatrix4(camera.matrixWorldInverse);
    if(_hudView.z>=-0.2){ /* behind the camera: leave anchored */
      sp.position.copy(h.basePos);sp.scale.copy(h.baseScale);
      hudDebugState[h.who]={behindCamera:true};
      return;
    }
    var dist=-_hudView.z;
    var distFactor=h.noDist?1:hudDistanceFactor(dist);
    parent.getWorldScale(_hudScale);
    var effW=h.baseScale.x*distFactor*Math.abs(_hudScale.x);
    var effH=h.baseScale.y*distFactor*Math.abs(_hudScale.y);
    var halfNdcX=(effW/2)*m[0]/dist;
    var halfNdcY=(effH/2)*m[5]/dist;
    /* shrink to fit if the sprite alone exceeds the viewport */
    var fit=Math.min(1,
      halfNdcX>0?(1-marginNdcX)/halfNdcX:1,
      halfNdcY>0?(1-marginNdcY)/halfNdcY:1);
    sp.scale.set(h.baseScale.x*distFactor*fit,
      h.baseScale.y*distFactor*fit,1);
    if(fit<1){halfNdcX*=fit;halfNdcY*=fit;}
    var ndc=baseWorld.clone().project(camera);
    var cx=clampHud(ndc.x,-1+marginNdcX+halfNdcX,1-marginNdcX-halfNdcX);
    var cy=clampHud(ndc.y,-1+marginNdcY+halfNdcY,1-marginNdcY-halfNdcY);
    var dxView=(cx-ndc.x)*dist/m[0];
    var dyView=(cy-ndc.y)*dist/m[5];
    _hudRight.set(1,0,0).applyQuaternion(camera.quaternion);
    _hudUp.set(0,1,0).applyQuaternion(camera.quaternion);
    var desired=baseWorld.clone()
      .addScaledVector(_hudRight,dxView)
      .addScaledVector(_hudUp,dyView);
    sp.position.copy(parent.worldToLocal(desired));
    var centerPx=rect.left+(cx*0.5+0.5)*W;
    var centerPy=rect.top+(-cy*0.5+0.5)*H;
    var halfPx=halfNdcX*W/2,halfPy=halfNdcY*H/2;
    hudDebugState[h.who]={
      left:Math.round((centerPx-halfPx)*10)/10,
      top:Math.round((centerPy-halfPy)*10)/10,
      right:Math.round((centerPx+halfPx)*10)/10,
      bottom:Math.round((centerPy+halfPy)*10)/10,
      clampedX:cx!==ndc.x,clampedY:cy!==ndc.y,fit:Math.round(fit*1000)/1000,
      dist:Math.round(dist*10)/10,
      distFactor:Math.round(distFactor*1000)/1000};
  });
}
window.__officeHudDebug=function(){
  function domRect(id){
    var e=document.getElementById(id);
    if(!e||!e.classList.contains('show'))return{showing:false};
    var r=e.getBoundingClientRect();
    return{showing:true,left:Math.round(r.left*10)/10,
      top:Math.round(r.top*10)/10,right:Math.round(r.right*10)/10,
      bottom:Math.round(r.bottom*10)/10};
  }
  return{viewport:{w:innerWidth,h:innerHeight},margin:HUD_MARGIN,
    quota:hudDebugState,
    emojiCeo:domRect('emojiCeo'),emojiCoo:domRect('emojiCoo'),
    emojiVivy:domRect('emojiVivy'),
    bubble:domRect('bubble')};
};

/* ---------- live sync : quota bars / status / tasks / presence ----------
   Server-backed: changes push to open pages immediately over the host
   realtime (WebSocket) channel and React calls window.__officeApply;
   local edits go out via window.__officePush and are stored in the
   database, so every device sees the same office.
   Quota numbers are never invented: the Muses write them at task
   start/end, and the panel shows each value's update time. */
var liveState={ceoQuota:null,cooQuota:null,vivyQuota:null,
  ceoAt:0,cooAt:0,vivyAt:0,ceoWorking:null,cooWorking:null,vivyWorking:null,
  source:'內置初始值',dataAt:0,remoteTs:0,localTs:0,lastPollOk:0,
  ceoCommand:null,cooCommand:null,vivyCommand:null,speech:null};
var myTabId='tab-'+Math.random().toString(36).slice(2,10);
var myRole='訪客';
var peers={};peers[myTabId]={role:myRole,at:Date.now(),self:true};

function el(id){return document.getElementById(id);}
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
  var at=who==='ceo'?liveState.ceoAt:(who==='vivy'?liveState.vivyAt:liveState.cooAt);
  return !at||(Date.now()-at>QUOTA_STALE_MS);
}
function quotaColor(pct,stale){
  /* green / yellow / red only — stale never greys the bar or chips */
  return selectedColor(pct);
}
function refreshQuotaStale(){
  ceoQuota.userData.setStale(quotaStale('ceo'));
  leoQuota.userData.setStale(quotaStale('coo'));
  vivyQuota.userData.setStale(quotaStale('vivy'));
}
function renderSyncLine(extra){
  refreshQuotaStale();
  [['ceo',liveState.ceoAt],['coo',liveState.cooAt],
   ['vivy',liveState.vivyAt]].forEach(function(pair){
    var elx=el(pair[0]+'QuotaAt');
    if(elx)elx.textContent=pair[1]?fmtAge(pair[1]):'';
  });
}
function renderPresence(){
  var now=Date.now(),names=[];
  Object.keys(peers).forEach(function(id){
    if(now-peers[id].at>9000&&!peers[id].self){delete peers[id];return;}
    names.push(peers[id].role+(peers[id].self?'（你）':''));
  });
  var line=el('presenceLine');
  if(line)line.textContent='在線：'+names.length
    +(names.length>1?'（'+names.join('、')+'）':'');
  renderSyncLine();
}
function applyQuota(who,v){
  if(v===null||v===undefined||!isFinite(Number(v))){
    liveState[who+'Quota']=null;
    var bar=who==='ceo'?ceoQuota:(who==='vivy'?vivyQuota:leoQuota);
    bar.userData.setQuota(null);
    if(el(who+'QuotaVal')){el(who+'QuotaVal').textContent='未有數據';
      el(who+'QuotaVal').style.color='';}
    if(el(who+'QuotaRange'))el(who+'QuotaRange').disabled=true;
    if(who==='vivy'&&el('chipVivy')){
      el('chipVivy').textContent='Vivy · CCO Chief Creative Officer 創意總監 · 額度未有數據';
      el('chipVivy').style.color='';}
    return;
  }
  v=Math.max(0,Math.min(100,Math.round(Number(v))));
  var stale=quotaStale(who),col=quotaColor(v,stale);
  if(who==='ceo'){
    liveState.ceoQuota=v;ceoQuota.userData.setQuota(v);
    ceoQuota.userData.setStale(stale);
    if(el('ceoQuotaRange')){el('ceoQuotaRange').value=v;el('ceoQuotaRange').disabled=false;}
    if(el('ceoQuotaVal')){el('ceoQuotaVal').textContent=v+'%';
      el('ceoQuotaVal').style.color=col;}
    if(el('chipCeo')){el('chipCeo').textContent='高速ババア · CEO · 額度 '+v+'%';
      el('chipCeo').style.color=col;}
  }else if(who==='vivy'){
    liveState.vivyQuota=v;vivyQuota.userData.setQuota(v);
    vivyQuota.userData.setStale(stale);
    if(el('vivyQuotaRange')){el('vivyQuotaRange').value=v;el('vivyQuotaRange').disabled=false;}
    if(el('vivyQuotaVal')){el('vivyQuotaVal').textContent=v+'%';
      el('vivyQuotaVal').style.color=col;}
    if(el('chipVivy')){el('chipVivy').textContent='Vivy · CCO Chief Creative Officer 創意總監 · 額度 '+v+'%';
      el('chipVivy').style.color=col;}
  }else{
    liveState.cooQuota=v;leoQuota.userData.setQuota(v);
    leoQuota.userData.setStale(stale);
    if(el('cooQuotaRange')){el('cooQuotaRange').value=v;el('cooQuotaRange').disabled=false;}
    if(el('cooQuotaVal')){el('cooQuotaVal').textContent=v+'%';
      el('cooQuotaVal').style.color=col;}
    if(el('chipCoo')){el('chipCoo').textContent='Leo 嘅 Muse · COO · 額度 '+v+'%';
      el('chipCoo').style.color=col;}
  }
}
function workBtnText(who){
  var v=liveState[who+'Working'];
  var label='狀態：'
    +(v===null?'未有數據':(v?'工作中':'休息中'));
  var btn=el(who+'WorkBtn');
  if(btn){btn.textContent=label;btn.classList.toggle('on',v!==null);}
}
function applyWorking(who,v){
  liveState[who+'Working']=v;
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
      vivyQuota:liveState.vivyQuota,
      ceoWorking:liveState.ceoWorking,cooWorking:liveState.cooWorking,
      vivyWorking:liveState.vivyWorking,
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
  var ceo=personField(data,'ceo'),coo=personField(data,'coo'),
    vivy=personField(data,'vivy');
  if(ceo.updatedAt)liveState.ceoAt=Date.parse(ceo.updatedAt)||liveState.ceoAt;
  if(coo.updatedAt)liveState.cooAt=Date.parse(coo.updatedAt)||liveState.cooAt;
  if(vivy.updatedAt)liveState.vivyAt=Date.parse(vivy.updatedAt)||liveState.vivyAt;
  if(ceo.quota!==undefined)applyQuota('ceo',ceo.quota);
  if(coo.quota!==undefined)applyQuota('coo',coo.quota);
  if(vivy.quota!==undefined)applyQuota('vivy',vivy.quota);
  refreshQuotaStale();
  applyWorking('ceo',statusValue(ceo.status));
  applyWorking('coo',statusValue(coo.status));
  applyWorking('vivy',statusValue(vivy.status));
  if(typeof emojiFromStatus==='function'){
    emojiFromStatus('ceo',ceo);emojiFromStatus('coo',coo);
    emojiFromStatus('vivy',vivy);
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
  if(data.vivyCommand&&typeof handleCharCommand==='function')
    handleCharCommand('vivy',data.vivyCommand);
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
    :(typeof actors!=='undefined'&&actors.ceo.atDesk&&actors.ceo.sitting&&!actors.ceo.moving);
  var cooWork=liveState.cooWorking!==null?liveState.cooWorking
    :(typeof actors!=='undefined'&&actors.coo.atDesk&&actors.coo.sitting&&!actors.coo.moving);
  var vivyWork=liveState.vivyWorking!==null?liveState.vivyWorking
    :(typeof actors!=='undefined'&&actors.vivy.atDesk&&actors.vivy.sitting&&!actors.vivy.moving);
  ceoQuota.userData.setWorking(catWork);
  leoQuota.userData.setWorking(cooWork);
  vivyQuota.userData.setWorking(vivyWork);
}
/* presence + cross-tab sync */
function sendPresence(){
  if(window.__officePresence)window.__officePresence(myRole);
}
document.addEventListener('visibilitychange',function(){
  if(!document.hidden){syncStatusJson();sendPresence();}
});
/* manual controls */
[['ceoQuotaRange','ceo'],['cooQuotaRange','coo'],
 ['vivyQuotaRange','vivy']].forEach(function(pair){
  var input=el(pair[0]);if(!input)return;
  input.addEventListener('input',function(){
    liveState[pair[1]+'At']=Date.now();
    applyQuota(pair[1],input.value);
    liveState.dataAt=Date.now();
    renderSyncLine();broadcastState('quota');
  });
});
[['ceoWorkBtn','ceo'],['cooWorkBtn','coo'],['vivyWorkBtn','vivy']].forEach(function(pair){
  var btn=el(pair[0]);if(!btn)return;
  btn.addEventListener('click',function(){
    var cur=liveState[pair[1]+'Working'];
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
workBtnText('ceo');workBtnText('coo');workBtnText('vivy');
sendPresence();
renderSyncLine();
setInterval(renderSyncLine,30000); /* age + stale-grey tick, no network */

var charRings=[];
[[ceoRoot,0xf2b53a],[cooRoot,0x5da8d8],[vivyRoot,0xe56aa0]].forEach(function(pair){
  var ring=new THREE.Mesh(new THREE.RingGeometry(0.74,0.9,40),
    new THREE.MeshBasicMaterial({color:pair[1],transparent:true,opacity:0.55,side:THREE.DoubleSide,depthWrite:false}));
  ring.rotation.x=-Math.PI/2;ring.position.y=0.04;ring.renderOrder=3;
  pair[0].add(ring);charRings.push(ring);
});
var hitMat=new THREE.MeshBasicMaterial({transparent:true,opacity:0,depthWrite:false,colorWrite:false});
[ceoRoot,cooRoot,vivyRoot].forEach(function(g){
  var hit=new THREE.Mesh(new THREE.SphereGeometry(1.2,10,8),hitMat);
  hit.position.y=1.15;g.add(hit);
});
tagClickable(ceoRoot,'ceo');
tagClickable(cooRoot,'leo');
tagClickable(vivyRoot,'vivy');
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
  coo:{el:document.getElementById('emojiCoo'),until:0,lastAt:-EMOJI_COOLDOWN_MS,lastEventId:null,prevWorking:null},
  vivy:{el:document.getElementById('emojiVivy'),until:0,lastAt:-EMOJI_COOLDOWN_MS,lastEventId:null,prevWorking:null}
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
  [['ceo',ceoRoot],['coo',cooRoot],['vivy',vivyRoot]].forEach(function(pair){
    var st=emojiState[pair[0]];
    if(!st||!st.el)return;
    if(now>=st.until){st.el.classList.remove('show');return;}
    pair[1].getWorldPosition(emojiV);
    emojiV.y+=3.55; /* above quota bar (y≈2.62) and name sign */
    emojiV.project(camera);
    var srect=renderer.domElement.getBoundingClientRect();
    var x=srect.left+(emojiV.x*0.5+0.5)*srect.width+(innerWidth<=820?46:64);
    /* translate(-50%,-100%): clamp by the measured box + safe margin
       on all four sides, not a fixed 34px guess */
    var ew=st.el.offsetWidth||64,eh=st.el.offsetHeight||56;
    st.el.style.left=clampHud(x,ew/2+HUD_MARGIN,
      innerWidth-ew/2-HUD_MARGIN)+'px';
    st.el.style.top=clampHud(
      srect.top+(-emojiV.y*0.5+0.5)*srect.height,
      eh+HUD_MARGIN,innerHeight-HUD_MARGIN)+'px';
    st.el.style.visibility=emojiV.z<1?'visible':'hidden';
  });
}
window.officeShowEmoji=showEmoji;
window.__officeEmoji=function(event,who){return showEmoji(who||'ceo',event);};
window.__officeEmojiState=function(){
  var now=performance.now(),out={};
  ['ceo','coo','vivy'].forEach(function(who){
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
var bubbleUntil=0,bubbleStart=0,bubbleAnchor=ceoRoot,greetHoldUntil=0;
function say(text,anchor,ms,hold){
  bubbleText.textContent=text;
  var who=document.getElementById('bubbleWho');
  who.textContent=speechName(anchor);
  who.style.background=anchor===vivyRoot?'#e56aa0'
    :(anchor===cooRoot?'#5da8d8':'#79c25f');
  bubbleAnchor=anchor||cat;
  bubble.classList.add('show');
  bubbleStart=performance.now();bubbleUntil=bubbleStart+(ms||3400);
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
  var anchor=sp.who==='ceo'?ceoRoot:(sp.who==='vivy'?vivyRoot:cooRoot);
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
function charGroup(who){
  return who==='ceo'?ceoRoot:(who==='vivy'?vivyRoot:cooRoot);}
function charName(who){
  return looks.actors[who];}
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
/* Dock buttons show the real CEO/COO/CCO avatar images
   (embedded data URIs), replacing the emoji placeholders. */
(function(){
  var avatars={ceo:CEO_AVATAR,coo:COO_AVATAR,vivy:CCO_VIVY_AVATAR};
  document.querySelectorAll('#charDock button[data-char]').forEach(function(b){
    var src=avatars[b.getAttribute('data-char')];
    if(!src)return;
    var img=document.createElement('img');
    img.src=src;img.alt='';img.draggable=false;
    b.textContent='';b.appendChild(img);
  });
  document.querySelectorAll('.pAvatar[data-avatar]').forEach(function(sp){
    var src=avatars[sp.getAttribute('data-avatar')];
    if(!src)return;
    var img=document.createElement('img');
    img.src=src;img.alt='';img.draggable=false;
    sp.textContent='';sp.appendChild(img);
  });
})();
document.querySelectorAll('#charDock button[data-char]').forEach(function(b){
  var label='聚焦'+charName(b.dataset.char)
    +(b.dataset.char==='ceo'?'（CEO）':(b.dataset.char==='vivy'?'（CCO）':'（COO）'));
  b.setAttribute('aria-label',label);
  b.setAttribute('title',label);
});

function flyTo(name,instant){
  var z=zones[name];if(!z)return;
  stopFollow();
  if(name==='all'&&innerHeight>innerWidth)z={pos:[7.5,12,15.7],tgt:[0,0.8,-4]};
  else if(name==='all'&&innerHeight<=520)z={pos:[8,9,18],tgt:[0,0.8,-3.5]};
  if(instant||reduced){ /* reduced motion: same framing, no flight */
    camAnim=null;
    camera.position.set(z.pos[0],z.pos[1],z.pos[2]);
    controls.target.set(z.tgt[0],z.tgt[1],z.tgt[2]);
    controls.update();
  }else camAnim={t:0,fromP:camera.position.clone(),fromT:controls.target.clone(),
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
  var toP=new THREE.Vector3(it.x,h,it.z+dist);
  var toT=new THREE.Vector3(it.x,1.0,it.z);
  if(reduced){ /* same room framing, no flight */
    camAnim=null;
    camera.position.copy(toP);controls.target.copy(toT);controls.update();
  }else camAnim={t:0,fromP:camera.position.clone(),fromT:controls.target.clone(),
    toP:toP,toT:toT};
  document.querySelectorAll('#zones button').forEach(function(b){
    b.classList.toggle('active',b.dataset.room===id);
  });
}

/* ---------- panel : tasks + roles ---------- */
var panel=document.getElementById('panel');
var boardToggle=document.getElementById('boardToggle');
function openPanel(force){
  panel.classList.toggle('open',force===true||!panel.classList.contains('open'));
  if(force)panel.querySelector('#officeTabs button')?.click();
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
          window.__officeSendGoto(who,who==='ceo'?3:(who==='coo'?4.4:1.6),6.6);
        else if(window.__officeSendCommand)window.__officeSendCommand(who,c[0]);
      });
      row.appendChild(b);
    });
    sec.dataset.page='指令';panel.insertBefore(sec,panel.children[insertAt++]||null);
  }
  cmdSection('CEO 指令','ceo',[['desk','返 CEO 位'],['meeting','去會議室'],
    ['coffee','去咖啡房'],['reception','去接待區'],['coo','去 COO 度'],
    ['vivy','去 Vivy 度'],['use','用傢俬'],
    ['wave','揮手'],['idle','休息'],['routine','跟 routine']]);
  cmdSection('COO 指令','coo',[['desk','返 COO 位'],['meeting','去會議室'],
    ['coffee','去咖啡房'],['reception','去接待區'],['ceo','去 CEO 度'],
    ['vivy','去 Vivy 度'],['use','用傢俬'],
    ['wave','揮手'],['idle','休息'],['routine','跟 routine']]);
  cmdSection('Vivy 指令','vivy',[['desk','去書枱位'],['meeting','去會議室'],
    ['coffee','去咖啡房'],['reception','去接待區'],['ceo','去 CEO 度'],
    ['coo','去 COO 度'],['use','用傢俬'],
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
    +'<button type="button" id="sayVivy">Vivy 講</button>'
    +'</div>'
    +'<p class="hint" id="sayHint"></p>';
  sec.dataset.page='指令';panel.insertBefore(sec,panel.children[insertAt++]||null);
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
  sec.querySelector('#sayVivy').addEventListener('click',function(){sendSay('vivy');});
  sec.querySelector('#sayForm').addEventListener('submit',function(e){
    e.preventDefault();sendSay('ceo');
  });
})();
if(panelClose)panelClose.addEventListener('click',function(){panel.classList.remove('open');});
/* One-shot character focus (dock avatar / name label / health-bar
   tap): fly to where the character stands at the tap moment and
   stop there — no follow lock, no preview hold, no wave/emoji, so
   movement and animation are untouched. Any existing follow/preview
   is released first. Reduced motion jumps straight to the framing.
   Build mode never reaches here (dock hidden, canvas taps ignored),
   and the guard keeps it that way if a caller is added later. */
function focusChar(who){
  if(bmOpen)return;
  who=who==='ceo'?'ceo':(who==='vivy'?'vivy':'coo');
  stopFollow();endPreview();
  var p=charGroup(who).position;
  var px=p.x,pz=p.z; /* snapshot: a walking character is not tracked */
  var toP=new THREE.Vector3(px+3.1,5.6,pz+7.6);
  var toT=new THREE.Vector3(px,1.1,pz);
  if(reduced){
    camAnim=null;
    camera.position.copy(toP);controls.target.copy(toT);controls.update();
  }else{
    camAnim={t:0,fromP:camera.position.clone(),fromT:controls.target.clone(),
      toP:toP,toT:toT}; /* no follow field: destination stays put */
  }
  bmToast('已聚焦 '+charName(who));
}
function flyToChar(who){
  endPreview();
  who=who==='ceo'?'ceo':(who==='vivy'?'vivy':'coo');
  var p=charGroup(who).position;
  followWho=who;followPrev.copy(p);renderFollow();
  showEmoji(who,'greet');
  var toP=new THREE.Vector3(p.x+3.1,5.6,p.z+7.6);
  var toT=new THREE.Vector3(p.x,1.1,p.z);
  if(reduced){ /* jump to the follow framing; follow itself unchanged */
    camAnim=null;
    camera.position.copy(toP);controls.target.copy(toT);controls.update();
  }else camAnim={t:0,fromP:camera.position.clone(),fromT:controls.target.clone(),
    toP:toP,toT:toT,follow:who};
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
  var p=ceoRoot.position;
  followWho='ceo';followPrev.copy(p);renderFollow();
  var dist=innerWidth<=820?7.4:5.8;
  var toP=new THREE.Vector3(p.x+dist*0.2,2.7,p.z+dist*0.98);
  var toT=new THREE.Vector3(p.x,1.45,p.z);
  if(instant||reduced){ /* on load / reduced motion: already framed, no fly-in */
    camera.position.copy(toP);controls.target.copy(toT);camAnim=null;
  }else{
    camAnim={t:0,fromP:camera.position.clone(),fromT:controls.target.clone(),
      toP:toP,toT:toT};
  }
  if(typeof actors!=='undefined'&&!actors.ceo.moving){
    actors.ceo.faceYaw=Math.atan2(0.2,0.98); /* face the preview camera */
    if(instant)ceoRoot.rotation.y=actors.ceo.faceYaw;
    previewHoldUntil=Infinity; /* hold until dismissed */
  }
  waveUntil=performance.now()+3200;
  burst(p.x,2.3,p.z,14);
  showEmoji('ceo','greet');
  /* no canned line: dialogue only via the say API */
}
/* Avatar + name label are one tap target for all three characters
   (Leo 2026-12-31: Vivy icon click had no reaction). A capture-phase
   document handler is the authoritative path: it sees the tap
   before any canvas/camera handler can swallow it, and a per-who
   700ms dedupe makes pointerup + the synthetic click that follows
   focus exactly once. A press travelling >10px or lasting >600ms
   is a drag, never a focus tap; keyboard Enter/Space reaches the
   same path through click (detail 0). */
var dockTapDown=null,dockFocusAt={};
/* Dock avatar/name = camera FOLLOW toggle (Leo 2026-12-31: click
   角色 icon 要跟隨，唔係只 focus 一次): first tap flies to the
   character and the camera then tracks them wherever they walk
   (followWho + per-frame translation in animate); tapping the
   same character again cancels; tapping another switches; any
   camera drag/pan/pinch/wheel cancels via stopFollow in the
   gesture layers. The follow chip says the same on screen. */
function dockFocus(who){
  var now=performance.now();
  if(dockFocusAt[who]&&now-dockFocusAt[who]<700)return;
  dockFocusAt[who]=now;
  panel.classList.remove('open');
  if(followWho===who){
    stopFollow();
    bmToast('已取消跟隨 '+charName(who));
    return;
  }
  flyToChar(who);
  bmToast('跟隨緊 '+charName(who)+' · 再撳頭像或拖鏡頭取消');
}
function dockItemOf(e){
  return (e.target&&e.target.closest)
    ?e.target.closest('#charDock .charItem'):null;
}
document.addEventListener('pointerdown',function(e){
  var item=dockItemOf(e);
  dockTapDown=item?{id:e.pointerId,x:e.clientX,y:e.clientY,
    t:performance.now(),item:item}:null;
  if(item)e.stopPropagation();
},true);
document.addEventListener('pointerup',function(e){
  var item=dockItemOf(e);
  if(!item||!dockTapDown||e.pointerId!==dockTapDown.id
    ||dockTapDown.item!==item)return;
  var dx=e.clientX-dockTapDown.x,dy=e.clientY-dockTapDown.y;
  var quick=performance.now()-dockTapDown.t<=600;
  dockTapDown=null;
  if(dx*dx+dy*dy>100||!quick)return;
  e.stopPropagation();
  var b=item.querySelector('button[data-char]');
  if(b)dockFocus(b.dataset.char);
},true);
document.addEventListener('pointercancel',function(){dockTapDown=null;},true);
document.querySelectorAll('#charDock .charItem').forEach(function(item){
  var b=item.querySelector('button[data-char]');
  if(!b)return;
  item.addEventListener('click',function(){
    dockFocus(b.dataset.char);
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
      if(t.status==='done'){burst(ceoRoot.position.x,2.1,ceoRoot.position.z,8);}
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
var waveUntil=0,cooWaveUntil=0,vivyWaveUntil=0; /* previewHoldUntil declared with previewCeo */
function waveUntilOf(who){
  return who==='ceo'?waveUntil:(who==='vivy'?vivyWaveUntil:cooWaveUntil);}
function setWave(who,ms){
  var until=performance.now()+ms;
  if(who==='ceo')waveUntil=until;
  else if(who==='vivy')vivyWaveUntil=until;
  else cooWaveUntil=until;
}
/* Character definitions (speed/phase/start pose/...) are pure data
   in actors.ts; the engine attaches the live 3D groups and fresh
   runtime state (queue/seatExit/seatLift) here. */
function makeActor(def,g,body,armR,armL){
  return {g:g,body:body,armR:armR,armL:armL,
    speed:def.speed,queue:[],moving:def.moving,phase:def.phase,
    sitting:def.sitting,atDesk:def.atDesk,faceYaw:def.faceYaw,
    sitY:def.sitY,waveArm:def.waveArm,seatExit:null,seatLift:null,
    reservedKey:null,pendingSeat:null,currentSeat:null,
    seatAnim:null,seatVisual:null,seatPose:def.atDesk?'desk':null,
    sitBlend:def.sitting?1:0,lastWasMain:!!def.atDesk};
}
var actors={
  ceo:makeActor(ACTOR_DEFS.ceo,ceoRoot,ceoBody,ceoArmR,ceoArmL),
  coo:makeActor(ACTOR_DEFS.coo,cooRoot,cooBody,cooArmR,cooArmL),
  vivy:makeActor(ACTOR_DEFS.vivy,vivyRoot,vivyBody,vivyArmR,vivyArmL)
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
[['ceo',actors.ceo],['coo',actors.coo],['vivy',actors.vivy]].forEach(function(pair){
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
/* Chair facing (Leo 2026-12-31: 把所有櫈轉返向枱): the ONE visual
   yaw offset for a seat, from seats.ts — PI when the saved rot
   puts the backrest toward the desk/table it serves, else 0.
   Applied here (empty chair, GLB clone and procedural builder
   alike, since both live in the item group), in applySeatVisuals
   (occupied — same value, never a second flip) and on the
   build-mode ghost, so every path faces the desk identically.
   Saved rot/coordinates are never touched. bmItems is declared
   below this section, hence the typeof guard for early calls. */
function seatYawOf(item){
  return seatVisualYaw(item,
    (typeof bmItems!=='undefined'&&bmItems)?bmItems:[]);
}
ecsWorld.addSystem('build-transform',function(){
  ecsWorld.query('Transform','Renderable').forEach(function(e){
    var tr=e.components.Transform,r=e.components.Renderable;
    r.group.visible=!e.components.Hidden;
    r.group.position.set(tr.x,tr.y,tr.z);
    r.group.rotation.y=r.baseRot+tr.rot*Math.PI/180+(r.visualYaw||0);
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
    {x:item.x,y:(base?base.baseY:0)+bmItemY(item),
     z:item.z,rot:item.rot});
  ecsWorld.addComponent(id,'Footprint',{w:item.w,d:item.d});
  ecsWorld.addComponent(id,'Kind',item.kind);
  ecsWorld.addComponent(id,'Label',item.label);
  ecsWorld.addComponent(id,'Hidden',!!item.hidden);
  ecsWorld.addComponent(id,'Renderable',
    {group:group,baseRot:base?base.baseRot:0,
     visualYaw:seatYawOf(item),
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
/* Build catalogue (2026-12-29, walls added 2026-12-31): 74 kinds in clear categories
   結構/地板/辦公/生活/戶外/佈置 (+全部 tab + desktop search). NO
   prebuilt 房間/room piece (Vivy: 一件一件咁拼出黎) — walls, floors,
   doors and furniture only. Room items already in saved scenes keep
   working (builder + server enum stay, grandfathered); they just
   cannot be added or duplicated any more. Every kind here has a real
   bmBuildAdded builder and a matching server catalog entry —
   scripts/check-catalog-consistency.mjs fails if the lists drift. */
/* BM_KINDS / BM_NONSOLID / BM_FLOOR_KIND: data in catalog.ts */
function bmIsFloorKind(k){return !!BM_FLOOR_KIND[k];}
/* A grass tile is outdoor ground, not an indoor floor: indoor pieces
   may not stand on it (they still need a real floor / room / plate). */
function bmIsSupportFloor(o){
  return o.kind==='room'||o.exist==='prop1'
    ||(bmIsFloorKind(o.kind)&&floorStyleOf(o)!=='grass');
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
  /* Fixed built-in placements are pure data in default-layout.ts;
     copy each row fresh (callers mutate items) in the same field
     order it() produced, then append the scene-derived trees/props. */
  return DEFAULT_LAYOUT_ITEMS.map(function(row){
    return {id:row.id,kind:row.kind,label:row.label,x:row.x,z:row.z,
      w:row.w,d:row.d,rot:row.rot,exist:row.exist,hidden:row.hidden};
  }).concat(outdoorTrees.map(function(t,i){
    var fp=Math.round(3*t.sc*2)/2;
    return it('exist:tree'+(i+1),'tree','樹',t.x,t.z,fp,fp,'tree'+(i+1));
  })).concat(bmAutoList.map(function(row){return Object.assign({},row);}));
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
  elev:skyElevNow,lampLevel:lampLevel,moon:moonLight.intensity,
  hemi:hemi.intensity,sun:sun.intensity,
  fixtures:lampVisibleCount,poolActive:lampPoolActive,
  lamp:lampPool.map(function(p){return p.intensity;})};};
var officeLayoutReady=false,officeLayoutMessage='等待載入場景';
var bmItems=bmEmptyItems(),bmSavedSnapshot=JSON.stringify(bmItems),
    bmSelectedId=null,bmDirty=false,bmSavedAt=null,bmAddedGroups={};
/* Ids the server layout actually holds (updated on every layout
   sync). officeScenesSync merges built-in defaults into a
   from-scratch scene as hidden exist placeholders; those merged
   placeholders are NOT server items and must never be sent back on
   save — the server rightly rejects new built-in pieces, which
   used to fail the whole 套用場景 save on v9 (Leo 2026-12-31). */
var bmServerItemIds={};
function bmSavePayload(){
  return bmItems.filter(function(i){
    return !(i.exist&&i.hidden&&!bmServerItemIds[i.id]);
  });
}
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
/* BM_FINE / BM_FLOOR_REQ: kind attribute sets in catalog.ts */
/* Placement rule (2026-12-29): indoor pieces — walls and indoor
   furniture — can only be placed/moved onto floor (floor tile / room
   slab / base plate); on grass the ghost turns red and placement is
   refused. Outdoor pieces (tree, plant, lamp) and ground layers
   (floor tiles, rug) may go on grass anywhere. Pieces already saved
   on grass (the reading / rest corners) are grandfathered: they are
   never auto-deleted, the rule only bites on new placement / moves. */

function bmSnapFor(item,v){
  var k=item&&item.kind;
  /* floor tiles snap on their own 2m lattice so they tile edge to edge */
  if(bmIsFloorKind(k)){var fs=item.w||2;return Math.round(v/fs)*fs;}
  var step=(BM_FINE[k]||BM_DESK_PROP[k])?BM_CELL/2:BM_CELL;
  return Math.round(v/step)*step;
}
function bmClamp(v,lo,hi){return Math.max(lo,Math.min(hi,v));}
/* Desk-nook props (2026-12-31): a prop's height is derived, never
   stored — the highest desk/table/counter top under its centre, or
   the floor. Save/reload therefore keeps the exact height, moving
   the host desk re-seats the prop, and standard/lite switching
   cannot shift a placed prop. Heights are the builders' top
   surfaces (desk slab 0.82+0.05, workstation GLB desktop 0.64,
   table 0.8+0.045,
   counter 1.0+0.04, reception 1.07+0.045, bookshelf 2.0,
   wardrobe 2.155, fridge 1.9) plus the built-in pieces' authored
   tops (CEO desk 1.045, COO desk 1.01, collab table 0.97,
   coffee table 0.555, coffee counter 1.1). */
var BM_SURFACE_Y={desk:0.87,workstation:0.64,pc_desk:0.76,table:0.845,counter:1.04,
  reception_counter:1.115,bookshelf:2.0,wardrobe:2.155,fridge:1.9};
var BM_SURFACE_EXIST_Y={ceoDesk:1.045,leoDesk:1.01,collabTable:0.97,
  coffeeTable:0.555,coffeeCounter:1.1};
function bmSurfaceY(item){
  var best=0;
  for(var i=0;i<bmItems.length;i++){
    var o=bmItems[i];
    if(o===item||o.hidden||o.id===item.id)continue;
    var y=o.exist?BM_SURFACE_EXIST_Y[o.exist]:BM_SURFACE_Y[o.kind];
    if(y===undefined||y<=best)continue;
    if(bmPointInRect(item.x,item.z,o,-0.02))best=y;
  }
  return best;
}
function bmItemY(item){
  return bmGroundY(item.x,item.z)+(BM_DESK_PROP[item.kind]?bmSurfaceY(item):0);
}

/* --- build an added piece in 3D from kind + size ---
   opts.preview (catalogue thumbnail / placement ghost) builds the
   same meshes without registering lamp fixtures into the scene. */

/* ---------- unified wall + floor renderer (Leo 2026-12-31) ----------
   Wall: ONE panel geometry (wood-slat wall model, 2.0x2.5x0.1m at
   catalogue size; legacy widths keep their footprint width, height
   2.5, thickness 0.1), kind 'wall' only — wood_slat / cream_panel /
   mint_glass are texture styles (WALL_STYLES registry, one line per
   new style, one catalogue card per style), textures extracted from
   the three wall GLBs. Door/window attachments dig holes via
   wallPanels (continuous UV). Old wall kinds are deleted from the
   catalogue and migrate to wall+style on load; doorwall migrates to
   wall + door attachment. Near-wall fade, 0/90 rule, size-lock and
   collision (worldColliders) unchanged.
   Floor: ONE 2x2m tile model, kind 'floor' only — style is
   texture/material only (FLOOR_STYLES registry, one catalogue card
   per style), old floor_* kinds migrate via LEGACY_FLOOR_KIND_STYLE.
   World-space UV (tatami per-tile), grouped InstancedMesh via
   floorBatches, size-lock 2x2, nonsolid, walkable, never fades. */
/* GitHub main 269cf80 (2027-01-01): default wall style is wood_slat
   (wall_cream_panel / wall / doorwall legacy kinds and the no-style
   fallback all resolve to wood_slat; an explicit item.style — e.g.
   a placed 奶白牆 card — is untouched). */
var WALL_KIND_STYLE={wall_wood_slat:'wood_slat',wall_cream_panel:'wood_slat',
  wall_glass_mint:'mint_glass',glasswall:'mint_glass',wall:'wood_slat',
  doorwall:'wood_slat'};
function wallStyleOf(item){
  return (item.style&&WALL_STYLES[item.style])?item.style
    :(WALL_KIND_STYLE[item.kind]||'wood_slat');}
function floorStyleOf(item){
  return (item.style&&FLOOR_STYLES[item.style])?item.style
    :(LEGACY_FLOOR_KIND_STYLE[item.kind]||'plain');}
/* Leo 2026-12-31: every wall/floor style is its own catalogue card
   (逐卡揀款放置), NOT a style picker on the selection panel, and the
   old per-style kinds are deleted — one unified wall kind + one
   unified floor kind, style = texture only. Cards are derived from
   the style registries, so registering a new style adds its card
   with no catalogue code change. Legacy scenes migrate on load
   (bmMigrateLegacyItems) and on the server read path. */
var WALL_STYLE_LABELS={cream_panel:'奶白直紋牆',mint_glass:'薄荷玻璃牆',
  wood_slat:'淺木直條牆',cream_padded:'奶白軟包牆',cream_brick:'奶白磚牆',
  oak_plank:'淺橡木橫板牆',grey_microcement:'暖灰微水泥牆'};
/* Leo 2027-01-01: door/window style cards, one per wall style,
   style key = wall style key (doorAttach DOOR/WINDOW_STYLES).
   Door leaf texture = wall texture; window frame colour below;
   opening/attach/animation/size-lock unchanged. */
var DOOR_STYLE_LABELS={cream_panel:'奶白直紋門',mint_glass:'薄荷玻璃門',
  wood_slat:'淺木直條門',cream_padded:'奶白軟包門',
  cream_brick:'奶白磚門',oak_plank:'淺橡木橫板門',
  grey_microcement:'暖灰微水泥門'};
var WINDOW_STYLE_LABELS={cream_panel:'奶白直紋窗',mint_glass:'薄荷玻璃窗',
  wood_slat:'淺木直條窗',cream_padded:'奶白軟包窗',
  cream_brick:'奶白磚窗',oak_plank:'淺橡木橫板窗',
  grey_microcement:'暖灰微水泥窗'};
var DOOR_WINDOW_FRAME={cream_panel:0xe9dcc3,mint_glass:0xd8c9ae,
  wood_slat:0xc9a87c,cream_padded:0xefe6d4,cream_brick:0xe6d9c4,
  oak_plank:0xd9b98f,grey_microcement:0xcbbfa8}; /* cream frames */
function doorWindowFrame(style){
  return DOOR_WINDOW_FRAME[style]!=null?DOOR_WINDOW_FRAME[style]:STYLE.alu;}
var FLOOR_STYLE_LABELS={oak:'橡木地板',dark:'深色木地板',white:'白瓷磚',
  marble:'大理石地板',tatami:'榻榻米',stone:'石磚地板',grass:'草地磚',
  sand:'沙地磚',concrete:'水泥地',carpet:'地毯磚',plain:'素面地板'};
function bmCatalogEntries(){
  var out=[];
  Object.keys(BM_KINDS).forEach(function(kind){
    if(kind==='wall'){
      Object.keys(WALL_STYLES).forEach(function(st){
        out.push({key:'wall:'+st,kind:'wall',style:st,
          label:WALL_STYLE_LABELS[st]||st,cat:'結構'});});
    }else if(kind==='door'){
      Object.keys(WALL_STYLES).forEach(function(st){
        out.push({key:'door:'+st,kind:'door',style:st,
          label:DOOR_STYLE_LABELS[st]||st,cat:'門'});});
      /* window is an attachment, not a kind: 7 pseudo-cards in 窗,
         same aim-at-wall ghost, no layout item / size-lock entry */
      Object.keys(WALL_STYLES).forEach(function(st){
        out.push({key:'window:'+st,kind:'window',style:st,
          label:WINDOW_STYLE_LABELS[st]||st,cat:'窗'});});
    }else if(kind==='floor'){
      Object.keys(FLOOR_STYLES).forEach(function(st){
        out.push({key:'floor:'+st,kind:'floor',style:st,
          label:FLOOR_STYLE_LABELS[st]||st,cat:'地板'});});
    }else{
      out.push({key:kind,kind:kind,style:null,
        label:BM_KINDS[kind].label,cat:BM_KINDS[kind].cat});
    }
  });
  return out;
}
/* Old floor/wall kinds -> unified kind + style, doorwall -> wall +
   door attachment (migrateLegacy). Ids/positions/sizes preserved,
   so a saved scene loads identical and the next save writes only
   new kinds. */
function bmMigrateLegacyItems(items){
  var migrated=migrateLegacy(items||[]);
  return migrated.map(function(item){
    if(LEGACY_FLOOR_KIND_STYLE[item.kind]&&item.kind!=='floor'){
      return Object.assign({},item,{kind:'floor',
        style:item.style||LEGACY_FLOOR_KIND_STYLE[item.kind],
        label:FLOOR_STYLE_LABELS[item.style
          ||LEGACY_FLOOR_KIND_STYLE[item.kind]]||item.label});
    }
    if(item.kind==='floor'&&!item.style)
      return Object.assign({},item,{style:'plain'});
    if(WALL_KIND_STYLE[item.kind]&&item.kind!=='wall'){
      return Object.assign({},item,{kind:'wall',
        style:item.style||WALL_KIND_STYLE[item.kind],
        label:WALL_STYLE_LABELS[item.style
          ||WALL_KIND_STYLE[item.kind]]||item.label});
    }
    if(item.kind==='wall'&&!item.style)
      return Object.assign({},item,{style:'wood_slat'});
    return item;
  });
}
var wallTexCache={},wallMatCache={},wallTexLoaded={};
/* Embedded wall textures are all 512x640 (check-wall-textures
   asserts the JPEG dimensions against these constants). */
var WALL_TEX_W=512,WALL_TEX_H=640;
function wallTexture(style){
  if(!wallTexCache[style]){
    var texKey=WALL_STYLES[style].texture;
    var glb=structures.get('wall',style);
    var texUri=glb?.uri||WALL_TEXTURE_DATA[texKey];
    if(!texUri)console.error('[wall] texture lookup failed: style='
      +style+' key='+texKey+' not in WALL_TEXTURE_DATA (keys: '
      +Object.keys(WALL_TEXTURE_DATA).join(', ')+') — wall renders untextured');
    /* Cream style: the embedded texture pixels are remapped into
       the cream family once at load, drawn into a canvas the
       CanvasTexture and every wallMaterial clone share. The
       texture key contract is unchanged (check-wall-textures).
       ROOT CAUSE of Leo's 2027-01-01 「d wall 又冇晒貼圖」: this
       canvas used to start 4x4 and resize to 512x640 in onload.
       three r160 on WebGL2 allocates immutable texStorage at the
       FIRST upload size, so if a frame rendered before the JPEG
       decoded (the normal case on a real device), the later
       512x640 texSubImage2D into 4x4 storage failed and the map
       stayed the blank placeholder forever — map present, pattern
       gone, and every source-level check still passed. The canvas
       is therefore born at final size with a cream placeholder
       fill and is NEVER resized; onload only redraws pixels into
       the same-size canvas, so the first upload already allocates
       512x640 storage and needsUpdate re-uploads in place. */
    var cv=document.createElement('canvas');
    cv.width=WALL_TEX_W;cv.height=WALL_TEX_H;
    var cx0=cv.getContext('2d',{willReadFrequently:true});
    cx0.fillStyle='#f2e6d3';cx0.fillRect(0,0,WALL_TEX_W,WALL_TEX_H);
    var tx=new THREE.CanvasTexture(cv);
    tx.colorSpace=THREE.SRGBColorSpace;
    tx.wrapS=tx.wrapT=THREE.ClampToEdgeWrapping;
    tx.anisotropy=Math.min(8,renderer.capabilities.getMaxAnisotropy()||1);
    wallTexCache[style]=tx;
    var img=new Image();
    img.onload=function(){
      var cx=cv.getContext('2d',{willReadFrequently:true});
      if(glb?.uri.startsWith('data:image/png;'))cx.clearRect(0,0,WALL_TEX_W,WALL_TEX_H);
      cx.drawImage(img,0,0,WALL_TEX_W,WALL_TEX_H);
      if(!glb)try{
        var id=cx.getImageData(0,0,WALL_TEX_W,WALL_TEX_H),px=id.data;
        var ctxName=CREAM_WALL_CONTEXT[style]||'wall';
        var sum=[0,0,0],nPx=0;
        for(var i=0;i<px.length;i+=4){
          if(px[i+3]===0)continue;
          var rgb=creamRemapRgb(px[i]/255,px[i+1]/255,px[i+2]/255,
            {context:ctxName});
          px[i]=Math.round(rgb[0]*255);px[i+1]=Math.round(rgb[1]*255);
          px[i+2]=Math.round(rgb[2]*255);
          sum[0]+=rgb[0];sum[1]+=rgb[1];sum[2]+=rgb[2];nPx++;
        }
        /* pattern contrast stretch around the remapped mean: the
           cream mean is unchanged, grooves/slats/joints/frames get
           their figure back (creamStyle CREAM_WALL_CONTRAST) */
        if(nPx){
          var mean=[sum[0]/nPx,sum[1]/nPx,sum[2]/nPx];
          for(var j=0;j<px.length;j+=4){
            if(px[j+3]===0)continue;
            var out=creamPatternContrast(
              [px[j]/255,px[j+1]/255,px[j+2]/255],mean,ctxName);
            px[j]=Math.round(out[0]*255);
            px[j+1]=Math.round(out[1]*255);
            px[j+2]=Math.round(out[2]*255);
          }
        }
        cx.putImageData(id,0,0);
      }catch(e){/* tainted canvas: unremapped texture still shows */}
      wallTexLoaded[style]=true;tx.needsUpdate=true;
      Object.keys(wallMatCache).forEach(function(k){if(k.indexOf(style+'|')===0&&wallMatCache[k].map)wallMatCache[k].map.needsUpdate=true;});
      /* stale-colour thumbnails must not survive: wall, door and
         window cards for this style all re-render */
      if(typeof bmThumbCache!=='undefined'&&bmThumbCache){
        delete bmThumbCache[CREAM_STYLE_VERSION+':wall:'+style];
        delete bmThumbCache[CREAM_STYLE_VERSION+':door:'+style];
        delete bmThumbCache[CREAM_STYLE_VERSION+':window:'+style];}
      if(typeof bmEnsureThumbs==='function')bmEnsureThumbs();
    };
    img.onerror=function(){
      if(glb&&WALL_TEXTURE_DATA[texKey]){
        glb=null;img.src=WALL_TEXTURE_DATA[texKey];return;
      }
      console.error('[wall] texture decode failed: style='+style);
    };
    img.src=texUri||'';
  }
  return wallTexCache[style];
}
function wallMaterial(style,uv){
  var key=style+'|'+uv.u0.toFixed(4)+'|'+uv.v0.toFixed(4)
    +'|'+uv.u1.toFixed(4)+'|'+uv.v1.toFixed(4);
  if(!wallMatCache[key]){
    var tx=wallTexture(style).clone();
    tx.needsUpdate=true;
    tx.repeat.set(Math.max(uv.u1-uv.u0,0.001),Math.max(uv.v1-uv.v0,0.001));
    tx.offset.set(uv.u0,uv.v0);
    var def=WALL_STYLES[style],asset=structures.get('wall',style);
    wallMatCache[key]=new THREE.MeshStandardMaterial({map:tx,
      roughness:asset?.roughness??def.roughness??0.8,metalness:0,
      /* mint_glass opacity 0.68 (was 0.55): at 0.55 over cream
         floors/walls the glass frame pattern washed out */
      transparent:!!def.transparent,opacity:asset?.opacity??(def.transparent?0.68:1),
      depthWrite:!def.transparent,
      side:THREE.DoubleSide});
    finishes.apply(wallMatCache[key],def.transparent?'glass':'wall',style);
  }
  return wallMatCache[key];
}
function buildUnifiedWall(g,item){
  var style=wallStyleOf(item);
  /* validate via wall-system (0/90, openings inside wall) */
  buildWall({width:item.w,height:2.5,thickness:0.1,style:style,
    rot:item.rot||0,openings:attachmentsOf(item).map(function(att){
      return{type:att.type,x:item.w/2+att.along-att.w/2,
        y:att.sill||0,w:att.w,h:att.h};})});
  wallPanels(item).forEach(function(pn){
    var mesh=structures.mesh('wall',style,pn.w,pn.h,0.1,wallMaterial(style,pn.uv));
    mesh.position.set(pn.x+pn.w/2,pn.y+pn.h/2,0);
    mesh.castShadow=!WALL_STYLES[style].transparent;mesh.receiveShadow=true;g.add(mesh);
  });
  /* Leo 2027-01-01: no end posts — flat panel only
     (2.0x2.5x0.1m inside the unchanged 2.0x0.5m footprint,
     4x1 grid cells; check-wall-seams asserts no post geometry) */
  wallPanes(item).forEach(function(pn){
    var pane=new THREE.Mesh(new THREE.PlaneGeometry(pn.w,pn.h),
      roomGlassMat);
    pane.position.set(pn.x+pn.w/2,pn.y+pn.h/2,0);
    pane.renderOrder=5;g.add(pane);
  });
  attachmentsOf(item).forEach(function(att){
    var frame=doorWindowFrame(att.style);
    [-1,1].forEach(function(sx){
      box(g,0.1,att.h,0.14,frame,
        att.along+sx*(att.w/2-0.05),(att.sill||0)+att.h/2,0,
        {metal:0.35,rough:0.35});
    });
    box(g,att.w,0.12,0.14,frame,att.along,
      (att.sill||0)+att.h+0.06,0,{metal:0.35,rough:0.35});
    if(att.type==='window')
      box(g,att.w,0.08,0.16,frame,att.along,(att.sill||0)-0.04,0,
        {metal:0.35,rough:0.35});
  });
}
var floorTexCache={},floorMatCache={};
function floorTexture(style){
  if(floorTexCache[style])return floorTexCache[style];
  var draw=function(ctx,w,h){drawFloorPattern(style,ctx,w,h);};
  var made=canvasTex(512,512,draw);
  made.tex.wrapS=made.tex.wrapT=THREE.RepeatWrapping;
  floorTexCache[style]=made.tex;
  var asset=structures.get('floor',style);
  if(asset){
    var img=new Image();
    img.onload=function(){
      // Keep the fixed-size canvas shared by all UV clones.
      made.ctx.drawImage(img,0,0,512,512);made.tex.needsUpdate=true;
      Object.keys(floorMatCache).forEach(function(k){
        if(k.indexOf(style+'|')===0)floorMatCache[k].map.needsUpdate=true;
      });
      if(typeof bmThumbCache!=='undefined'&&bmThumbCache)
        delete bmThumbCache[CREAM_STYLE_VERSION+':floor:'+style];
      if(typeof bmEnsureThumbs==='function')bmEnsureThumbs();
    };
    img.onerror=function(){console.warn('[floor GLB] keeping matching fallback',style);};
    img.src=asset.uri;
  }
  return made.tex;
}
function buildUnifiedFloor(g,item){
  var style=floorStyleOf(item);
  var spec=buildFloor({style:style,x:item.x,z:item.z,rot:item.rot||0});
  var uv=spec.uv;
  var key=style+'|'+(uv.u0%1).toFixed(3)+'|'+(uv.v0%1).toFixed(3)
    +'|'+(uv.u1-uv.u0).toFixed(3)+'|'+(uv.v1-uv.v0).toFixed(3);
  if(!floorMatCache[key]){
    var tx=floorTexture(style).clone();tx.needsUpdate=true;
    tx.wrapS=tx.wrapT=THREE.RepeatWrapping;
    tx.repeat.set(uv.u1-uv.u0,uv.v1-uv.v0);tx.offset.set(uv.u0,uv.v0);
    floorMatCache[key]=new THREE.MeshStandardMaterial({map:tx,
      roughness:structures.get('floor',style)?.roughness??spec.material.roughness,metalness:0});
    finishes.apply(floorMatCache[key],'floor',style);
  }
  var mesh=structures.mesh('floor',style,item.w,0.05,item.d,floorMatCache[key]);
  mesh.position.y=0.025;mesh.receiveShadow=true;mesh.castShadow=false;
  mesh.userData.floorStyleTile=style;
  mesh.userData.floorUvKey=key;
  g.add(mesh);
}
window.__officeWallFloorDebug=function(){
  return{...structures.stats(),wallStyles:Object.keys(WALL_STYLES),
    floorStyles:Object.keys(FLOOR_STYLES),
    floorGroups:groupFloorTiles(bmItems.filter(function(i){return bmIsFloorKind(i.kind)&&!i.hidden;})).map(function(gr){
      return{style:gr.style,count:gr.count};}),
    walls:bmItems.filter(function(i){return isWallKind(i.kind)&&!i.hidden;}).length,
    floors:bmItems.filter(function(i){return bmIsFloorKind(i.kind)&&!i.hidden;}).length};
};

function bmBuildAdded(item,opts){
  var preview=!!(opts&&opts.preview);
  var g=new THREE.Group(),w=item.w,d=item.d;
  // Toilet previews use the cached authored GLB (shared geometry is marked
  // officeShared). Until its asynchronous load completes, show the matching
  // lightweight silhouette below so build placement never blocks.
  if(preview&&item.kind==='toilet'){
    const model=library.model(item);
    if(model){g.add(model);return g;}
    library.refresh([item]);
  }
  // Phase 4B uses the cached GLB in thumbnails/ghosts when available.
  // Before loading, the matching part descriptor below remains synchronous.
  if(preview&&(isCoastalOfficeFurniture(item.kind)||isCoastalPantryFurniture(item.kind))){
    const model=library.model(item);
    if(model){g.add(model);return g;}
  }
  if(!preview){
    /* desk-nook props render through the InstancedMesh batch
       (bmSyncPropBatches); the per-item group stays empty so
       selection/drag still have a transform to drive */
    if(library.meshFor(item))return g;
    const model=isWallKind(item.kind)?null:library.model(item);
    if(model){g.add(model);return g;}
  }
  if(item.kind==='room'){
    box(g,w,0.05,d,0xd8efe4,0,0.03,0,{cast:false,rough:0.95});
    function wall(len,x,z,ry){
      var wg=new THREE.Group();wg.position.set(x,0,z);wg.rotation.y=ry;g.add(wg);
      wg.userData.nearWallSub=true;
      /* office partition: warm-white lower panel + glass above */
      box(wg,len,1.02,0.09,STYLE.warmWhite,0,0.51,0,{rough:0.9});
      box(wg,len,0.16,0.115,STYLE.skirting,0,0.08,0,{rough:0.7,metal:0.3});
      var glass=new THREE.Mesh(new THREE.PlaneGeometry(len,1.98),roomGlassMat);
      glass.position.y=2.01;glass.renderOrder=5;wg.add(glass);
      box(wg,len,0.13,0.11,0,{material:frameMat},0,3.04,0);
      box(wg,len,0.09,0.11,0,{material:frameMat},0,1.02,0);
    }
    wall(w,0,-d/2,0);                       /* north */
    wall(d,-w/2,0,Math.PI/2);               /* west */
    wall(d,w/2,0,Math.PI/2);                /* east */
    var seg=Math.max(0.2,(w-1.3)/2);        /* south, door gap in middle */
    wall(seg,-(0.65+seg/2),d/2,0);
    wall(seg,0.65+seg/2,d/2,0);
    /* corner posts are their own near-wall fade units (like the
       wall segments) so a camera-side post fades with its walls
       instead of staying a solid pillar in front of characters */
    [[-w/2,-d/2],[w/2,-d/2],[-w/2,d/2],[w/2,d/2]].forEach(function(p){
      var pg=new THREE.Group();pg.position.set(p[0],0,p[1]);g.add(pg);
      pg.userData.nearWallSub=true;
      box(pg,0.14,3.1,0.14,0,{material:frameMat},0,1.55,0);
    });
    var signTex=canvasTex(760,170,function(ctx,cw,h){
      ctx.fillStyle='#fff9e8';rr(ctx,6,6,cw-12,h-12,34);ctx.fill();
      ctx.strokeStyle='#b7c4a4';ctx.lineWidth=10;rr(ctx,11,11,cw-22,h-22,30);ctx.stroke();
      ctx.fillStyle='#5b4636';ctx.textAlign='center';ctx.font='900 72px '+FONT;
      ctx.fillText(item.label,cw/2,114);
    });
    [0.04,-0.04].forEach(function(off,i){
      var p=new THREE.Mesh(new THREE.PlaneGeometry(1.9,0.425),
        new THREE.MeshBasicMaterial({map:signTex.tex,transparent:true}));
      p.position.set(0,3.35,d/2+off);if(i)p.rotation.y=Math.PI;g.add(p);
    });
  }else if(item.kind==='desk'){
    buildCoastalOfficeFurniture(g,item,{T:THREE,box,sph});
  }else if(item.kind==='workstation'){
    /* workstation-desk-5 GLB procedural approximation (thumbnail /
       ghost / load failure only — the old workstation look is
       deleted, Leo 2026-12-31): teal+oak desktop top 0.64, rear
       shelf 0.85, monitor right-of-centre, mushroom lamp + succulent
       on the shelf, drawer unit right, PC tower left under the desk,
       keyboard+mouse front. Front faces local +z, authored
       1.92x1.35x0.92 inside the locked 2x1 footprint. */
    box(g,1.92,0.1,0.92,C.teal,0,0.565,0,{round:0.04,rough:0.55});
    box(g,1.91,0.06,0.91,0xefc499,0,0.615,0,{round:0.03,rough:0.5});
    box(g,1.76,0.06,0.34,C.teal,0,0.8,-0.26,{round:0.03,rough:0.55});
    box(g,1.75,0.05,0.33,0xefc499,0,0.83,-0.26,{round:0.02,rough:0.5});
    [-0.72,0.72].forEach(function(x){
      box(g,0.21,0.2,0.28,0xf3e3cb,x,0.72,-0.26,{round:0.03,rough:0.6});
    });
    box(g,0.15,0.48,0.54,0xf3e3cb,-0.83,0.3,-0.02,{round:0.03,rough:0.6});
    box(g,0.54,0.47,0.62,0xf3e3cb,0.58,0.305,0,{round:0.04,rough:0.6});
    [0.415,0.195].forEach(function(y){
      box(g,0.45,0.19,0.04,0xfae6c5,0.58,y,0.3,{round:0.02,rough:0.55});
      sph(g,0.045,C.teal,0.58,y,0.345,{rough:0.4});
    });
    box(g,0.31,0.43,0.58,0xf3e3cb,-0.6,0.265,0.03,{round:0.04,rough:0.6});
    box(g,0.23,0.35,0.03,C.teal,-0.6,0.27,0.325,{round:0.02,rough:0.45});
    box(g,0.67,0.47,0.05,C.teal,0.2,1.115,-0.27,{round:0.02,rough:0.45});
    box(g,0.6,0.4,0.015,0xdce8d2,0.2,1.115,-0.24,{cast:false,rough:0.25});
    box(g,0.09,0.23,0.07,0x609585,0.2,0.92,-0.3,{rough:0.4});
    cyl(g,0.05,0.07,0.2,0xfdf6e3,-0.66,0.95,-0.27,{rough:0.5});
    sph(g,0.11,0xfdf6e3,-0.66,1.08,-0.27,{sy:0.75,rough:0.5});
    cyl(g,0.055,0.045,0.09,0xf3e3cb,-0.36,0.9,-0.27,{rough:0.6});
    sph(g,0.07,0x679c52,-0.36,1.0,-0.27,{sy:1.1,rough:0.85});
    box(g,0.6,0.045,0.21,0xfae6c5,-0.06,0.665,0.2,{round:0.015,rough:0.5});
    sph(g,0.05,0x8fb8ad,0.46,0.68,0.22,{sy:0.45,sz:1.4,rough:0.4});
    mug(g,-0.47,0.64,0.18,C.teal);
  }else if(item.kind==='pc_desk'){
    /* 電腦辦公枱 procedural fallback at the GLB's authored size
       (1.82x1.425x0.937, desktop top 0.76) for the catalogue
       thumbnail, placement ghost, and any moment the GLB is still
       loading or failed — light-wood rounded top, cream legs,
       right double drawers with round knobs, rear monitor shelf,
       teal trim/screen, keyboard+mouse, tower on the desktop
       left with a teal light strip. Front faces local +z. */
    box(g,1.82,0.05,0.94,0xe8c9a0,0,0.735,0,{round:0.03,rough:0.5});
    box(g,1.82,0.02,0.03,C.teal,0,0.72,0.465,{cast:false,rough:0.5});
    [[-0.82,-0.38],[-0.82,0.38]].forEach(function(p){
      box(g,0.07,0.71,0.07,0xf6efe2,p[0],0.355,p[1],{round:0.02,rough:0.6});
    });
    box(g,0.5,0.68,0.82,0xf6efe2,0.62,0.36,0,{round:0.02,rough:0.6});
    [0.53,0.2].forEach(function(y){
      box(g,0.44,0.27,0.03,0xe8c9a0,0.62,y,0.42,{round:0.015,rough:0.55});
      sph(g,0.028,C.teal,0.62,y,0.45,{rough:0.4});
    });
    box(g,1.5,0.04,0.3,0xe8c9a0,0.05,0.9,-0.3,{round:0.02,rough:0.5});
    [[-0.65],[0.75]].forEach(function(p){
      box(g,0.05,0.14,0.24,0xf6efe2,p[0],0.83,-0.3,{rough:0.6});
    });
    box(g,0.72,0.44,0.04,0x3a4149,0.12,1.16,-0.32,{round:0.02,rough:0.4});
    /* screen face: functional exception, soft blue kept readable
       (bezel above remaps to warm brown via mat) */
    var pcScr=box(g,0.66,0.38,0.015,0x2fbfae,0.12,1.16,-0.295,{cast:false,rough:0.25});
    pcScr.material=new THREE.MeshStandardMaterial({color:0x9fc8d8,
      roughness:0.25,emissive:0x5da8c4,emissiveIntensity:0.45});
    box(g,0.08,0.1,0.05,0x3a4149,0.12,0.95,-0.32,{rough:0.4});
    box(g,0.46,0.025,0.16,0xf6efe2,0.1,0.775,0.18,{round:0.01,rough:0.5});
    sph(g,0.045,0xf6efe2,0.48,0.78,0.18,{sy:0.45,sz:1.4,rough:0.4});
    box(g,0.2,0.44,0.42,0xf0ead9,-0.68,0.98,-0.08,{round:0.02,rough:0.45});
    box(g,0.03,0.36,0.02,0x2fbfae,-0.68,0.98,0.14,{cast:false,rough:0.3});
  }else if(item.kind==='chair'){
    /* office-chair GLB procedural approximation (thumbnail / ghost /
       load failure only — the old chair look is deleted, Leo
       2026-12-31): cream fabric + light-wood/oat frame for both
       colourways (cream style 2027-01-01; the teal/black GLB
       choice still follows assetFits), seat cushion top 0.54m
       (seats.ts contract), backrest at local +z, sitter faces -z,
       authored 0.705x1.009x0.769 inside the locked 1x1 footprint. */
    var isBlack=/會議|黑|black/i.test(item.label||'');
    var fabric=isBlack?0xf2e6d3:0xe9dcc4;
    var frame=isBlack?0xd9b98f:0xf3e3cb;
    box(g,0.5,0.04,0.48,frame,0,0.368,-0.02,{round:0.02,rough:0.6});
    box(g,0.56,0.17,0.54,fabric,0,0.455,-0.02,{round:0.06,rough:0.92});
    var bk=box(g,0.48,0.56,0.15,fabric,0,0.74,0.26,{round:0.06,rough:0.92});
    bk.rotation.x=-0.12;
    var shell=box(g,0.5,0.58,0.05,frame,0,0.74,0.335,{round:0.03,rough:0.6});
    shell.rotation.x=-0.12;
    box(g,0.15,0.26,0.06,frame,0,0.46,0.27,{round:0.02,rough:0.6});
    [-1,1].forEach(function(sgn){
      box(g,0.1,0.04,0.4,fabric,sgn*0.3,0.645,-0.03,{round:0.02,rough:0.92});
      box(g,0.065,0.2,0.085,frame,sgn*0.3,0.5,0.05,{round:0.02,rough:0.6});
    });
    cyl(g,0.034,0.034,0.19,0xb9c9d4,0,0.235,0,{metal:0.85,rough:0.25});
    cyl(g,0.07,0.07,0.05,frame,0,0.105,0,{rough:0.5});
    for(var i=0;i<5;i++){var a=i/5*Math.PI*2+Math.PI/2;
      var spoke=box(g,0.33,0.05,0.085,frame,
        Math.cos(a)*0.17,0.095,-Math.sin(a)*0.17,{rough:0.5});
      spoke.rotation.y=a;
      sph(g,0.04,0x3b4a5a,Math.cos(a)*0.32,0.04,-Math.sin(a)*0.32,
        {sy:0.9,rough:0.5});
    }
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
    /* wooden armrests with pink pads, inside the footprint */
    [-legX-0.06,legX+0.06].forEach(function(px){
      cyl(g,0.026,0.03,0.2,0xa9744f,px,0.62,-d*0.18,{rough:0.6,seg:12});
      box(g,0.07,0.04,d*0.52,0xc99a68,px,0.74,-0.02,{round:0.02,rough:0.6});
      box(g,0.075,0.03,d*0.44,0xf2a7b8,px,0.775,-0.02,{round:0.015,rough:0.95});
    });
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
    // Seat top 0.44, rendered sitter faces -Z. Authored GLB front +Z is flipped once.
    buildCoastalOfficeFurniture(g,item,{T:THREE,box,sph,
      slotCenters:Array.from({length:seatSlotCount(item)},(_,i)=>seatSlotX(item,i))});
  }else if(item.kind==='table'){
    // BM_SURFACE_Y.table remains 0.845; entirely unobstructed top.
    buildCoastalOfficeFurniture(g,item,{T:THREE,box,sph});
  }else if(item.kind==='tree'){
    buildCoastalTree(g,item,{cyl,sph});
  }else if(item.kind==='plant'){
    /* 落地盆景 procedural fallback matching the floor-bonsai GLB
       (Leo approved 2026-12-31): terracotta bowl, twisted trunk,
       layered foliage pads, moss + rocks. Shown for the catalogue
       thumbnail, placement ghost, GLB load failure, or a saved
       plant whose size is not the locked 1x1. */
    var sc=Math.min(w,d);
    cyl(g,sc*0.40,sc*0.26,sc*0.34,0xc96f4a,0,sc*0.17,0,{rough:0.85});
    cyl(g,sc*0.40,sc*0.40,sc*0.045,0xb25a38,0,sc*0.33,0,{rough:0.85});
    cyl(g,sc*0.345,sc*0.345,sc*0.02,0x4a3421,0,sc*0.335,0,{rough:0.95});
    [[-0.05,0.44,0.10,0.28],[0.03,0.66,0.08,0.34],[-0.02,0.90,0.06,0.34],
     [0.04,1.10,0.045,0.30],[-0.03,1.27,0.033,0.26]].forEach(function(t){
      var seg=cyl(g,t[2]*sc*0.8,t[2]*sc,t[3]*sc,0x8a5636,
        t[0]*sc,t[1]*sc,0,{rough:0.9});
      seg.rotation.z=(t[0]>0?-1:1)*0.32;});
    [[-0.16,1.40,0.30,0x6fbc46],[0.15,1.34,0.27,0x86c94f],
     [-0.28,1.16,0.23,0x5cae3e],[0.25,1.10,0.25,0x6fbc46],
     [-0.30,0.92,0.18,0x4e9e38],[0.28,0.86,0.20,0x5cae3e],
     [-0.25,0.72,0.14,0x5cae3e]].forEach(function(pd){
      sph(g,pd[2]*sc,pd[3],pd[0]*sc,pd[1]*sc,0,
        {sx:0.92,sy:0.38,sz:0.8,rough:0.9});});
    [[0.24,0.02,0.075],[-0.20,0.18,0.06],[0.10,-0.24,0.055]].forEach(function(rk){
      sph(g,rk[2]*sc,0x9aa0a4,rk[0]*sc,sc*0.36,rk[1]*sc,{sy:0.72,rough:0.95});});
    [[-0.24,0.10],[0.20,-0.16],[0.05,0.26]].forEach(function(ms){
      sph(g,0.075*sc,0x86c256,ms[0]*sc,sc*0.34,ms[1]*sc,
        {sy:0.36,sz:0.8,rough:0.95});});
  }else if(item.kind==='bookshelf'){
    buildCoastalFurniture(g,item,{box,sph});
  }else if(item.kind==='wall'){
    /* unified wall panel + texture style (see buildUnifiedWall) */
    buildUnifiedWall(g,item);
  }else if(item.kind==='floor'){
    /* unified 2x2 tile model + texture style (buildUnifiedFloor) */
    buildUnifiedFloor(g,item);
  }else if(item.kind==='lamp'){
    var floorArt=buildCoastalLamp(g,item,{T:THREE,cyl,sph,box});
    if(!preview)registerLampFixture(g,0,1.8,0,{kind:'lamp',itemId:item.id,
      bulbMat:floorArt.bulb.material,shadeMat:floorArt.shade.material,
      shadeEmissive:0.95,intensity:20,distance:10,glowScale:1.7});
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
    buildCoastalPantryFurniture(g,item,{T:THREE,box,sph});
  }else if(item.kind==='counter'){
    buildCoastalPantryFurniture(g,item,{T:THREE,box,sph});
  }else if(item.kind==='door'){
    /* Double glass meeting door (Leo picked style 2, 2026-12-31):
       aluminium frame posts + lintel stay fixed; two frosted-glass
       leaves hinge at both posts, long pull handles meeting at the
       centre seam. The door system swings both leaves in sync via
       each leaf's dirSign (doorApplyAngle); handleAlong is the
       centre seam. Closed is the rest pose — catalogue thumbnails
       and the placement ghost show the closed door, build rules,
       footprint and size-lock are unchanged. */
    /* style key = wall style key (item.doorStyle from attachment,
       item.style from catalogue card/ghost/thumb); legacy styles
       (double_glass etc.) keep the frosted-glass leaf exactly. */
    var doorStyle=item.doorStyle||item.style;
    var leafMat=WALL_STYLES[doorStyle]
      ?wallMaterial(doorStyle,{u0:0,v0:0,u1:1,v1:1}):null;
    var frame=doorWindowFrame(doorStyle);
    box(g,0.1,2.3,0.14,frame,-w/2+0.05,1.15,0,
      {metal:0.35,rough:0.35});
    box(g,0.1,2.3,0.14,frame,w/2-0.05,1.15,0,
      {metal:0.35,rough:0.35});
    box(g,w,0.12,0.14,frame,0,2.34,0,{metal:0.35,rough:0.35});
    box(g,w,0.03,0.16,STYLE.aluDark,0,0.015,0,{metal:0.35,rough:0.4});
    g.userData.doorLeaves=doubleDoorLeafSpecs(w,0.09).map(function(spec){
      return glassDoorLeaf(g,spec,2.24,1.12,leafMat,frame);
    });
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
    buildCoastalPantryFurniture(g,item,{T:THREE,box,sph});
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
    // Ceramic GLB approximation used only until the real asset loads.
    // Footprint remains 0.5x1; tank at -Z, bowl at +Z.
    box(g,0.43,0.47,0.22,0xf8f6f0,0,0.63,-0.27,{round:0.065,rough:0.35});
    box(g,0.44,0.055,0.23,0xffffff,0,0.88,-0.27,{round:0.02,rough:0.35});
    cyl(g,0.16,0.12,0.34,0xf8f6f0,0,0.17,0.10,{rough:0.35,seg:20});
    var bowl=sph(g,0.235,0xf8f6f0,0,0.36,0.10,{sy:0.65,sz:1.22,rough:0.35});
    var seat=cyl(g,0.23,0.23,0.045,0xffffff,0,0.50,0.10,{rough:0.35,seg:24});
    seat.scale.z=1.22;
    var water=cyl(g,0.155,0.15,0.025,0xbfe9f7,0,0.526,0.10,{cast:false,seg:24});
    water.scale.z=1.25;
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
    tank.material=new THREE.MeshStandardMaterial({color:0xcfe0d8,
      roughness:0.15,transparent:true,opacity:0.55,
      emissive:0x8fb8a8,emissiveIntensity:0.3}); /* pale aqua-cream water */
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
    mir.material=new THREE.MeshStandardMaterial({color:0xf6efdd,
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
    fwater.material=new THREE.MeshStandardMaterial({color:0xbcd8d2,
      roughness:0.15,emissive:0x7fa8a0,emissiveIntensity:0.4});
    cyl(g,fr*0.16,fr*0.24,0.85,0xd8cfc0,0,0.85,0,{rough:0.85,seg:20});
    cyl(g,fr*0.42,fr*0.2,0.22,0xe6dcc8,0,1.32,0,{rough:0.85,seg:28});
    var fwater2=cyl(g,fr*0.36,fr*0.36,0.05,0x7fd4f2,0,1.44,0,{cast:false,seg:28});
    fwater2.material=fwater.material;
    cyl(g,fr*0.07,fr*0.1,0.4,0xd8cfc0,0,1.6,0,{rough:0.85,seg:14});
    var jetMat=new THREE.MeshStandardMaterial({color:0xe8f0e4,
      roughness:0.1,transparent:true,opacity:0.75,
      emissive:0x9ab8a4,emissiveIntensity:0.4});
    var jet=cyl(g,0.035,0.09,0.85,0,{material:jetMat,cast:false,seg:12},0,2.15,0);
    sph(g,0.11,0,{material:jetMat,cast:false},0,2.62,0,{sy:1.25});
    for(var fj=0;fj<8;fj++){var fa=fj/8*Math.PI*2;
      sph(g,0.055,0,{material:jetMat,cast:false},
        Math.sin(fa)*fr*0.3,1.95-(fj%2)*0.22,Math.cos(fa)*fr*0.3,{});
      sph(g,0.045,0,{material:jetMat,cast:false},
        Math.sin(fa+0.4)*fr*0.62,1.15-(fj%2)*0.3,Math.cos(fa+0.4)*fr*0.62,{});}
  }else if(item.kind==='bench'){
    /* Leisure bench: rounded slats, seat top at exactly 0.50m
       (seats.ts contract; one lockable slot per ~0.95m), curved
       back slats, end armrests, cast-iron style legs. Sitter
       faces local -z; footprint unchanged. */
    [-0.17,-0.057,0.057,0.17].forEach(function(off){
      box(g,w-0.08,0.07,0.095,0xc99a68,0,0.465,off*(d/0.5),{round:0.03,rough:0.7});});
    [0.7,0.9,1.08].forEach(function(by,bi){
      var bs=box(g,w-0.08,0.12,0.045,0xc99a68,0,by,d/2-0.04+bi*0.012,{round:0.02,rough:0.7});
      bs.rotation.x=0.1;});
    [-1,1].forEach(function(sx){
      box(g,0.09,0.46,d*0.92,0x5b4636,sx*(w/2-0.13),0.23,0,{round:0.03,rough:0.55,metal:0.35});
      box(g,0.09,0.68,0.07,0x5b4636,sx*(w/2-0.13),0.78,d/2-0.05,{round:0.03,rough:0.55,metal:0.35});
      box(g,0.08,0.05,d*0.9,0xa9744f,sx*(w/2-0.13),0.68,-0.02,{round:0.02,rough:0.6});
      cyl(g,0.026,0.03,0.2,0x5b4636,sx*(w/2-0.13),0.57,-d/2+0.1,{rough:0.55,metal:0.35,seg:12});
    });
  }else if(item.kind==='cherry_tree'){
    buildCoastalTree(g,item,{cyl,sph});
  }else if(item.kind==='flowerbed'){
    buildCoastalFurniture(g,item,{box,sph});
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
    // Recessed plinth and two warm-wood frame accents, within the existing silhouette.
    box(g,w*.93,.09,d*.93,0x9c7957,0,.07,0,{round:.015,rough:.8});
    [-1,1].forEach(function(sign){box(g,.048,.64,.035,0xc2a27a,sign*w*.43,.52,d/2+.016,{round:.012,cast:false});});
    var recTex=canvasTex(720,170,function(ctx,cw2,ch2){
      ctx.fillStyle='#fff8e7';rr(ctx,6,6,cw2-12,ch2-12,30);ctx.fill();
      ctx.fillStyle='#5f7050';ctx.textAlign='center'; /* sage ink on cream */
      ctx.font='900 82px '+FONT;ctx.fillText('接待區',cw2/2,118);});
    var recSign2=new THREE.Mesh(new THREE.PlaneGeometry(Math.min(1.7,w*0.68),0.4),
      new THREE.MeshBasicMaterial({map:recTex.tex,transparent:true}));
    recSign2.position.set(0,0.56,d/2+0.045);g.add(recSign2);
    mug(g,-w/2+0.3,1.12,0,C.teal);
    box(g,w*.18,.038,d*.26,0xa1b493,-w*.12,1.135,0.01,{round:.012,rough:.85});
    box(g,w*.162,.015,d*.236,0xfff8e7,-w*.12,1.157,0.01,{round:.005,rough:.9});
    box(g,w*.12,.022,.025,0x987249,w*.13,1.131,.08,{round:.006,rough:.6,ry:.25});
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
    buildCoastalPantryFurniture(g,item,{T:THREE,box,sph});
  }else if(item.kind==='microwave'){
    buildCoastalPantryFurniture(g,item,{T:THREE,box,sph});
  }else if(item.kind==='water_dispenser'){
    buildCoastalPantryFurniture(g,item,{T:THREE,box,sph});
  }else if(item.kind==='snack_rack'){
    buildCoastalPantryFurniture(g,item,{T:THREE,box,sph});
  }else if(item.kind==='pendant_light'){
    var pendantArt=buildCoastalLamp(g,item,{T:THREE,cyl,sph,box});
    if(!preview)registerLampFixture(g,0,2.5,0,{kind:'pendant_light',itemId:item.id,
      bulbMat:pendantArt.bulb.material,shadeMat:pendantArt.shade.material,shadeEmissive:0.3,
      intensity:26,distance:11,glowScale:1.8});
  }else if(item.kind==='sign'){
    [-1,1].forEach(function(sx){
      cyl(g,0.04,0.05,1.5,0x9a6b4a,sx*(w/2-0.18),0.75,0,{rough:0.7});});
    box(g,w,0.72,0.08,0x4e9678,0,1.62,0,{round:0.05,rough:0.6});
    var signTex2=canvasTex(760,300,function(ctx,cw4,ch4){
      ctx.fillStyle='#fff8e7';rr(ctx,10,10,cw4-20,ch4-20,42);ctx.fill();
      ctx.fillStyle='#5f7050';ctx.textAlign='center'; /* sage ink on cream */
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
  }else if(item.kind==='rug'){
    box(g,w,0.035,d,0xf2c4a0,0,0.02,0,{cast:false,rough:0.95});
    box(g,Math.max(0.2,w-0.5),0.04,Math.max(0.2,d-0.5),0xfbe3cb,0,0.025,0,
      {cast:false,rough:0.95});
  }else if(item.kind==='nook_lamp'){
    /* procedural fallback at the GLB's authored size (0.25x0.306x0.25)
       for the catalogue thumbnail, placement ghost, and any moment
       the GLB is still loading or failed — the scene never breaks */
    cyl(g,0.085,0.1,0.03,0xf2e3c8,0,0.015,0,{rough:0.6});
    cyl(g,0.028,0.04,0.13,0xf7ead2,0,0.095,0,{rough:0.6});
    sph(g,0.125,0xe56a6a,0,0.21,0,{sy:0.78,rough:0.5});
    sph(g,0.03,0xfff3d6,0.05,0.27,0.08,{cast:false});
    sph(g,0.022,0xfff3d6,-0.07,0.24,0.06,{cast:false});
  }else if(item.kind==='nook_coffee'){
    cyl(g,0.072,0.072,0.012,0xd8b98a,0,0.006,0,{rough:0.7});
    cyl(g,0.052,0.04,0.075,0xfff8ee,0,0.05,0,{rough:0.35});
    cyl(g,0.046,0.046,0.008,0x6b4232,0,0.088,0,{cast:false,rough:0.4});
    var ear=new THREE.Mesh(new THREE.TorusGeometry(0.032,0.009,10,20),
      mat(0xfff8ee,0.35));
    ear.position.set(0.062,0.055,0);ear.castShadow=true;g.add(ear);
  }else if(item.kind==='nook_planter'){
    cyl(g,0.075,0.058,0.11,0xe08a6d,0,0.055,0,{rough:0.8});
    cyl(g,0.08,0.08,0.025,0xc96f52,0,0.115,0,{rough:0.8});
    for(var pi2=0;pi2<7;pi2++){var pa=pi2/7*Math.PI*2;
      var leaf2=sph(g,0.045,pi2%2?0x5dbb63:0x74c96e,
        Math.sin(pa)*0.045,0.17,Math.cos(pa)*0.045,
        {sx:0.55,sy:1.25,sz:0.55,rough:0.85});
      leaf2.rotation.set(Math.cos(pa)*0.55,pa,-Math.sin(pa)*0.55);}
    sph(g,0.042,0x8fd07a,0,0.215,0,{sy:1.3,rough:0.85});
  }else if(item.kind==='nook_journal'){
    box(g,0.243,0.026,0.198,0x5da8d8,0,0.013,0,{round:0.008,rough:0.65});
    box(g,0.225,0.012,0.182,0xfff8ee,0.004,0.026,0,{round:0.005,rough:0.9});
    var pencil=cyl(g,0.007,0.007,0.17,0xf6c453,0.02,0.04,0.02,
      {rz:Math.PI/2,rough:0.6});
    pencil.rotation.y=0.5;
  }else if(item.kind==='toilet_men_sign'||item.kind==='toilet_women_sign'){
    /* Toilet sign GLB procedural approximation (thumbnail / ghost /
       load failure only): 0.5x0.5 wall plate mounted at 1.6m,
       cream plate, dusty-blue 男 / rose 女. The GLB is the
       real piece; assetLibrary mounts it at the same height. */
    var women=item.kind==='toilet_women_sign';
    /* cream plate; icon hue kept (softened dusty blue / rose) so
       男/女 stays readable at a glance, matching the GLB remap */
    box(g,0.5,0.5,0.05,0xfff9e8,0,1.6,0,{round:0.03,rough:0.55});
    var signTex2=canvasTex(256,256,function(ctx,cw,h){
      ctx.fillStyle='#fff9e8';ctx.fillRect(0,0,cw,h);
      ctx.strokeStyle=women?'#df9a9a':'#5ea8a8';ctx.lineWidth=10;
      ctx.strokeRect(8,8,cw-16,h-16);
      ctx.fillStyle=women?'#c97a7a':'#4a8a8a';ctx.textAlign='center';
      ctx.font='900 150px '+FONT;ctx.fillText(women?'女':'男',cw/2,175);
    });
    [0.028,-0.028].forEach(function(off,i){
      var pl=new THREE.Mesh(new THREE.PlaneGeometry(0.46,0.46),
        new THREE.MeshBasicMaterial({map:signTex2.tex,transparent:true}));
      pl.position.set(0,1.6,off);if(i)pl.rotation.y=Math.PI;g.add(pl);
    });
  }
  return g;
}
/* ---------- animated doors: hinge / handle / state machine ----------
   Every real door leaf (build-mode 門 pieces, wide double doors,
   adjacent door pairs, and the built-in glass room doors) is a door
   GROUP with hinge + handle geometry and a
   closed -> opening -> open -> closing state machine. A character
   whose A* path crosses a doorway gets interaction waypoints spliced
   into the queue: stop at the handle-aligned stand point, face the
   handle, reach for it (arm bone override synced with the swing),
   wait until the leaf is ~100 degrees open, walk through the middle,
   and the door closes behind them. The leaf swings away from the
   opener when the far arc is clear; if furniture blocks that arc it
   swings toward the opener instead and the character steps back into
   the hinge pocket (outside the swing arc) while it opens. A second
   character queues: same direction follows through the open door,
   opposite direction waits in the hinge pocket clear of the arc and
   opens it their way once it has closed. The door never closes (or
   swings) into a person: anyone in the doorway zone holds it open,
   anyone in the swing arc pauses it and is stepped aside. Timeouts
   reset a door whose opener vanished (new command, layout edit,
   deleted destination) back to closed once the doorway is clear. */
var DOOR_FULL=1.75; /* ~100 degrees */
var doorGroups={},doorGroupList=[];
actors.ceo.who='ceo';actors.coo.who='coo';
if(actors.vivy)actors.vivy.who='vivy';
/* Gender routing (Leo 2026-12-31, characterGender.js updated
   9e5152fc version): Vivy female, everyone else male. Actors
   carry the gender field; toilet destinations are chosen only
   from the matching toilet_men_sign / toilet_women_sign pieces. */
allActors().forEach(function(a){a.gender=getCharacterGender({id:a.who});});
function toiletDestinationFor(who){
  var signs=bmItems.filter(function(i){return !i.hidden&&
    (i.kind==='toilet_men_sign'||i.kind==='toilet_women_sign');})
    .map(function(i){return{id:i.id,kind:i.kind,x:i.x,z:i.z,
      gender:i.kind==='toilet_women_sign'?'female':'male'};});
  return chooseToiletDestination({id:who},signs);
}
window.__officeToiletDestination=toiletDestinationFor;
function allActors(){
  return [actors.ceo,actors.coo,actors.vivy].filter(Boolean);}
allActors().forEach(function(a){
  a.doorReach=0;a.doorReachTarget=0;a.doorStepAside=null;a.doorWait=null;
});
function doorApplyAngle(grp){
  grp.leaves.forEach(function(L){
    L.pivot.rotation.y=L.closed+(-grp.swingSide*L.dirSign)*grp.angle;
  });
}
function doorZoneOccupied(grp){
  return allActors().some(function(a){
    var dx=a.g.position.x-grp.centre.x,dz=a.g.position.z-grp.centre.z;
    var along=dx*grp.u.x+dz*grp.u.z,nd=dx*grp.n.x+dz*grp.n.z;
    return Math.abs(along)<grp.span/2+0.15&&Math.abs(nd)<0.72;
  });
}
function doorArcBlocker(grp){
  if(!grp.swingSide)return null;
  var found=null;
  allActors().forEach(function(a){
    if(found||grp.holders[a.who])return;
    grp.leaves.forEach(function(L){
      if(found)return;
      var vx=a.g.position.x-L.hinge.x,vz=a.g.position.z-L.hinge.z;
      var r=Math.hypot(vx,vz);
      if(r<0.12||r>L.leafW+0.22)return;
      var dirx=grp.u.x*L.dirSign,dirz=grp.u.z*L.dirSign;
      var ang=Math.atan2(grp.swingSide*(vx*grp.n.x+vz*grp.n.z),
        vx*dirx+vz*dirz);
      if(ang>-0.15&&ang<DOOR_FULL+0.15)found=a;
    });
  });
  return found;
}
function doorStepAside(a,grp){
  if(a.doorStepAside&&a.doorStepAside.gid===grp.id)return;
  var dx=a.g.position.x-grp.centre.x,dz=a.g.position.z-grp.centre.z;
  var side=(dx*grp.n.x+dz*grp.n.z)>=0?1:-1;
  /* pocket beyond the nearest hinge, beside the wall: outside the
     swing sector (angle from hinge >100 degrees) */
  var leaf=grp.leaves[0],best=1e9;
  grp.leaves.forEach(function(L){
    var d=Math.hypot(a.g.position.x-L.hinge.x,a.g.position.z-L.hinge.z);
    if(d<best){best=d;leaf=L;}
  });
  var px=leaf.hinge.x-grp.u.x*leaf.dirSign*0.55+grp.n.x*side*0.62;
  var pz=leaf.hinge.z-grp.u.z*leaf.dirSign*0.55+grp.n.z*side*0.62;
  var head=a.queue[0];
  a.doorStepAside={x:px,z:pz,gid:grp.id,side:side,
    forWaiter:!!(head&&head.door&&head.door.gid===grp.id)};
}
function doorWaiterNear(grp){
  return allActors().some(function(a){
    var head=a.queue[0];
    if(!head||!head.door||head.door.gid!==grp.id)return false;
    if(head.door.phase!=='stand')return false;
    if(head.door.side!==-grp.swingSide)return false;
    return Math.hypot(head[0]-a.g.position.x,head[1]-a.g.position.z)<0.45;
  });
}
function doorSyncFromLayout(){
  var doors=[];
  bmItems.forEach(function(item){
    if(item.kind!=='door'||item.hidden)return;
    var rec=bmAddedGroups[item.id];
    if(!rec||!rec.group.userData.doorLeaves)return;
    var th=(item.rot||0)*Math.PI/180;
    var u={x:Math.cos(th),z:-Math.sin(th)};
    doors.push({id:item.id,item:item,build:true,
      centre:{x:item.x,z:item.z},u:u,n:{x:-u.z,z:u.x},span:item.w,
      handleAlong:rec.group.userData.doorLeaves.length>1?0:item.w/2-0.22,
      srcLeaves:rec.group.userData.doorLeaves,pair:null,pairAlong:0});
  });
  /* adjacent single doors in one wall plane = a double-door pair */
  for(var i=0;i<doors.length;i++)for(var j=i+1;j<doors.length;j++){
    var d1=doors[i],d2=doors[j];
    if(d1.pair||d2.pair)continue;
    if(d1.srcLeaves.length>1||d2.srcLeaves.length>1)continue;
    if(Math.abs(d1.u.x*d2.u.x+d1.u.z*d2.u.z)<0.98)continue;
    var dcx=d2.centre.x-d1.centre.x,dcz=d2.centre.z-d1.centre.z;
    if(Math.abs(dcx*d1.n.x+dcz*d1.n.z)>0.35)continue;
    var along=dcx*d1.u.x+dcz*d1.u.z;
    if(Math.abs(Math.abs(along)-(d1.span+d2.span)/2)>0.5)continue;
    d1.pair=d2;d2.pair=d1;d1.pairAlong=along;d2.pairAlong=-along;
  }
  /* right leaf of a pair mirrors: hinge on the outer post, handle at
     the centre seam; unpairing restores the standard left hinge */
  doors.forEach(function(d){
    if(d.srcLeaves.length!==1)return;
    var L=d.srcLeaves[0],w=d.item.w;
    var wantFlip=!!(d.pair&&d.pairAlong<0);
    L.pivot.position.x=wantFlip?w/2-0.08:-w/2+0.08;
    L.flip.scale.x=wantFlip?-1:1;
    L.flipped=wantFlip;
    d.handleAlong=wantFlip?-(w/2-0.22):w/2-0.22;
    d.leaves=[{pivot:L.pivot,closed:0,dirSign:wantFlip?-1:1,
      hinge:{x:d.centre.x+d.u.x*L.pivot.position.x,
             z:d.centre.z+d.u.z*L.pivot.position.x},
      leafW:L.leafW}];
  });
  doors.forEach(function(d){
    if(d.leaves)return; /* wide double door: leaves as built */
    d.leaves=d.srcLeaves.map(function(L){
      return{pivot:L.pivot,closed:0,dirSign:L.dir,
        hinge:{x:d.centre.x+d.u.x*L.hingeX,z:d.centre.z+d.u.z*L.hingeX},
        leafW:L.leafW};
    });
  });
  /* built-in glass room doors, measured in world space (rooms can be
     moved / rotated / resized in build mode) */
  var existOf=function(parts){
    return parts===ceoRoomParts?'ceoRoom'
      :parts===coffeeRoomParts?'coffeeRoom'
      :parts===pantryParts?'pantryRoom':null;
  };
  var visibleBuiltin=[];
  builtinDoors.forEach(function(bd,idx){
    var exist=bd.exist||existOf(bd.parts);
    if(!exist)return;
    var item=null;
    bmItems.forEach(function(it){
      if(it.exist===exist&&it.kind==='room')item=it;});
    if(!item||item.hidden)return;
    visibleBuiltin.push({bd:bd,idx:idx,exist:exist});
  });
  if(visibleBuiltin.length){
    /* double glass leaves rest closed inside their post-to-post
       container; reset both pivots before measuring hinge points */
    visibleBuiltin.forEach(function(v){
      v.bd.pivot.rotation.y=v.bd.closed;
      (v.bd.leaves||[]).forEach(function(L){L.pivot.rotation.y=0;});
    });
    office.updateMatrixWorld(true);
    visibleBuiltin.forEach(function(v){
      var hp=new THREE.Vector3(),ep=new THREE.Vector3();
      v.bd.pivot.getWorldPosition(hp);
      ep.copy(new THREE.Vector3(v.bd.len,0,0));
      v.bd.pivot.localToWorld(ep);
      var dx=ep.x-hp.x,dz=ep.z-hp.z,span=Math.hypot(dx,dz);
      if(span<0.1)return;
      var u={x:dx/span,z:dz/span};
      var scale=span/v.bd.len;
      doors.push({id:'builtin:'+v.exist+':'+v.idx,build:false,pair:null,
        centre:{x:hp.x+u.x*span/2,z:hp.z+u.z*span/2},
        u:u,n:{x:-u.z,z:u.x},span:span,handleAlong:0,
        leaves:(v.bd.leaves||[]).map(function(L){
          var lp=new THREE.Vector3();
          L.pivot.getWorldPosition(lp);
          return{pivot:L.pivot,closed:0,dirSign:L.dir,
            hinge:{x:lp.x,z:lp.z},leafW:L.leafW*scale};
        })});
    });
  }
  var groups={},list=[];
  doors.forEach(function(d){
    var key=d.pair?[d.id,d.pair.id].sort().join('+'):d.id;
    if(groups[key])return;
    var members=d.pair?[d,d.pair]:[d];
    var u=members[0].u,n=members[0].n;
    var centre={x:0,z:0};
    members.forEach(function(m){centre.x+=m.centre.x;centre.z+=m.centre.z;});
    centre.x/=members.length;centre.z/=members.length;
    var lo=1e9,hi=-1e9,handleSum=0,leaves=[];
    members.forEach(function(m){
      var flip=(m.u.x*u.x+m.u.z*u.z)<0?-1:1;
      var off=(m.centre.x-centre.x)*u.x+(m.centre.z-centre.z)*u.z;
      lo=Math.min(lo,off-m.span/2);hi=Math.max(hi,off+m.span/2);
      handleSum+=off+flip*m.handleAlong;
      m.leaves.forEach(function(L){
        leaves.push({pivot:L.pivot,closed:L.closed,
          dirSign:L.dirSign*flip,hinge:L.hinge,leafW:L.leafW});
      });
    });
    var grp=doorGroups[key]||{id:key,state:'closed',angle:0,swingSide:0,
      holders:{},stateSince:performance.now(),holdSince:0,blockedSince:0};
    var moved=grp.centre&&(Math.hypot(centre.x-grp.centre.x,
      centre.z-grp.centre.z)>0.35
      ||(grp.u&&(u.x*grp.u.x+u.z*grp.u.z)<0.98));
    grp.centre=centre;grp.u=u;grp.n=n;grp.span=hi-lo;
    grp.handleAlong=handleSum/members.length;grp.leaves=leaves;
    grp.double=members.length>1||leaves.length>1;
    if(moved){
      /* layout edit moved the door: drop holders; reset closed unless
         someone is standing in the new doorway (never close on them) */
      grp.holders={};
      if(doorZoneOccupied(grp)){grp.state='open';grp.angle=DOOR_FULL;
        if(!grp.swingSide)grp.swingSide=1;}
      else{grp.state='closed';grp.angle=0;grp.swingSide=0;}
      grp.stateSince=performance.now();grp.holdSince=0;
      grp.manualUntil=0;
    }
    groups[key]=grp;list.push(grp);
    doorApplyAngle(grp);
  });
  doorGroups=groups;doorGroupList=list;
}
function doorArcBlocked(grp,swing,colliders){
  var blocked=false;
  grp.leaves.forEach(function(L){
    [0.35,0.9,1.4,1.75].forEach(function(ang){
      [0.45,0.75,1.0].forEach(function(rf){
        if(blocked)return;
        var r=L.leafW*rf;
        var px=L.hinge.x+grp.u.x*L.dirSign*Math.cos(ang)*r
          +grp.n.x*swing*Math.sin(ang)*r;
        var pz=L.hinge.z+grp.u.z*L.dirSign*Math.cos(ang)*r
          +grp.n.z*swing*Math.sin(ang)*r;
        colliders.forEach(function(c){
          if(!blocked&&bmPointInRect(px,pz,c,0.02))blocked=true;
        });
      });
    });
  });
  return blocked;
}
function doorPlanPoints(grp,side,colliders){
  var s=side,u=grp.u,n=grp.n,c=grp.centre;
  var handleAlong=Math.max(-grp.span/2+0.2,
    Math.min(grp.span/2-0.2,grp.handleAlong));
  var standU=Math.abs(handleAlong)<0.15?0
    :handleAlong-Math.sign(handleAlong)*0.1;
  var handle=[c.x+u.x*handleAlong+n.x*s*0.1,
              c.z+u.z*handleAlong+n.z*s*0.1];
  /* swing away from the opener unless furniture blocks that arc */
  var swing=-s;
  if(doorArcBlocked(grp,swing,colliders)
    &&!doorArcBlocked(grp,s,colliders))swing=s;
  function pt(along,nd,phase){
    var p=[c.x+u.x*along+n.x*nd,c.z+u.z*along+n.z*nd];
    p.door={gid:grp.id,phase:phase,side:s,swing:swing,handle:handle};
    return p;
  }
  var pts=[pt(standU,s*0.62,'stand')];
  if(swing===s){
    /* leaf swings toward the opener: reach, then step back into the
       hinge pocket and walk around the leaf tip, clear of the arc */
    var leaf=grp.leaves[0];
    grp.leaves.forEach(function(L){
      var la=(L.hinge.x-c.x)*u.x+(L.hinge.z-c.z)*u.z;
      var ca=(leaf.hinge.x-c.x)*u.x+(leaf.hinge.z-c.z)*u.z;
      if(la<ca)leaf=L;
    });
    var hingeAlong=(leaf.hinge.x-c.x)*u.x+(leaf.hinge.z-c.z)*u.z;
    var pocketAlong=hingeAlong-leaf.dirSign*0.55;
    pts.push(pt(pocketAlong,s*0.62,'yield'));
    pts.push(pt(pocketAlong,s*(leaf.leafW+0.55),'pass'));
    pts.push(pt(standU,s*0.85,'pass'));
  }
  pts.push(pt(0,s*0.05,'pass'));
  pts.push(pt(0,-s*0.85,'exit'));
  return pts;
}
/* Splice door interactions into an A* path wherever a segment crosses
   a doorway threshold. One interaction per door per queue. */
function doorPlanInsert(path,colliders,actor){
  if(!doorGroupList.length||path.length<2)return path;
  var out=[path[0]],used={};
  for(var i=0;i+1<path.length;i++){
    var p=path[i],q=path[i+1],crossings=[];
    doorGroupList.forEach(function(grp){
      if(used[grp.id])return;
      var px=actor.g.position.x-grp.centre.x;
      var pz=actor.g.position.z-grp.centre.z;
      if(grp.holders[actor.who]
        &&((px*grp.n.x+pz*grp.n.z)*grp.holders[actor.who]<0
          ||Math.hypot(px,pz)<0.55))return; /* already passing through */
      var d1=(p[0]-grp.centre.x)*grp.n.x+(p[1]-grp.centre.z)*grp.n.z;
      var d2=(q[0]-grp.centre.x)*grp.n.x+(q[1]-grp.centre.z)*grp.n.z;
      if(!d1||!d2||(d1>0)===(d2>0))return;
      var t=d1/(d1-d2);
      var cx=p[0]+(q[0]-p[0])*t,cz=p[1]+(q[1]-p[1])*t;
      var along=(cx-grp.centre.x)*grp.u.x+(cz-grp.centre.z)*grp.u.z;
      if(Math.abs(along)>grp.span/2+0.18)return;
      if(Math.hypot(p[0]-grp.centre.x,p[1]-grp.centre.z)<0.55)return;
      crossings.push({grp:grp,t:t,side:d1>0?1:-1});
    });
    crossings.sort(function(a,b){return a.t-b.t;});
    crossings.forEach(function(cr){
      used[cr.grp.id]=true;
      doorPlanPoints(cr.grp,cr.side,colliders).forEach(function(pt){
        out.push(pt);
      });
    });
    out.push(q);
  }
  return out;
}
/* At the stand point: claim the door / join a follow-through / wait.
   Returns 'go' when the character may proceed past the stand point. */
function doorEngageInner(a,meta){
  var grp=doorGroups[meta.gid];
  if(!grp)return 'go'; /* door deleted while queueing: walk through */
  a.faceYaw=Math.atan2(meta.handle[0]-a.g.position.x,
    meta.handle[1]-a.g.position.z);
  a.doorWait=meta.gid;
  if(grp.holders[a.who]){
    if(meta.swing===meta.side&&grp.angle>0.1)return 'go'; /* step back */
    return grp.angle>=DOOR_FULL-0.02?'go':'wait';
  }
  if(grp.state==='open'||grp.state==='opening'){
    if(grp.swingSide===-meta.side&&grp.angle>1.35){
      grp.holders[a.who]=meta.side; /* follow through the open door */
      return 'go';
    }
    return 'wait'; /* leaf on my side: queue in the pocket */
  }
  if(grp.state==='closing')return 'wait';
  if(Object.keys(grp.holders).length)return 'wait';
  grp.holders[a.who]=meta.side;
  grp.swingSide=meta.swing;
  grp.state='opening';grp.stateSince=performance.now();grp.holdSince=0;
  return 'wait';
}
/* Stand-point wrapper: first arrival at a handle starts a logged
   door session (stand coordinates + reach/angle peak tracking);
   the state machine itself is doorEngageInner above. */
function doorEngage(a,meta){
  var grp=doorGroups[meta.gid];
  if(grp&&!meta._standLogged){
    meta._standLogged=true;
    grp._logActors=grp._logActors||{};grp._logActors[a.who]=true;
    if(a._doorSession&&a._doorSession.gid!==grp.id){
      /* previous crossing abandoned before pass: its peaks still go
         out now, and it must not claim a later 'closed' */
      var oldGrp=doorGroups[a._doorSession.gid];
      doorSessionFlushPeaks(a,oldGrp);
      if(oldGrp&&oldGrp._logActors)delete oldGrp._logActors[a.who];
      a._doorSession=null;
    }
    a._doorSession={gid:grp.id,
      reachPeak:a.doorReach||0,reachAt:new Date().toISOString(),
      reachX:a.g.position.x,reachZ:a.g.position.z,
      reachAngle:grp.angle*180/Math.PI,
      anglePeak:grp.angle,angleAt:new Date().toISOString(),
      angleX:a.g.position.x,angleZ:a.g.position.z,
      angleReach:a.doorReach||0,flushed:false};
    doorEmit(a,'stand',grp);
  }
  return doorEngageInner(a,meta);
}
function doorPassComplete(meta,who){
  var grp=doorGroups[meta.gid];
  if(grp){
    delete grp.holders[who];
    grp._logActors=grp._logActors||{};grp._logActors[who]=true;
    /* only someone who actually passed may claim the 'closed' phase:
       a stander waiting on the far side when the leaf latches must
       not emit a premature closed (which also used to let the server
       dedupe window swallow their real closed after they crossed) */
    grp._passedActors=grp._passedActors||{};
    grp._passedActors[who]=true;
    var a=actors[who];
    if(a){
      doorSessionFlushPeaks(a,grp);
      doorEmit(a,'pass',grp);
      a._doorSession=null;
    }
  }
}
/* Door transition log (verification evidence): every state change is
   recorded with a wall-clock timestamp, the leaf angle at that
   moment, all three characters' world coordinates and doorReach.
   Read it with window.__officeDoorLog(); pass 'clear' to reset. */
var doorLog=[];
window.__officeDoorLog=function(arg){
  if(arg==='clear'){doorLog.length=0;return[];}
  return doorLog.slice();
};
/* Server door log (CEO consensus 2026-12-30): every real door phase
   is written to the append-only recordDoorEvents action IMMEDIATELY
   as it happens, so a crossing can be read back with getDoorLog
   without a page probe. Events: stand (stopped at handle),
   reach_peak (doorReach maximum during the session, stamped at the
   peak instant), door_peak (leaf angle maximum), pass (exit
   waypoint reached), closed (latched shut behind them).
   Why immediate, not batched (2026-12-30 root cause): the old 800ms
   batch + peaks deferred until pass meant only 'stand' ever reached
   the server (1/5 in the live log) — any interruption after stand
   (page closed/backgrounded, queue replaced by a new command,
   presence heartbeat stale) silently dropped the other four phases,
   and a failed flush was fire-and-forget with no retry. Now each
   phase flushes on emit (serialized so order is preserved), peaks
   flush as soon as the leaf is fully open for a holder (or when a
   session is abandoned), and a failed/stale-presence write requeues
   and retries instead of vanishing. No bridge (simulation checks)
   keeps the queue in memory for the check script to read. */
var doorEventQueue=[],doorEventTimer=null,doorEventInFlight=false;
function doorEmit(a,event,grp,at,x,z,reach,angleDeg){
  doorEventQueue.push({
    actor:a.who,event:event,
    x:Math.round((x!==undefined?x:a.g.position.x)*100)/100,
    z:Math.round((z!==undefined?z:a.g.position.z)*100)/100,
    doorReach:Math.round((reach!==undefined?reach:(a.doorReach||0))*1000)/1000,
    doorId:String(grp.id),
    angleDeg:Math.round((angleDeg!==undefined?angleDeg
      :grp.angle*180/Math.PI)*10)/10,
    clientAt:at||new Date().toISOString()});
  if(doorEventQueue.length>60)
    doorEventQueue.splice(0,doorEventQueue.length-60);
  doorEventFlush();
}
function doorEventRetryLater(){
  if(!doorEventTimer&&typeof setTimeout==='function')
    doorEventTimer=setTimeout(function(){
      doorEventTimer=null;doorEventFlush();
    },2000);
}
function doorEventFlush(){
  if(doorEventInFlight||!doorEventQueue.length)return;
  if(typeof window==='undefined'||!window.__officeRecordDoorEvents)
    return; /* no bridge: simulation checks read the queue directly */
  var batch=doorEventQueue.splice(0,doorEventQueue.length);
  doorEventInFlight=true;
  var settle=function(ok){
    doorEventInFlight=false;
    if(!ok){
      /* failed write or stale presence: put the phases back at the
         front and retry — never drop a phase silently */
      doorEventQueue=batch.concat(doorEventQueue);
      doorEventRetryLater();
      return;
    }
    if(doorEventQueue.length)doorEventFlush();
  };
  try{
    var p=window.__officeRecordDoorEvents(batch);
    if(p&&typeof p.then==='function')
      p.then(function(r){settle(!r||r.ok!==false);},
             function(){settle(false);});
    else settle(true);
  }catch(err){settle(false);}
}
/* Last chance on page hide/close: start the write now rather than
   leaving phases queued in a dying page. */
if(typeof document!=='undefined'&&document.addEventListener){
  document.addEventListener('visibilitychange',function(){
    if(document.visibilityState==='hidden')doorEventFlush();
  });
  if(typeof window!=='undefined'&&window.addEventListener)
    window.addEventListener('pagehide',function(){doorEventFlush();});
}
function doorSessionFlushPeaks(a,grp){
  var s=a._doorSession;
  if(!s||s.flushed)return;
  s.flushed=true;
  if(!grp)grp={id:s.gid,angle:s.anglePeak};
  doorEmit(a,'reach_peak',grp,s.reachAt,s.reachX,s.reachZ,s.reachPeak,
    s.reachAngle);
  doorEmit(a,'door_peak',grp,s.angleAt,s.angleX,s.angleZ,s.angleReach,
    s.anglePeak*180/Math.PI);
}
function updateDoors(dt){
  var now=performance.now();
  doorGroupList.forEach(function(grp){
    Object.keys(grp.holders).forEach(function(who){
      var a=actors[who];
      var engaged=a.queue.some(function(pt){
        return pt.door&&pt.door.gid===grp.id;});
      if(!engaged)delete grp.holders[who]; /* plan changed: release */
    });
    var holderCount=Object.keys(grp.holders).length;
    var zone=doorZoneOccupied(grp);
    var blocker=doorArcBlocker(grp);
    if(grp.state==='opening'){
      if(blocker){
        doorStepAside(blocker,grp);
        if(!grp.blockedSince)grp.blockedSince=now;
      }else grp.blockedSince=0;
      var cap=DOOR_FULL;
      Object.keys(grp.holders).forEach(function(who){
        var head=actors[who].queue[0];
        if(head&&head.door&&head.door.gid===grp.id
          &&head.door.phase==='yield')cap=Math.min(cap,0.45);
      });
      if(!blocker&&grp.angle<cap){
        var ease=0.45+0.55*Math.sin(Math.PI
          *Math.min(1,grp.angle/DOOR_FULL));
        grp.angle=Math.min(cap,grp.angle+dt*2.0*ease);
        if(grp.angle>=DOOR_FULL-0.005){
          grp.angle=DOOR_FULL;grp.state='open';grp.stateSince=now;
        }
      }
      if(!holderCount&&now-grp.stateSince>2500
        &&!(grp.manualUntil>now)){
        grp.state='closing';grp.stateSince=now; /* timeout reset */
      }
    }else if(grp.state==='open'){
      /* leaf is static while open: only a waiter whose stand point
         sits in the arc must pocket; someone who just passed through
         walks out of the arc on their own */
      if(blocker){
        var bHead=blocker.queue[0];
        if(bHead&&bHead.door&&bHead.door.gid===grp.id)
          doorStepAside(blocker,grp);
      }
      if(holderCount)grp.holdSince=0;
      else{
        if(!grp.holdSince)grp.holdSince=now;
        if(!zone&&!doorWaiterNear(grp)&&!(grp.manualUntil>now)
          &&(now-grp.holdSince>450||now-grp.stateSince>12000)){
          grp.state='closing';grp.stateSince=now;
        }
      }
    }else if(grp.state==='closing'){
      if(zone){
        grp.state='open';grp.stateSince=now;grp.holdSince=0;
      }else if(blocker){
        /* pause: never swing into them; if they linger in the arc
           (destination just past the door), step them aside */
        if(!grp.blockedSince)grp.blockedSince=now;
        if(now-grp.blockedSince>2500)doorStepAside(blocker,grp);
      }else{
        grp.blockedSince=0;
        grp.angle=Math.max(0,grp.angle-dt*1.7);
        if(grp.angle<=0.005){
          grp.angle=0;grp.state='closed';grp.swingSide=0;
          grp.holders={};grp.stateSince=now;
        }
      }
    }
    doorApplyAngle(grp);
    if(grp._loggedState===undefined)grp._loggedState=grp.state;
    else if(grp._loggedState!==grp.state){
      doorLog.push({at:new Date().toISOString(),tMs:Math.round(now),
        door:grp.id,from:grp._loggedState,to:grp.state,
        angleDeg:Math.round(grp.angle*180/Math.PI),
        holders:Object.keys(grp.holders),
        ceo:[Math.round(actors.ceo.g.position.x*100)/100,
          Math.round(actors.ceo.g.position.z*100)/100],
        coo:[Math.round(actors.coo.g.position.x*100)/100,
          Math.round(actors.coo.g.position.z*100)/100],
        vivy:[Math.round(actors.vivy.g.position.x*100)/100,
          Math.round(actors.vivy.g.position.z*100)/100],
        reach:{ceo:Math.round((actors.ceo.doorReach||0)*100)/100,
          coo:Math.round((actors.coo.doorReach||0)*100)/100,
          vivy:Math.round((actors.vivy.doorReach||0)*100)/100}});
      if(doorLog.length>300)doorLog.splice(0,doorLog.length-300);
      if(grp.state==='closed'&&grp._passedActors){
        Object.keys(grp._passedActors).forEach(function(who){
          if(actors[who])doorEmit(actors[who],'closed',grp);
        });
        grp._passedActors={};grp._logActors={};
      }
      grp._loggedState=grp.state;
    }
  });
  /* doorReach drives CEO/COO/Vivy arm bones alike:
     every actor, or Vivy stops at handles without ever reaching */
  allActors().forEach(function(a){
    if(a.doorStepAside&&!doorGroups[a.doorStepAside.gid])
      a.doorStepAside=null;
    var head=a.queue[0],target=0;
    if(head&&head.door){
      var d=Math.hypot(head[0]-a.g.position.x,head[1]-a.g.position.z);
      if(head.door.phase==='stand'&&d<0.4)target=1;
      else if(head.door.phase==='yield')target=0.85;
      else if(head.door.phase==='pass')target=0.5;
      else if(head.door.phase==='exit')target=0.35;
    }
    a.doorReachTarget=target;
    var want=a.doorReachOverride!==undefined?a.doorReachOverride:target;
    a.doorReach+=(want-a.doorReach)*Math.min(1,dt*5);
    if(!head||!head.door)a.doorWait=null;
    /* peak tracking for the server door log session */
    var sess=a._doorSession;
    if(sess&&!sess.flushed){
      var sgrp=doorGroups[sess.gid];
      if(sgrp){
        var nowIso=null;
        if(a.doorReach>sess.reachPeak){
          sess.reachPeak=a.doorReach;
          sess.reachAt=nowIso=new Date().toISOString();
          sess.reachX=a.g.position.x;sess.reachZ=a.g.position.z;
          sess.reachAngle=sgrp.angle*180/Math.PI;
        }
        if(sgrp.angle>sess.anglePeak){
          sess.anglePeak=sgrp.angle;
          sess.angleAt=nowIso||new Date().toISOString();
          sess.angleX=a.g.position.x;sess.angleZ=a.g.position.z;
          sess.angleReach=a.doorReach;
        }
      }
    }
    /* Flush peaks as soon as they are final instead of waiting for
       pass: once the leaf is fully open for a holder, reach only
       decays from here, so both peaks are settled. A waiter on the
       far side is not a holder and keeps tracking. If the plan was
       replaced mid-crossing (no door waypoints left), the session is
       abandoned: peaks still go out immediately, but no pass/closed
       is claimed for a crossing that never happened. */
    if(sess){
      var grp2=doorGroups[sess.gid];
      var engaged=a.queue.some(function(pt){
        return pt.door&&pt.door.gid===sess.gid;});
      if(!engaged){
        doorSessionFlushPeaks(a,grp2);
        if(grp2&&grp2._logActors)delete grp2._logActors[a.who];
        a._doorSession=null;
      }else if(!sess.flushed&&grp2&&grp2.state==='open'
        &&grp2.holders[a.who]!==undefined){
        doorSessionFlushPeaks(a,grp2);
      }
    }
  });
}
window.__officeDoorDebug=function(){
  function handPos(state){
    if(!state.handR)return null;
    var v=new THREE.Vector3();
    state.handR.getWorldPosition(v);
    return[Math.round(v.x*100)/100,Math.round(v.y*100)/100,
      Math.round(v.z*100)/100];
  }
  return{
    doors:doorGroupList.map(function(g){
      return{id:g.id,state:g.state,
        angleDeg:Math.round(g.angle*180/Math.PI),
        swingSide:g.swingSide,double:!!g.double,
        centre:[Math.round(g.centre.x*100)/100,
          Math.round(g.centre.z*100)/100],
        span:Math.round(g.span*100)/100,
        holders:Object.keys(g.holders)};
    }),
    ceo:{x:Math.round(actors.ceo.g.position.x*100)/100,
      z:Math.round(actors.ceo.g.position.z*100)/100,
      queue:actors.ceo.queue.length,reach:actors.ceo.doorReach,
      hand:handPos(ceoGlb),wait:actors.ceo.doorWait,
      stepAside:!!actors.ceo.doorStepAside},
    coo:{x:Math.round(actors.coo.g.position.x*100)/100,
      z:Math.round(actors.coo.g.position.z*100)/100,
      queue:actors.coo.queue.length,reach:actors.coo.doorReach,
      hand:handPos(glbState),wait:actors.coo.doorWait,
      stepAside:!!actors.coo.doorStepAside},
    vivy:{x:Math.round(actors.vivy.g.position.x*100)/100,
      z:Math.round(actors.vivy.g.position.z*100)/100,
      queue:actors.vivy.queue.length,reach:actors.vivy.doorReach,
      hand:handPos(vivyGlb),wait:actors.vivy.doorWait,
      stepAside:!!actors.vivy.doorStepAside}
  };
};
window.__officeDoorGo=function(who,x,z){
  executeCharCommand(who,'goto',x,z);
};
window.__officeReachTest=function(who,v){
  var a=actors[who]||actors.coo;
  if(v===null||v===undefined)delete a.doorReachOverride;
  else a.doorReachOverride=v;
};
/* ---------- soft contact (blob) shadows under placed pieces ----------
   Purely visual grounding so furniture reads against the floor on
   desktop/tablet/mobile, on top of the existing directional shadow
   map (kept as-is). One shared radial-gradient texture, one shared
   unit plane geometry and one shared material for every blob; a
   fixed pool (cap 220) is re-synced in bmApplyToScene only — no
   per-item lights, no per-frame work, no item size/position/layout
   change: each blob is the item footprint scaled by 1.12 + 0.18m.
   Structural/flat/wall-hung kinds are excluded (walls, glass, doors,
   floors, rug, curtain, pendant, painting/mirror/clock/sign, room):
   they already cast/receive real shadows and a blob would only
   smear. Hidden pieces get no blob. */
var CONTACT_SHADOW_CAP=220,CONTACT_SHADOW_OPACITY=0.2;
var CONTACT_SHADOW_SKIP={room:1,wall:1,door:1,
  stairs:1,railing:1,curtain:1,rug:1,pendant_light:1,
  painting:1,mirror:1,clock:1,sign:1,decor:1,
  nook_lamp:1,nook_coffee:1,nook_planter:1,nook_journal:1};
var contactShadowGroup=new THREE.Group();
contactShadowGroup.name='contactShadows';office.add(contactShadowGroup);
var contactShadowBatch=null;
var contactShadowPose=new THREE.Object3D();
(function buildContactShadowPool(){
  var tex=canvasTex(128,128,function(ctx,w,h){
    var g=ctx.createRadialGradient(w/2,h/2,4,w/2,h/2,w/2);
    g.addColorStop(0,'rgba(43,32,24,0.85)');
    g.addColorStop(0.55,'rgba(43,32,24,0.45)');
    g.addColorStop(1,'rgba(43,32,24,0)');
    ctx.fillStyle=g;ctx.fillRect(0,0,w,h);
  }).tex;
  var geo=new THREE.PlaneGeometry(1,1);
  var material=new THREE.MeshBasicMaterial({map:tex,transparent:true,
    opacity:CONTACT_SHADOW_OPACITY,depthWrite:false});
  // Same texture, geometry, tint and render order as the old pool.
  // One instanced draw instead of up to 220 independent meshes.
  contactShadowBatch=new THREE.InstancedMesh(geo,material,CONTACT_SHADOW_CAP);
  contactShadowBatch.count=0;
  contactShadowBatch.frustumCulled=false;
  contactShadowBatch.renderOrder=1;
  contactShadowBatch.castShadow=false;contactShadowBatch.receiveShadow=false;
  contactShadowBatch.userData.contactShadow=true;
  contactShadowBatch.raycast=function(){};
  contactShadowGroup.add(contactShadowBatch);
})();
function bmSyncContactShadows(){
  var n=0;
  for(var i=0;i<bmItems.length&&n<CONTACT_SHADOW_CAP;i++){
    var item=bmItems[i];
    if(item.hidden||CONTACT_SHADOW_SKIP[item.kind]||bmIsFloorKind(item.kind))
      continue;
    contactShadowPose.position.set(item.x,bmGroundY(item.x,item.z)+0.06,item.z);
    contactShadowPose.rotation.set(-Math.PI/2,0,(item.rot||0)*Math.PI/180);
    contactShadowPose.scale.set(item.w*1.12+0.18,item.d*1.12+0.18,1);
    contactShadowPose.updateMatrix();
    contactShadowBatch.setMatrixAt(n++,contactShadowPose.matrix);
  }
  contactShadowBatch.count=n;
  contactShadowBatch.visible=n>0;
  contactShadowBatch.instanceMatrix.needsUpdate=true;
  contactShadowGroup.userData.active=n;
}
window.__officeContactShadowDebug=function(){
  return{cap:CONTACT_SHADOW_CAP,opacity:contactShadowBatch.material.opacity,
    active:contactShadowGroup.userData.active||0,
    pool:CONTACT_SHADOW_CAP,drawCalls:contactShadowBatch.count>0?1:0};
};
/* Desk-nook InstancedMesh batches: one draw call per prop kind
   (per variant), however many are placed. Geometry/material are
   the cached GLB's own (vertex colours untouched, authored size —
   matrices carry translation + Y rotation only, never scale).
   Batches are pooled and only their instance matrices/count are
   rewritten on layout changes and drags; a kind whose GLB has not
   loaded (or failed) simply has no batch and its items render the
   procedural fallback group instead. */
var propBatchGroup=new THREE.Group();propBatchGroup.name='deskNookBatches';
office.add(propBatchGroup);
var propBatches={}; /* assetId -> {mesh,capacity} */
var propBatchStats={batches:0,instances:0};
var _propM=new THREE.Matrix4(),_propQ=new THREE.Quaternion(),
    _propE=new THREE.Euler(),_propV=new THREE.Vector3(),
    _propS=new THREE.Vector3(1,1,1);
function bmSyncPropBatches(){
  var byAsset={};
  bmItems.forEach(function(item){
    if(item.hidden||item.exist||(!BM_DESK_PROP[item.kind]&&item.kind!=='pc_desk'&&item.kind!=='plant'&&item.kind!=='toilet'))return;
    var m=library.meshFor(item);
    if(!m)return;
    (byAsset[m.id]=byAsset[m.id]||{mesh:m,items:[]}).items.push(item);
  });
  var batches=0,instances=0;
  Object.keys(byAsset).forEach(function(id){
    var entry=byAsset[id],items=entry.items;
    var batch=propBatches[id];
    if(!batch||batch.capacity<items.length||
       batch.mesh.geometry!==entry.mesh.geometry){
      if(batch){propBatchGroup.remove(batch.mesh);batch.mesh.dispose();}
      var capacity=Math.max(16,items.length);
      var im=new THREE.InstancedMesh(entry.mesh.geometry,
        entry.mesh.material,capacity);
      im.castShadow=true;im.receiveShadow=true;
      im.name='deskNook:'+id;
      im.raycast=function(){}; /* build picks go through hit planes */
      propBatchGroup.add(im);
      batch=propBatches[id]={mesh:im,capacity:capacity};
    }
    items.forEach(function(item,i){
      _propE.set(0,item.rot*Math.PI/180,0);
      _propQ.setFromEuler(_propE);
      _propV.set(item.x,bmItemY(item),item.z);
      _propM.compose(_propV,_propQ,_propS);
      batch.mesh.setMatrixAt(i,_propM);
    });
    batch.mesh.count=items.length;
    batch.mesh.visible=items.length>0;
    batch.mesh.instanceMatrix.needsUpdate=true;
    batch.mesh.computeBoundingSphere();
    batches++;instances+=items.length;
  });
  Object.keys(propBatches).forEach(function(id){
    if(!byAsset[id]){propBatches[id].mesh.count=0;
      propBatches[id].mesh.visible=false;}
  });
  propBatchStats={batches:batches,instances:instances};
}
window.__officePropDebug=function(){
  return{batches:propBatchStats.batches,
    instances:propBatchStats.instances,variant:library.variant,
    items:bmItems.filter(function(i){return (BM_DESK_PROP[i.kind]||i.kind==='pc_desk'||i.kind==='plant')&&!i.hidden;})
      .map(function(i){return{id:i.id,kind:i.kind,x:i.x,z:i.z,rot:i.rot,
        y:bmItemY(i),surface:bmSurfaceY(i),asset:library.key(i)};})};
};
function bmApplyToScene(){
  /* pillar kind removed (Leo 2027-01-01): drop any pillar item an
     old cached layout / undo snapshot still carries, so it can
     never render or be re-saved. Server filters on read too. */
  bmItems=bmItems.filter(function(i){return i.kind!=='pillar';});
  instanceFloors.clear();
  var seen={},wallGroups={};
  bmItems.forEach(function(item){
    if(item.exist){
      var reg=bmRegistry[item.exist];if(!reg)return;
      reg.group.userData.bmItemId=item.id;
      ecsSyncBuildItem(item,reg.group,reg);
    }else{
      seen[item.id]=true;
      var sig=item.kind+'|'+item.w+'|'+item.d+'|'+item.label+'|'+library.key(item)
        +'|'+JSON.stringify(item.attachments||null)+'|'+(item.style||'');
      var cur=bmAddedGroups[item.id];
      if(!cur||cur.sig!==sig){
        if(cur)office.remove(cur.group);
        var grp=bmBuildAdded(item);office.add(grp);
        cur=bmAddedGroups[item.id]={group:grp,sig:sig};
      }
      cur.group.userData.bmItemId=item.id;
      ecsSyncBuildItem(item,cur.group,null);
    }
    /* exist rooms: their glass partitions are already registered
       as static units; registering the whole room group would fade
       its rug/sign/door too. Added rooms register per wall segment. */
    if(item.kind==='wall'
      ||item.kind==='door'
      ||(item.kind==='room'&&!item.exist)){
      var wg=item.exist?(bmRegistry[item.exist]
          &&bmRegistry[item.exist].group)
        :(bmAddedGroups[item.id]&&bmAddedGroups[item.id].group);
      if(wg)wallGroups[item.id]=wg;
    }
  });
  /* near-wall fade units follow the live wall/glass/room pieces:
     keep units whose group is unchanged (no re-clone, no flash),
     drop deleted/rebuilt ones, register new ones */
  nearWallUnits=nearWallUnits.filter(function(u){
    return !u.id||wallGroups[u.id]===u.root;});
  Object.keys(wallGroups).forEach(function(id){
    var exists=nearWallUnits.some(function(u){return u.id===id;});
    if(!exists)nearWallRegister(wallGroups[id],wallGroups[id],id);
  });
  /* static glass partitions belong to exist rooms: bind them to the
     room item id so selecting that room in build mode restores its
     partitions to solid (same as a selected added wall) */
  nearWallUnits.forEach(function(u){u.ownerId=null;});
  bmItems.forEach(function(item){
    if(item.kind!=='room'||!item.exist)return;
    var reg=bmRegistry[item.exist];if(!reg)return;
    var inside=new Set();
    reg.group.traverse(function(n){inside.add(n);});
    nearWallUnits.forEach(function(u){
      if(!u.id&&inside.has(u.group))u.ownerId=item.id;});
  });
  var liveIds={};
  bmItems.forEach(function(item){liveIds[item.id]=true;});
  ecsPruneBuildItems(liveIds);
  ecsWorld.runSystem('build-transform');
  Object.keys(bmAddedGroups).forEach(function(id){
    if(!seen[id]){office.remove(bmAddedGroups[id].group);delete bmAddedGroups[id];}
  });
  bmItems.forEach(item=>{const g=item.exist?bmRegistry[item.exist]?.group:bmAddedGroups[item.id]?.group;if(g)materialLibrary.decorate(g,item.kind,item.style);});
  instanceFloors.rebuild(bmItems,bmAddedGroups,batchingEnabled&&!bmOpen);
  bmSyncPropBatches();
  library.refresh(bmItems);
  doorSyncFromLayout();
  bmSyncContactShadows();
  finishes.sync(bmItems);
  sunlightVolumes.sync(bmItems);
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
    plane.position.set(item.x,0.045+bmItemY(item),item.z);
    plane.rotation.y=item.rot*Math.PI/180;
    plane.scale.set(item.w,1,item.d);
  });
  Object.keys(bmHitPlanes).forEach(function(id){
    if(!seen[id]){bmHitGroup.remove(bmHitPlanes[id]);delete bmHitPlanes[id];}
  });
}
var bmSelGroup=new THREE.Group();bmSelGroup.visible=false;scene.add(bmSelGroup);
var bmRouteGroup=new THREE.Group();scene.add(bmRouteGroup);
function bmClearRoute(){
  while(bmRouteGroup.children.length){var line=bmRouteGroup.children[0];bmRouteGroup.remove(line);line.geometry.dispose();line.material.dispose();}
}
var bmUnitBox=new THREE.BoxGeometry(1,1,1);
var bmFillMat=new THREE.MeshBasicMaterial({color:0xe3b57e,transparent:true,
  opacity:0.2,depthWrite:false,depthTest:false});
var bmEdgeMat=new THREE.MeshBasicMaterial({color:0xe3b57e,depthTest:false});
var bmDarkMat=new THREE.MeshBasicMaterial({color:0x111111,depthTest:false});
var bmWhiteMat=new THREE.MeshBasicMaterial({color:0xffffff,depthTest:false});
function bmSelBox(sx,sy,sz,x,y,z,mat){
  var m=new THREE.Mesh(bmUnitBox,mat||bmEdgeMat);
  m.scale.set(sx,sy,sz);m.position.set(x,y,z);m.renderOrder=6;
  bmSelGroup.add(m);return m;
}
function bmSyncSelection(){
  if(!bmSelGroup)return;
  bmClearRoute();
  while(bmSelGroup.children.length)bmSelGroup.remove(bmSelGroup.children[0]);
  bmHandleHits=[];
  var item=bmOpen?bmSelected():null;
  bmSelGroup.visible=!!item;
  if(!item)return;
  bmSelGroup.position.set(item.x,bmItemY(item),item.z);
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

/* Desktop hover footprint (build mode, fine pointer): dashed ground
   outline + four corner ticks under the piece under the cursor, so
   hover reads by shape, not colour alone. Static (no pulse), and it
   never moves/resizes the piece. Tap-selected pieces keep the solid
   outline + corner spheres in bmSyncSelection above. Hit-test uses
   only the flat footprint planes, throttled to one pick per frame. */
var bmHoverGroup=new THREE.Group();bmHoverGroup.visible=false;
scene.add(bmHoverGroup);
var bmHoverId=null,bmHoverQueued=null;
function bmHoverClear(){
  bmHoverId=null;bmHoverGroup.visible=false;
  while(bmHoverGroup.children.length)
    bmHoverGroup.remove(bmHoverGroup.children[0]);
}
function bmHoverShow(item){
  if(bmHoverId===item.id&&bmHoverGroup.visible)return;
  bmHoverClear();bmHoverId=item.id;
  bmHoverGroup.position.set(item.x,bmGroundY(item.x,item.z),item.z);
  bmHoverGroup.rotation.y=item.rot*Math.PI/180;
  var hw=item.w/2+0.05,hd=item.d/2+0.05;
  var geo=new THREE.BufferGeometry().setFromPoints([
    new THREE.Vector3(-hw,0.1,-hd),new THREE.Vector3(hw,0.1,-hd),
    new THREE.Vector3(hw,0.1,hd),new THREE.Vector3(-hw,0.1,hd)]);
  var line=new THREE.LineLoop(geo,new THREE.LineDashedMaterial({
    color:0x2e2117,dashSize:0.22,gapSize:0.13,transparent:true,
    opacity:0.9,depthTest:false}));
  line.computeLineDistances();line.renderOrder=6;
  bmHoverGroup.add(line);
  /* corner ticks: short L marks pointing inward at each corner */
  [[-1,-1],[1,-1],[-1,1],[1,1]].forEach(function(p){
    var tx=new THREE.Mesh(bmUnitBox,bmDarkMat);
    tx.scale.set(0.34,0.07,0.1);
    tx.position.set(p[0]*(hw-0.17),0.1,p[1]*hd);tx.renderOrder=6;
    bmHoverGroup.add(tx);
    var tz=new THREE.Mesh(bmUnitBox,bmDarkMat);
    tz.scale.set(0.1,0.07,0.34);
    tz.position.set(p[0]*hw,0.1,p[1]*(hd-0.17));tz.renderOrder=6;
    bmHoverGroup.add(tz);
  });
  bmHoverGroup.visible=true;
}
container.addEventListener('pointermove',function(e){
  if(e.pointerType!=='mouse')return;
  if(!bmOpen||bmGhost||bmDrag||bmGhostDrag||!bmIsDesktop()){
    if(bmHoverId)bmHoverClear();
    return;
  }
  if(bmHoverQueued)return;
  bmHoverQueued={x:e.clientX,y:e.clientY,alt:e.altKey};
  requestAnimationFrame(function(){
    var q=bmHoverQueued;bmHoverQueued=null;
    if(!q||!bmOpen||bmGhost||bmDrag||bmGhostDrag)return;
    bmSetRay({clientX:q.x,clientY:q.y});
    var planes=Object.keys(bmHitPlanes).map(function(id){
      return bmHitPlanes[id];});
    var hits=bmRay.intersectObjects(planes,false);
    /* same floor-select block as a click, so hover never outlines
       a floor tile that a click would resolve to the piece on top */
    var cands=bmPickCandidates(hits);
    var resolved=bmResolveCandidates(cands,!!q.alt);
    var item=resolved?resolved.item:null;
    if(!item||item.id===bmSelectedId){bmHoverClear();return;}
    bmHoverShow(item);
  });
});
container.addEventListener('pointerleave',function(){bmHoverClear();});
/* grabbing cursor while the canvas is being dragged (camera orbit or
   piece drag); CSS pairs it with grab / build-mode crosshair */
container.addEventListener('pointerdown',function(e){
  if(e.pointerType==='mouse')
    document.body.classList.add('canvas-dragging');
  bmHoverClear();
});
['pointerup','pointercancel'].forEach(function(ev){
  window.addEventListener(ev,function(){
    document.body.classList.remove('canvas-dragging');
  });
});

/* --- build HUD (toolbar over the scene, scene stays visible) --- */
var bmHud=document.createElement('div');
bmHud.id='buildHud';
bmHud.setAttribute('role','region');
bmHud.setAttribute('aria-label','建造模式');
bmHud.innerHTML=
  '<button type="button" id="bmBtnTools" class="bmFab" aria-expanded="false" aria-label="建造工具">工具</button>'
  +'<button type="button" id="bmBtnCatalog" class="bmFab" aria-expanded="false" aria-label="建造目錄">目錄</button>'
  +'<div class="bmTop">'
  +'<div class="bmCard bmTitleCard"><h2>建造模式</h2>'
  +'<p id="bmSaveLine"></p>'
  /* save-state announcements live in a visually-hidden region so
     they still reach screen readers where #bmSaveLine is hidden
     (phone toolbar, narrow desktop); bmUpdateSaveLine mirrors the
     same text here, once per change, without moving focus */
  +'<span id="bmSaveLive" class="bmSrOnly" aria-live="polite"'
  +' aria-atomic="true"></span>'
  +'<div class="bmMiniRow">'
  +'<button type="button" id="bmUndo" aria-label="復原上一步建造改動" disabled>↩ 復原</button>'
  +'<button type="button" id="bmRedo" aria-label="重做建造改動" disabled>↪ 重做</button>'
  +'<button type="button" id="bmTopDown" aria-label="切換俯視平面圖" aria-pressed="false">俯視平面</button>'
  +'<button type="button" id="bmScenes" aria-label="場景" title="場景">場景</button>'
  +'<button type="button" id="bmRevert" aria-label="取消改動" title="取消改動">取消改動</button>'
  +'<button type="button" id="bmReset" aria-label="還原預設" title="還原預設">還原預設</button>'
  +'<button type="button" id="bmDeleteAll" class="bmDelAll" aria-label="刪全部" title="刪全部">刪全部</button>'
  +'</div></div>'
  +'<div class="bmActions">'
  +'<button type="button" id="bmSave" aria-label="套用場景" title="套用場景">套用場景</button>'
  +'<button type="button" id="bmDone" aria-label="退出建造模式" title="退出建造模式">退出</button>'
  +'</div></div>'
  +'<div id="bmPlanCompass" aria-hidden="true">海 →</div>'
  +'<div class="bmBottom">'
  +'<div id="bmSel"></div>'
  +'<div id="bmCatalogBar" aria-label="建造目錄">'
  +'<button type="button" id="bmSheetHandle" aria-label="拖動目錄：向上展開，向下收起">'
  +'<span aria-hidden="true"></span></button>'
  +'<div id="bmSearchWrap"><input id="bmSearch" type="search" placeholder="搜尋家具" aria-label="搜尋家具" autocomplete="off"></div>'
  +'<div id="bmCatHead">'
  +'<div id="bmTabs" role="tablist" aria-label="建造分類"></div>'
  +'<div id="bmResultCount" aria-live="polite" aria-atomic="true"></div>'
  +'<button type="button" id="bmCatToggle" aria-expanded="false" aria-label="展開建造目錄">展開 ▴</button>'
  +'</div>'
  +'<div id="bmCatalogWrap"><div id="bmCatalog" aria-label="建造預覽卡"></div>'
  +'<div id="bmNoResult" hidden>'
  +'<p id="bmNoResultText">冇符合嘅物品</p>'
  +'<div class="bmNoResultBtns">'
  +'<button type="button" id="bmEmptyAll">顯示全部</button>'
  +'</div></div></div>'
  +'</div>'
  +'</div>';
document.body.appendChild(bmHud);
/* Panels as buttons (GAME 2027-01-02): top/bottom/left/right panels
   no longer sit on screen; small edge buttons expand them on tap. */
(function(){
  var tools=bmHud.querySelector('#bmBtnTools'),
      cat=bmHud.querySelector('#bmBtnCatalog');
  tools.addEventListener('click',function(){
    var open=document.body.classList.toggle('bm-tools-open');
    tools.setAttribute('aria-expanded',open?'true':'false');
  });
  cat.addEventListener('click',function(){
    var open=!(document.body.classList.contains('bm-sheet-half')
      ||document.body.classList.contains('bm-sheet-expanded'));
    bmSheetSet(open?'half':'collapsed');
    cat.setAttribute('aria-expanded',open?'true':'false');
  });
})();
/* The build HUD sits on <body>, outside .hatch-space-root, so the
   shell's --bottom-padding (tab-bar/dock clearance) set on that
   root never inherits here — copy it across, and again on
   resize/rotate, so the catalogue bottom offset in office.css
   (6px + max(safe-area, --bottom-padding) on phones) sits just
   above the bottom dock instead of sliding under it — and
   貼近底部 when no dock is showing, since the shell's variable
   already carries the exact clearance (no hard floor: the old
   96px floor floated the sheet 102px up, Leo 2026-12-31). */
function bmSyncBottomPadding(){
  var root=document.querySelector('.hatch-space-root');
  if(!root)return;
  var bp=getComputedStyle(root)
    .getPropertyValue('--bottom-padding').trim();
  if(bp)bmHud.style.setProperty('--bottom-padding',bp);
}
bmSyncBottomPadding();
window.addEventListener('resize',bmSyncBottomPadding);
window.addEventListener('orientationchange',bmSyncBottomPadding);
/* The dock can show/hide without a resize (shell toggles the
   variable on the root): follow root style/class changes so the
   catalogue re-anchors instead of keeping a stale clearance. */
(function(){
  var root=document.querySelector('.hatch-space-root');
  if(root&&window.MutationObserver)
    new MutationObserver(bmSyncBottomPadding)
      .observe(root,{attributes:true,attributeFilter:['style','class']});
})();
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
    var bar=bmHud.querySelector('#bmCatalogBar');
    drag={id:e.pointerId,y:e.clientY,
      h:wrap.getBoundingClientRect().height,moved:false,
      /* portrait: catalogue total (header rows + card area) stays
         within 30dvh so the scene keeps >=70% (CEO 2026-12-30) */
      headH:bar?bar.getBoundingClientRect().height
        -wrap.getBoundingClientRect().height:120,
      bottomOff:bar?Math.max(0,innerHeight
        -bar.getBoundingClientRect().bottom):6,
      portrait:!!(window.matchMedia
        &&window.matchMedia('(orientation: portrait)').matches)};
    document.body.classList.add('bm-sheet-dragging');
    wrap.style.height=drag.h+'px';
    try{handle.setPointerCapture(e.pointerId);}catch(err){}
    e.preventDefault();
  });
  handle.addEventListener('pointermove',function(e){
    if(!drag||e.pointerId!==drag.id)return;
    var dy=e.clientY-drag.y;
    if(Math.abs(dy)>6)drag.moved=true;
    var maxH=drag.portrait
      ?Math.max(0,innerHeight*0.30-drag.headH-drag.bottomOff)
      :Math.min(innerHeight*0.52,460);
    drag.maxH=maxH;
    wrap.style.height=Math.max(0,Math.min(maxH,drag.h-dy))+'px';
  });
  function endDrag(e){
    if(!drag||e.pointerId!==drag.id)return;
    var h=wrap.getBoundingClientRect().height;
    suppressClick=drag.moved;
    /* snap to the nearest resting point (portrait max is the 30dvh
       remainder, so the half/expanded split scales with it) */
    var halfMax=drag.portrait&&drag.maxH
      ?Math.max(44,drag.maxH*0.72):190;
    drag=null;
    document.body.classList.remove('bm-sheet-dragging');
    bmSheetSet(h<44?'collapsed':h<halfMax?'half':'expanded');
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
   categories with counts, horizontally scrolling preview cards
   (thumbnails are runtime snapshots of the actual 3D piece,
   rendered lazily and cached). Search overlays the category filter. */
var bmCatalogEl=bmHud.querySelector('#bmCatalog'),
    bmTabsEl=bmHud.querySelector('#bmTabs'),
    bmResultCountEl=bmHud.querySelector('#bmResultCount'),
    bmNoResultEl=bmHud.querySelector('#bmNoResult'),
    bmNoResultTextEl=bmHud.querySelector('#bmNoResultText'),
    bmEmptyAllEl=bmHud.querySelector('#bmEmptyAll');
/* BM_TABS: data in catalog.ts */
var bmTab='全部',bmCatalogPick=null;
var bmSearchEl=bmHud.querySelector('#bmSearch'),bmSearchQuery='';
bmSearchEl.addEventListener('input',function(){bmSearchQuery=bmSearchEl.value.trim().toLowerCase();bmTab='全部';bmRefreshCatalog();bmCatalogEl.scrollTop=0;bmCatalogEl.scrollLeft=0;if(bmSheetState==='collapsed')bmSheetSet('half');});
var bmTabBtns={},bmCards=[];
/* 最近使用 + 常用 (favourites): per-device, stored in localStorage so
   the phone keeps its own shortcuts; never touches the saved scene. */
function bmLoadKindList(key){
  try{
    var v=JSON.parse(localStorage.getItem(key)||'[]');
    return Array.isArray(v)?v.filter(function(k){return typeof k==='string';}):[];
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
  var entries=bmCatalogEntries();
  if(tab==='全部')return entries.length;
  if(tab==='最近')return bmRecent.filter(function(k){
    return entries.some(function(e){return e.key===k;});}).length;
  if(tab==='常用')return bmFavs.filter(function(k){
    return entries.some(function(e){return e.key===k;});}).length;
  return entries.filter(function(e){return e.cat===tab;}).length;
}
function bmIsPhone(){
  return !!(window.matchMedia&&window.matchMedia(
    '(max-width:640px) and (orientation:portrait),'
    +'(pointer:coarse) and (orientation:landscape) and (max-height:520px)'
  ).matches);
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
    bmTabBtns[tab].textContent=bmIsPhone()?tab:tab+' '+bmTabCount(tab);
    bmTabBtns[tab].setAttribute('aria-label',
      '建造分類：'+tab+'，共 '+bmTabCount(tab)+' 種');
    bmTabBtns[tab].classList.toggle('on',bmTab===tab);
    bmTabBtns[tab].setAttribute('aria-selected',
      bmTab===tab?'true':'false');
  });
  var shown=0;
  bmCards.forEach(function(c){
    var ok=bmTab==='全部'?true
      :bmTab==='最近'?bmRecent.indexOf(c.key)>=0
      :bmTab==='常用'?bmFavs.indexOf(c.key)>=0
      :c.cat===bmTab;
    if(bmSearchQuery)ok=ok&&[c.label,c.kind,c.style||'',c.cat].join(' ').toLowerCase().includes(bmSearchQuery);
    c.el.style.display=ok?'':'none';
    /* 最近/常用 keep their own order (newest first) */
    c.el.style.order=bmTab==='最近'?String(bmRecent.indexOf(c.key))
      :bmTab==='常用'?String(bmFavs.indexOf(c.key)):'';
    if(ok)shown++;
    c.el.classList.toggle('on',c.key===bmCatalogPick);
    c.el.setAttribute('aria-pressed',
      c.key===bmCatalogPick?'true':'false');
    if(c.favEl){
      var fav=bmFavs.indexOf(c.key)>=0;
      c.favEl.textContent=fav?'★':'☆';
      c.favEl.classList.toggle('on',fav);
      c.favEl.setAttribute('aria-label',
        (fav?'移出常用：':'加入常用：')+c.label);
      c.favEl.setAttribute('aria-pressed',fav?'true':'false');
    }
  });
  /* result count is fixed-width in CSS so switching tabs never
     shifts the tabs or cards */
  if(bmResultCountEl){
    var countText=shown+' 件';
    if(bmResultCountEl.textContent!==countText)
      bmResultCountEl.textContent=countText;
  }
  if(bmNoResultEl){
    /* a category with nothing to show gets an explained empty
       state with a way back, never a blank catalogue */
    var showEmpty=!shown;
    bmNoResultEl.hidden=!showEmpty;
    if(showEmpty&&bmNoResultTextEl)
      bmNoResultTextEl.textContent=bmSearchQuery?'搵唔到符合嘅家具':'呢個分類暫時冇物品';
  }
}
(function bmCatalog(){
  BM_TABS.forEach(function(tab){
    var count=bmTabCount(tab);
    var b=document.createElement('button');
    b.type='button';b.textContent=tab+' '+count;
    b.setAttribute('role','tab');
    b.setAttribute('aria-label','建造分類：'+tab+'，共 '+count+' 種');
    b.addEventListener('click',function(){
      bmTab=tab;
      bmRefreshCatalog();bmCatalogEl.scrollTop=0;bmCatalogEl.scrollLeft=0;
      /* tapping a category slides the sheet up to the card row */
      if(bmSheetState==='collapsed')bmSheetSet('half');});
    bmTabsEl.appendChild(b);bmTabBtns[tab]=b;
  });
  if(bmEmptyAllEl)bmEmptyAllEl.addEventListener('click',function(){
    bmTab='全部';bmSearchEl.value='';bmSearchQuery='';bmRefreshCatalog();
    if(bmTabBtns['全部'])bmTabBtns['全部'].focus();
  });
  bmCatalogEntries().forEach(function(entry){
    var kind=entry.kind,spec=BM_KINDS[kind]||{w:1,d:0.5};
    var badge=Math.round(spec.w/BM_CELL)+'×'+Math.round(spec.d/BM_CELL);
    var b=document.createElement('button');
    b.type='button';b.className='bmCatCard';
    b.dataset.kind=kind;b.dataset.cat=entry.cat;
    if(entry.style)b.dataset.style=entry.style;
    b.title=entry.label+' · '+badge+' 格';
    b.setAttribute('aria-label','預覽'+entry.label+'（'+entry.cat+'，'+badge+' 格），拖好位置再撳確認放置');
    b.innerHTML='<span class="bmThumb"><img data-thumb="'+entry.key+'" alt="" style="display:none"></span>'
      +'<span class="bmFav" role="button" tabindex="0" aria-pressed="false">☆</span>'
      +'<span class="bmCname">'+entry.label+'</span>';
    b.addEventListener('click',function(){
      bmKbDeactivate();bmGhostStart(entry.kind,entry.style,entry.label);});
    var favEl=b.querySelector('.bmFav');
    favEl.addEventListener('click',function(e){
      e.stopPropagation();bmToggleFav(entry.key);});
    favEl.addEventListener('keydown',function(e){
      if(e.key==='Enter'||e.key===' '){
        e.preventDefault();e.stopPropagation();bmToggleFav(entry.key);}});
    bmCatalogEl.appendChild(b);
    bmCards.push({el:b,key:entry.key,kind:kind,style:entry.style,
      label:entry.label,cat:entry.cat,favEl:favEl});
  });
  /* 窗 cards come from bmCatalogEntries (7 styles, 窗 tab): window
     is an attachment, not a kind — confirming attaches a window
     (hole + glass pane + sill) to that wall. No layout item of its
     own, catalogue size-lock untouched. */
  bmRefreshCatalog();
})();
/* Catalogue keyboard browsing (desktop): arrow keys move a dashed
   cursor over the visible cards, Enter picks the card (starts its
   ghost), Esc cancels browsing. Entry is only when no ghost and no
   selected piece exist, so the existing arrow-key ghost/item nudge,
   Enter-apply and Esc-deselect shortcuts are unchanged; picking a
   card ends browsing so arrows go back to nudging the ghost.
   Typing in name fields never reaches here (bmTyping guard). */
var bmKbActive=false,bmKbKind=null;
function bmKbVisibleCards(){
  return bmCards.filter(function(c){
    return c.el.style.display!=='none';});
}
function bmKbDeactivate(){
  bmKbActive=false;
  bmCards.forEach(function(c){c.el.classList.remove('bm-kb');});
}
function bmKbFocus(card){
  if(!card)return;
  bmKbActive=true;bmKbKind=card.key;
  bmCards.forEach(function(c){
    c.el.classList.toggle('bm-kb',c===card);});
  card.el.focus({preventScroll:true});
  card.el.scrollIntoView({block:'nearest',inline:'nearest'});
}
function bmKbMove(key){
  var vis=bmKbVisibleCards();
  if(!vis.length)return false;
  var cur=null;
  vis.forEach(function(c){if(c.key===bmKbKind)cur=c;});
  if(!bmKbActive||!cur){
    /* first arrow press enters browsing on the picked card if any,
       otherwise the first visible card; it does not move further */
    var start=vis[0];
    vis.forEach(function(c){
      if(c.key===bmCatalogPick)start=c;});
    bmKbFocus(cur||start);
    return true;
  }
  var idx=vis.indexOf(cur),next=null;
  if(key==='ArrowLeft')next=vis[Math.max(0,idx-1)];
  else if(key==='ArrowRight')
    next=vis[Math.min(vis.length-1,idx+1)];
  else{
    /* up/down: nearest card in the adjacent row (desktop grid /
       expanded sheet), by horizontal distance then row distance */
    var dir=key==='ArrowDown'?1:-1,best=null,bestScore=Infinity;
    vis.forEach(function(c){
      if(c===cur)return;
      var dy=c.el.offsetTop-cur.el.offsetTop;
      if(dir>0?dy<=4:dy>=-4)return;
      var score=Math.abs(c.el.offsetLeft-cur.el.offsetLeft)*4
        +Math.abs(dy);
      if(score<bestScore){bestScore=score;best=c;}
    });
    next=best;
  }
  if(next)bmKbFocus(next);
  return true;
}
/* pointer use outside the catalogue ends keyboard browsing, so a
   mouse/touch selection keeps the arrow-key nudge behaviour */
document.addEventListener('pointerdown',function(e){
  if(bmKbActive&&!(e.target&&e.target.closest
    &&e.target.closest('#bmCatalog')))bmKbDeactivate();
});
var bmThumbCache={},bmThumbRenderer=null,bmThumbScene=null,
    bmThumbCam=null,bmThumbGround=null;
function bmItemThumbnail(entry){
  var kind=entry.kind,key=CREAM_STYLE_VERSION+':'+entry.key;
  if(bmThumbCache[key])return bmThumbCache[key];
  if((kind==='wall'||kind==='door')&&entry.style&&WALL_STYLES[entry.style]&&!wallTexLoaded[entry.style]){wallTexture(entry.style);return '';}
  try{
    if(!bmThumbRenderer){
      bmThumbRenderer=new THREE.WebGLRenderer({antialias:true,alpha:true,
        preserveDrawingBuffer:true});
      bmThumbRenderer.setSize(288,240);
      bmThumbRenderer.outputColorSpace=THREE.SRGBColorSpace;
      bmThumbRenderer.toneMapping=THREE.ACESFilmicToneMapping;
      bmThumbRenderer.toneMappingExposure=1.12;
      bmThumbScene=new THREE.Scene();
      bmThumbScene.add(new THREE.HemisphereLight(0xfff6dd,0xc9d2b8,1.05));
      var dl=new THREE.DirectionalLight(0xfff3d0,2.1);
      dl.position.set(-3,6,4);bmThumbScene.add(dl);
      var fl=new THREE.DirectionalLight(0xffe9c9,0.55);
      fl.position.set(4,3,5);bmThumbScene.add(fl);
      bmThumbGround=new THREE.Mesh(new THREE.CircleGeometry(1,36),
        new THREE.MeshStandardMaterial({color:0xf3e8cd,roughness:0.95}));
      bmThumbGround.rotation.x=-Math.PI/2;bmThumbGround.position.y=-0.012;
      bmThumbScene.add(bmThumbGround);
      bmThumbCam=new THREE.PerspectiveCamera(38,288/240,0.05,60);
    }
    var spec=BM_KINDS[kind]||{w:1,d:0.5};
    var mesh=kind==='window'?bmWindowPreview(entry.style)
      :bmBuildAdded({id:'thumb-'+key,kind:kind,label:entry.label,
      style:entry.style||undefined,
      x:0,z:0,w:spec.w,d:spec.d,rot:0,exist:null,hidden:false},
      {preview:true});
    mesh.position.set(0,0,0);
    /* Front-facing thumbnails (Leo 2027-01-01): most kinds author
       their front at local +z, but seat kinds author the sitter
       facing -z with the backrest at +z, so the shared +z camera
       showed chair/sofa backs. Turn only those kinds half a turn
       for the thumbnail; scene/ghost orientation is untouched. */
    var BM_THUMB_FRONT_FLIP={chair:1,cat_chair:1,sofa:1,armchair:1,bench:1};
    mesh.rotation.y=-0.62+(BM_THUMB_FRONT_FLIP[kind]?Math.PI:0);
    bmThumbScene.add(mesh);
    var bb=new THREE.Box3().setFromObject(mesh);
    var size=new THREE.Vector3(),center=new THREE.Vector3();
    bb.getSize(size);bb.getCenter(center);
    /* Bounding-sphere fit (2026-12-31 mobile catalogue round): the
       old radius*2.35+1.1 framing left small pieces (desk-nook
       props, cups, clocks) tiny in the middle of the card. Fit the
       piece's bounding sphere to the vertical FOV with a 5% margin
       so every kind fills its preview; the sphere bound means no
       kind is cropped at this camera angle. */
    var radius=Math.max(0.5*Math.sqrt(size.x*size.x+size.y*size.y
      +size.z*size.z),0.09);
    bmThumbGround.scale.setScalar(Math.max(size.x,size.z)*0.62+0.12);
    var dist=radius/Math.sin(19*Math.PI/180)*1.02;
    bmThumbCam.position.set(center.x+dist*0.52,center.y+dist*0.55,
      center.z+dist*0.85);
    bmThumbCam.lookAt(center.x,center.y*0.92,center.z);
    bmThumbRenderer.render(bmThumbScene,bmThumbCam);
    var url=bmThumbRenderer.domElement.toDataURL('image/png');
    bmThumbScene.remove(mesh);
    mesh.traverse(function(n){
      if(n.geometry&&!(n.geometry.userData
        &&n.geometry.userData.officeShared))n.geometry.dispose();
    });
    bmThumbCache[key]=url;
    if(kind==='toilet')bmToiletThumbAsset=library.key({kind:'toilet',w:0.5,d:1,label:'馬桶',exist:null});
    return url;
  }catch(e){return '';}
}
var bmToiletThumbAsset='procedural';
function bmRefreshToiletPreviews(){
  if(!bmThumbCache||!bmOpen)return;
  var item={kind:'toilet',w:0.5,d:1,label:'馬桶',exist:null,hidden:false};
  var asset=library.key(item);
  if(asset===bmToiletThumbAsset)return;
  bmToiletThumbAsset=asset;
  delete bmThumbCache[CREAM_STYLE_VERSION+':toilet'];
  var entry=bmCatalogEntries().find(function(e){return e.kind==='toilet';});
  if(entry){
    var url=bmItemThumbnail(entry);
    if(url)bmCatalogEl.querySelectorAll('img[data-thumb="toilet"]').forEach(function(img){
      img.src=url;img.style.display='';
    });
  }
  // Keep an already-active ghost at exactly its existing coordinates and
  // orientation while swapping its silhouette for the loaded asset.
  if(asset!=='procedural'&&bmGhost&&bmGhost.kind==='toilet'){
    var model=library.model(item);
    if(model){
      var ghost=bmGhost, group=ghost.group;
      group.children.slice().forEach(function(c){
        if(!c.isLineLoop)group.remove(c);
      });
      ghost.mats.forEach(function(m){m.dispose();});
      group.add(model);
      ghost.mats=bmGhostMaterials(model);
      bmGhostRefresh();
    }
  }
}
var bmThumbsQueued=false;
function bmEnsureThumbs(){
  bmRefreshToiletPreviews();
  /* one thumbnail per tick so entering build mode never freezes.
     A kind whose render throws is retried once at the end of the
     queue (a transient WebGL hiccup must not leave a permanently
     blank card); kinds still missing after that stay uncached and
     are named by __officeCatalogThumbs().missing. */
  if(bmThumbsQueued)return Object.keys(bmThumbCache).length;
  var pending=bmCatalogEntries().filter(function(e){
    return !bmThumbCache[CREAM_STYLE_VERSION+':'+e.key];});
  if(!pending.length)return Object.keys(bmThumbCache).length;
  bmThumbsQueued=true;
  var attempts={};
  (function next(){
    var entry=pending.shift();
    if(!entry){bmThumbsQueued=false;return;}
    var url=bmItemThumbnail(entry);
    if(url)bmCatalogEl.querySelectorAll('img[data-thumb="'+entry.key+'"]')
      .forEach(function(img){img.src=url;img.style.display='';});
    else if((entry.kind==='wall'||entry.kind==='door')&&entry.style&&!wallTexLoaded[entry.style]&&(attempts[entry.key]=(attempts[entry.key]||0)+1)<40){pending.push(entry);setTimeout(next,120);return;}
    else if(!attempts[entry.key]){attempts[entry.key]=1;pending.push(entry);}
    setTimeout(next,0);
  })();
  return Object.keys(bmThumbCache).length;
}
window.__officeCatalogThumbs=function(){
  var entries=bmCatalogEntries();
  return{count:Object.keys(bmThumbCache).length,total:entries.length,
    missing:entries.filter(function(e){return !bmThumbCache[CREAM_STYLE_VERSION+':'+e.key];})
      .map(function(e){return e.key;}),
    queued:bmThumbsQueued,tab:bmTab,cards:bmCards.length};
};
function bmSelected(){
  return bmItems.find(function(i){return i.id===bmSelectedId;})||null;
}
/* Save-button state machine (2026-12-30 dirty-indicator round):
   idle / saving / saved, layered over bmDirty. bmDirty itself is
   unchanged — set by bmMarkDirty at the existing edit points
   (place/move/rotate/delete/rename/reset/delete-all), recomputed
   against bmSavedSnapshot on undo/redo, cleared only by a
   successful save or scene apply. Selection, camera and catalogue
   tabs never touch it. This layer only renders that state on
   the 套用場景 button (dot via body.bm-dirty in CSS, label/title
   here) so desktop, tablet and the phone icon button agree. */
var bmSaveState='idle',bmSaveStateT=0,bmSaveCloseT=0;
function bmSyncSaveBtn(){
  var btn=bmHud.querySelector('#bmSave');if(!btn)return;
  /* a fresh edit during the 已儲存 flash wins immediately */
  if(bmDirty&&bmSaveState==='saved')bmSaveState='idle';
  btn.dataset.state=bmSaveState;
  btn.setAttribute('aria-busy',bmSaveState==='saving'?'true':'false');
  var label=bmSaveState==='saving'?'儲存緊…'
    :bmSaveState==='saved'?'✓ 已儲存'
    :bmDirty?'套用場景（有未儲存變更）':'套用場景';
  btn.setAttribute('aria-label',label);btn.title=label;
  /* phone icon button hides this text (font-size:0, glyph via
     ::before keyed on data-state); wider layouts read it directly */
  btn.textContent=bmSaveState==='saving'?'儲存緊…'
    :bmSaveState==='saved'?'✓ 已儲存':'套用場景';
}
function bmSetSaveState(state){
  bmSaveState=state;clearTimeout(bmSaveStateT);
  if(state==='saved')bmSaveStateT=setTimeout(function(){
    if(bmSaveState==='saved'){bmSaveState='idle';bmSyncSaveBtn();}
  },1600);
  bmSyncSaveBtn();
}
function bmMarkDirty(){
  bmDirty=true;
  clearTimeout(bmSaveCloseT); /* editing again cancels the pending exit */
  bmUpdateSaveLine();
}
function bmUpdateSaveLine(msg){
  document.body.classList.toggle('bm-dirty',!!bmDirty);
  bmSyncSaveBtn();
  var text=msg;
  if(!text){
    var sceneName=typeof officeSceneName==='function'?officeSceneName():'';
    if(bmDirty)text='未儲存';
    else if(bmSavedAt){
      var d=new Date(bmSavedAt);
      text=(sceneName?sceneName+' · ':'')
        +'已儲存 '+pad2(d.getHours())+':'+pad2(d.getMinutes());
    }else text=sceneName;
  }
  if(bmSaveLineEl)bmSaveLineEl.textContent=text;
  var live=bmHud.querySelector('#bmSaveLive');
  if(live&&live.textContent!==text)live.textContent=text;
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
  if(bmGhost)bmSelectedId=null;
  bmApplyToScene();bmRenderSel();if(bmGhost)bmGhostRefresh();bmUpdateSaveLine();bmSyncHistoryBtns();
  if(typeof charLayoutChangedSoon==='function')charLayoutChangedSoon();
}
function bmUndo(){
  if(!bmUndoStack.length)return;
  bmRedoStack.push(bmStateSnap());
  bmRestoreSnap(bmUndoStack.pop());
  bmToast('已復原');
}
function bmRedo(){
  if(!bmRedoStack.length)return;
  bmUndoStack.push(bmStateSnap());
  bmRestoreSnap(bmRedoStack.pop());
  bmToast('已重做');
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
    if((item.kind==='door'&&item.wallId===o.id)
      ||(o.kind==='door'&&o.wallId===item.id))return;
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
  /* step named in every label: one grid cell is BM_CELL (0.5m) —
     the same step the arrow keys use (Shift = half-cell 0.25m) */
  var step='一格（0.5 米）';
  return '<span class="bmNudge" role="group" aria-label="'+prefix+'逐格微調，每次移'+step+'">'
    +'<button type="button" class="bmDirUp" '+attr+'="'+nd.up+'" aria-label="'+prefix+'向上移'+step+'" title="'+prefix+'向上移'+step+'">↑</button>'
    +'<button type="button" class="bmDirLeft" '+attr+'="'+nd.left+'" aria-label="'+prefix+'向左移'+step+'" title="'+prefix+'向左移'+step+'">←</button>'
    +'<span class="bmDirMid" aria-hidden="true"></span>'
    +'<button type="button" class="bmDirRight" '+attr+'="'+nd.right+'" aria-label="'+prefix+'向右移'+step+'" title="'+prefix+'向右移'+step+'">→</button>'
    +'<button type="button" class="bmDirDown" '+attr+'="'+nd.down+'" aria-label="'+prefix+'向下移'+step+'" title="'+prefix+'向下移'+step+'">↓</button>'
    +'</span>';
}
function bmRenderSel(){
  document.body.classList.toggle('bm-sel-active',
    !!(bmGhost||bmSelected()));
  var nd=bmNudgeDirs();
  if(bmGhost){
    var g=bmGhost;
    bmSelEl.innerHTML=bmSelToggleHtml()
      +'<span class="bmClusterLabel bmSelHint bmGhostHint"></span>'
      +'<div class="bmCluster">'
      +bmNudgeHtml('data-gnudge',nd,'預覽')
      +'<div class="bmClusterActions">'
      +'<button type="button" data-act="grot" aria-label="旋轉預覽九十度" title="旋轉90°"><span aria-hidden="true">⟳</span><span class="bmBtnText"> 旋轉90°</span></button>'
      +'<button type="button" class="bmRepeat" data-act="grepeat" aria-pressed="'+bmRepeatPlacement+'" aria-label="連續放置">'+(bmRepeatPlacement?'連續 ✓':'單次')+'</button>'
      +'<button type="button" data-act="gconfirm" class="bmConfirm" aria-label="確認放置" title="確認放置"><span aria-hidden="true">✓</span><span class="bmBtnText"> 確認放置</span></button>'
      +'<button type="button" data-act="gcancel" class="bmDel" aria-label="取消放置" title="取消"><span aria-hidden="true">✕</span><span class="bmBtnText"> 取消</span></button>'
      +'</div></div>'
      +'</div>'
      +'<span class="bmReason" id="bmGhostReason" role="status"></span>';
    bmSelEl.querySelector('.bmGhostHint').textContent=g.label||bmKindSpec(g.kind).label;
    bmSelEl.querySelectorAll('button[data-act]').forEach(function(b){
      b.addEventListener('click',function(){
        if(b.dataset.act==='grot')bmGhostRotate();
        else if(b.dataset.act==='gconfirm')bmGhostConfirm();
        else if(b.dataset.act==='grepeat'){bmRepeatPlacement=!bmRepeatPlacement;b.setAttribute('aria-pressed',String(bmRepeatPlacement));b.textContent=bmRepeatPlacement?'連續 ✓':'單次';bmGhostReasonSync();}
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
    +'<button type="button" data-act="rot" aria-label="旋轉九十度" title="旋轉90°（R / Q）"><span aria-hidden="true">⟳</span><span class="bmBtnText"> 旋轉90°</span></button>'
    /* legacy room pieces cannot be duplicated into new rooms */
    +(item.kind==='room'?''
      :'<button type="button" data-act="dup" aria-label="複製呢件物件" title="複製"><span aria-hidden="true">⧉</span><span class="bmBtnText"> 複製</span></button>')
    +'<button type="button" data-act="del" class="bmDel" aria-label="刪除呢件物件" title="刪除"><span aria-hidden="true">🗑</span><span class="bmBtnText"> 刪除</span></button>'
    +'</div></div>'
    +fiOwnerRowHtml(item)
    +(typeof USABLE_KINDS!=='undefined'&&USABLE_KINDS[item.kind]?'<button type="button" class="bmRouteBtn" data-act="route" title="檢查 Bot 能否行到呢件家具">路線檢查</button>':'')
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
  fiWireOwnerRow(bmSelEl,item);
  bmSelEl.querySelectorAll('button[data-nudge]').forEach(function(b){
    b.addEventListener('click',function(){
      var p=b.dataset.nudge.split(',');
      bmNudge(Number(p[0]),Number(p[1]));
      /* a successful nudge re-renders this bar, which would drop
         keyboard focus to <body> and break repeated Enter/Space
         nudging — put focus back on the same direction button
         (a blocked nudge keeps the same node, so this is a no-op) */
      var again=bmSelEl.querySelector(
        'button[data-nudge="'+b.dataset.nudge+'"]');
      if(again&&again.focus)again.focus({preventScroll:true});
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
    el.textContent=reason?('⚠ '+reason):(bmRepeatPlacement?'✓ 可以放 · 連續放置':'✓ 可以放 · 單次放置');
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
  /* drag parity: a room carries its contents, so the whole group
     must not end up overlapping more than it already did */
  var startOverlap=bmGroupOverlapCount(item,carried);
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
  if(!reason&&carried.length
    &&bmGroupOverlapCount(item,carried)>startOverlap)
    reason='重疊';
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
    /* a door lives inside its wall opening — meant to overlap */
    if((item.kind==='door'&&item.wallId===o.id)||(o.kind==='door'&&o.wallId===item.id))return;
    if(!bmRectOverlap(item,o))return;
    /* 90° corner joints: two walls meeting at an edge corner overlap by a
       0.25x0.25 square — allow that, block anything bigger */
    if(BM_FINE[item.kind]&&BM_FINE[o.kind]&&bmOverlapArea(item,o)<=0.12)return;
    n++;
  });
  return n;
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
var bmToastEl=null,bmToastT=0;
function bmToast(msg){
  if(!bmToastEl)bmToastEl=document.getElementById('bmToast');
  if(!bmToastEl){bmToastEl=document.createElement('div');bmToastEl.id='bmToast';
    bmToastEl.setAttribute('role','status');
    bmToastEl.setAttribute('aria-live','polite');
    bmToastEl.setAttribute('aria-atomic','true');
    document.body.appendChild(bmToastEl);}
  /* clear first so a repeated message is re-announced by aria-live */
  bmToastEl.textContent='';
  requestAnimationFrame(function(){bmToastEl.textContent=msg;});
  bmToastEl.classList.add('show');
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
    if(isWallKind(item.kind)&&attachmentsOf(item).length){
      /* attached door digs its A* gap; window sill keeps blocking.
         Segments derive from the same panels that render. */
      worldColliders(item).forEach(function(c){
        add(c.id,c.x,c.z,c.w,c.d,c.rot);});
      return;
    }
    if(item.kind!=='room'){add(item.id,item.x,item.z,item.w,item.d,item.rot);return;}
    var gaps=item.exist==='ceoRoom'?[['south',-4.5*item.w/12.7,1.6]]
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
  // Runtime-only reserved chair movement corridor. Keep the saved chair
  // collider as a conservative parking/exit reservation; no build edits.
  if(typeof staffDockReservations!=='undefined'&&!bmOpen)
    for(const r of Object.values(staffDockReservations))list.push(r.dock.sweep);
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
/* Spawn rescue (Leo 2027-01-01 Vivy「起始位置卡住」): a fixed start
   point is not validated against the live scene, so a layout edit
   can strand a standing character inside furniture or in a walled
   pocket whose door gap is sealed on the 0.5m A* grid (Vivy's old
   start sat in the men's toilet; every planNext path failed and she
   idled there forever). On every layout apply/change, a standing,
   uncommanded character whose reachable area is a pocket (or who
   is inside a collider) is moved to the nearest clear cell with a
   genuinely open reachable area. Sitting characters are never
   moved — a seat inside its chair/desk footprint is legitimate. */
var CHAR_SPAWN_MIN_CELLS=80; /* 80 x 0.25m2 = 20m2 of open floor */
function charReachableCount(blocked,bounds,cx,cz,cap){
  var cols=bounds.cols,rows=bounds.rows;
  if(cx<0||cz<0||cx>=cols||cz>=rows||blocked[cz*cols+cx])return 0;
  var seen=new Uint8Array(cols*rows),stack=[cz*cols+cx],n=0;
  seen[cz*cols+cx]=1;
  while(stack.length&&n<cap){
    var cur=stack.pop();n++;
    var x=cur%cols,z=Math.floor(cur/cols);
    for(var dz=-1;dz<=1;dz++)for(var dx=-1;dx<=1;dx++){
      if(!dx&&!dz)continue;
      var nx=x+dx,nz=z+dz;
      if(nx<0||nz<0||nx>=cols||nz>=rows)continue;
      var ni=nz*cols+nx;
      if(seen[ni]||blocked[ni])continue;
      if(dx&&dz&&(blocked[z*cols+nx]||blocked[nz*cols+x]))
        continue; /* same no-corner-cutting rule as A* */
      seen[ni]=1;stack.push(ni);
    }
  }
  return n;
}
function charSpawnRescue(a){
  if(a.sitting||a.seatAnim)return false;
  var colliders=bmColliders();
  var x=a.g.position.x,z=a.g.position.z;
  var bounds=charGridBounds(colliders,[x,z],[x,z]);
  var blocked=charBlockedGrid(colliders,bounds);
  function cellOf(px,pz){
    return{x:Math.floor((px-bounds.minX)/BM_CELL),
      z:Math.floor((pz-bounds.minZ)/BM_CELL)};
  }
  var inside=colliders.some(function(c){
    return bmPointInRect(x,z,c,CHAR_R);});
  var here=cellOf(x,z);
  if(!inside&&charReachableCount(blocked,bounds,here.x,here.z,
      CHAR_SPAWN_MIN_CELLS)>=CHAR_SPAWN_MIN_CELLS)
    return false; /* start is walkable: leave them exactly there */
  /* nearest clear, open cell to where they stand (deterministic:
     candidates sorted by distance, then z, then x) */
  var cands=[];
  for(var cz=0;cz<bounds.rows;cz++)for(var cx=0;cx<bounds.cols;cx++){
    if(blocked[cz*bounds.cols+cx])continue;
    var px=bounds.minX+(cx+0.5)*BM_CELL;
    var pz=bounds.minZ+(cz+0.5)*BM_CELL;
    var dist=Math.hypot(px-x,pz-z);
    if(dist>16)continue;
    cands.push({cx:cx,cz:cz,x:px,z:pz,dist:dist});
  }
  cands.sort(function(p,q){
    return p.dist-q.dist||p.z-q.z||p.x-q.x;});
  for(var i=0;i<cands.length;i++){
    var c=cands[i];
    if(Math.abs(c.x)>40||c.z>40||c.z<islandZmin(c.x)+0.9)continue;
    /* clearance beyond the grid cell: not hugging a wall/furniture */
    var clear=true;
    for(var j=0;j<colliders.length;j++)
      if(bmPointInRect(c.x,c.z,colliders[j],CHAR_R+0.2)){
        clear=false;break;}
    if(!clear)continue;
    if(charReachableCount(blocked,bounds,c.cx,c.cz,
        CHAR_SPAWN_MIN_CELLS)<CHAR_SPAWN_MIN_CELLS)continue;
    a.g.position.x=c.x;a.g.position.z=c.z;
    a.queue=[];a.plan=null;a.using=null;a.doorStepAside=null;
    return true;
  }
  return false; /* nowhere open within 16m: leave, never teleport blind */
}
function charLegPath(from,to,blockedBase,bounds,routeSeed,strict=false){
  var cols=bounds.cols,rows=bounds.rows;
  function cellOf(pt){
    return{x:Math.max(0,Math.min(cols-1,Math.floor((pt[0]-bounds.minX)/BM_CELL))),
           z:Math.max(0,Math.min(rows-1,Math.floor((pt[1]-bounds.minZ)/BM_CELL)))};
  }
  function centre(cx,cz){
    return[bounds.minX+(cx+0.5)*BM_CELL,bounds.minZ+(cz+0.5)*BM_CELL];
  }
  var blocked=new Uint8Array(blockedBase);
  if(!strict)[from,to].forEach(function(pt){
    var c0=cellOf(pt);
    for(var cz=Math.max(0,c0.z-2);cz<=Math.min(rows-1,c0.z+2);cz++)
      for(var cx=Math.max(0,c0.x-2);cx<=Math.min(cols-1,c0.x+2);cx++){
        var c=centre(cx,cz);
        if(Math.hypot(c[0]-pt[0],c[1]-pt[1])<0.55)blocked[cz*cols+cx]=0;
      }
  });
  var start=cellOf(from),goal=cellOf(to);
  if(strict&&(blocked[start.z*cols+start.x]||blocked[goal.z*cols+goal.x]))return null;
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
      var ng=(gs[cur]||0)+dir[2]
        +(routeSeed?routeJitter(routeSeed,ni):0);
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
    a.routeSeed=(a.routeSeed||0)+1;
    var leg=charLegPath(cur,pt,blockedBase,bounds,a.routeSeed);
    if(!leg){ok=false;return;}
    path=path.concat(leg);
    cur=pt;
  });
  if(!ok){a.queue=[];return false;}
  var filtered=path.filter(function(pt,i){
    if(!i)return Math.hypot(pt[0]-from[0],pt[1]-from[1])>0.04;
    var prev=path[i-1];
    return Math.hypot(pt[0]-prev[0],pt[1]-prev[1])>0.04;
  });
  /* crossing a doorway splices in the stop / reach / open / pass /
     close interaction for that door (see door system above) */
  a.queue=doorPlanInsert([from].concat(filtered),colliders,a).slice(1);
  return true;
}
function bmCheckRoute(item){
  bmClearRoute();
  var colliders=bmColliders(),results=[];
  ['ceo','coo','vivy'].forEach(function(who,index){
    var a=actorOf(who);if(!a||!a.g)return;
    var from=[a.g.position.x,a.g.position.z],spot=spotForItem(item,who,0);
    var to=spot.approach||[spot.x,spot.z];
    if(Math.abs(to[0])>41||Math.abs(to[1])>41){results.push(who.toUpperCase()+': 超出尋路範圍');return;}
    var bounds=charGridBounds(colliders,from,to),blocked=charBlockedGrid(colliders,bounds);
    var x=Math.floor((to[0]-bounds.minX)/BM_CELL),z=Math.floor((to[1]-bounds.minZ)/BM_CELL);
    var free=x>=0&&z>=0&&x<bounds.cols&&z<bounds.rows&&!blocked[z*bounds.cols+x];
    var path=free&&charLegPath(from,to,blocked,bounds,0);
    results.push(who.toUpperCase()+': '+(path?'可到達':'通道受阻'));
    if(path){var pts=[from].concat(path).map(function(pt){return new THREE.Vector3(pt[0],bmGroundY(pt[0],pt[1])+0.13+index*0.04,pt[1]);});
      var geo=new THREE.BufferGeometry().setFromPoints(pts),mat=new THREE.LineDashedMaterial({color:[0xe8a83c,0x3286c7,0xc84e91][index],dashSize:0.35,gapSize:0.14,depthTest:false});
      var line=new THREE.Line(geo,mat);line.computeLineDistances();line.renderOrder=10;bmRouteGroup.add(line);}

  });
  bmToast(results.join(' · '));
}
function bmSelAction(act){
  var item=bmSelected();if(!item)return;
  if(act==='route'){bmCheckRoute(item);return;}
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
    bmGhostStart(item.kind,item.style,item.label,item);
    return;
  }else if(act==='del'){
    bmPushHistory(before);
    if(item.kind==='door'&&item.wallId){
      /* deleting the leaf detaches it: wall hole closes （補牆） */
      bmItems.forEach(function(i){
        if(i.id===item.wallId)i.attachments=
          detachOpening(i,item.attachId).attachments;});
    }
    if(item.exist)item.hidden=true;
    else bmItems=bmItems.filter(function(i){return i.id!==item.id;});
    /* wall gone/hidden: attached leaves go too, never floating */
    bmItems=syncDoorItems(bmItems);
    bmSelectedId=null;
    bmMarkDirty();bmApplyToScene();bmRenderSel();
    bmToast('已刪除');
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
  if(act==='rot'||act==='rot-')bmToast('已旋轉');
}
/* ---------- ghost placement (mobile-first) --------------------------
   Tapping a catalog card shows a translucent preview only. Dragging
   the preview itself moves it; dragging empty background orbits the
   camera (two fingers pan / pinch-zoom / twist-orbit), so the view can
   change mid-placement without moving the ghost. The reason line
   says why a spot is invalid, and nothing is placed until 確認放置
   is tapped. Continuous mode keeps the same preview after confirm.
   取消 / ESC / same card ends the preview, nothing else added. */
var bmGhost=null,bmGhostDrag=null;
/* Continuous placement is on by default; a player can switch to one-shot. */
var bmRepeatPlacement=true;
function bmGhostNext(g){
  if(!bmRepeatPlacement){bmGhostEnd();return false;}
  g.lastSnap=null;
  if(g.kind==='door'||g.kind==='window'){
    g.doorWall=null;bmGhostRefresh();return true;
  }
  if(!bmIsDesktop()){
    /* Touch has no hover: move the preview to a nearby free cell, never
       auto-place. A bounded search avoids a large scan on dense maps. */
    var ox=g.x,oz=g.z,found=false;
    for(var r=1;r<=8&&!found;r++)for(var dx=-r;dx<=r&&!found;dx++){
      var dz=r-Math.abs(dx),zs=dz?[dz,-dz]:[0];
      for(var j=0;j<zs.length;j++){
        var t={kind:g.kind,x:bmSnapFor(g,ox+dx*BM_CELL),z:bmSnapFor(g,oz+zs[j]*BM_CELL),w:g.w,d:g.d,rot:g.rot};
        if(!bmPlacementReason(t)){g.x=t.x;g.z=t.z;found=true;break;}
      }
    }
  }
  bmGhostRefresh();return true;
}
function bmGhostRefresh(){
  var g=bmGhost;if(!g)return;
  var t={kind:g.kind,w:g.w,d:g.d,rot:g.rot,x:g.x,z:g.z};
  bmClampCentre(t);g.x=t.x;g.z=t.z;
  if(g.kind==='door'||g.kind==='window'){
    g.reason=g.doorWall?'':'撳幅牆';
    g.ok=!g.reason;
    if(g.doorWall){g.x=g.doorWall.x;g.z=g.doorWall.z;g.rot=g.doorWall.rot||0;}
  }else{
    g.reason=bmPlacementReason(t);
    if(!g.reason&&g.lastPlaced&&g.x===g.lastPlaced.x&&g.z===g.lastPlaced.z&&g.rot===g.lastPlaced.rot)g.reason='移去另一個位置';
    g.ok=!g.reason;
  }
  g.group.position.set(g.x,bmItemY(t),g.z);
  /* ghost shows the facing the placed piece will render with:
     a seat ghost beside a desk/table previews turned to face it,
     exactly as seatYawOf will draw it once placed */
  g.group.rotation.y=g.rot*Math.PI/180
    +seatYawOf({id:'ghost',kind:g.kind,label:'',x:g.x,z:g.z,
      w:g.w,d:g.d,rot:g.rot,exist:null,hidden:false});
  g.mats.forEach(function(m){if(m.color)m.color.setHex(g.ok?m.userData.orig:0xff8080);});
  if(g.outlineMat){g.outlineMat.color.setHex(g.ok?0x7a8b5f:0xc0392b);
    g.outlineMat.dashSize=g.ok?100:0.18;g.outlineMat.gapSize=g.ok?0:0.12;
    g.outlineMat.needsUpdate=true;}
  bmGhostReasonSync();
}
window.__bmGhost=function(){
  if(!bmGhost)return null;
  return{kind:bmGhost.kind,style:bmGhost.style||null,
      x:bmGhost.x,z:bmGhost.z,rot:bmGhost.rot,
    ok:bmGhost.ok,reason:bmGhost.reason||''};
};
/* Single-piece magnetic alignment. Grid remains default; only snap to a
   nearby same-kind edge/centre if the proposed footprint is valid. */
function bmAlignGhost(g,x,z){
  if(isGroundKind(g.kind)||BM_FINE[g.kind]||BM_NONSOLID[g.kind]||g.kind==='door'||g.kind==='window')return null;
  if((g.rot||0)%90)return null;
  var swap=Math.abs((g.rot||0)%180)===90,hw=(swap?g.d:g.w)/2,hd=(swap?g.w:g.d)/2;
  var best=null,delta=0.3;
  bmItems.forEach(function(o){
    if(o.hidden||o.kind!==g.kind||(o.rot||0)%90||Math.hypot(o.x-x,o.z-z)>Math.max(g.w,g.d,o.w,o.d)*2+1)return;
    var os=Math.abs((o.rot||0)%180)===90,ow=(os?o.d:o.w)/2,od=(os?o.w:o.d)/2;
    var candidates=[[o.x,z],[x,o.z],[o.x-hw-ow,z],[o.x+hw+ow,z],[x,o.z-hd-od],[x,o.z+hd+od]];
    candidates.forEach(function(c){
      var dist=Math.hypot(c[0]-x,c[1]-z);
      if(dist<0.001||dist>=delta)return;
      var t={kind:g.kind,x:c[0],z:c[1],w:g.w,d:g.d,rot:g.rot};
      if(!bmPlacementReason(t)){best={x:c[0],z:c[1]};delta=dist;}
    });
  });
  return best;
}
function bmGhostMoveAt(fx,fz){
  var g=bmGhost;if(!g)return;
  var t={kind:g.kind,w:g.w,d:g.d,rot:g.rot};
  var x=bmSnapFor(t,fx),z=bmSnapFor(t,fz);
  if(BM_FINE[g.kind]&&g.kind!=='door'&&g.kind!=='window'){
    var an=bmStructAnchor(t,fx,fz);
    if(an){x=an.x;z=an.z;if(!g.manualRot)g.rot=an.rot;}
  }
  var snapKey=x+'|'+z+'|'+g.rot;
  if(g.lastSnap===snapKey)return;g.lastSnap=snapKey;
  var aligned=bmAlignGhost(g,x,z);if(aligned){x=aligned.x;z=aligned.z;}
  if(g.x===x&&g.z===z&&g.lastRot===g.rot)return;
  g.x=x;g.z=z;g.lastRot=g.rot;bmGhostRefresh();
}
function bmGhostRotate(dir){
  var g=bmGhost;if(!g)return;
  g.rot=(g.rot+(dir||90)+360)%360;g.manualRot=true;g.lastSnap=null;bmGhostRefresh();bmToast('已旋轉');
}
function bmGhostEnd(){
  if(!bmGhost)return;
  scene.remove(bmGhost.group);
  bmGhost.mats.forEach(function(m){m.dispose();});
  if(bmGhost.outlineMat)bmGhost.outlineMat.dispose();
  if(bmGhost.outlineGeo)bmGhost.outlineGeo.dispose();
  bmGhost=null;bmGhostDrag=null;
  bmCatalogPick=null;bmRefreshCatalog();
  if(bmOpen)bmRenderSel();
}
function bmKindSpec(kind){
  return BM_KINDS[kind]||{label:'窗',w:1,d:0.5,cat:'窗'};}
/* Window ghost/thumbnail mesh: glass pane + style frame + sill,
   same 1.0x1.2 opening at sill 0.9 as WINDOW_DEFAULT. */
function bmWindowPreview(style){
  var group=new THREE.Group(),frame=doorWindowFrame(style);
  box(group,1,1.2,0.08,0xf6efdd,0,1.5,0,{rough:0.25}); /* cream glass pane */
  [-1,1].forEach(function(sx){
    box(group,0.08,1.28,0.12,frame,sx*0.46,1.5,0,
      {metal:0.35,rough:0.35});});
  box(group,1,0.08,0.12,frame,0,2.12,0,{metal:0.35,rough:0.35});
  box(group,1,0.08,0.14,frame,0,0.88,0,{metal:0.35,rough:0.35});
  return group;}
function bmGhostMaterials(group){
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
    return mats;
}
function bmGhostStart(kind,style,label,source){
  if(bmGhost&&bmGhost.kind===kind
    &&(bmGhost.style||null)===(style||null)){bmGhostEnd();return;}
  if(bmGhost)bmGhostEnd();
  bmSelectedId=null;bmSyncSelection();
  var spec=source?{...bmKindSpec(kind),w:source.w,d:source.d}:bmKindSpec(kind);
  var group;
  if(kind==='window'){
    group=bmWindowPreview(style);
  }else group=bmBuildAdded({id:'ghost',kind:kind,
    label:label||spec.label,style:style||undefined,x:0,z:0,
    w:spec.w,d:spec.d,rot:0,exist:null,hidden:false},{preview:true});
  var mats=bmGhostMaterials(group);
  /* footprint outline: solid line = valid, dashed = invalid, so the
     state reads without relying on colour alone. Sized to the item
     footprint; the item itself does not move or resize. */
  var ow2=spec.w/2+0.04,od2=spec.d/2+0.04;
  var outlineGeo=new THREE.BufferGeometry().setFromPoints([
    new THREE.Vector3(-ow2,0.06,-od2),new THREE.Vector3(ow2,0.06,-od2),
    new THREE.Vector3(ow2,0.06,od2),new THREE.Vector3(-ow2,0.06,od2)]);
  var outlineMat=new THREE.LineDashedMaterial({color:0x7a8b5f,
    dashSize:0.18,gapSize:0.12,transparent:true,opacity:0.95,depthTest:false});
  var outline=new THREE.LineLoop(outlineGeo,outlineMat);
  outline.computeLineDistances();outline.renderOrder=9;group.add(outline);
  scene.add(group);
  bmGhost={kind:kind,style:style||null,label:label||spec.label,
    w:spec.w,d:spec.d,rot:source?(source.rot||0):0,manualRot:!!source,outlineMat:outlineMat,outlineGeo:outlineGeo,
    x:source?source.x:controls.target.x,z:source?source.z:controls.target.z,group:group,mats:mats,
    ok:false,reason:'',doorWall:null};
  bmCatalogPick=style?kind+':'+style:kind;bmRefreshCatalog();
  bmCatSetOpen(false); /* drawer shrinks after picking a card */
  bmSelCollapsed=false;
  bmGhostMoveAt(bmGhost.x,bmGhost.z);
  bmRenderSel();
}
function bmGhostConfirm(){
  var g=bmGhost;if(!g)return;
  if(g.kind==='door'||g.kind==='window'){
    var wall=g.doorWall;
    if(!wall){bmToast('撳幅牆');return;}
    var isWin=g.kind==='window';
    var attId='att-'+Date.now().toString(36)+'-'+Math.floor(Math.random()*9999);
    var att=isWin?{id:attId,type:'window',
        style:WALL_STYLES[g.style]?g.style:'fixed_glass',along:0}
      :{id:attId,type:'door',
        style:WALL_STYLES[g.style]?g.style:'double_glass',along:0};
    var attached;
    try{attached=attachOpening(wall,att);}
    catch(e){bmToast(isWin?'呢度裝唔到窗':'呢度裝唔到門');return;}
    bmPushHistory();
    /* wall keeps its kind/style; hole is derived from attachments */
    wall.attachments=attached.attachments;
    if(!isWin){
      var door=doorItemFor(wall,attachmentsOf(wall)
        .find(function(a){return a.id===attId;}),
        'add-'+Date.now().toString(36)+'-'+Math.floor(Math.random()*9999));
      bmItems.push(door);
    }
    bmNoteRecent(g.style?g.kind+':'+g.style:g.kind);
    bmRefreshCatalog();
    bmMarkDirty();bmApplyToScene();bmSpawnFlash(wall);
    if(!bmGhostNext(g)){bmSelectedId=wall.id;bmSyncSelection();bmRenderSel();}
    bmToast(bmGhost?'已放置 · 可繼續放置':'已放置');
    return;
  }
  var item={id:'add-'+Date.now().toString(36)+'-'+Math.floor(Math.random()*9999),
    kind:g.kind,label:g.label||BM_KINDS[g.kind].label,x:g.x,z:g.z,
    w:g.w,d:g.d,rot:g.rot,exist:null,hidden:false};
  if(g.style)item.style=g.style;
  var reason=bmPlacementReason(item);
  if(!reason&&g.lastPlaced&&g.x===g.lastPlaced.x&&g.z===g.lastPlaced.z&&g.rot===g.lastPlaced.rot)reason='移去另一個位置';
  if(reason){ /* stay in preview so the user can drag to a valid spot */
    g.reason=reason;g.ok=false;bmGhostRefresh();bmToast(reason);
    return;
  }
  bmPushHistory();
  bmItems.push(item);
  bmNoteRecent(g.style?g.kind+':'+g.style:g.kind);bmRefreshCatalog();
  bmMarkDirty();bmApplyToScene();bmSpawnFlash(item);
  g.lastPlaced={x:g.x,z:g.z,rot:g.rot};
  if(!bmGhostNext(g)){bmSelectedId=item.id;bmSyncSelection();bmRenderSel();}
  bmToast(bmGhost?'已放置 · 可繼續放置':'已放置');
}
/* expanding highlight ring at a freshly spawned / duplicated piece */
var bmSpawnRing=null,bmSpawnUntil=0;
function bmSpawnFlash(item){
  if(!bmSpawnRing){
    bmSpawnRing=new THREE.Mesh(new THREE.RingGeometry(0.82,1,40),
      new THREE.MeshBasicMaterial({color:0xe3b57e,transparent:true,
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
/* Pick candidates in ray order, one per item. Hidden items and
   faded near-walls are excluded: a faded wall is see-through
   indoors and must not swallow the press meant for the floor
   behind it (nor block that floor under the rule below). */
function bmPickCandidates(hits){
  var cands=[],seen={};
  for(var i=0;i<hits.length;i++){
    var node=hits[i].object;
    while(node&&!node.userData.bmItemId)node=node.parent;
    if(!node||seen[node.userData.bmItemId])continue;
    var item=bmItems.find(function(it){return it.id===node.userData.bmItemId;});
    if(!item||item.hidden)continue;
    seen[item.id]=true;
    if((item.kind==='wall')
      &&nearWallUnits.some(function(u){
        return u.id===item.id&&u.cur<0.5;}))continue;
    cands.push({item:item,point:hits[i].point});
  }
  return cands;
}
/* Floor-select block (Leo 2026-12-31): every hit plane sits at
   floor height, so the floor tile under a piece can win the ray
   tie and get mis-selected. If the first hit is floor/ground and
   a non-floor piece covers that point, pick the piece instead;
   uncovered floor and Alt (deliberate ground pick, Alt+drag)
   keep the original pick. Decision in camera.js resolveFloorPick. */
function bmResolveCandidates(cands,alt){
  if(!cands.length)return null;
  var p=cands[0].point;
  return resolveFloorPick(cands.map(function(c){
    return{item:c.item,covers:bmPointInRect(p.x,p.z,c.item,0)};
  }),alt);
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
  var cands=bmPickCandidates(hits);
  var resolved=bmResolveCandidates(cands,!!(e&&e.altKey));
  return resolved?{item:resolved.item}:null;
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
   gesture (pan/pinch), never a new piece/ghost drag */
function bmEndDrag(){
  document.body.classList.remove('bm-dragging');
  if(!bmDrag)return;
  var changed=bmDragChanged(),before=bmDrag.before,reason=bmDrag.reason,previewOnly=bmDrag.previewOnly;
  bmDrag=null;controls.enabled=true;
  if(previewOnly)bmApplyToScene();
  if(changed){
    if(before)bmPushHistory(before);
    bmMarkDirty();bmRenderSel();
  }
  if(reason)bmSelReasonShow(reason);
}
container.addEventListener('contextmenu',function(e){
  if(bmOpen)e.preventDefault(); /* right-drag pans (desktop camera layer) */
});
container.addEventListener('pointerdown',function(e){
  if(!bmOpen||e.target!==renderer.domElement)return;
  if(e.button!==undefined&&e.button>0){
    /* right/middle/Shift+left pan is intercepted earlier by the
       desktop camera layer (short right-click still cancels /
       deselects there); anything reaching here is pen/touch */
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
       pans, pinch zooms), even if this finger landed
       on the ghost itself; a third finger cancels the gesture */
    if(bmGhostDrag){
      bmGhostDrag=null;controls.enabled=true;
      document.body.classList.remove('bm-dragging');
    }
    if(bmDrag)bmEndDrag();
    bmEmptyDown=null;
    return;
  }
  if(bmGhost){
    if(e.pointerType==='mouse'||e.pointerType==='pen'){
      /* LifeAfter-style: ghost follows the cursor, a short left
         click confirms placement (door: click a wall to aim,
         click again / E to install). The press itself must not
         place: dragging past the threshold rotates the camera
         with the ghost untouched (2026-12-30 indoor report). */
      e.preventDefault();
      camAnim=null;
      camStartRotate(e,true,function(up){
        if(!bmGhost)return;
        if((bmGhost.kind==='door'||bmGhost.kind==='window')){
          var pk0=bmPick(up);
          var wall0=pk0&&pk0.item
            &&pk0.item.kind==='wall'
            ?pk0.item:null;
          if(wall0&&bmGhost.doorWall!==wall0){
            bmGhost.doorWall=wall0;bmGhostRefresh();return;
          }
          if(!wall0){bmGhost.doorWall=null;bmGhostRefresh();return;}
        }else{
          var gf0=bmFloorPoint(up);
          if(gf0)bmGhostMoveAt(gf0.x,gf0.z);
        }
        bmGhostConfirm();
      });
      return;
    }
    if(bmGhostDrag){ /* second finger: hand both to the camera —
       this upgrades to the two-finger camera (pan/pinch);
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
    if((bmGhost.kind==='door'||bmGhost.kind==='window')){
      var pk=bmPick(e);
      doorPick=pk&&pk.item
        &&isWallKind(pk.item.kind)?pk.item:null;
      onGhost=!!doorPick||bmGhostHit(e);
    }else onGhost=bmGhostHit(e);
    if(!onGhost){
      camAnim=null; /* orbit now, not after fly-in */
      return; /* OrbitControls orbits; ghost untouched */
    }

    e.preventDefault();
    if(e.pointerType==='mouse'||e.pointerType==='pen')
      controls.enabled=false;
    var gf=bmFloorPoint(e);
    bmGhostDrag={pointerId:e.pointerId,px:e.clientX,py:e.clientY,moved:false,
      offX:gf?bmGhost.x-gf.x:0,offZ:gf?bmGhost.z-gf.z:0};
    if((bmGhost.kind==='door'||bmGhost.kind==='window')&&doorPick){
      bmGhost.doorWall=doorPick;
      bmGhostRefresh();
    }
    return;
  }
  if(bmDrag){bmEndDrag();return;} /* second finger: hand both to
     the camera (pan/pinch), piece stays where it is */
  var pick=bmPick(e);
  var route=pointerRoute({build:true,ghost:false,pick:pick,
    selected:bmSelectedId,alt:e.altKey,button:e.button,
    shift:e.shiftKey,pointerType:e.pointerType});
  if(route!=='piece'){
    /* empty ground / floor / room / rug / unselected piece:
       drag rotates the camera, a short click selects (or
       deselects on truly empty ground). Mouse/pen rotate via
       camStartRotate; touch orbits via touchCamera and the
       tap-select runs on pointerup from bmEmptyDown. */
    camAnim=null;
    if(e.pointerType==='touch'){
      bmEmptyDown=[e.clientX,e.clientY,pick?.item?.id??null,e.pointerId];
      if(pick?.item&&!isGroundKind(pick.item.kind)&&pick.item.exist!=='prop1'){
        var press={pointerId:e.pointerId,clientX:e.clientX,clientY:e.clientY,pointerType:'touch',
          preventDefault:function(){},stopPropagation:function(){}};
        var pending=bmEmptyDown;
        setTimeout(function(){
          if(!bmOpen||bmGhost||bmDrag||bmEmptyDown!==pending||Object.keys(bmActivePointers).length!==1)return;
          if(!touch.claimPiece(press.pointerId))return;
          bmEmptyDown=null;bmStartPieceDrag(press,pick);
        },320);
      }
    }else{
      var tappedId=pick?.item?.id??null;
      camStartRotate(e,true,function(){
        bmSelectedId=tappedId;
        if(tappedId!==null){bmSelCollapsed=false;bmCatSetOpen(false);}
        bmSyncSelection();bmRenderSel();
      });
    }
    return;
  }
  bmStartPieceDrag(e,pick);
},true);
function bmStartPieceDrag(e,pick){
   /* this finger drags the piece, not the camera */
  e.preventDefault();
  if(e.pointerType==='mouse'||e.pointerType==='pen')e.stopPropagation();
  var item=pick.item;
  bmClearRoute();
  bmSelectedId=item.id;bmSelCollapsed=false;bmCatSetOpen(false);
  bmSyncSelection();bmRenderSel();
  var floor=bmFloorPoint(e);
  if(!floor)return;
  /* touch: the camera owns no drag for this finger, so it
     drags the piece while a second finger can still pan/pinch the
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
}
window.addEventListener('pointermove',function(e){
  if(bmEmptyDown&&bmEmptyDown[3]===e.pointerId&&
      Math.hypot(e.clientX-bmEmptyDown[0],e.clientY-bmEmptyDown[1])>6)bmEmptyDown=null;
  if(e.pointerType==='touch'&&touch.mode==='hold')return;
  if(bmOpen&&bmGhost){
    if(bmGhostDrag&&bmGhostDrag.pointerId===e.pointerId){
      var gdx=e.clientX-bmGhostDrag.px,gdy=e.clientY-bmGhostDrag.py;
      if(gdx*gdx+gdy*gdy>36){bmGhostDrag.moved=true;
        document.body.classList.add('bm-dragging');}
      if(bmGhostDrag.moved&&(bmGhost.kind==='door'||bmGhost.kind==='window')){
        /* dragging along walls re-aims the door ghost */
        var pk3=bmPick(e);
        var wall3=pk3&&pk3.item
          &&isWallKind(pk3.item.kind)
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
      if((bmGhost.kind==='door'||bmGhost.kind==='window')&&bmIsDesktop()){
        var pk2=bmPick(e);
        bmGhost.doorWall=pk2&&pk2.item
          &&isWallKind(pk2.item.kind)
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
    if(jx*jx+jy*jy< (isCoarse?100:16))return; /* finger jitter dead-zone */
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
      return bmGroupOverlapCount(item,bmDrag.carried)<=bmDrag.startOverlap && bmFloorOK(item)
        && (isGroundKind(item.kind)||bmPlacementReason(item)!=='擋住門口');
    };
    if(nx===lg.x&&nz===lg.z)return;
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
  if(!bmDrag.handle&&!bmDrag.carried.length&&!isGroundKind(item.kind)
    &&!BM_FINE[item.kind]&&!BM_DESK_PROP[item.kind]&&item.kind!=='pc_desk'&&item.kind!=='plant'){
    var base=item.exist?bmRegistry[item.exist]:null;
    var added=bmAddedGroups[item.id],group=base?base.group:added&&added.group;
    if(group){group.position.set(item.x,(base?base.baseY:0)+bmItemY(item),item.z);
      bmSelGroup.position.set(item.x,bmItemY(item),item.z);bmDrag.previewOnly=true;}
    else bmApplyToScene();
  }else bmApplyToScene();
  var sizeEl=bmSelEl.querySelector('.bmSize');
  if(sizeEl)sizeEl.textContent=bmSizeText(item);
});
window.addEventListener('pointerup',function(e){
  delete bmActivePointers[e.pointerId];
  if(e.pointerType==='touch'&&touch.mode==='hold'){
    if(bmGhost)bmGhostRefresh();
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
  else if(bmOpen&&bmEmptyDown&&bmEmptyDown[3]===e.pointerId){
    var dx=e.clientX-bmEmptyDown[0],dy=e.clientY-bmEmptyDown[1];
    const tapped=bmEmptyDown[2];
    bmEmptyDown=null;
    if(dx*dx+dy*dy<=36){
      bmSelectedId=tapped;
      if(tapped!==null){bmSelCollapsed=false;bmCatSetOpen(false);}
      bmSyncSelection();bmRenderSel();
    }
  }
});
window.addEventListener('pointercancel',function(e){
  delete bmActivePointers[e.pointerId];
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
   right/middle/Shift+left drag pans, Ctrl+D duplicate, Delete delete,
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
  /* Desktop mouse camera (2026-12-30) is owned by the camGesture
     layer above (right/middle/Shift+left pan, left rotate past a
     6px threshold, wheel zoom-to-cursor) in both modes; this
     OrbitControls mapping is only the fallback if that layer is
     bypassed, so it states the same pan/rotate contract. Build
     left-drag still drags pieces / confirms ghosts via the build
     pointer handlers, which run before OrbitControls. */
  controls.mouseButtons={LEFT:THREE.MOUSE.ROTATE,
    MIDDLE:THREE.MOUSE.PAN,RIGHT:THREE.MOUSE.PAN};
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
  if(desk&&key==='t'){
    bmSetTopDown(!bmTopDown);e.preventDefault();return;
  }
  if(desk&&key==='f'){bmFocusSelected();e.preventDefault();return;}
  /* catalogue keyboard browsing: arrows/Enter/Esc only while
     browsing, or arrows to enter it when nothing is picked —
     every existing build shortcut below keeps its behaviour */
  var isArrow=e.key==='ArrowLeft'||e.key==='ArrowRight'
    ||e.key==='ArrowUp'||e.key==='ArrowDown';
  if(isArrow&&(bmKbActive||(!bmGhost&&!bmSelected()))){
    if(bmKbMove(e.key))e.preventDefault();
    return;
  }
  if(bmKbActive&&!bmGhost&&e.key==='Enter'&&bmKbKind){
    var kbCard=bmCards.find(function(c){return c.key===bmKbKind;});
    bmKbDeactivate();
    if(kbCard)bmGhostStart(kbCard.kind,kbCard.style,kbCard.label);
    e.preventDefault();return;
  }
  if(bmKbActive&&!bmGhost&&e.key==='Escape'){
    bmKbDeactivate();
    if(document.activeElement&&document.activeElement.blur)
      document.activeElement.blur();
    e.preventDefault();return;
  }
  if(bmGhost){
    if(e.key==='Escape'){bmGhostEnd();e.preventDefault();return;}
    if(key==='r'){bmGhostRotate(90);e.preventDefault();return;}
    if(desk&&key==='q'){bmGhostRotate(-90);e.preventDefault();return;}
    if((desk&&key==='e')||e.key==='Enter'){
      if(!e.repeat)bmGhostConfirm();e.preventDefault();return;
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
  if(!officeLayoutReady){bmToast('場景未成功載入，暫停儲存以保護原有場景');return Promise.resolve(false);}
  if(bmDrag)bmEndDrag();
  var btn=bmHud.querySelector('#bmSave');
  /* disabled covers taps; this covers the Enter-key path too */
  if(bmSaveState==='saving')return Promise.resolve(false);
  if(!window.__officeLayoutSave){
    bmUpdateSaveLine('儲存唔到：未連到 server');
    bmToast('儲存失敗：未連到 server');
    return Promise.resolve(false);
  }
  btn.disabled=true;bmSetSaveState('saving');
  bmUpdateSaveLine('儲存緊…');
  /* the exact version sent: build edits stay possible while the
     request is in flight, and only this version counts as saved */
  var sentSnapshot=JSON.stringify(bmItems);
  return window.__officeLayoutSave(bmClone(bmSavePayload())).then(function(payload){
    bmSavedSnapshot=sentSnapshot;
    bmDirty=JSON.stringify(bmItems)!==sentSnapshot;
    if(payload)officeScenesSync(payload,false);
    btn.disabled=false;
    if(bmDirty){
      /* edited during the save: that newer work is not on the
         server yet, so the dirty dot/label stay and we stay open */
      bmSetSaveState('idle');bmUpdateSaveLine();
      bmToast('已儲存，仲有未儲存變更');
      if(typeof charLayoutChanged==='function')charLayoutChanged(true);
      return true;
    }
    bmSetSaveState('saved');bmUpdateSaveLine();
    bmToast('已儲存');
    if(closeAfter){
      /* brief ✓ 已儲存 on the button before leaving build mode;
         bmMarkDirty cancels this if the user edits meanwhile */
      clearTimeout(bmSaveCloseT);
      bmSaveCloseT=setTimeout(function(){bmSetOpen(false);},650);
    }
    if(typeof charLayoutChanged==='function')charLayoutChanged(true);
    return true;
  }).catch(function(err){
    /* failure keeps bmDirty (and its dot/label) exactly as it was */
    btn.disabled=false;bmSetSaveState('idle');
    var reason=(err&&err.message?err.message:'再試一次');
    bmUpdateSaveLine('儲存失敗：'+reason);
    bmToast('儲存失敗：'+reason);
    return false;
  });
}
function bmDone(){
  if(bmDrag)bmEndDrag();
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
  // Reset means switch to the saved empty preset, never overwrite V2.
  var empty=officeScenes.find(function(s){return s.preset&&s.name==='空場景'&&s.itemCount===0;});
  if(!officeLayoutReady||!empty||!window.__officeSceneApply){bmToast('未能連線或搵唔到空場景');return;}
  window.__officeSceneApply(empty.id).then(function(payload){
    officeScenesSync(payload,true);bmToast('已切換空場景，原有場景保留');
  }).catch(function(err){bmToast('切換失敗：'+err.message);});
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
  /* delete all: added pieces go, built-ins hide; named scenes remain until explicitly saved */
  bmItems=bmItems.filter(function(i){return !!i.exist;});
  bmItems.forEach(function(i){i.hidden=true;});
  bmSelectedId=null;bmMarkDirty();
  bmApplyToScene();bmRenderSel();
  bmUpdateSaveLine('已刪全部 · 未儲存，撳「取消改動」可以還原');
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
   exact build camera from before; exiting build mode preserves
   the current camera (Leo 2026-12-31: mode switches must not
   reset the view). --- */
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
  ceoRoot.visible=!on;cooRoot.visible=!on;vivyRoot.visible=!on;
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
  if(open&&!officeLayoutReady){bmToast('未連到場景資料，暫停建造');return;}
  if(open)fiCloseCard();
  bmOpen=open;
  instanceFloors.rebuild(bmItems,bmAddedGroups,batchingEnabled&&!open);
  bmKeysDown={};bmRightDown=null;bmActivePointers={};touch.reset();
  bmGhostDrag=null;controls.enabled=true; /* never carry a stuck
     piece/ghost drag (or disabled camera) across a mode switch */
  document.body.classList.remove('bm-dragging');
  /* Panels as buttons (GAME 2027-01-02): catalogue starts collapsed
     behind the 目錄 button on every device; tap to expand. */
  if(open)bmSheetSet('collapsed');
  else bmCatSetOpen(false);
  bmSelCollapsed=false;
  document.body.classList.toggle('building',open);
  bmApplyMouseButtons();
  bmGridGroup.visible=open;bmHitGroup.visible=open;
  if(open){
    stopFollow();panel.classList.remove('open');
    controls.maxDistance=190; /* zoom right out over the 140m map */
    controls.touches={ONE:null,TWO:null};
    bmEnsureThumbs();
    /* Preserve the exact camera position/target on entering build
       mode (Leo 2026-12-31). Explicit moves only: reset button,
       room buttons, top-down toggle, F focus. */
    bmRenderSel();bmUpdateSaveLine();bmSyncHistoryBtns();
  }else{
    bmGhostEnd();bmEndDrag();bmSelectedId=null;
    /* Do not clamp a zoomed-out build camera on exit: keep the
       cap at least at the current distance. */
    controls.maxDistance=Math.max(80,
      camera.position.distanceTo(controls.target));
    controls.touches={ONE:null,TWO:null};
    /* Preserve the exact camera on exit too; if plan view is on,
       bmSetTopDown(false) restores the pre-plan build camera. */
    if(bmTopDown)bmSetTopDown(false);
    bmPrePlanCam=null;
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
  return officeLayoutReady?(s?s.name:'自訂場景'):officeLayoutMessage;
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
  bmServerItemIds={};
  (payload.items||[]).forEach(function(i){bmServerItemIds[i.id]=true;});
  var applyKey=applyItems
    ?(payload.activeSceneId+'|'+payload.hasLayout+'|'
      +JSON.stringify(payload.items||[])):'';
  if(applyItems&&applyKey===officeAppliedKey&&!bmDirty){
    officeLayoutReady=true;bmUpdateSaveLine();renderScenePanel();return;
  }
  if(applyItems){
    bmClearHistory(); /* server scene applied: old undo steps no longer apply */
    if(!payload.hasLayout){
      bmItems=bmEmptyItems(); /* no saved layout: empty, never the obsolete office */
    }else if(!payload.items||!payload.items.length){
      bmItems=bmEmptyItems(); /* the empty scene */
    }else{
      var merged=bmMigrateLegacyItems(bmClone(payload.items));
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
    officeAppliedKey=applyKey;
    if(typeof charLayoutChanged==='function')charLayoutChanged(true);
  }
  if(applyItems)officeLayoutReady=true;
  bmUpdateSaveLine();
  renderScenePanel();
}
/* saved layout from the server (React fetches getLayout on open;
   realtime pushes re-apply it when Leo switches scene) */
window.__officeLayoutStatus=function(ok,message){
  officeLayoutReady=!!ok;
  officeLayoutMessage=ok?'':(message||'場景未能載入，請重新連線');
  bmUpdateSaveLine();renderScenePanel();
};
window.__officeApplyLayout=function(payload){
  if(!payload||!Array.isArray(payload.items)||!Array.isArray(payload.scenes)||typeof payload.hasLayout!=='boolean'||(!payload.hasLayout&&payload.activeSceneId!=null))throw Error('場景資料無效，原有擺位保留');
  if(bmDirty){ /* never overwrite an edit in progress */
    if(payload){officeScenes=payload.scenes||officeScenes;renderScenePanel();}
    return true;
  }
  officeScenesSync(payload,true);
  return true;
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
      +(s.itemCount===null?'舊場景／資料未能讀取':(s.itemCount===0?'空地':s.itemCount+' 件嘢'))
      +(s.id===officeActiveSceneId?' · 用緊':'');
    info.appendChild(nm);info.appendChild(meta);
    li.appendChild(info);
    var apply=document.createElement('button');
    apply.type='button';
    apply.textContent=s.id===officeActiveSceneId?'用緊':'切換';
    apply.disabled=!officeLayoutReady||s.id===officeActiveSceneId;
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
      del.type='button';del.className='sceneDel';del.textContent='刪除';del.disabled=!officeLayoutReady;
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
  if(!officeLayoutReady||!window.__officeSceneSave){sceneMsg('場景未成功載入，暫停儲存');return;}
  var btn=scenePanel.querySelector('#sceneSaveBtn');
  btn.disabled=true;sceneMsg('儲存緊…');
  window.__officeSceneSave(name,bmClone(bmSavePayload())).then(function(payload){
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
  return{open:bmOpen,selectedId:bmSelectedId,dirty:bmDirty,layoutReady:officeLayoutReady,activeSceneId:officeActiveSceneId,
    desktop:bmIsDesktop(),catOpen:bmCatOpen,selCollapsed:bmSelCollapsed,
    sheet:bmSheetState,planRotated:bmPlanRotated,
    planBounds:bmPlanBounds(),
    ghost:window.__bmGhost?window.__bmGhost():null,
    topDown:bmTopDown,undoDepth:bmUndoStack.length,
    redoDepth:bmRedoStack.length,
    recent:bmRecent.slice(),favs:bmFavs.slice(),
    touches:{one:controls.touches.ONE,two:controls.touches.TWO},
    twoFinger:touch.mode,
    savedAt:bmSavedAt,cell:BM_CELL,items:bmClone(bmItems),
    plate:{w:PLATE_W,d:PLATE_D,cols:PLATE_W/BM_CELL,rows:PLATE_D/BM_CELL,
      cells:(PLATE_W/BM_CELL)*(PLATE_D/BM_CELL)},
    grid:{cols:BM_GRID_CELLS,rows:BM_GRID_CELLS,cell:BM_CELL,shape:'rect',
      mapHalf:BM_MAP_R,cells:BM_GRID_CELLS*BM_GRID_CELLS}};
};
bmApplyToScene();bmRenderSel();bmUpdateSaveLine();


/* ---------- CEO/COO models : latest rigged GLBs only ----------
   CEO = assets/ceo-rigged.glb, COO = assets/coo-rigged.glb (the
   verified latest files, fetched from their bundled asset URLs by
   GLTFLoader — tex-v10, exactly Vivy's old-Live method; the
   embedded gzip+base64 copy and every material override are gone).
   These are the ONLY character
   models: the old procedural characters and the bundled sample avatar
   were deleted, custom-model loading was removed, and there is no
   fallback character — if a GLB fails to load, an error banner with a
   retry button shows and that character stays absent until a retry
   succeeds. Both models normalise to 1.75m, keep their quota bar and
   nameplate, and run their idle/walk/sit/wave clips from the same
   routine (sit at the desk, walk while moving, wave on greet).
   Characters load sequentially after the first frame (2026-12-30
   startup freeze fix): the loader hides on layout + first frame and
   each character appears as it settles, failures in the banner. */
var glbHolder=new THREE.Group();glbHolder.visible=false;cooRoot.add(glbHolder);
var glbState={model:null,mixer:null,actions:{},current:null,currentAction:null,hasClips:false};
var ceoGlbHolder=new THREE.Group();ceoGlbHolder.visible=false;ceoRoot.add(ceoGlbHolder);
var ceoGlb={model:null,mixer:null,actions:{},current:null,currentAction:null,hasClips:false};
/* Vivy: assets/vivy.glb (1024 JPEG textures, geometry identical
   to the 4096 original in backups/). The file has
   no skin and no clips, so rigVivySkeleton converts her mesh to a
   SkinnedMesh on a real 19-bone THREE.Bone skeleton after load and
   updateVivyGlb poses those bones. Same tex-v14 upload path. */
var vivyGlbHolder=new THREE.Group();vivyGlbHolder.visible=false;vivyRoot.add(vivyGlbHolder);
var vivyGlb={model:null,mixer:null,actions:{},current:null,currentAction:null,hasClips:false};
var glbStatusEl=document.getElementById('glbStatus');
var glbRetryBtn=document.getElementById('glbRetry');
var charErrorEl=document.getElementById('charError');
var charErrorMsg=document.getElementById('charErrorMsg');
function setGlbStatus(msg){if(glbStatusEl)glbStatusEl.textContent=msg;}
var charLoad={ceo:'loading',coo:'loading',vivy:'loading'};
var charLoadError={ceo:'',coo:'',vivy:''};
var charLoadPending=3;
function charSettled(){
  /* The loader no longer waits for all three characters: it hides
     once the saved layout is in AND the first frame has drawn (see
     animate), so the office is visible and interactive while the
     characters stream in one by one. Load failures still surface
     in the charError banner with its retry button. */
  charLoadPending--;
}
function refreshCharLoadUi(){
  var failed=[];
  if(charLoad.ceo==='failed')failed.push('CEO');
  if(charLoad.coo==='failed')failed.push('COO');
  if(charLoad.vivy==='failed')failed.push('Vivy');
  var loading=charLoad.ceo==='loading'||charLoad.coo==='loading'
    ||charLoad.vivy==='loading';
  if(failed.length){
    var detail=failed.map(function(w){
      return charLoadError[w.toLowerCase()]||'';
    }).filter(Boolean).join('；');
    var msg=failed.join(' 同 ')+' 角色模型載入失敗，冇後備造型。㩒「重新載入角色模型」再試。'
      +(detail?'（錯誤：'+detail.slice(0,180)+'）':'');
    setGlbStatus(msg);
    if(charErrorMsg)charErrorMsg.textContent=msg;
    if(charErrorEl)charErrorEl.hidden=false;
    if(glbRetryBtn)glbRetryBtn.hidden=false;
  }else{
    if(charErrorEl)charErrorEl.hidden=true;
    if(glbRetryBtn)glbRetryBtn.hidden=true;
    setGlbStatus(loading?'載入緊 CEO／COO／Vivy 角色模型…'
      :'CEO／COO 係 rigged GLB（1.75 米高，idle／walk／sit／wave 齊全）；Vivy 係未壓縮 GLB（1.75 米高，載入後建立 19 支骨真骨架，行路／坐低／揮手／開門由骨骼驅動），額度條同名牌保留。');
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
function ceoGlbPlay(name){
  if(ceoGlb.current===name)return;
  var next=ceoGlb.actions[name]||ceoGlb.actions.idle||null;
  ceoGlb.current=name;
  if(!next||next===ceoGlb.currentAction)return;
  next.reset();next.setEffectiveWeight(1);next.fadeIn(0.25);next.play();
  if(ceoGlb.currentAction)ceoGlb.currentAction.fadeOut(0.25);
  ceoGlb.currentAction=next;
}
/* tex-v10 (Leo screenshot: pure-white silhouettes under tex-v9;
   Vivy's old-Live method, applied exactly): GLTFLoader fetches the
   bundled asset URL and the GLB material is kept 100% as authored —
   ZERO material processing. No unlit/basic swap, no emissive, no
   specular/metalness caps, no colorSpace/flipY changes (GLTFLoader
   defaults: sRGB baseColor, flipY=false), no environment map.
   Install only sets shadow/frustum flags and normalises height to
   1.75m. Lighting is the scene's hemi 0.95 / sun 2.2 / fill 0.5
   (ACES 1.12) with night floors on hemi/fill in updateSky so the
   authored material stays readable after dark without washing.
   tex-v14 (Leo: tablet shows textures, desktop Chrome/Brave white):
   same authored material, but the texture UPLOAD path is hardened
   for desktop Chromium, whose ImageBitmap GPU upload can land as a
   white texture that never refreshes (tablet takes a different
   decode path, hence textured there). Before the model is added
   (first render): ImageBitmap images are redrawn to a canvas
   (orientation baked in, flipY=false as GLTF requires — WebGL
   ignores UNPACK_FLIP_Y for ImageBitmap), HTMLImageElement decode
   is awaited, then every texture is forced to re-upload
   (dispose + needsUpdate + renderer.initTexture) with
   generateMipmaps=false, minFilter/magFilter=LinearFilter and
   anisotropy capped at 8, plus one delayed re-upload at 700ms for
   the Chromium GPU-process race. No colour/specular/metalness/
   emissive changes. */
var TEX_SLOTS=['map','normalMap','roughnessMap','metalnessMap',
  'emissiveMap','aoMap','bumpMap','displacementMap','alphaMap',
  'lightMap','specularMap','specularColorMap','specularIntensityMap',
  'transmissionMap','thicknessMap','clearcoatMap',
  'clearcoatNormalMap','clearcoatRoughnessMap','iridescenceMap',
  'sheenColorMap','sheenRoughnessMap'];
function collectCharacterTextures(model){
  var materials=[],textures=[];
  model.traverse(function(n){
    if(!(n.isMesh||n.isSkinnedMesh))return;
    (Array.isArray(n.material)?n.material:[n.material]).forEach(function(m){
      if(!m||materials.indexOf(m)>=0)return;
      materials.push(m);
      TEX_SLOTS.forEach(function(slot){
        var tex=m[slot];
        if(tex&&tex.isTexture&&textures.indexOf(tex)<0)textures.push(tex);
      });
    });
  });
  return{materials:materials,textures:textures};
}
var softwareRendererCache=null;
function rendererKind(){
  /* 'software' | 'gpu' | 'unknown' (name hidden by privacy settings) */
  if(softwareRendererCache!==null)return softwareRendererCache;
  softwareRendererCache='unknown';
  try{
    var gl=renderer.getContext();
    var ext=gl.getExtension('WEBGL_debug_renderer_info');
    var name=ext?String(gl.getParameter(ext.UNMASKED_RENDERER_WEBGL)||''):'';
    if(name)softwareRendererCache=
      /swiftshader|llvmpipe|software/i.test(name)?'software':'gpu';
  }catch(e){}
  return softwareRendererCache;
}
function isSoftwareRenderer(){return rendererKind()==='software';}
/* tex-v15 (Leo 2026-12-30, characters lost textures again after
   the chair/sync-board builds): the chair seat visuals, ghost
   clones and sync board never touch character materials (checked:
   seat pull moves chair groups only, ghost mats are clones of
   furniture mats, sync board is HUD markup), and the embedded
   CEO/COO bytes still decode byte-identical to the .glb files
   with baseColor/normal/metalRough textures present. The fragile
   step left is the upload path itself: tex-v14 redrew the
   ImageBitmap to a canvas and closed the bitmap WITHOUT checking
   the canvas actually received pixels — a blank/white canvas
   draw (Chromium GPU-process race) then permanently replaced the
   only copy of the texture. tex-v15 verifies sampled canvas
   pixels before closing/swapping, locks the authored opaque
   material state (map present, sRGB baseColor, opacity 1,
   transparent false, depthWrite true), re-uploads on
   focus/visibility/context-restore, excludes character roots
   from near-wall fade registration, and versions the Vivy
   IndexedDB cache key so a stale entry can never be reused. */
function canvasHasPixels(canvas,g){
  /* Sample a grid; a real character texture (baseColor, normal or
     metalRough) is never uniformly white/transparent. If sampling
     is unavailable, trust the draw (old tex-v14 behaviour). */
  try{
    if(!g||typeof g.getImageData!=='function')return true;
    var w=canvas.width,h=canvas.height;
    if(!w||!h)return false;
    var pts=[[0.5,0.5],[0.25,0.25],[0.75,0.25],[0.25,0.75],
      [0.75,0.75],[0.5,0.15],[0.15,0.5],[0.85,0.5],[0.5,0.85]];
    for(var i=0;i<pts.length;i++){
      var x=Math.min(w-1,Math.max(0,Math.floor(pts[i][0]*w)));
      var y=Math.min(h-1,Math.max(0,Math.floor(pts[i][1]*h)));
      var d=g.getImageData(x,y,1,1).data;
      if(d[3]>8&&!(d[0]>248&&d[1]>248&&d[2]>248))return true;
    }
    return false;
  }catch(e){return true;}
}
function normalizeCharacterTextureImage(tex){
  if(tex.isDataTexture)return "rgba";
  var img=tex.image;
  if(!img)return'none';
  /* On a software renderer (audit/headless) sampling large
     textures blocks the main thread, so the UPLOAD copy is drawn
     at 1024 there only (2048 when the renderer name is hidden);
     real GPUs keep the authored size. GLB bytes never touched. */
  var kind=rendererKind();
  var cap=kind==='software'?1024:(kind==='unknown'?2048:0);
  var big=cap>0&&Math.max(img.width||0,img.height||0)>cap;
  var downscale=big;
  if((typeof ImageBitmap!=='undefined'&&img instanceof ImageBitmap)
      ||downscale){
    try{
      var scale=downscale?cap/Math.max(img.width,img.height):1;
      var canvas=document.createElement('canvas');
      canvas.width=Math.max(1,Math.round(img.width*scale));
      canvas.height=Math.max(1,Math.round(img.height*scale));
      var g=canvas.getContext('2d',{willReadFrequently:true});
      if(g){
        g.drawImage(img,0,0,canvas.width,canvas.height);
        if(!canvasHasPixels(canvas,g)){
          /* blank draw: keep the original bitmap/image as the
             texture source — never swap in an empty canvas */
          return'blank-canvas-kept-original';
        }
        tex.image=canvas;
        if(img.close)img.close();
        return downscale?'bitmap->canvas-'+cap:'bitmap->canvas';
      }
    }catch(e){/* keep the bitmap; re-upload below still applies */}
    return'bitmap';
  }
  return img.tagName?String(img.tagName).toLowerCase():'image';
}
/* Lock the authored opaque character material state so no later
   system (near-wall fade, ghost clone, plan view) can leave a
   character faded or map-less: baseColor/emissive sRGB, data maps
   linear, opacity 1, transparent false, depthWrite true. Only
   materials WITH a map and no alpha cutout are locked; anything
   else is reported, not rewritten. */
function lockCharacterMaterials(materials){
  var locked=0,skipped=0;
  materials.forEach(function(m){
    if(!m||!m.map){skipped++;return;}
    if(m.alphaMap||(m.alphaTest&&m.alphaTest>0)){skipped++;return;}
    m.map.colorSpace=THREE.SRGBColorSpace;
    if(m.emissiveMap)m.emissiveMap.colorSpace=THREE.SRGBColorSpace;
    ['normalMap','roughnessMap','metalnessMap','aoMap','bumpMap']
      .forEach(function(slot){
        if(m[slot])m[slot].colorSpace=THREE.NoColorSpace;});
    m.opacity=1;m.transparent=false;m.depthWrite=true;
    m.needsUpdate=true;locked++;
  });
  return{locked:locked,skipped:skipped};
}
function decodeCharacterTexture(tex){
  var img=tex.image;
  if(img&&typeof img.decode==='function')
    return img.decode().catch(function(){});
  return Promise.resolve();
}
function forceCharacterTextureUpload(textures){
  var maxAnisotropy=1;
  try{maxAnisotropy=renderer.capabilities.getMaxAnisotropy()||1;}
  catch(e){}
  textures.forEach(function(tex){
    tex.generateMipmaps=false;
    tex.minFilter=THREE.LinearFilter;
    tex.magFilter=THREE.LinearFilter;
    tex.anisotropy=Math.min(8,maxAnisotropy,
      (isSoftwareRenderer()
        ||(tex.image&&Math.max(tex.image.width||0,tex.image.height||0)>2048))
        ?1:8);
    tex.flipY=false;
    if(!tex.isDataTexture)tex.dispose();
    tex.needsUpdate=true;
    try{renderer.initTexture(tex);}catch(e){}
  });
}
/* Registry of every installed character's textures/materials so
   a white-texture GPU race can be healed by re-upload without a
   reload: delayed re-uploads after install, plus focus /
   visibility-return / WebGL context-restore (all tex-v15). */
var charTexRegistry={ceo:null,coo:null,vivy:null};
function reuploadCharacterTextures(who){
  var entry=who?charTexRegistry[who]:null;
  var entries=entry?[entry]:Object.keys(charTexRegistry)
    .map(function(k){return charTexRegistry[k];}).filter(Boolean);
  entries.forEach(function(en){
    lockCharacterMaterials(en.materials);
    forceCharacterTextureUpload(en.textures);
  });
  return entries.length;
}
document.addEventListener('visibilitychange',function(){
  if(!document.hidden)reuploadCharacterTextures(null);
});
window.addEventListener('focus',function(){
  reuploadCharacterTextures(null);
});
renderer.domElement.addEventListener('webglcontextrestored',
  function(){reuploadCharacterTextures(null);});
function prepareCharacterTextures(model,who){
  var found=collectCharacterTextures(model);
  var kinds=found.textures.map(normalizeCharacterTextureImage);
  var lock=lockCharacterMaterials(found.materials);
  if(who&&charTexRegistry.hasOwnProperty(who))
    charTexRegistry[who]={textures:found.textures,
      materials:found.materials};
  var decoded=Promise.all(found.textures.map(decodeCharacterTexture));
  var timeout=new Promise(function(resolve){setTimeout(resolve,3000);});
  return Promise.race([decoded,timeout]).then(function(){
    forceCharacterTextureUpload(found.textures);
    found.materials.forEach(function(m){m.needsUpdate=true;});
    setTimeout(function(){if(!who||charTexRegistry[who]?.textures===found.textures)forceCharacterTextureUpload(found.textures);},700);
    setTimeout(function(){if(!who||charTexRegistry[who]?.textures===found.textures)forceCharacterTextureUpload(found.textures);},2500);
    return{count:found.textures.length,kinds:kinds,
      materials:found.materials.length,locked:lock.locked,
      lockSkipped:lock.skipped,
      withMap:found.materials.filter(function(m){return!!m.map;}).length};
  });
}
/* VIVY-SKELETON-BEGIN
   Vivy real skeleton (2026-12-30): her GLB (1,822,340 bytes) has
   0 skins, 0 animation clips, 1 mesh, 36,972 vertices, so after load
   the mesh is converted to a THREE.SkinnedMesh driven by 19 real
   THREE.Bone joints. Joint positions come from HER measured bounds
   and vertex distribution (chibi proportions: head top 1.00H,
   shoulders 0.70H, hands beside the skirt at 0.39H, skirt hem
   0.33H, knees 0.21H — not CEO/COO ratios). Front is +z (toes and
   chest reach +z in the file). Pure functions first (extracted by
   scripts/check-vivy-skeleton.mjs); THREE wiring after. */
var VIVY_BONE_DEFS=[
  {name:'hips',parent:null},{name:'spine',parent:'hips'},
  {name:'chest',parent:'spine'},{name:'neck',parent:'chest'},
  {name:'head',parent:'neck'},
  {name:'shoulder_L',parent:'chest'},{name:'upperArm_L',parent:'shoulder_L'},
  {name:'foreArm_L',parent:'upperArm_L'},{name:'hand_L',parent:'foreArm_L'},
  {name:'shoulder_R',parent:'chest'},{name:'upperArm_R',parent:'shoulder_R'},
  {name:'foreArm_R',parent:'upperArm_R'},{name:'hand_R',parent:'foreArm_R'},
  {name:'thigh_L',parent:'hips'},{name:'shin_L',parent:'thigh_L'},
  {name:'foot_L',parent:'shin_L'},
  {name:'thigh_R',parent:'hips'},{name:'shin_R',parent:'thigh_R'},
  {name:'foot_R',parent:'shin_R'}];
function vivyJointPositions(b){
  var H=b.maxY-b.minY,W=b.maxX-b.minX,cx=(b.minX+b.maxX)/2,
      cz=(b.minZ+b.maxZ)/2;
  function p(x,y,z){return{x:cx+x*W,y:b.minY+y*H,z:cz+z*W};}
  /* Correct skeleton (Leo 套用 2026-12-31, 對比圖
     vivy-skeleton-correct-vs-wrong.png): head at the skull base /
     behind the chin, not head centre; neck/chest/spine/hips down
     the torso centre to the pelvis inside the skirt. Fractions of
     bounds H (measured on vivy.glb H=1.1418, W=0.9190): hips .44,
     spine .50, chest .565, neck .605, head .645 (was
     .470/.560/.660/.760/.840 — chest/neck/head sat inside the
     face). Arms follow the real near-horizontal T-pose axis:
     vertex medians at |x| .26-.47 are y~0.57 model (0.50H),
     z~+0.05, so shoulder ±.07W/.525H, upperArm ±.16W/.515H,
     foreArm ±.34W/.503H, hand ±.47W/.500H — not the eye-line
     diagonal. Legs: thigh ±.085W/.435H (pelvis in skirt), shin
     ±.09W/.185H (below skirt hem), foot ±.095W/.075H (shoe
     opening). Torso z is the body centre (z~-0.01W rel. bounds
     centre), not pushed to the back. */
  return{
    hips:p(0,0.440,-0.010),spine:p(0,0.500,-0.010),
    chest:p(0,0.565,-0.005),neck:p(0,0.605,0.010),
    head:p(0,0.645,0.020),
    shoulder_L:p(-0.070,0.525,0.030),upperArm_L:p(-0.160,0.515,0.040),
    foreArm_L:p(-0.340,0.503,0.045),hand_L:p(-0.470,0.500,0.045),
    shoulder_R:p(0.070,0.525,0.030),upperArm_R:p(0.160,0.515,0.040),
    foreArm_R:p(0.340,0.503,0.045),hand_R:p(0.470,0.500,0.045),
    thigh_L:p(-0.085,0.435,-0.010),shin_L:p(-0.090,0.185,0),
    foot_L:p(-0.095,0.075,0.010),
    thigh_R:p(0.085,0.435,-0.010),shin_R:p(0.090,0.185,0),
    foot_R:p(0.095,0.075,0.010)};
}
function vivySmooth01(v){v=Math.max(0,Math.min(1,v));return v*v*(3-2*v);}
function vivySegDistSq(x,y,z,a,b){
  var vx=b.x-a.x,vy=b.y-a.y,vz=b.z-a.z;
  var len2=vx*vx+vy*vy+vz*vz||1e-9;
  var t=((x-a.x)*vx+(y-a.y)*vy+(z-a.z)*vz)/len2;
  t=Math.max(0,Math.min(1,t));
  var dx=x-(a.x+vx*t),dy=y-(a.y+vy*t),dz=z-(a.z+vz*t);
  return dx*dx+dy*dy+dz*dz;
}
/* Smooth skin weights: spine chain by height band, limbs by distance
   to their bone segment inside a soft radius, side-gated so a left
   vertex never binds the right limb. Long hair (|x|>0.36W below the
   shoulders) is kept off the arms and follows chest/hips instead.
   Returns up to 4 [boneIndex,weight] pairs, weights summing to 1. */
function vivySkinWeights(x,y,z,joints,b){
  var H=b.maxY-b.minY,W=b.maxX-b.minX;
  var cx=(b.minX+b.maxX)/2,cz=(b.minZ+b.maxZ)/2,
      hy=(y-b.minY)/H,ax=Math.abs(x-cx)/W;
  var scores={};
  function add(name,v){if(v>0)scores[name]=(scores[name]||0)+v;}
  function band(centre,width){
    var d=(hy-centre)/width;return Math.exp(-d*d);}
  /* Far-out front vertices below the shoulders are her arms/hands
     (bind pose reaches out to |x|~0.46), not torso: fade the
     torso bands there so arm bones own them (2026-12-30). */
  var armZone=vivySmooth01((ax-0.30)/0.06)
    *(1-vivySmooth01((hy-0.58)/0.06))
    *vivySmooth01(((z-cz)/W+0.03)/0.025);
  var torsoFade=1-0.92*armZone;
  /* torso chain: skirt/hips wide, chest narrower, head large */
  /* Bands follow the corrected joints down (2026-12-31): hips
     .44 / spine .50 / chest .565 / neck .605; head band covers
     from the skull base (.60H gate) up over the whole head. */
  add('hips',1.15*band(0.42,0.15)*torsoFade);
  add('spine',1.00*band(0.50,0.09)*torsoFade);
  add('chest',1.05*band(0.565,0.09)*torsoFade);
  add('neck',0.85*band(0.61,0.045));
  add('head',1.35*band(0.80,0.16)
    *vivySmooth01((hy-0.60)/0.06));
  /* Long hair sides below shoulders ride the torso, not the arms.
     Front vertices are exempt: her real hands sit far out at
     z~+0.058 in front, and the old x/y-only gate stripped ~92% of
     their arm weight (T-pose root cause, 2026-12-30). Hair hangs
     at the back/sides (z at or behind centre). The z midpoint sits
     BEHIND centre (cz-0.035W): the back of her hand is at z~0.013,
     and the old midpoint (cz-0.005W) classified it as hair, so
     ~57% of hand-back weight rode the torso while the palm front
     followed the arm — the hand sheared/twisted in every pose
     (owner report 2026-12-30, standing and sitting). */
  var hair=vivySmooth01((ax-0.34)/0.08)
    *(1-vivySmooth01((hy-0.58)/0.06))
    *(1-vivySmooth01(((z-cz)/W+0.035)/0.018));
  if(hair>0){add('chest',0.9*hair*band(0.54,0.18));
    add('hips',0.7*hair*band(0.40,0.15));}
  function limb(name,a,bb,radius,side){
    var gate=vivySmooth01((side*(x-cx)/W+0.015)/0.05);
    var d2=vivySegDistSq(x,y,z,a,bb);
    var v=Math.exp(-d2/(radius*radius))*gate;
    var isArm=name.indexOf('Arm')>0||name.indexOf('hand')===0
      ||name.indexOf('shoulder')===0;
    if(isArm)v*=1-0.92*hair;
    /* Arm bones outweigh torso bands decisively and fall off
       faster (armR below): her bind forearm is horizontal, so
       every natural pose rotates it ~70-130deg, and any torso
       weight left in the arm drags a visible twist strand
       behind the moving arm (2026-12-30). */
    add(name,(isArm?3.4:2.6)*v);
  }
  var armR=0.088*W,legR=0.125*W;
  ['L','R'].forEach(function(s){
    var side=s==='L'?-1:1;
    limb('shoulder_'+s,joints.chest,joints['shoulder_'+s],armR,side);
    limb('upperArm_'+s,joints['upperArm_'+s],joints['foreArm_'+s],armR,side);
    limb('foreArm_'+s,joints['foreArm_'+s],joints['hand_'+s],armR*0.92,side);
    var hand=joints['hand_'+s];
    /* bind-pose hands point outward (near-horizontal forearm), so
       the hand segment runs outward, not down */
    limb('hand_'+s,hand,{x:hand.x+side*0.055*W,y:hand.y-0.008*H,z:hand.z},
      armR*0.85,side);
    limb('thigh_'+s,joints['thigh_'+s],joints['shin_'+s],legR,side);
    limb('shin_'+s,joints['shin_'+s],joints['foot_'+s],legR*0.9,side);
    var foot=joints['foot_'+s];
    limb('foot_'+s,foot,{x:foot.x,y:b.minY+0.012*H,z:foot.z+0.11*W},
      legR*0.85,side);
  });
  var ranked=Object.keys(scores).map(function(name){
    return[name,scores[name]];})
    .sort(function(p,q){return q[1]-p[1];}).slice(0,4);
  var sum=0;ranked.forEach(function(r){sum+=r[1];});
  if(!(sum>0))return[[0,1]];
  var index={};VIVY_BONE_DEFS.forEach(function(d,i){index[d.name]=i;});
  return ranked.map(function(r){return[index[r[0]],r[1]/sum];});
}
/* Fast path for rigVivySkeleton: identical math and identical
   accumulation/tie order to vivySkinWeights above, but the joint
   segments, radii and bone indices are precomputed once instead
   of rebuilt per vertex (the reference rebuilds a name->index map
   and Object.keys/sort arrays for every one of the 36,972
   vertices; measured ~260ms in Node, several times that on a
   phone). scripts/check-vivy-glb-load.mjs proves both paths
   return identical pairs for every vertex. */
var VIVY_SKIN_INSERT_ORDER=[0,1,2,3,4,5,6,7,8,13,14,15,9,10,11,12,16,17,18];
function vivySkinContext(joints,b){
  var H=b.maxY-b.minY,W=b.maxX-b.minX;
  var armR=0.088*W,legR=0.125*W;
  var index={};VIVY_BONE_DEFS.forEach(function(d,i){index[d.name]=i;});
  var limbs=[];
  ['L','R'].forEach(function(s){
    var side=s==='L'?-1:1;
    var hand=joints['hand_'+s];
    var defs=[
      ['shoulder_'+s,joints.chest,joints['shoulder_'+s],armR],
      ['upperArm_'+s,joints['upperArm_'+s],joints['foreArm_'+s],armR],
      ['foreArm_'+s,joints['foreArm_'+s],joints['hand_'+s],armR*0.92],
      ['hand_'+s,hand,{x:hand.x+side*0.055*W,y:hand.y-0.008*H,
        z:hand.z},armR*0.85],
      ['thigh_'+s,joints['thigh_'+s],joints['shin_'+s],legR],
      ['shin_'+s,joints['shin_'+s],joints['foot_'+s],legR*0.9],
      ['foot_'+s,joints['foot_'+s],
        {x:joints['foot_'+s].x,y:b.minY+0.012*H,
         z:joints['foot_'+s].z+0.11*W},legR*0.85]];
    defs.forEach(function(d){
      var name=d[0];
      limbs.push({idx:index[name],a:d[1],b:d[2],radius:d[3],side:side,
        isArm:name.indexOf('Arm')>0||name.indexOf('hand')===0
          ||name.indexOf('shoulder')===0});
    });
  });
  return{H:H,W:W,cx:(b.minX+b.maxX)/2,cz:(b.minZ+b.maxZ)/2,
    minY:b.minY,limbs:limbs,scores:new Float64Array(19)};
}
function vivySkinWeightsFast(ctx,x,y,z){
  var H=ctx.H,W=ctx.W,cx=ctx.cx,cz=ctx.cz;
  var hy=(y-ctx.minY)/H,ax=Math.abs(x-cx)/W;
  var scores=ctx.scores;scores.fill(0);
  function add(idx,v){if(v>0)scores[idx]+=v;}
  function band(centre,width){
    var d=(hy-centre)/width;return Math.exp(-d*d);}
  var armZone=vivySmooth01((ax-0.30)/0.06)
    *(1-vivySmooth01((hy-0.58)/0.06))
    *vivySmooth01(((z-cz)/W+0.03)/0.025);
  var torsoFade=1-0.92*armZone;
  add(0,1.15*band(0.42,0.15)*torsoFade);
  add(1,1.00*band(0.50,0.09)*torsoFade);
  add(2,1.05*band(0.565,0.09)*torsoFade);
  add(3,0.85*band(0.61,0.045));
  add(4,1.35*band(0.80,0.16)*vivySmooth01((hy-0.60)/0.06));
  var hair=vivySmooth01((ax-0.34)/0.08)
    *(1-vivySmooth01((hy-0.58)/0.06))
    *(1-vivySmooth01(((z-cz)/W+0.035)/0.018));
  if(hair>0){add(2,0.9*hair*band(0.54,0.18));
    add(0,0.7*hair*band(0.40,0.15));}
  for(var li=0;li<ctx.limbs.length;li++){
    var limb=ctx.limbs[li];
    var gate=vivySmooth01((limb.side*(x-cx)/W+0.015)/0.05);
    var d2=vivySegDistSq(x,y,z,limb.a,limb.b);
    var v=Math.exp(-d2/(limb.radius*limb.radius))*gate;
    if(limb.isArm)v*=1-0.92*hair;
    add(limb.idx,(limb.isArm?3.4:2.6)*v);
  }
  /* Top 4 by score, ties keeping the reference's insertion order
     (strict > while scanning in that order), positive scores only. */
  var picked=[];
  for(var n=0;n<4;n++){
    var best=-1,bestVal=0;
    for(var oi=0;oi<VIVY_SKIN_INSERT_ORDER.length;oi++){
      var idx=VIVY_SKIN_INSERT_ORDER[oi];
      if(picked.indexOf(idx)>=0)continue;
      if(scores[idx]>bestVal){bestVal=scores[idx];best=idx;}
    }
    if(best<0)break;
    picked.push(best);
  }
  var sum=0;
  for(var pi=0;pi<picked.length;pi++)sum+=scores[picked[pi]];
  if(!(sum>0))return[[0,1]];
  return picked.map(function(idx){return[idx,scores[idx]/sum];});
}
/* Bone pose for one frame. Sign convention (front +z): forward
   swing/reach = negative rotation.x, knee bend backward = positive
   shin rotation.x, spine forward lean = positive rotation.x.
   Arm directions copy the COO rig (owner 2026-12-30: "抄返 COO
   個骨架"), measured from coo-rigged.glb clips — COO has no
   shoulder bone (upperArm hangs off chest), its bone axis is +x
   so foreArm rotation.x is pure twist, and its bind arms are
   horizontal; Vivy's bind upper arm already tilts 23.5deg out /
   9.4deg forward and her forearm is near-horizontal (86deg out),
   so the COO Euler numbers cannot be pasted — the resulting
   segment directions are matched instead (FK-verified in
   scripts/check-owner-fixes-20261230.mjs):
     COO idle : upperArm z -72deg (L) -> upper 16.1deg out, 0 fwd;
                foreArm x +6deg twist -> fore 16.8deg out, 0 fwd;
                hand z -14deg. Hand |x| 0.192, y 0.282 (model).
     Vivy idle: shoulder neutral (COO has none), upperArm
                [x 0.16, z 0.13], foreArm [x -0.16, z 1.08],
                hand z 0.24 -> upper 15.8deg out / 0 fwd, fore
                17.0deg out / 0 fwd, hand |x| 0.303, y 0.429
                (her shoulders are wider: joint |x| 0.206 vs COO
                0.110, so the hand lands further out at the same
                angles). The x 0.16 cancels her bind forward tilt;
                without it the arm kinked forward (old pose: upper
                9.7deg out / 8.8 fwd, fore 11.0 / 10.6 — tucked and
                twisted-looking standing, walking and sitting).
     COO walk : upperArm x +-16deg swing, foreArm x 24deg twist,
                hand z -16deg -> fore stays straight with upper.
     Vivy walk: swing +-0.28rad (16deg) around the hang, fore
                unchanged (straight, like COO).
     COO sit  : upperArm [x -26, z -64] -> upper 26.4deg out /
                26 fwd, foreArm x -52 twist, hand |x| 0.231.
     Vivy sit : shoulder z 0.10, upperArm [x -0.42 desk / -0.36
                lap, z 0.38] -> upper ~3.5deg out / 22-25 fwd in
                full FK incl. spine lean (forward tilt copied;
                out angle reduced equivalently so elbows |x| 0.191
                and hands |x| <=0.088 stay inside armrests —
                COO's 26deg out would put her wider elbows
                through them), forearms forward into the lap /
                onto the desk.
   Wave and door-reach keep their existing targets. Arm angles
   below are authored for the LEFT arm as [x,y,z] per bone;
   arm() mirrors y/z for the right. Root only bobs/sinks. */
function vivyPoseAngles(input){
  var amp=input.reduced?0.35:1;
  var a={};VIVY_BONE_DEFS.forEach(function(d){a[d.name]=[0,0,0];});
  var rootY=0,t=input.t||0;
  function arm(sign,sh,ua,fa,ha){
    var s=sign>0?'L':'R';
    a['shoulder_'+s]=[sh[0],sign*sh[1],sign*sh[2]];
    a['upperArm_'+s]=[ua[0],sign*ua[1],sign*ua[2]];
    a['foreArm_'+s]=[fa[0],sign*fa[1],sign*fa[2]];
    a['hand_'+s]=[ha[0],sign*ha[1],sign*ha[2]];
  }
  function hang(sign,swingX){
    /* Corrected bind (2026-12-31): upper segment near-horizontal
       (5deg below), forearm horizontal, so the hang is mostly a
       z rotation in: upperArm z 1.21 + foreArm z 0.63 lands upper
       15.9deg out / fore 17.1deg out (COO idle band), hand
       |x| 0.16, y 0.31 beside the skirt — FK-verified in
       check-vivy-skeleton. Swing adds on upperArm x. */
    arm(sign,[0,0,0],[swingX,0,1.21],[0,0,0.63],[0,0,0.24]);
  }
  if(input.moving){
    var s=Math.sin(input.phase||0);
    a.thigh_L[0]=-0.55*amp*s;a.thigh_R[0]=0.55*amp*s;
    a.shin_L[0]=(0.18+0.50*Math.max(0,Math.sin((input.phase||0)+0.7)))*amp;
    a.shin_R[0]=(0.18+0.50*Math.max(0,Math.sin((input.phase||0)+Math.PI+0.7)))*amp;
    a.foot_L[0]=-0.12*amp*s;a.foot_R[0]=0.12*amp*s;
    /* COO walk swing +-16deg (0.28rad), forearm straight with
       the upper arm (COO foreArm x is twist only) */
    hang(1,0.28*amp*s);hang(-1,-0.28*amp*s);
    a.chest[0]=0.05*amp;a.chest[1]=0.07*amp*s;
    a.hips[1]=-0.05*amp*s;
    rootY=Math.abs(Math.cos(input.phase||0))*(input.reduced?0.015:0.045);
  }else if(input.sitting){
    /* sitBlend bends the knees progressively (approach -> settle)
       and straightens them again on standing; feet stay planted */
    var sb=input.sitBlend===undefined?1:input.sitBlend;
    a.thigh_L[0]=-1.32*sb;a.thigh_R[0]=-1.32*sb;
    a.shin_L[0]=1.28*sb;a.shin_R[0]=1.28*sb;
    a.foot_L[0]=0.06*sb;a.foot_R[0]=0.06*sb;
    var poseKind=input.seatPose||(input.atDesk?'desk':'leisure');
    a.spine[0]=(poseKind==='desk'?0.10:(poseKind==='meeting'?0.04:-0.05))*sb;
    a.chest[0]=(poseKind==='desk'?0.08:(poseKind==='meeting'?0.03:-0.03))*sb;
    if(poseKind==='desk'){
      /* typing layers (consensus): burst / mouse / think / stretch,
         driven by actor.deskActivity; elbows at her sides,
         forearms forward onto the desk, hands near centre */
      var act=input.deskActivity||'burst';
      var typeAmp=act==='burst'?1:(act==='mouse'?0.25:0);
      var typeRate=act==='burst'?8.4:3.2;
      arm(1,[0,0,0.07],[-0.70,0,1.35],
        [-0.22+Math.sin(t*typeRate)*0.06*amp*typeAmp,1.80,1.08],
        [-0.10,0.10,0.10]);
      arm(-1,[0,0,0.07],[-0.70,0,1.35],
        [-0.22+Math.sin(t*typeRate+1.4)*0.06*amp*typeAmp,1.80,1.08],
        [-0.10,0.10,0.10]);
      a.head[0]=0.14;
      if(act==='think'){a.head[0]=0.05;a.head[1]=0.16;
        a.chest[0]-=0.05*sb;}
      if(act==='stretch'){a.spine[0]-=0.16*sb;a.chest[0]-=0.10*sb;
        a.head[0]=-0.08;
        a.upperArm_L[0]-=0.55*sb;a.upperArm_R[0]-=0.55*sb;}
    }else if(poseKind==='meeting'){
      /* upright, hands folded in her lap, head up toward the table */
      arm(1,[0,0,0.16],[-0.58,0,1.27],[0,1.80,1.20],[-0.08,0.10,0.10]);
      arm(-1,[0,0,0.16],[-0.58,0,1.27],[0,1.80,1.20],[-0.08,0.10,0.10]);
      a.head[0]=0.04*sb;
    }else{
      /* leisure: leaned back, forearms resting wider on armrests */
      arm(1,[0,0,0.16],[-0.10,0,1.07],[-0.35,1.94,1.18],[-0.06,0.10,0.10]);
      arm(-1,[0,0,0.16],[-0.10,0,1.07],[-0.35,1.94,1.18],[-0.06,0.10,0.10]);
      a.head[0]=-0.03*sb;
    }
    rootY=(-0.40+(input.seatLift||0))*sb;
  }else if(input.waving){
    hang(1,0);
    a.shoulder_R=[0,0,-0.04];
    a.upperArm_R=[-0.12,0,2.20];
    /* forearm folds back up-out from the raised upper arm instead
       of continuing across the head; left arm keeps the hang */
    a.foreArm_R=[-0.35,0,-0.50+Math.sin(t*11)*0.38*amp];
    a.hand_R=[0,0,-0.10];
    a.head[2]=Math.sin(t*2.2)*0.05*amp;
    rootY=Math.abs(Math.sin(t*7))*(input.reduced?0.02:0.05);
  }else{
    var breath=Math.sin(t*1.8)*amp;
    a.chest[0]=0.025*breath;a.spine[0]=0.012*breath;
    a.head[1]=Math.sin(t*0.5+4)*0.10*amp;
    a.head[2]=Math.sin(t*0.8+1)*0.03*amp;
    hang(1,0.04*breath);hang(-1,-0.04*breath);
    rootY=breath*(input.reduced?0.004:0.010);
  }
  var reach=Math.max(0,Math.min(1,input.doorReach||0));
  if(reach>0.001){
    /* right arm reaches forward to handle height from the hang,
       elbow follows, shoulder and chest assist — doorReach 0→1 */
    var target={shoulder_R:[-0.30,0,-0.04],upperArm_R:[-0.79,0,-1.15],
      foreArm_R:[-0.36,-1.80,-1.20],hand_R:[-0.15,-0.10,-0.08]};
    Object.keys(target).forEach(function(name){
      for(var i=0;i<3;i++)
        a[name][i]=a[name][i]*(1-reach)+target[name][i]*reach;
    });
    a.chest[0]+=0.07*reach;a.head[0]+=0.05*reach;
  }
  return{angles:a,rootY:rootY};
}
/* Convert Vivy's loaded mesh to a SkinnedMesh in place. Weight
   computation is chunked with main-thread yields so the 36,972
   vertices never block loading/frames in one slice. */
async function rigVivySkeleton(model,look){
  var mesh=null;
  model.traverse(function(n){if(!mesh&&(n.isMesh||n.isSkinnedMesh))mesh=n;});
  if(!mesh)throw new Error('Vivy GLB 入面搵唔到 mesh');
  model.updateMatrixWorld(true);
  var geometry=mesh.geometry.clone();
  geometry.applyMatrix4(mesh.matrix);
  geometry.computeBoundingBox();
  var bb=geometry.boundingBox;
  var bounds={minX:bb.min.x,maxX:bb.max.x,minY:bb.min.y,maxY:bb.max.y,
    minZ:bb.min.z,maxZ:bb.max.z};
  var joints=fitVivyJoints(vivyJointPositions(bounds),bounds,look);
  var names=Object.fromEntries(VIVY_BONE_DEFS.map((d,i)=>[d.name,i]));
  var pos=geometry.attributes.position;
  var count=pos.count;
  var skinIndex=new Uint16Array(count*4);
  var skinWeight=new Float32Array(count*4);
  var minSum=Infinity,maxSum=0,totalInfluences=0,maxInfluences=0;
  var CHUNK=6000;
  var skinCtx=vivySkinContext(joints,bounds);
  for(var start=0;start<count;start+=CHUNK){
    var end=Math.min(count,start+CHUNK);
    for(var i=start;i<end;i++){
      var pairs=vivySkinWeightsFast(skinCtx,
        pos.getX(i),pos.getY(i),pos.getZ(i));
      pairs=refineVivyWeights(pairs,bounds,pos.getX(i),pos.getY(i),pos.getZ(i),names);
      var sum=0;
      for(var k=0;k<pairs.length;k++){
        skinIndex[i*4+k]=pairs[k][0];
        skinWeight[i*4+k]=pairs[k][1];
        sum+=pairs[k][1];
      }
      if(sum<minSum)minSum=sum;
      if(sum>maxSum)maxSum=sum;
      totalInfluences+=pairs.length;
      if(pairs.length>maxInfluences)maxInfluences=pairs.length;
    }
    if(window.__officeLoader&&window.__officeLoader.msg)
      window.__officeLoader.msg('建立緊 Vivy 骨架… '
        +Math.round(end/count*100)+'%');
    if(end<count)await yieldMainThread();
  }
  harmonizeVivyProportions(geometry,joints,bounds);
  geometry.setAttribute('skinIndex',
    new THREE.Uint16BufferAttribute(skinIndex,4));
  geometry.setAttribute('skinWeight',
    new THREE.Float32BufferAttribute(skinWeight,4));
  var bones={},boneList=[];
  VIVY_BONE_DEFS.forEach(function(def){
    var bone=new THREE.Bone();bone.name=def.name;
    var jp=joints[def.name];
    if(def.parent){
      var pp=joints[def.parent];
      bone.position.set(jp.x-pp.x,jp.y-pp.y,jp.z-pp.z);
      bones[def.parent].add(bone);
    }else bone.position.set(jp.x,jp.y,jp.z);
    bones[def.name]=bone;boneList.push(bone);
  });
  var skinned=new THREE.SkinnedMesh(geometry,mesh.material);
  skinned.name='vivy-skinned';
  skinned.castShadow=true;skinned.receiveShadow=false;
  skinned.frustumCulled=false;
  if(mesh.parent)mesh.parent.remove(mesh);
  model.add(bones.hips);
  model.add(skinned);
  model.updateMatrixWorld(true);
  skinned.bind(new THREE.Skeleton(boneList));
  skinned.normalizeSkinWeights();
  return{bones:bones,skinned:skinned,stats:{
    boneCount:boneList.length,
    boneNames:boneList.map(function(bone){return bone.name;}),
    vertices:count,minWeightSum:minSum,maxWeightSum:maxSum,
    maxInfluences:maxInfluences,
    avgInfluences:totalInfluences/count,
    bounds:bounds,joints:joints}};
}
/* VIVY-SKELETON-END */

function installCharacterGlb(who,gltf,look=who){
  if(!gltf||!gltf.scene)throw new Error('GLB 入面冇場景');
  if(!trialLookAllowed(who,look))throw Error('新造型暫時只供 Vivy 試用');
  return ensureBaseMaps(THREE,gltf,look).then(()=>prepareCharacterTextures(gltf.scene,who)).then(async function(texInfo){
    var rig=null;
    if(isVivyTrial(look)){
      let checked=0;
      gltf.scene.traverse(n=>{if(n.isSkinnedMesh){for(const m of [n.material].flat()){
        if(!m.map||!m.normalMap||!m.metalnessMap||!m.roughnessMap)throw Error('新 Vivy 貼圖未齊，請重試');
        checked++;
      }}});
      if(!checked)throw Error('新 Vivy 缺少蒙皮模型');
    }
    if(look==='vivy'||look==='vivy1')rig=await rigVivySkeleton(gltf.scene,look);
    installCharacterGlbReady(who,gltf,texInfo,rig,look);
  });
}
function installCharacterGlbReady(who,gltf,texInfo,rig,look){
  var state=who==='ceo'?ceoGlb:(who==='vivy'?vivyGlb:glbState);
  var holder=who==='ceo'?ceoGlbHolder:(who==='vivy'?vivyGlbHolder:glbHolder);
  var model=gltf.scene;
  if(!model)throw new Error('GLB 入面冇場景');
  var universal=bindHumanoidRig(THREE,model);
  if(!universal.valid)console.warn('[office rig]',look,universal.reason,universal.missing||[]);
  var wrapper=new THREE.Group();wrapper.add(model);
  wrapper.updateMatrixWorld(true);
  var bbox=new THREE.Box3().setFromObject(wrapper,true);
  var size=new THREE.Vector3();bbox.getSize(size);
  if(!isFinite(size.y)||size.y<0.01||size.y>200)
    throw new Error('量唔到模型高度（'+size.y+'）');
  var centre=new THREE.Vector3();bbox.getCenter(centre);
  model.position.x+=-centre.x;
  model.position.y+=-bbox.min.y;
  model.position.z+=-centre.z;
  wrapper.scale.setScalar((isVivyTrial(look)?1.68:rig?1.60:1.75)/size.y); /* Vivy petite stature, staff 1.68m, other hero heights unchanged. */
  model.traverse(function(n){
    if(n.isMesh||n.isSkinnedMesh){
      n.receiveShadow=false;n.frustumCulled=false;n.castShadow=true;
      /* material as authored; only texture upload hardened (tex-v14) */
    }
  });
  /* animation clips: idle / walk auto, sit-type + wave when present */
  var clips=gltf.animations||[];
  var mixer=null,actions={};
  if(clips.length){
    mixer=new THREE.AnimationMixer(model);
    var idle=findGlbClip(clips,[/idle/,/stand/,/breath/,/rest/]);
    var walk=findGlbClip(clips,[/walk/,/locomotion/,/jog/,/run/]);
    var desk=findGlbClip(clips,[/sit/,/typing/,/type/,/work/,/desk/]);
    var wave=findGlbClip(clips,[/wave/,/greet/,/hello/]);
    if(!idle&&!walk){idle=clips[0];walk=clips[1]||clips[0];}
    if(!idle)idle=walk;
    if(!walk)walk=idle;
    actions.idle=mixer.clipAction(idle);
    actions.walk=mixer.clipAction(walk);
    if(desk&&desk!==idle)actions.desk=mixer.clipAction(desk);
    if(wave){
      var waveAction=mixer.clipAction(wave);
      waveAction.setLoop(THREE.LoopOnce,1);waveAction.clampWhenFinished=true;
      actions.wave=waveAction;
      mixer.addEventListener('finished',function(e){
        if(e.action===waveAction)state.current=null;
      });
    }
  }
  // Measure the avatar in a full seated pose before installing the model.
  // Restore authored transforms so the live idle clip starts untouched.
  var savedBones=Object.values(universal.bones).filter(Boolean).map(b=>[b,b.position.clone(),b.quaternion.clone(),b.scale.clone()]);
  var trial=null;
  if(isVivyTrial(look)){
    trial=createVivyTrial(THREE,wrapper,universal,{lite:look==='vivyNewLite'});
    wrapper=trial.root;
  }
  var seatContact=trial?.seatContact||null;
  if(universal.valid&&(rig||actions.desk)){
    var rootY=0;
    if(rig){
      var sit=vivySeatPose(THREE,rig.stats.joints,{sitting:true,sitBlend:1,seatPose:'desk',atDesk:true,seatLift:0,t:0},vivyPoseAngles({t:0}).angles);
      rootY=sit.rootY;
      Object.entries(sit.angles).forEach(([n,v])=>universal.bones[n]?.rotation.set(...v));
    }else{
      actions.desk.reset().play();
      mixer.setTime(Math.min(.8,actions.desk.getClip().duration*.5));
    }
    try{seatContact=rig?vivyPelvisContact(THREE,wrapper,rig):measureSeatContact(THREE,wrapper,universal,rootY);}
    catch(e){console.warn('[office rig] seat sample failed',e);}
    if(mixer)mixer.stopAllAction();
    savedBones.forEach(([b,p,q,sc])=>{b.position.copy(p);b.quaternion.copy(q);b.scale.copy(sc);});
    wrapper.updateMatrixWorld(true);
  }
  if(state.mixer)state.mixer.stopAllAction();
  state.trial?.dispose();
  if(state.model){
    const old=new Set();
    state.model.traverse(n=>{
      if(!n.isMesh)return;
      old.add(n);n.geometry.dispose();n.skeleton?.dispose();
      [n.material].flat().forEach(m=>{
        Object.values(m).forEach(tex=>{if(tex?.isTexture)tex.dispose()});
        m.dispose();
      });
    });
    clickables=clickables.filter(m=>!old.has(m));
    holder.remove(state.model);
  }
  holder.add(wrapper);
  holder.visible=true;
  holder.position.y=0;holder.rotation.set(0,0,0);
  state.model=wrapper;state.mixer=mixer;state.actions=actions;state.trial=trial;state.trialTyping=false;state.trialTarget=null;
  state.texInfo=texInfo||null;
  state.upperArmR=universal.bones.upperArm_R||model.getObjectByName('upperArm_R')||model.getObjectByName('office_armR');
  state.foreArmR=universal.bones.foreArm_R||model.getObjectByName('foreArm_R')||model.getObjectByName('office_elbowR');
  state.handR=universal.bones.hand_R||model.getObjectByName('hand_R')||model.getObjectByName('office_handR');
  state.current=null;state.currentAction=null;state.hasClips=clips.length>0;
  state.bones=rig?universal.bones:null;
  state.humanoid=universal;
  state.seatContact=seatContact||CHAR_SEAT_CALIBRATION[look==='vivy1'?'vivy':look]||null;
  state.seatContactSource=seatContact?(seatContact.source||'mesh'):'fallback';
  state.rigStats={...(rig?.stats||{}),boneCount:universal.count,skinJointCount:universal.skinJointCount||0,
    valid:universal.valid,added:universal.added||[],reason:universal.reason||null,seatContact:state.seatContact,seatContactSource:state.seatContactSource};
  if(rig){state.upperArmR=rig.bones.upperArm_R;
    state.foreArmR=rig.bones.foreArm_R;state.handR=rig.bones.hand_R;
    /* snap the idle hang on at install: the bind pose arms reach
       out, and updateVivyGlb only lerps toward the pose, so
       without this the first frames show the T/A bind pose */
    var snap=vivyPoseAngles({t:0,reduced:reduced});
    Object.keys(snap.angles).forEach(function(name){
      var bone=rig.bones[name];if(!bone)return;
      bone.rotation.set(snap.angles[name][0],snap.angles[name][1],
        snap.angles[name][2]);
    });}
  tagClickable(wrapper,who==='ceo'?'ceo':(who==='vivy'?'vivy':'leo'));
  if(who==='ceo')ceoGlbPlay('idle');
  else if(who==='coo')playGlbAction('idle');
  /* Vivy: original procedural poses use the canonical rig adapter. */
}
/* tex-v14 diagnostics (Leo: tablet textured, desktop Chrome/Brave
   white — upload hardening in prepareCharacterTextures above;
   material otherwise as authored, no light changes). Kept from
   tex-v13: (1) every GLB candidate URL carries
   a cache-bust ?v=<build hash> so a stale cached GLB can never be
   served to a new build; (2) after each character loads, reportTextures()
   reads back mesh material.map / image size / colour to the console
   and __officeCharDebug only — no on-screen debug badge (owner
   removed the bottom-left texVersion block 2026-12-30). The
   hash is FNV-1a over the two bundled asset URLs (which embed the
   bundler's content hash), so it changes exactly when a GLB does. */
var TEX_BUILD_HASH=(function(){
  var s='tex-v15-embedded|'+CEO_RIGGED_DATA_BYTES+'|'
    +COO_RIGGED_DATA_BYTES+'|'+VIVY_DATA_BYTES,h=0x811c9dc5;
  for(var i=0;i<s.length;i++){h^=s.charCodeAt(i);h=Math.imul(h,0x01000193);}
  return ('0000000'+(h>>>0).toString(16)).slice(-8);
})();
var texReport={ceo:null,coo:null,vivy:null};
function reportTextures(who){
  var state=who==='ceo'?ceoGlb:(who==='vivy'?vivyGlb:glbState);
  var mats=[];
  if(state.model)state.model.traverse(function(n){
    if(!(n.isMesh||n.isSkinnedMesh))return;
    (Array.isArray(n.material)?n.material:[n.material]).forEach(function(m){
      if(!m||mats.indexOf(m)>=0)return;mats.push(m);
    });
  });
  var report={loaded:!!state.model,buildHash:TEX_BUILD_HASH,
    texInfo:state.texInfo||null,
    materials:mats.map(function(m){
      return{name:m.name||'',type:m.type,hasMap:!!m.map,
        size:m.map&&m.map.image
          ?[m.map.image.width||0,m.map.image.height||0]:null,
        color:m.color?'#'+m.color.getHexString():null,
        mapColorSpace:m.map?m.map.colorSpace:null,
        mapFlipY:m.map?m.map.flipY:null,
        mapMinFilter:m.map?m.map.minFilter:null,
        mapGenerateMipmaps:m.map?m.map.generateMipmaps:null,
        mapAnisotropy:m.map?m.map.anisotropy:null,
        mapImageKind:m.map&&m.map.image
          ?(m.map.image.tagName
            ?String(m.map.image.tagName).toLowerCase():'bitmap')
          :null,
        opacity:m.opacity,transparent:m.transparent,
        depthWrite:m.depthWrite};
    })};
  texReport[who]=report;
  console.log('[tex-v15] reportTextures '+who.toUpperCase()+' '
    +JSON.stringify(report));
  return report;
}
/* tex-v12 URL resolution, kept: same bundled-asset fetch + zero
   material processing as tex-v10 (Vivy's old-Live method), but the
   asset URL is resolved to
   an ABSOLUTE http(s) URL before GLTFLoader sees it. On Leo's device
   the page runs in a sandboxed iframe whose document base is opaque
   (about:srcdoc / blob), so fetch('./assets/ceo-rigged-<hash>.glb')
   threw "Failed to parse URL". The SDK resolves its ./actions
   endpoint against location.href for the same reason, so that is the
   first base tried; import.meta.url and script-src bases follow
   (bundle JS lives in assets/ next to the GLBs, hence the ../ and
   sibling variants). Candidates are tried in order until one loads;
   only http(s) resolutions are accepted, so an opaque base can never
   reach GLTFLoader. No embedded copy, no parse-from-buffer path. */
function characterGlbCandidates(asset){
  var out=[],seen={};
  function push(u){
    if(!u)return;
    try{
      var p=new URL(u);
      if(p.protocol!=='http:'&&p.protocol!=='https:')return;
      /* tex-v14 cache-bust: pin every candidate to this build hash */
      if(!p.searchParams.get('v'))p.searchParams.set('v',TEX_BUILD_HASH);
      u=p.href;
    }catch(e){return;}
    if(seen[u])return;
    seen[u]=1;out.push(u);
  }
  function resolve(rel,base){
    if(!base)return;
    try{push(new URL(rel,base).href);}catch(e){}
  }
  var clean=String(asset||'').replace(/^\.\//,'');
  var file=clean.split('/').pop()||clean;
  /* 1. Page URL base, exactly like the SDK's ./actions resolution
        (search/hash stripped; never carries credentials). */
  var pageBase='';
  try{
    var loc=new URL(window.location.href);
    loc.search='';loc.hash='';pageBase=loc.href;
  }catch(e){}
  resolve(asset,pageBase);
  /* 2. Module/script bases: the bundle sits in assets/ beside the
        GLBs, so ../<asset> and ./<file> are the sibling forms. */
  var scriptBases=[];
  try{if(import.meta&&import.meta.url)scriptBases.push(import.meta.url);}catch(e){}
  try{
    if(document.currentScript&&document.currentScript.src)
      scriptBases.push(document.currentScript.src);
    var scripts=document.scripts||[];
    for(var i=0;i<scripts.length;i++)
      if(scripts[i].src)scriptBases.push(scripts[i].src);
  }catch(e){}
  try{
    var res=performance.getEntriesByType('resource')||[];
    for(var j=0;j<res.length;j++)
      if(res[j].initiatorType==='script'&&/\.m?js($|\?)/.test(res[j].name))
        scriptBases.push(res[j].name);
  }catch(e){}
  scriptBases.forEach(function(base){
    resolve('../'+clean,base);
    resolve('./'+file,base);
    resolve(asset,base);
  });
  /* 3. Document base / referrer, when they are real http(s) URLs. */
  resolve(asset,document.baseURI);
  resolve(asset,document.referrer);
  return out;
}
function embeddedB64(who){
  var entry=CHARACTER_GLB_EMBEDDED[who];
  if(entry.b64)return Promise.resolve(entry.b64);
  if(!window.__officeVivyGlbB64)
    return Promise.reject(new Error('Vivy 模型通道未準備好'));
  return window.__officeVivyGlbB64().then(function(chunks){
    entry.b64=chunks;
    return chunks;
  });
}
function decodeEmbeddedGlb(who){
  var entry=CHARACTER_GLB_EMBEDDED[who];
  if(!entry)return Promise.reject(new Error('冇內嵌模型：'+who));
  if(who==='vivy')return loadVivyGlbBuffer();
  return embeddedB64(who).then(function(b64Chunks){
    return decodeEmbeddedGlbBytes(who,entry,b64Chunks,false);
  });
}
/* Vivy buffer pipeline (2026-12-30): textures downscaled to
   1024x1024 JPEG like CEO/COO (owner decision), so her GLB is
   1,822,340 bytes and transport is 1,844,060 base64 chars in
   1 action slice (was 28,783,868 bytes / 36,040,684 chars / 7
   slices with 4096 PNGs; original kept in backups/). Geometry
   and skeleton are byte-identical. Two load changes:
   1. Prefetch: fetch+decode starts at scene init, in parallel
      with CEO/COO (network-bound; decode slices yield), instead
      of after CEO+COO finished plus an idle wait. Parse/install
      still runs last, sequentially, after the idle wait.
   2. IndexedDB cache of the decoded, SHA-256-verified GLB keyed
      by that hash: repeat opens skip the fetch, base64
      decode and gunzip entirely. Any cache failure (unavailable
      in the sandboxed iframe, quota, hash/length mismatch)
      deletes the entry and falls back to the fetch path; a new
      GLB hash is a new key and stale 'vivy:' keys are pruned on
      write, so an old model can never linger. */
/* tex-v15: versioned cache key — a stale/corrupt entry from an
   older texture pipeline can never be reused; vivyCachePut
   prunes every other 'vivy:' key on write */
var VIVY_GLB_CACHE_KEY='vivy:tex-v15:'+VIVY_GLB_SHA256;
var vivyGlbBufferPromise=null;
function vivyCacheDb(){
  return new Promise(function(resolve){
    try{
      if(typeof indexedDB==='undefined')return resolve(null);
      var req=indexedDB.open('3d-office-glb-cache',1);
      req.onupgradeneeded=function(){
        req.result.createObjectStore('glb');};
      req.onsuccess=function(){resolve(req.result);};
      req.onerror=function(){resolve(null);};
      req.onblocked=function(){resolve(null);};
    }catch(e){resolve(null);}
  });
}
function vivyCacheGet(){
  return vivyCacheDb().then(function(db){
    if(!db)return null;
    return new Promise(function(resolve){
      try{
        var req=db.transaction('glb','readonly')
          .objectStore('glb').get(VIVY_GLB_CACHE_KEY);
        req.onsuccess=function(){resolve(req.result||null);};
        req.onerror=function(){resolve(null);};
      }catch(e){resolve(null);}
    });
  }).catch(function(){return null;});
}
function vivyCachePut(buffer){
  vivyCacheDb().then(function(db){
    if(!db)return;
    try{
      var store=db.transaction('glb','readwrite').objectStore('glb');
      store.put(buffer,VIVY_GLB_CACHE_KEY);
      var keysReq=store.getAllKeys();
      keysReq.onsuccess=function(){
        (keysReq.result||[]).forEach(function(k){
          if(typeof k==='string'&&k.indexOf('vivy:')===0
            &&k!==VIVY_GLB_CACHE_KEY)store.delete(k);
        });
      };
    }catch(e){/* cache is best-effort */}
  }).catch(function(){});
}
function vivyCacheDelete(){
  vivyCacheDb().then(function(db){
    if(!db)return;
    try{
      db.transaction('glb','readwrite').objectStore('glb')
        .delete(VIVY_GLB_CACHE_KEY);
    }catch(e){}
  }).catch(function(){});
}
function verifyVivyBuffer(buffer){
  if(!buffer||buffer.byteLength!==VIVY_GLB_BYTES)
    return Promise.reject(new Error('Vivy GLB 長度唔啱'));
  if(!(window.crypto&&crypto.subtle&&crypto.subtle.digest))
    return Promise.resolve(buffer);
  return crypto.subtle.digest('SHA-256',buffer).then(function(d){
    var hex=Array.prototype.map.call(new Uint8Array(d),
      function(x){return ('0'+x.toString(16)).slice(-2);}).join('');
    window.__officeVivySha256=hex;
    if(hex!==VIVY_GLB_SHA256)
      throw new Error('Vivy GLB sha256 唔啱：'+hex);
    return buffer;
  });
}
function loadVivyGlbBuffer(){
  if(vivyGlbBufferPromise)return vivyGlbBufferPromise;
  var entry=CHARACTER_GLB_EMBEDDED.vivy;
  vivyGlbBufferPromise=vivyCacheGet().then(function(cached){
    if(cached)return verifyVivyBuffer(cached).catch(function(){
      vivyCacheDelete();
      return fetchAndDecodeVivy(entry);
    });
    return fetchAndDecodeVivy(entry);
  });
  /* A failed load must not poison retries (same rule as the
     chunk fetch in App.tsx). */
  vivyGlbBufferPromise.catch(function(){
    vivyGlbBufferPromise=null;});
  return vivyGlbBufferPromise;
}
function fetchAndDecodeVivy(entry){
  return embeddedB64('vivy').then(function(b64Chunks){
    /* Quiet: prefetch runs beside CEO/COO, whose loader messages
       it must not overwrite. */
    return decodeEmbeddedGlbBytes('vivy',entry,b64Chunks,true);
  }).then(function(buffer){
    vivyCachePut(buffer);
    return buffer;
  });
}
/* Yield the main thread between decode slices: a multi-MB b64
   join+atob+charCode loop in one go blocked the page
   (loader animation, timers, first frame) for the whole decode —
   the 2026-12-30 "space broken / 180s timeout" report. Slices of
   1M b64 chars (multiple of 4, so atob boundaries stay valid) with
   a setTimeout yield after each keep the page responsive and let
   the loader show real decode progress. */
function yieldMainThread(){
  return new Promise(function(resolve){setTimeout(resolve,0);});
}
var CHAR_LOAD_LABEL={ceo:'CEO',coo:'COO',vivy:'Vivy'};
async function decodeEmbeddedGlbBytes(who,entry,b64Chunks,quiet){
  if(typeof DecompressionStream==='undefined')
    throw new Error('呢個瀏覽器冇 DecompressionStream，解唔到內嵌模型');
  var totalChars=0;
  for(var p=0;p<b64Chunks.length;p++)totalChars+=b64Chunks[p].length;
  var gz=new Uint8Array(Math.floor(totalChars*3/4)+3);
  var gzLen=0,carry='',decodedChars=0;
  var SLICE=1048576; /* 1M chars, divisible by 4 */
  function decodeSlice(slice){
    var bin=atob(slice);
    for(var i=0;i<bin.length;i++)gz[gzLen++]=bin.charCodeAt(i);
    decodedChars+=slice.length;
  }
  for(var q=0;q<b64Chunks.length;q++){
    carry+=b64Chunks[q];
    while(carry.length>=SLICE){
      decodeSlice(carry.slice(0,SLICE));
      carry=carry.slice(SLICE);
      if(!quiet&&window.__officeLoader&&window.__officeLoader.msg)
        window.__officeLoader.msg('解碼緊 '+(CHAR_LOAD_LABEL[who]||who)
          +' 模型… '+Math.round(decodedChars/totalChars*100)+'%');
      await yieldMainThread();
    }
  }
  if(carry)decodeSlice(carry);
  gz=gz.subarray(0,gzLen);
  var stream=new Blob([gz]).stream()
    .pipeThrough(new DecompressionStream('gzip'));
  return new Response(stream).arrayBuffer().then(function(buffer){
    if(buffer.byteLength!==entry.bytes)
      throw new Error(who+' GLB 解壓長度唔啱：'+buffer.byteLength
        +'（應為 '+entry.bytes+'）');
    if(who!=='vivy')return buffer;
    return verifyVivyBuffer(buffer);
  });
}
function loadCharacterGlb(who,isRetry){
  const look=looks.chosen[who];
  charLoad[who]='loading';charLoadError[who]='';refreshCharLoadUi();
  if(window.__officeLoader&&window.__officeLoader.msg)
    window.__officeLoader.msg('載入緊 '+(CHAR_LOAD_LABEL[who]||who)+' 模型…');
  var settled=false,resolveSettled=null;
  var settledPromise=new Promise(function(resolve){
    resolveSettled=resolve;});
  function done(ok,err){
    if(settled)return;settled=true;
    if(resolveSettled)resolveSettled(ok);
    charLoad[who]=ok?'loaded':'failed';
    if(!ok){
      charLoadError[who]=String((err&&err.message)||err||'未知錯誤');
      texReport[who]={loaded:false,buildHash:TEX_BUILD_HASH,
        error:charLoadError[who],materials:[]};
      console.log('[tex-v15] reportTextures '+who.toUpperCase()
        +' load-failed '+charLoadError[who]);
        }
    refreshCharLoadUi();
    if(!isRetry)charSettled();
  }
  function install(gltf){
    Promise.resolve()
      .then(function(){return installLook(who,look,gltf);})
      .then(function(){reportTextures(who);done(true);})
      .catch(function(e){
        console.warn(who+' model: '+((e&&e.message)||e));done(false,e);
      });
  }
  if(!THREE.GLTFLoader){done(false,new Error('GLTFLoader 未載入'));
    return settledPromise;}
  readLook(look).then(function(buffer){
    new THREE.GLTFLoader().parse(buffer,'',install,function(e){
      done(false,e instanceof Error?e
        :new Error(String((e&&e.message)||e||who+' GLB parse 失敗')));
    });
  }).catch(function(e){done(false,e);});
  return settledPromise;
}
/* Characters parse/install strictly one at a time (CEO, then COO,
   then Vivy last): three concurrent decode+parse pipelines
   used to saturate the main thread at startup so the loader, timers
   and first frame all froze together. Sequential + sliced decode
   keeps the scene interactive while later characters stream in; a
   failed character still shows the error banner with retry, no
   fallback. Vivy's fetch+decode is the one exception: it is
   network-bound with yielding decode slices, so it prefetches in
   parallel from init (loadVivyGlbBuffer) and only her parse waits
   its turn — previously her fetch did not even start until
   CEO+COO had finished and an idle wait had elapsed. */
function waitForIdle(){
  return new Promise(function(resolve){
    if(typeof requestIdleCallback==='function')
      requestIdleCallback(function(){resolve();},{timeout:3000});
    else setTimeout(resolve,50);
  });
}
async function loadCharactersSequentially(isRetry){
  /* Start Vivy's fetch/decode (or cache read) now, beside CEO/COO;
     her parse/install below still runs last. Errors surface when
     her turn comes (decodeEmbeddedGlb returns the same promise);
     the catch here only prevents an unhandled rejection if the
     user never reaches her turn. */
  if(Object.values(looks.chosen).includes('vivy'))loadVivyGlbBuffer().catch(function(){});
  for(var i=0;i<3;i++){
    var who=['ceo','coo','vivy'][i];
    if(isRetry&&charLoad[who]==='loaded')continue;
    /* The 28MB Vivy parse/install is the heaviest single step:
       let the first frames and any user input go first. */
    if(who==='vivy'&&!isRetry)await waitForIdle();
    await loadCharacterGlb(who,isRetry);
    await yieldMainThread();
  }
}
function retryCharacterGlbs(){
  loadCharactersSequentially(true);
}
if(glbRetryBtn)glbRetryBtn.addEventListener('click',retryCharacterGlbs);
var charErrorRetry=document.getElementById('charErrorRetry');
if(charErrorRetry)charErrorRetry.addEventListener('click',retryCharacterGlbs);
const wardrobeBuffers=new Map();
async function readLook(id){
  if(['ceo','coo','vivy'].includes(id))return decodeEmbeddedGlb(id);
  // Cache only the alternate Vivy look when it is actually requested.
  if(id==='vivy1'||isVivyTrial(id)){
    if(!wardrobeBuffers.has(id)){
      if(isVivyTrial(id))for(const key of wardrobeBuffers.keys())if(isVivyTrial(key))wardrobeBuffers.delete(key);
      const task=api.getOfficeLook({id}).then(payload=>decodeEmbeddedGlbBytes(id,payload,[payload.chunk],true))
        .catch(e=>{wardrobeBuffers.delete(id);throw e;});
      wardrobeBuffers.set(id,task);
    }
    return wardrobeBuffers.get(id);
  }
  const payload=await api.getOfficeLook({id});
  return decodeEmbeddedGlbBytes(id,payload,[payload.chunk],true);
}
function speechName(anchor){
  return anchor===vivyRoot?charName('vivy')+' · CCO':anchor===cooRoot?charName('coo')+' · COO':charName('ceo')+' · CEO';
}
function refreshIdentity(){
  for(const who of ['ceo','coo','vivy']){
    const button=document.querySelector('#charDock button[data-char="'+who+'"]');
    const label=charName(who),title=label+' · '+(who==='vivy'?'CCO':who.toUpperCase());
    if(button){
      button.title=title;button.setAttribute('aria-label',title);
      if(button.nextElementSibling)button.nextElementSibling.textContent=label;
    }
    const head=document.querySelector('.personRow[data-who="'+who+'"] .pHead b');
    if(head)head.textContent=label;
  }
  for(const [id,plate,sign,color] of [['ceo',ceoPlate,ceoSign,'#e8a83c'],['coo',leoPlate,leoSign,'#5da8d8']]){
    plate.userData.redraw(charName(id),id.toUpperCase(),color);
    sign.userData.redraw(charName(id),id.toUpperCase(),color);
  }
  el('bubbleWho').textContent=speechName(bubbleAnchor);renderFollow();
}
const activeLook={},switching=new Set();
async function installLook(who,id,gltf){
  if(id==='vroid'||gltf.parser?.json?.extensions?.VRM)gltf.scene.rotation.y=Math.PI;
  const previous=charTexRegistry[who];
  try{await installCharacterGlb(who,gltf,id);}
  catch(error){charTexRegistry[who]=previous;throw error;}
  activeLook[who]=id;
}
async function changeLook(who,id,commit,file){
  const note=el('lookNote');
  if(charLoad[who]==='loading'||switching.has(who)){note.textContent='角色載入中，請稍後再試。';return;}
  if(!file&&activeLook[who]===id){commit();return;}
  switching.add(who);
  try{
    note.textContent='正在載入造型…';
    if(file&&file.size>80*1024*1024)throw Error('檔案超過 80 MB');
    const bytes=file?await file.arrayBuffer():await readLook(id);
    const gltf=await new THREE.GLTFLoader().parseAsync(bytes,'');
    const report=file&&el('rigAuto').checked?fitAvatar(THREE,gltf):'本機預覽';
    await installLook(who,id,gltf);
    charLoad[who]='loaded';charLoadError[who]='';refreshCharLoadUi();
    if(file){const r=rigStateOf(who).humanoid;note.textContent=r?.valid?report+'；已接入 23 關節共用骨架':report+'；未能映射共用骨架，原模型保留';}else commit();
    reportTextures(who);
  }catch(err){note.textContent='未能切換造型。'+err.message;}
  finally{switching.delete(who);}
}
looks.bind(changeLook,refreshIdentity);
el('glbBtnPanel').onclick=()=>el('glbFile').click();
el('glbFile').onchange=e=>{
  const file=e.target.files[0];
  if(file)changeLook(el('rigTarget').value,'preview',null,file);
  e.target.value='';
};

refreshCharLoadUi();
loadCharactersSequentially(false);
window.__officeCharDebug=function(){
  function info(state){
    if(!state.model)return{loaded:false};
    var mats=[];
    state.model.traverse(function(n){
      if(!(n.isMesh||n.isSkinnedMesh))return;
      (Array.isArray(n.material)?n.material:[n.material]).forEach(function(m){
        if(!m||mats.indexOf(m)>=0)return;mats.push(m);
      });
    });
    return{loaded:true,rig:state.rigStats||null,trial:!!state.trial,typing:!!state.trialTyping,face:state.trial?{...state.trial.surface.face.state,vertices:state.trial.surface.faceVertices}:null,cloth:state.trial?.surface.cloth.counts||null,texInfo:state.texInfo||null,
      materials:mats.map(function(m){
      return{name:m.name||'',type:m.type,
        map:!!m.map,
        mapSize:m.map&&m.map.image
          ?[m.map.image.width||0,m.map.image.height||0]:null,
        mapColorSpace:m.map?m.map.colorSpace:null,
        mapFlipY:m.map?m.map.flipY:null,
        mapMinFilter:m.map?m.map.minFilter:null,
        mapGenerateMipmaps:m.map?m.map.generateMipmaps:null,
        mapAnisotropy:m.map?m.map.anisotropy:null,
        mapImageKind:m.map&&m.map.image
          ?(m.map.image.tagName
            ?String(m.map.image.tagName).toLowerCase():'bitmap')
          :null,
        normalMap:!!m.normalMap,metalnessMap:!!m.metalnessMap,
        roughnessMap:!!m.roughnessMap,
        metalness:m.metalness,roughness:m.roughness,
        specularIntensity:m.specularIntensity,
        specularColor:m.specularColor
          ?[m.specularColor.r,m.specularColor.g,m.specularColor.b]:null,
        emissiveMap:!!m.emissiveMap,
        emissiveIntensity:m.emissiveIntensity!==undefined
          ?m.emissiveIntensity:null,
        envMap:!!m.envMap,transparent:m.transparent,opacity:m.opacity,
        toneMapped:m.toneMapped,
        color:m.color?'#'+m.color.getHexString():null,
        side:m.side};
    })};
  }
  return{texVersion:'tex-v15',buildHash:TEX_BUILD_HASH,
    vivyCacheKey:VIVY_GLB_CACHE_KEY,
    texRegistry:{ceo:charTexRegistry.ceo
        ?charTexRegistry.ceo.textures.length:0,
      coo:charTexRegistry.coo?charTexRegistry.coo.textures.length:0,
      vivy:charTexRegistry.vivy
        ?charTexRegistry.vivy.textures.length:0},
    textures:texReport,
    urls:{embedded:true,ceo:CEO_RIGGED_DATA_BYTES,
      coo:COO_RIGGED_DATA_BYTES,vivy:VIVY_DATA_BYTES},
    resolvedUrls:{embedded:'ceo/coo gzip+base64 in client bundle; vivy gzip+base64 via actions, no asset fetch'},
    pageBase:String(window.location.href).split('?')[0],
    documentBase:String(document.baseURI).split('?')[0],
    ceo:info(ceoGlb),coo:info(glbState),vivy:info(vivyGlb),
    vivyRig:{look:activeLook.vivy||null,hasClips:vivyGlb.hasClips,procedural:false,skinned:!!(vivyGlb.bones||vivyGlb.trial),
      stats:vivyGlb.rigStats||null,
      embedded:true,bytes:activeLook.vivy==='vivyNew'?5170872:activeLook.vivy==='vivyNewLite'?1854604:VIVY_GLB_BYTES,
      sha256:isVivyTrial(activeLook.vivy)?null:window.__officeVivySha256||null},
    load:{ceo:charLoad.ceo,coo:charLoad.coo,vivy:charLoad.vivy},
    errors:{ceo:charLoadError.ceo,coo:charLoadError.coo,
      vivy:charLoadError.vivy}};
};
/* Door-handle reach: after the clip mixer poses the skeleton, swing
   the right upper arm forward (chest-space X rotation) in proportion
   to actor.doorReach, which the door system syncs with the leaf
   swing — hand goes to the handle as the door opens, holds while
   passing, releases after. */
var doorReachQuat=new THREE.Quaternion();
var doorReachAxis=new THREE.Vector3(1,0,0);
function applyDoorReach(state,a){
  var reach=a.doorReach||0;
  if(reach<0.01||!state.upperArmR)return;
  doorReachQuat.setFromAxisAngle(doorReachAxis,-1.15*reach);
  state.upperArmR.quaternion.premultiply(doorReachQuat);
  if(state.foreArmR){
    doorReachQuat.setFromAxisAngle(doorReachAxis,-0.3*reach);
    state.foreArmR.quaternion.premultiply(doorReachQuat);
  }
}
function deskClipScale(a){
  if(!a.sitting||!a.atDesk||a.moving)return 1;
  var act=a.deskActivity||'burst';
  return act==='burst'?1.15:(act==='mouse'?0.55:
    (act==='think'?0.18:0.35));
}
function rigStateOf(who){return who==='ceo'?ceoGlb:who==='vivy'?vivyGlb:glbState;}
function liveSeatLift(state,a){
  var spot=a.seatAnim?.spot||a.currentSeat;
  if(spot?.seatTop!=null)
    return spot.seatTop/(a.g.scale.y||1)-(state.seatContact?.buttY??.31);
  return a.seatLift||0;
}
function updateCeoGlb(dt,t){updateHumanoid(dt,t,ceoGlb,ceoGlbHolder,actors.ceo,waveUntil);}
function updateGlb(dt,t){
  updateHumanoid(dt,t,glbState,glbHolder,actors.coo,cooWaveUntil);
  leoQuota.position.y+=(2.28-0.62*(actors.coo.sitBlend||0)-leoQuota.position.y)*Math.min(1,dt*6);
}
function updateHumanoid(dt,t,state,holder,a,until){
  if(!state.model)return;
  if(state.bones||state.trial)return updateVivyGlb(dt,t,state,holder,a,until);
  if(state.mixer){
    playMotion(state,motionName(a,state.actions,performance.now()<until));
    state.mixer.update(dt*deskClipScale(a));
    applyDoorReach(state,a);
  }
  var targetY=a.moving?0:liveSeatLift(state,a)*(a.sitBlend||0);
  if(!state.hasClips){
    targetY+=a.moving?Math.abs(Math.sin(t*9))*(reduced?.015:.045):Math.sin(t*1.8)*(reduced?.004:.012);
    holder.rotation.z=a.moving?Math.sin(t*9)*(reduced?.01:.035):holder.rotation.z*.9;
  }
  holder.position.y+=(targetY-holder.position.y)*Math.min(1,dt*6);
}
function updateVivyGlb(dt,t,state,holder,actor,until){
  if(!state)return updateHumanoid(dt,t,vivyGlb,vivyGlbHolder,actors.vivy,vivyWaveUntil);
  if(!state.model)return;
  if(!updateVivyGlb._euler){
    updateVivyGlb._euler=new THREE.Euler();
    updateVivyGlb._quat=new THREE.Quaternion();
  }
  var a=actor;
  if(state.trial){
    const spot=a.seatAnim?.spot||a.currentSeat;
    const scale=a.g.scale.y||1,now=performance.now(),cache=state.trialTarget;
    if(!cache||cache.spot!==spot||cache.scale!==scale||cache.work!==a.atDesk||now>=cache.until){
      let target=null;
      if(spot&&a.atDesk){
        const item=visibleItem(spot.itemId),desk=item&&staffDeskKinds.has(item.kind)?item:item&&seatServeTarget(item,bmItems)?.item;
        if(desk&&staffDeskKinds.has(desk.kind)){
          const k=keyboardAt(desk,spot);
          if(k)target={x:k.x/scale,y:k.y/scale,z:k.z/scale};
        }
      }
      state.trialTarget={spot,scale,work:a.atDesk,target,until:now+500};
    }
    const pose=state.trial.tick({t,phase:a.phase,moving:a.moving,reduced,sitBlend:a.sitBlend,atDesk:a.atDesk,position:{x:a.g.position.x,z:a.g.position.z,yaw:a.g.rotation.y},
      seatTop:(spot?.seatTop??.54)/scale,deskTarget:state.trialTarget.target,waving:now<until,doorReach:a.doorReach,deskActivity:a.deskActivity,
      speaking:bubbleAnchor===vivyRoot&&now<bubbleUntil,speechText:bubbleText.textContent,
      speechProgress:Math.max(0,Math.min(1,(now-bubbleStart)/Math.max(1,bubbleUntil-bubbleStart))),
      detailLevel:qualityStep>=2?.35:qualityStep===1?.7:1,lightLevel:Math.max(.18,Math.min(1,sun.intensity/2.2))},dt);
    holder.position.y+=(pose.rootY-holder.position.y)*Math.min(1,dt*12);
    holder.rotation.set(0,0,0);state.trialTyping=pose.typing;return;
  }
  var input={
    moving:!!a.moving,sitting:(a.sitBlend||0)>0.03,atDesk:!!a.atDesk,
    sitBlend:a.sitBlend||0,seatPose:a.seatPose||null,
    seatLift:liveSeatLift(state,a),phase:a.phase||0,t:t,reduced:reduced,
    deskActivity:a.deskActivity||'burst',
    waving:performance.now()<until,
    doorReach:a.doorReach||0};
  var pose=input.sitting&&state.rigStats?.joints
    ?vivySeatPose(THREE,state.rigStats.joints,input,vivyPoseAngles({t:t,reduced:reduced}).angles)
    :vivyPoseAngles(input);
  var k=Math.min(1,dt*(a.moving?14:8));
  /* Slerp quaternions, never lerp Euler components: sit poses use
     large foreArm y rotations, and component-wise lerp between
     hang and lap swung the forearm through a twisted path. */
  Object.keys(pose.angles).forEach(function(name){
    var bone=state.bones[name];if(!bone)return;
    var target=pose.angles[name];
    updateVivyGlb._euler.set(target[0],target[1],target[2]);
    updateVivyGlb._quat.setFromEuler(updateVivyGlb._euler);
    bone.quaternion.slerp(updateVivyGlb._quat,k);
  });
  holder.position.y+=(pose.rootY-holder.position.y)*k;
  holder.rotation.set(0,0,0);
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
  coffee_machine:1,water_dispenser:1,snack_rack:1,telescope:1,toilet:1};
function actorOf(who){return actors[who];}
function othersOf(who){
  return ['ceo','coo','vivy'].filter(function(w){return w!==who;});}
function modeOf(who){return charModes[who];}
function visibleItem(id){
  for(var i=0;i<bmItems.length;i++)
    if(bmItems[i].id===id&&!bmItems[i].hidden)return bmItems[i];
  return null;
}
/* ---------- seat system (all seats public, Leo 2026-12-31) --
   One chair, one character: every sittable kind is calibrated in
   seats.ts; sofa/bench expose one lockable slot per ~0.95m. A
   seat is reserved BEFORE walking to it (first come, first
   served) and released on arrival failure, a new command, a
   layout/scene change or standing up. There is NO exclusivity:
   former CEO/COO/Vivy main workstations, rest zones and
   future-team seats are public like every other seat. Owner
   identity in seats.ts is only a destination preference. */
var seatLocks={}; /* seat key -> who (this page's simulation) */
var staffDockReservations=Object.create(null); /* temporary, never serialized */
/* Owner/neighbour resolution scans the layout; cache it briefly so
   planning three characters never rescans 787 pieces per pool. */
var seatMetaCache={at:0,owners:{},neighbours:{}};
function seatMetaFresh(){
  var now=performance.now();
  if(now-seatMetaCache.at>2000)
    seatMetaCache={at:now,owners:{},neighbours:{}};
}
function ownerOfCached(item){
  seatMetaFresh();
  if(!(item.id in seatMetaCache.owners))
    seatMetaCache.owners[item.id]=seatOwnerOf(item,bmItems);
  return seatMetaCache.owners[item.id];
}
function seatKeyOf(item,slot){return item.id+':'+(slot||0);}
function reserveSeat(who,spot){
  if(!spot||!spot.sitting)return true;
  var held=seatLocks[spot.key];
  if(held&&held!==who)return false;
  seatLocks[spot.key]=who;
  return true;
}
function releaseSeatKey(who,key){
  if(key&&seatLocks[key]===who)delete seatLocks[key];
}
function releaseActorSeat(who){
  var a=actorOf(who);
  releaseSeatKey(who,a.reservedKey);
  a.reservedKey=null;
}
/* nearest desk/table a chair serves (for facing + pose): returns
   {item,dist,dot} where dot>0 means the furniture sits on the
   chair's backrest side (local +z) — the v9 layout convention,
   where the chair must visually turn to face its desk. */
function seatNeighbour(item,kinds){
  seatMetaFresh();
  var cacheKey=item.id+'|'+kinds.join(',');
  if(cacheKey in seatMetaCache.neighbours)
    return seatMetaCache.neighbours[cacheKey];
  var th=(item.rot||0)*Math.PI/180;
  var vx=Math.sin(th),vz=Math.cos(th); /* local +z in world */
  var best=null;
  bmItems.forEach(function(o){
    if(o===item||o.hidden||kinds.indexOf(o.kind)<0)return;
    var dx=o.x-item.x,dz=o.z-item.z;
    var dist=Math.hypot(dx,dz);
    if(dist>1.9||dist<0.01)return;
    var dot=(dx*vx+dz*vz)/dist;
    if(!best||dist<best.dist)best={item:o,dist:dist,dot:dot};
  });
  seatMetaCache.neighbours[cacheKey]=best;
  return best;
}
function spotForItem(item,who,slot,calibration=rigStateOf(who).seatContact){
  slot=slot||0;
  var th=(item.rot||0)*Math.PI/180;
  var ux=Math.cos(th),uz=-Math.sin(th);   /* local +x in world */
  var vx=Math.sin(th),vz=Math.cos(th);    /* local +z in world */
  function local(lx,lz){
    return[item.x+ux*lx+vx*lz,item.z+uz*lx+vz*lz];
  }
  var spec=SEAT_KIND_SPECS[item.kind];
  var pt,sitting=false,atDesk=false,faceYaw=th+Math.PI;
  var approach=null,seatTop=null,seatAnchor=null,flipped=false,pose=null;
  var owner=ownerOfCached(item);
  var isMain=!!who&&owner===who;
  if(spec&&item.kind!=='desk'&&item.kind!=='workstation'){
    /* Chair facing (Leo 2026-12-31): flipped = the saved rot puts
       the backrest toward the desk/table this seat serves. The
       chair already renders turned 180° empty (seatYawOf), so the
       sitter simply faces the furniture (faceYaw=th) and the
       occupied visual adds NO second turn. Anchor/approach mirror
       with the visual turn so hips land on the same cushion slot
       (sofa/bench slots swap sides under a 180° turn; single
       chairs only move by 2*anchorZ, a few cm). Approach/exit stay
       behind the chair as rendered — away from the served
       desk/table, never inside its footprint. The chair itself
       never moves (Leo 2026-12-31: no chair-pull animation). */
    flipped=seatFacesAway(item,bmItems);
    if(flipped)faceYaw=th;
    var lx=seatSlotX(item,slot)*(flipped?-1:1);
    var anchorZ=(item.kind==='bed'||item.kind==='smallbed'
      ?item.d/2-0.4:spec.anchorZ-seatForwardFor(who,item.kind,calibration))*(flipped?-1:1);
    pt=local(lx,anchorZ);sitting=true;seatTop=spec.seatTop;seatAnchor=spec.seatAnchor;
    /* approach/exit behind the chair as rendered, opposite the
       served desk/table: local -z when flipped (desk on +z),
       local +z when already facing it (desk on -z — the old fixed
       -z approach landed inside the workstation footprint for
       COO隊 AI2), local -z open side when serving nothing */
    var serveT=seatServeTarget(item,bmItems);
    var approachSign=serveT&&Math.abs(serveT.dot)>0.45
      ?(serveT.dot>0?-1:1):-1;
    approach=local(lx,approachSign*(item.d/2+spec.approachGap));
    var nearDesk=seatNeighbour(item,['desk','workstation','pc_desk']);
    var nearTable=seatNeighbour(item,['table']);
    pose=seatPoseFor(item,{isMain:isMain,nearDesk:!!nearDesk,
      nearTable:!!nearTable});
    atDesk=pose==='desk';
  }else if(item.kind==='desk'||item.kind==='workstation'){
    /* sitter's place behind the desk, facing it (local -z) */
    pt=local(0,item.d/2+0.55);sitting=true;atDesk=true;pose='desk';
    seatTop=spec?spec.seatTop:0.57;seatAnchor=spec?spec.seatAnchor:0.66;
    approach=local(0,item.d/2+1.15);
  }else if(item.exist==='coffeeCounter'){
    pt=local(-item.w/2-0.6,0);faceYaw=Math.atan2(ux,uz);
  }else{
    pt=local(0,item.d/2+0.6);
  }
  /* Lift so this character's measured butt contact point rests
     on this seat (seats.ts CHAR_SEAT_CALIBRATION). The old
     seatAnchor-0.66 formula pushed everyone down into the
     cushion; feet dangle by design (chibi legs, 0.54m seat).
     Root scale is 1.22 on phones, 1 otherwise — read it off
     the root so the holder-local lift lands the butt on the
     world seatTop. seatAnchor stays as spec data. */
  var seatLift=seatTop===null?null
    :seatLiftFor(who,seatTop,actorOf(who)?.g.scale.y||1,calibration);
  return{x:pt[0],z:pt[1],sitting:sitting,atDesk:atDesk,faceYaw:faceYaw,
    approach:approach,seatTop:seatTop,seatLift:seatLift,seatAnchor:seatAnchor,seatPose:pose,flipped:flipped,
    owner:owner,isMain:isMain,slot:slot,
    use:item.kind,itemId:item.id,label:item.label,
    key:seatKeyOf(item,slot)};
}
function usableSpots(who,filter){
  var a=actorOf(who),out=[];
  bmItems.forEach(function(item){
    if(item.hidden||!USABLE_KINDS[item.kind])return;
    if(filter&&!filter(item))return;
    if(!canSitOn(who,item,bmItems))return; /* explicit專屬 only; default public */
    var slots=[];
    for(var s=0;s<seatSlotCount(item);s++)slots.push(s);
    slots.forEach(function(slot){
      var spot=spotForItem(item,who,slot);
      var held=seatLocks[spot.key];
      if(held&&held!==who)return; /* one chair, one character */
      spot.dist=Math.hypot(spot.x-a.g.position.x,spot.z-a.g.position.z);
      spot.zone=seatZoneName(item);
      out.push(spot);
    });
  });
  return out;
}
function currentZoneOf(who){
  var a=actorOf(who),best='',bd=1e9;
  bmItems.forEach(function(item){
    if(item.hidden)return;
    var zone=seatZoneName(item);
    if(!zone)return;
    var d=Math.hypot(item.x-a.g.position.x,item.z-a.g.position.z);
    if(d<bd){bd=d;best=zone;}
  });
  return bd<6?best:'';
}
function pickSpots(who,filter){
  var spots=usableSpots(who,filter);
  var zone=currentZoneOf(who);
  spots.forEach(function(s){
    s.score=seatScore({dist:s.dist,zone:s.zone||'',
      jitter:Math.random()*1.6},zone);
  });
  spots.sort(function(p,q){return p.score-q.score;});
  return spots;
}
function pickSpot(who,filter){
  var spots=pickSpots(who,filter);
  return spots.length?spots[0]:null;
}
/* Preferred workstation first (identity in seats.ts), but every
   seat is public: if the preferred chair is taken by someone
   else, work at the nearest free chair/desk instead of standing
   or overlapping the sitter. A desk spot whose neighbouring
   chair is locked by another character is skipped for the same
   reason — the desk seat and that chair are the same place. */
function deskSpot(who){
  var workKind=function(i){
    return i.kind==='chair'||i.kind==='cat_chair'||i.kind==='armchair'
      ||i.kind==='desk'||i.kind==='workstation';};
  var own=usableSpots(who,function(i){
    return ownerOfCached(i)===who&&workKind(i);});
  var ownChair=own.filter(function(s){
    return s.use!=='desk'&&s.use!=='workstation';});
  if(ownChair.length){
    ownChair.sort(function(p,q){return p.dist-q.dist;});
    return ownChair[0];
  }
  var ownChairExists=bmItems.some(function(i){
    return !i.hidden&&ownerOfCached(i)===who
      &&(i.kind==='chair'||i.kind==='cat_chair'||i.kind==='armchair');});
  if(!ownChairExists&&own.length){
    own.sort(function(p,q){return p.dist-q.dist;});
    return own[0];
  }
  /* preferred seat taken (or none): nearest free public work seat,
     chairs before desk spots, skipping desk spots shadowed by a
     chair locked by someone else */
  var pool=usableSpots(who,workKind).filter(function(s){
    if(s.use!=='desk'&&s.use!=='workstation')return true;
    var desk=visibleItem(s.itemId);
    if(!desk)return false;
    return !bmItems.some(function(o){
      if(o.hidden||o===desk)return false;
      if(['chair','cat_chair','armchair','bench'].indexOf(o.kind)<0)
        return false;
      if(Math.hypot(o.x-desk.x,o.z-desk.z)>1.9)return false;
      for(var sl=0;sl<seatSlotCount(o);sl++){
        var held=seatLocks[seatKeyOf(o,sl)];
        if(held&&held!==who)return true;
      }
      return false;
    });
  });
  if(!pool.length)return null;
  pool.sort(function(p,q){
    var pc=(p.use==='desk'||p.use==='workstation')?1:0;
    var qc=(q.use==='desk'||q.use==='workstation')?1:0;
    return pc-qc||p.dist-q.dist;
  });
  return pool[0];
}
function isCoffeeItem(item){
  return item.exist==='coffeeCounter'||item.kind==='fridge'
    ||item.kind==='vending'
    ||(item.kind==='counter'&&/咖啡|coffee/i.test(item.label||''));
}
function coffeeSpot(who){
  return pickSpot(who,isCoffeeItem)
    ||pickSpot(who,function(i){
      return i.kind==='sofa'||i.kind==='armchair'||i.kind==='bench'
        ||i.kind==='counter';});
}
/* Meeting = a real meeting chair (reserved, one per character),
   else the nearest public chair; with no free chair the character
   stands by the meeting table instead of sitting on air or taking
   someone's main seat. */
function meetingSpots(who){
  /* Every candidate, best first: one blocked chair/approach must
     not cancel the whole meeting command (Leo 2026-12-31: called
     COO to the meeting room and he never moved). */
  var seats=pickSpots(who,function(i){
      return isSeatKind(i.kind)&&/會議/.test(i.label||'');});
  if(!seats.length)seats=pickSpots(who,function(i){
      return i.kind==='chair'||i.kind==='cat_chair'
        ||i.kind==='armchair';});
  seats.forEach(function(seat){
    seat.seatPose='meeting';seat.atDesk=false;});
  if(seats.length)return seats;
  var tables=pickSpots(who,function(i){return i.kind==='table';});
  tables.forEach(function(table){
    table.sitting=false;table.atDesk=false;table.seatPose=null;});
  return tables;
}
function meetingSpot(who){
  var spots=meetingSpots(who);
  return spots.length?spots[0]:null;
}

/* ---- sit / stand animation ----
   Walk to the approach point, turn to face the seat direction,
   bend knees and settle (sitBlend 0->1 drives the GLB sit clip /
   Vivy pose / body sink). Standing reverses it. The chair never
   moves — no chair-pull animation (Leo 2026-12-31); its facing
   yaw is permanent (seatYawOf, empty and occupied alike) and the
   animation adds no rotation and no offset. Any new task
   interrupts instantly: the animation cancels, the lock
   releases. */
function seatVisualOf(a){
  return a.seatVisual||null;
}
function setSeatVisual(a,spot){
  if(!spot||!spot.sitting){a.seatVisual=null;return;}
  /* zero offset always: the chair stays exactly where it is */
  a.seatVisual={itemId:spot.itemId,dx:0,dz:0,rot:0};
}
function restoreSeatVisual(a){a.seatVisual=null;}
/* Re-apply the seat visual every frame (after the ECS transform
   system, which only writes on layout apply): group position =
   saved item position (offset always zero), rotation = saved
   rot + permanent facing yaw. Layout data is never touched. */
function applySeatVisuals(){
  ['ceo','coo','vivy'].forEach(function(who){
    var a=actorOf(who),v=seatVisualOf(a);
    if(!v)return;
    var item=visibleItem(v.itemId);
    if(!item){a.seatVisual=null;return;}
    var grp=bmItemGroup(item);
    if(!grp)return;
    grp.position.x=item.x+v.dx;
    grp.position.z=item.z+v.dz;
    var base=item.exist&&bmRegistry[item.exist]
      ?bmRegistry[item.exist].baseRot:0;
    /* same seatYawOf the empty chair renders with — occupied adds
       nothing, never a second 180° (no double-flip) */
    grp.rotation.y=base+(item.rot||0)*Math.PI/180+seatYawOf(item);
  });
}
function easeSeat(t){return t<0.5?2*t*t:1-Math.pow(-2*t+2,2)/2;}
function startSitAnim(who,spot){
  var a=actorOf(who);
  a.seatAnim={phase:'sit',t:0,dur:reduced?0.25:0.62,spot:spot,
    fromX:a.g.position.x,fromZ:a.g.position.z,
    fromYaw:a.g.rotation.y};
  a.faceYaw=spot.faceYaw;
  a.seatLift=spot.seatLift;a.seatPose=spot.seatPose;a.atDesk=spot.atDesk;
}
function startStandAnim(who){
  var a=actorOf(who);
  var spot=a.currentSeat;
  var exit=a.seatExit||[a.g.position.x,a.g.position.z];
  a.seatAnim={phase:'stand',t:0,dur:reduced?0.22:0.5,spot:spot,
    fromX:a.g.position.x,fromZ:a.g.position.z,
    exitX:exit[0],exitZ:exit[1],fromYaw:a.g.rotation.y};
}
function cancelSeatAnim(who){
  var a=actorOf(who);
  if(!a.seatAnim)return; /* seated/walking: visual stays as-is */
  if(a.seatAnim.phase==='stand'){
    a.sitting=false;a.atDesk=false;a.seatPose=null;
    a.currentSeat=null;a.seatExit=null;
  }
  a.seatAnim=null;
  restoreSeatVisual(a);
}
function updateSeatAnim(who,dt){
  var a=actorOf(who),anim=a.seatAnim;
  if(!anim){
    var target=a.sitting?1:0;
    a.sitBlend+=(target-a.sitBlend)*Math.min(1,dt*6);
    if(a.sitting&&a.currentSeat)
      setSeatVisual(a,a.currentSeat);
    return;
  }
  anim.t+=dt/anim.dur;
  var t=Math.min(1,anim.t),e=easeSeat(t);
  var spot=anim.spot;
  if(anim.phase==='sit'){
    /* first turn in place at the approach point, then step back
       onto the anchor while the knees bend (sitBlend); the chair
       does not move */
    var moveT=easeSeat(Math.max(0,Math.min(1,(t-0.28)/0.72)));
    a.g.position.x=anim.fromX+(spot.x-anim.fromX)*moveT;
    a.g.position.z=anim.fromZ+(spot.z-anim.fromZ)*moveT;
    var dy=spot.faceYaw-anim.fromYaw;
    while(dy>Math.PI)dy-=Math.PI*2;
    while(dy<-Math.PI)dy+=Math.PI*2;
    a.g.rotation.y=anim.fromYaw+dy*easeSeat(Math.min(1,t/0.45));
    a.sitBlend=easeSeat(Math.max(0,Math.min(1,(t-0.35)/0.65)));
    setSeatVisual(a,spot);
    if(t>=1){
      a.seatAnim=null;a.sitting=true;a.atDesk=spot.atDesk;
      a.seatPose=spot.seatPose;a.seatLift=spot.seatLift;
      a.currentSeat=spot;a.seatExit=spot.approach||null;
      a.faceYaw=spot.faceYaw;a.sitBlend=1;
      setSeatVisual(a,spot);
    }
  }else{
    /* rise (sitBlend 1->0) while stepping forward to the exit
       point; the chair does not move */
    a.sitBlend=1-easeSeat(Math.min(1,t/0.7));
    var stepT=easeSeat(Math.max(0,Math.min(1,(t-0.3)/0.7)));
    a.g.position.x=anim.fromX+(anim.exitX-anim.fromX)*stepT;
    a.g.position.z=anim.fromZ+(anim.exitZ-anim.fromZ)*stepT;
    if(spot)setSeatVisual(a,spot);
    if(t>=1){
      a.seatAnim=null;a.sitting=false;a.atDesk=false;
      a.seatPose=null;a.currentSeat=null;a.seatExit=null;
      a.sitBlend=0;restoreSeatVisual(a);
    }
  }
}
/* Departure gate, run before walking each frame: a seated actor
   with a queue first stands up (animation), then walks. A new
   command mid-animation cancels it via cancelSeatAnim. */
function seatDepartureGate(who,dt){
  var a=actorOf(who);
  if(a.seatAnim){updateSeatAnim(who,dt);return true;}
  if(a.sitting&&a.queue.length){
    startStandAnim(who);
    updateSeatAnim(who,dt);
    return true;
  }
  updateSeatAnim(who,dt);
  return false;
}
function wanderPoint(who){
  var a=actorOf(who),others=othersOf(who).map(actorOf);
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
    if(others.some(function(o){
      return Math.hypot(x-o.g.position.x,z-o.g.position.z)<2.4;}))continue;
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
  cancelSeatAnim(who);
  releaseActorSeat(who);
  a.pendingSeat=null;
  a.queue=a.sitting&&a.seatExit?[a.seatExit]:[];
  if(!a.queue.length){a.sitting=false;a.atDesk=false;a.seatPose=null;}
  a.using=null;
  a.plan={state:'idle',until:performance.now()+dur*1000,spot:null};
  if(wave)setWave(who,2000);
}
function exitQueue(a,pts){
  return a.seatExit?[a.seatExit].concat(pts):pts;
}
function seatApproachVariants(spot){
  /* Approach points to try, best first: the calibrated point,
     sideways shifts along the chair front (a neighbour chair /
     table leg can block the centre), further out, then the
     anchor itself. One blocked point used to fail the whole
     command silently. */
  if(!spot.sitting||!spot.approach)return[[spot.x,spot.z]];
  var dx=spot.approach[0]-spot.x,dz=spot.approach[1]-spot.z;
  var len=Math.hypot(dx,dz)||1,ux=dx/len,uz=dz/len;
  var px=-uz,pz=ux,out=[];
  [[0,0],[0.55,0],[-0.55,0],[1.1,0],[-1.1,0],[0,0.5],
   [0.55,0.5],[-0.55,0.5]].forEach(function(o){
    out.push([spot.approach[0]+px*o[0]+ux*o[1],
      spot.approach[1]+pz*o[0]+uz*o[1]]);
  });
  out.push([spot.x,spot.z]);
  return out;
}
function setSeatQueue(a,spot){
  var exit=(a.sitting&&a.seatExit?[a.seatExit]:[]);
  var variants=seatApproachVariants(spot);
  for(var i=0;i<variants.length;i++){
    if(setQueue(a,exit.concat([variants[i]]))){
      /* sit animation starts from wherever we actually arrive */
      if(spot.sitting)spot.approach=variants[i];
      return true;
    }
  }
  a.queue=[];
  return false;
}
function goToSpot(who,spot,dur,fx){
  var a=actorOf(who);
  if(!spot)return false;
  /* already seated on this exact seat: just stay longer */
  if(spot.sitting&&a.sitting&&a.reservedKey===spot.key){
    a.plan={state:'use',spot:spot,
      until:performance.now()+dur*1000};
    return true;
  }
  cancelSeatAnim(who);
  /* reserve before walking (first come, first served); a failed
     path releases the new lock and keeps the current seat */
  if(!reserveSeat(who,spot))return false;
  if(!setSeatQueue(a,spot)){
    if(a.reservedKey!==spot.key)releaseSeatKey(who,spot.key);
    return false;
  }
  if(a.reservedKey&&a.reservedKey!==spot.key)
    releaseSeatKey(who,a.reservedKey);
  a.reservedKey=spot.sitting?spot.key:null;
  a.pendingSeat=spot.sitting?spot:null;
  if(!a.sitting){a.atDesk=false;a.seatPose=null;}
  a.faceYaw=null;a.using=null;
  a.plan={state:'walk',spot:spot,dur:dur,fx:fx||null,until:0};
  return true;
}
function goWander(who){
  var a=actorOf(who),pt=wanderPoint(who);
  if(Math.hypot(pt[0]-a.g.position.x,pt[1]-a.g.position.z)<0.6){
    planIdle(who,2.5+Math.random()*2.5,Math.random()<0.35);
    return true;
  }
  cancelSeatAnim(who);
  if(!setQueue(a,exitQueue(a,[pt]))){
    planIdle(who,2+Math.random()*2,false);
    return false;
  }
  releaseActorSeat(who);
  a.pendingSeat=null;
  if(!a.sitting){a.atDesk=false;a.seatPose=null;}
  a.faceYaw=null;a.using=null;
  a.plan={state:'wander',spot:null,
    dur:2.5+Math.random()*3,until:0};
  return true;
}
var lastDepartureAt=0;
function extendDeskStay(who,spot){
  /* stay seated at the main workstation: no stand/sit cycle,
     just a longer work block with a fresh micro-activity */
  var a=actorOf(who);
  a.deskActivity=pickDeskActivity(Math.random());
  a.plan={state:'use',spot:spot||a.currentSeat||null,
    until:performance.now()
      +behaviourDuration('extend',Math.random())*1000};
}
function planNext(who){
  if(modeOf(who))return;
  var a=actorOf(who);
  var hasUsable=usableSpots(who).length>0;
  if(!hasUsable){
    /* empty scene: idle mostly, rare short walk — no patrol */
    if(Math.random()<0.25)goWander(who);
    else planIdle(who,6+Math.random()*8,Math.random()<0.3);
    return;
  }
  /* first plan of the page: everyone starts at their main
     workstation for a long, staggered block */
  if(!a.behaviourStarted){
    a.behaviourStarted=true;
    var first=deskSpot(who);
    if(first&&goToSpot(who,first,
      BEHAVIOUR.initialDeskSec[who]||120,null))return;
  }
  var pick=pickBehaviour(Math.random());
  var atMain=a.sitting&&a.currentSeat&&a.currentSeat.isMain;
  if(pick==='desk'||pick==='think'){
    var own=deskSpot(who);
    if(own){
      a.deskActivity=pick==='think'?'think'
        :pickDeskActivity(Math.random());
      if(goToSpot(who,own,
        behaviourDuration(pick,Math.random()),null))return;
    }
    if(atMain){extendDeskStay(who);return;}
  }
  /* leaving is purposeful and staggered: one autonomous
     departure per window across all three characters */
  if(!departureAllowed(performance.now(),lastDepartureAt)){
    if(atMain){extendDeskStay(who);return;}
    var back=deskSpot(who);
    if(back&&goToSpot(who,back,
      behaviourDuration('desk',Math.random()),null))return;
  }
  var pools={
    pantry:[function(){return coffeeSpot(who);},'rest'],
    rest:[function(){return pickSpot(who,function(i){
        return i.kind==='sofa'||i.kind==='armchair'||i.kind==='bench'
          ||i.kind==='bed'||i.kind==='smallbed';});},'rest'],
    stand:[function(){return pickSpot(who,function(i){
        return i.kind==='tv'||i.kind==='whiteboard'
          ||i.kind==='bookshelf'||i.kind==='aquarium'
          ||i.kind==='fireplace'||i.kind==='piano'
          ||i.kind==='pooltable'||i.kind==='printer'
          ||i.kind==='table';});},null],
    toilet:[function(){return pickSpot(who,function(i){
        if(i.kind!=='toilet')return false;
        var g=toiletGender(i);
        return !g||g===getCharacterGender({id:who});
      });},null]
  };
  var order=[pick,'pantry','rest','stand','toilet']
    .filter(function(n,i,arr){return pools[n]&&arr.indexOf(n)===i;});
  for(var i=0;i<order.length;i++){
    var entry=pools[order[i]];
    var spot=entry[0]();
    if(spot&&goToSpot(who,spot,
      behaviourDuration(order[i],Math.random()),entry[1])){
      lastDepartureAt=performance.now();
      return;
    }
  }
  /* nowhere purposeful to go: back to / stay at the main desk.
     Autonomous meeting trips are gone — meeting seats only on
     an explicit command (a real meeting). */
  var home=deskSpot(who);
  if(home&&goToSpot(who,home,
    behaviourDuration('desk',Math.random()),null))return;
  if(atMain){extendDeskStay(who);return;}
  planIdle(who,6+Math.random()*8,false);
}
function updatePlan(who){
  if(modeOf(who))return;
  var a=actorOf(who),now=performance.now();
  if(!a.plan){planNext(who);return;}
  if(a.plan.state==='walk'||a.plan.state==='wander'){
    if(a.queue.length||a.seatAnim)return;
    /* arrived at the approach point: sit-down animation first */
    if(a.plan.state==='walk'&&a.plan.spot){
      var spot=a.plan.spot;
      if(!visibleItem(spot.itemId)){
        releaseActorSeat(who);a.pendingSeat=null;planNext(who);return;}
      if(spot.sitting&&!a.sitting){
        startSitAnim(who,spot);return;
      }
      a.pendingSeat=null;
      a.faceYaw=spot.faceYaw;a.using=spot.use;
      a.lastWasMain=!!spot.isMain;
      if(a.plan.fx)showEmoji(who,a.plan.fx);
      burst(a.g.position.x,1.9,a.g.position.z,6);
    }else{
      a.faceYaw=Math.random()*Math.PI*2;
      if(Math.random()<0.3)setWave(who,1800);
    }
    a.plan={state:'use',spot:a.plan.spot,
      until:now+(a.plan.dur||5)*1000};
    return;
  }
  if(a.sitting&&a.atDesk&&now>=(a.deskActivityUntil||0)){
    a.deskActivity=pickDeskActivity(Math.random());
    var sec=BEHAVIOUR.deskActivitySec;
    a.deskActivityUntil=now+(sec[0]
      +Math.random()*(sec[1]-sec[0]))*1000;
  }
  if(now>=a.plan.until&&!a.seatAnim){
    a.plan.until=now+1500; /* never tight-loop planning */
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
function resetActorSeat(who){
  var a=actorOf(who);
  cancelSeatAnim(who);
  releaseActorSeat(who);
  restoreSeatVisual(a);
  a.pendingSeat=null;a.currentSeat=null;a.seatExit=null;
  a.sitting=false;a.atDesk=false;a.seatPose=null;a.sitBlend=0;
}
function charLayoutChanged(immediate){
  ['ceo','coo','vivy'].forEach(function(who){
    var a=actorOf(who);
    /* stranded start / layout landed on them: rescue to open floor
       before any planning, then replan fresh next tick */
    if(!modeOf(who)&&charSpawnRescue(a)){
      resetActorSeat(who);
      return;
    }
    charCollidePush(a);
    var arrive=charArrives[who];
    if(modeOf(who)){
      if(arrive&&arrive.itemId&&!visibleItem(arrive.itemId)){
        charModes[who]=null;charArrives[who]=null;
        a.queue=[];a.using=null;a.plan=null;
        resetActorSeat(who);
      }else if(a.queue.length&&arrive){
        /* reroute around the new layout to the same destination */
        var dest=a.queue[a.queue.length-1];
        if(!setQueue(a,[dest])){
          charModes[who]=null;charArrives[who]=null;
          a.plan=null;resetActorSeat(who);
        }
      }
      return;
    }
    if(!a.plan){
      a.using=null;resetActorSeat(who);
      return;
    }
    var spot=a.plan.spot;
    if(spot){
      var item=visibleItem(spot.itemId);
      var fresh=item&&item.kind!=='room'
        ?spotForItem(item,who,spot.slot||0):null;
      if(!item||(fresh&&Math.hypot(fresh.x-spot.x,fresh.z-spot.z)>0.7)
        ||(fresh&&spot.sitting&&!canSitOn(who,item,bmItems))){
        /* destination deleted/moved/re-owned: release the lock,
           restore the chair, stand up, replan next tick */
        a.queue=[];a.using=null;a.plan=null;
        resetActorSeat(who);
        return;
      }
    }
    if(a.queue.length&&spot){
      var dest2=spot.sitting&&spot.approach?spot.approach:[spot.x,spot.z];
      if(!setQueue(a,[dest2])){
        a.plan=null;resetActorSeat(who);
      }
    }else if(immediate&&a.plan.state!=='walk'){
      /* scene switched under them: release + fresh activity now */
      a.plan=null;resetActorSeat(who);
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
      sitting:a.sitting,atDesk:a.atDesk,
      seatPose:a.seatPose||null,
      sitBlend:Math.round((a.sitBlend||0)*100)/100,
      seatAnim:a.seatAnim?a.seatAnim.phase:null,
      deskActivity:a.deskActivity||null,
      currentSeat:a.currentSeat?a.currentSeat.key:null};
  }
  return{ceo:info('ceo'),coo:info('coo'),vivy:info('vivy'),
    usable:usableSpots('ceo').length+usableSpots('coo').length
      +usableSpots('vivy').length,
    rooms:bmItems.filter(function(i){
      return !i.hidden&&i.kind==='room';}).length,
    locks:Object.assign({},seatLocks)};
};
/* Seat-system evidence: every sittable piece with its owner,
   private zone, slot count and current lock holder. */
window.__officeSeats=function(){
  var out=[];
  bmItems.forEach(function(item){
    if(item.hidden||!isSeatKind(item.kind))return;
    var slots=[];
    for(var sl=0;sl<seatSlotCount(item);sl++){
      var key=seatKeyOf(item,sl);
      slots.push({slot:sl,key:key,lockedBy:seatLocks[key]||null});
    }
    out.push({id:item.id,kind:item.kind,label:item.label,
      x:item.x,z:item.z,rot:item.rot,
      visualYawDeg:Math.round(seatYawOf(item)*180/Math.PI),
      owner:seatOwnerOf(item,bmItems),
      zoneOwner:seatZoneOwner(item),slots:slots});
  });
  return{seats:out,locks:Object.assign({},seatLocks)};
};


/* ---------- CEO + COO command channel ----------
   setCommand (server action) stores each command with a unique id +
   timestamp; getState carries the latest per character and the server
   pushes it to open pages immediately. handleCharCommand executes a
   command only when
   its id is new to this page, so a resync never repeats it, and a
   stale command from before the page opened is marked seen without
   replaying. While a command holds a character (charModes),
   the routine drives only the other one; 'routine' walks them back
   to their desk and hands control back. Commands never make the
   character speak — that is the say API's job alone. */
var charModes={ceo:null,coo:null,vivy:null};
var charArrives={ceo:null,coo:null,vivy:null};
var lastCommandId={ceo:0,coo:0,vivy:0};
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
function commandSpots(who,cmd,targetItemId){
  if(cmd==='use-item'&&targetItemId)
    return itemSpotsFor(who,visibleItem(targetItemId));
  if(cmd==='meeting')return meetingSpots(who);
  var spot=commandSpot(who,cmd);
  return spot?[spot]:[];
}
function executeCharCommand(who,cmd,cx,cz,targetItemId){
  var a=actorOf(who);
  var setMode=function(m){charModes[who]=m;};
  var setArrive=function(v){charArrives[who]=v;};
  if(who==='ceo')endPreview();
  if(cmd==='wave'){
    setWave(who,2400);
    burst(a.g.position.x,2.2,a.g.position.z,10);
    showEmoji(who,'greet');
    return; /* momentary: behaviour / current hold continues after */
  }
  if(cmd==='idle'){
    /* stand up first (animation), release the seat, then rest */
    cancelSeatAnim(who);
    setMode('idle');setArrive(null);a.using=null;a.plan=null;
    releaseActorSeat(who);a.pendingSeat=null;
    a.queue=a.sitting&&a.seatExit?[a.seatExit]:[];
    if(!a.queue.length){a.sitting=false;a.atDesk=false;a.seatPose=null;}
    a.faceYaw=0;
    return;
  }
  if(cmd==='routine'){
    cancelSeatAnim(who);
    setMode(null);setArrive(null);a.queue=[];a.plan=null;
    releaseActorSeat(who);a.pendingSeat=null;
    if(!a.sitting){a.atDesk=false;a.seatPose=null;}
    a.using=null;
    planNext(who);
    return;
  }
  if(cmd==='ceo'||cmd==='coo'||cmd==='vivy'){
    var other=actorOf(cmd);
    var tx=other.g.position.x+1.1,tz=other.g.position.z+0.4;
    cancelSeatAnim(who);
    setMode(cmd);
    if(!setQueue(a,exitQueue(a,[[tx,tz]]))){setMode(null);planNext(who);return;}
    releaseActorSeat(who);a.pendingSeat=null;a.plan=null;
    if(!a.sitting){a.atDesk=false;a.seatPose=null;}
    a.faceYaw=null;a.using=null;
    setArrive({sitting:false,atDesk:false,
      faceYaw:Math.atan2(other.g.position.x-tx,other.g.position.z-tz),
      wave:true,use:null,useLabel:null,itemId:null,release:false});
    return;
  }
  if(cmd==='goto'&&typeof cx==='number'&&typeof cz==='number'){
    cancelSeatAnim(who);
    setMode('goto');
    if(!setQueue(a,exitQueue(a,[[cx,cz]]))){
      /* unreachable (inside a wall / no door): stay put, wave */
      setMode(null);a.plan=null;
      setWave(who,1800);
      planNext(who);
      return;
    }
    releaseActorSeat(who);a.pendingSeat=null;a.plan=null;
    if(!a.sitting){a.atDesk=false;a.seatPose=null;}
    a.faceYaw=null;a.using=null;
    setArrive({sitting:false,atDesk:false,faceYaw:0,
      wave:false,use:null,useLabel:null,itemId:null,release:false});
    return;
  }
  if(cmd==='coffee')showEmoji(who,'rest');
  /* furniture card (Leo 2026-12-31): call this character to one
     specific piece; same reserve/walk/arrive path as every other
     command, only the spot resolution differs. Candidates are
     tried best-first until one reserves AND routes: a locked or
     unreachable first chair no longer cancels the whole call
     while the card still toasts success. */
  var spots=commandSpots(who,cmd,targetItemId);
  if(!spots.length){
    setMode(null);setArrive(null);a.plan=null;
    setWave(who,1800);
    planNext(who);
    return false;
  }
  for(var si=0;si<spots.length;si++){
    var spot=spots[si];
    if(spot.sitting&&a.sitting&&a.reservedKey===spot.key){
      setMode(cmd);setArrive(null);a.plan=null;
      return true;
    }
    if(!reserveSeat(who,spot))continue; /* locked: next candidate */
    cancelSeatAnim(who);
    if(!setSeatQueue(a,spot)){
      if(a.reservedKey!==spot.key)releaseSeatKey(who,spot.key);
      continue; /* unreachable: release and try the next seat */
    }
    setMode(cmd);
    if(a.reservedKey&&a.reservedKey!==spot.key)
      releaseSeatKey(who,a.reservedKey);
    a.reservedKey=spot.sitting?spot.key:null;
    a.pendingSeat=spot.sitting?spot:null;
    a.plan=null;
    if(!a.sitting){a.atDesk=false;a.seatPose=null;}
    a.faceYaw=null;a.using=null;
    setArrive({sitting:spot.sitting,atDesk:spot.atDesk,spot:spot,
      faceYaw:spot.faceYaw,approach:spot.approach||null,
      seatLift:spot.seatLift===undefined?null:spot.seatLift,
      wave:['tv','whiteboard','bookshelf','aquarium','fireplace',
        'piano','task_board'].indexOf(spot.use)>=0,
      use:spot.use,useLabel:spot.label,itemId:spot.itemId,
      release:false});
    return true;
  }
  /* every candidate locked/unreachable: say so via the caller,
     resume routine instead of standing frozen on a dead hold */
  setMode(null);setArrive(null);a.plan=null;
  setWave(who,1800);
  planNext(who);
  return false;
}
function handleCharCommand(who,c){
  if(!c||typeof c.id!=='number'||!c.command)return;
  var at=Date.parse(c.createdAt)||0;
  liveState[who+'Command']={id:c.id,command:c.command,at:at};
  if(c.id<=lastCommandId[who])return; /* already handled: never repeat */
  var first=lastCommandId[who]===0;
  lastCommandId[who]=c.id;
  /* a command sent before this page opened (or long ago) is seen,
     not replayed; a fresh one executes exactly once */
  if(at&&Date.now()-at>(first?30000:120000))return;
  executeCharCommand(who,c.command,c.x,c.z);
}

/* ---------- furniture interaction card (Leo 2026-12-31) ----------
   Non-build short-click on furniture (same 11px/600ms drag gate as
   character clicks, so camera drags never trigger it): footprint
   highlight + bottom card with the piece name, owner badge, three
   call buttons (CEO/COO/Vivy, nearest first, greyed with the
   reason when occupied/gendered-toilet) and lamp/door toggles.
   All seats are public: badge always 公共, no ownership row. Calling someone
   reuses executeCharCommand with a targetItemId — the same
   reserve/walk/sit/arrive path as server commands, on this page
   (seat locks are per-page simulation already). Ownership changes
   outside build mode save immediately so a refresh keeps them;
   inside build mode they mark dirty like every other edit. */
var fiSelectedId=null,fiCardEl=null;
var fiHighlightGroup=new THREE.Group();
fiHighlightGroup.visible=false;scene.add(fiHighlightGroup);
function fiEnsureStyles(){
  if(document.getElementById('fiStyle'))return;
  var st=document.createElement('style');st.id='fiStyle';
  st.textContent=
    '#fiCard{position:fixed;left:50%;transform:translateX(-50%);'
    +'bottom:calc(14px + env(safe-area-inset-bottom,0px));z-index:60;'
    +'width:min(430px,calc(100vw - 20px));box-sizing:border-box;'
    +'background:rgba(255,251,243,.97);color:#2e2117;border-radius:16px;'
    +'box-shadow:0 10px 34px rgba(46,33,23,.35);padding:12px 14px;'
    +'font-family:'+FONT+'}'
    +'#fiCard .fiHead{display:flex;align-items:center;gap:8px}'
    +'#fiCard .fiName{font-size:17px;font-weight:800;flex:1;'
    +'overflow:hidden;text-overflow:ellipsis;white-space:nowrap}'
    +'#fiCard .fiBadge{font-size:12px;font-weight:700;padding:2px 9px;'
    +'border-radius:999px;background:#f6c453;color:#5b4300;'
    +'white-space:nowrap}'
    +'#fiCard .fiBadge.fiPublic{background:#d9ecdd;color:#27613a}'
    +'#fiCard .fiClose{min-width:44px;min-height:44px;border:0;'
    +'background:transparent;font-size:18px;cursor:pointer;color:#2e2117}'
    +'#fiCard .fiSub{font-size:12.5px;opacity:.75;margin:2px 0 8px}'
    +'#fiCard .fiRow{display:flex;gap:8px;flex-wrap:wrap}'
    +'#fiCard .fiRow button,.fiOwnerRow button{flex:1;min-height:44px;'
    +'border:2px solid #e3d5bd;border-radius:12px;background:#fff;'
    +'font-size:14.5px;font-weight:700;cursor:pointer;color:#2e2117;'
    +'padding:6px 8px}'
    +'#fiCard .fiRow button:disabled{opacity:.45;cursor:default}'
    +'#fiCard .fiRow button .fiWhy{display:block;font-size:11.5px;'
    +'font-weight:600;opacity:.85}'
    +'.fiOwnerRow{display:flex;gap:6px;align-items:center;flex-wrap:wrap;'
    +'margin-top:10px}'
    +'.fiOwnerRow .fiOwnerLabel{font-size:12.5px;font-weight:800;'
    +'opacity:.8;white-space:nowrap}'
    +'.fiOwnerRow button{min-height:44px}'
    +'.fiOwnerRow button[aria-pressed="true"]{background:#f6c453;'
    +'border-color:#d9a521;color:#5b4300}'
    +'#fiCard .fiNote{font-size:12.5px;margin-top:8px;opacity:.85}';
  document.head.appendChild(st);
}
function fiItem(){
  return fiSelectedId?visibleItem(fiSelectedId):null;
}
function fiShowHighlight(item){
  if(typeof fiHighlightGroup==='undefined'||!fiHighlightGroup)return;
  while(fiHighlightGroup.children.length)
    fiHighlightGroup.remove(fiHighlightGroup.children[0]);
  fiHighlightGroup.visible=!!item;
  if(!item)return;
  fiHighlightGroup.position.set(item.x,bmItemY(item),item.z);
  fiHighlightGroup.rotation.y=(item.rot||0)*Math.PI/180;
  var hw=item.w/2+0.06,hd=item.d/2+0.06;
  [[item.w+0.12,0.09,0,-hd],[item.w+0.12,0.09,0,hd],
   [0.09,item.d+0.12,-hw,0],[0.09,item.d+0.12,hw,0]]
  .forEach(function(e){
    var m=new THREE.Mesh(bmUnitBox,bmEdgeMat);
    m.scale.set(e[0],0.09,e[1]);m.position.set(e[2],0.1,e[3]);
    m.renderOrder=6;fiHighlightGroup.add(m);
  });
}
function fiCloseCard(){
  fiSelectedId=null;
  if(fiCardEl)fiCardEl.style.display='none';
  fiShowHighlight(null);
}
/* Current ownership value for the row highlight: player setting,
   else effective owner, else public. A future-team owner highlights
   nothing (the note says whose it is). */
function fiOwnerValue(item){
  var setting=playerSeatOwner(item);
  if(setting)return setting;
  var owner=seatOwnerOf(item,bmItems)||seatZoneOwner(item);
  if(owner==='ceo'||owner==='coo'||owner==='vivy')return owner;
  return owner?null:'public';
}
function fiOwnerRowHtml(item){
  if(!item||!isOwnershipKind(item.kind))return '';
  fiEnsureStyles();
  var value=fiOwnerValue(item);
  var btns=[['ceo','CEO'],['coo','COO'],['vivy','Vivy'],
    ['public','公共']].map(function(o){
    return '<button type="button" data-fi-owner="'+o[0]+'"'
      +' aria-pressed="'+(value===o[0])+'"'
      +' aria-label="工位歸屬：'+o[1]+'">'+o[1]+'</button>';
  }).join('');
  return '<div class="fiOwnerRow" role="group" aria-label="工位歸屬">'
    +'<span class="fiOwnerLabel">工位歸屬</span>'+btns+'</div>';
}
function fiWireOwnerRow(root,item){
  if(!root||!item)return;
  root.querySelectorAll('button[data-fi-owner]').forEach(function(b){
    b.addEventListener('click',function(){
      fiSetOwner(item.id,b.dataset.fiOwner);
    });
  });
}
function fiSetOwner(itemId,setting){
  var item=visibleItem(itemId);
  if(!item||playerSeatOwner(item)===setting){fiRenderCard();return;}
  var wasDirty=bmDirty;
  bmPushHistory();
  var res=assignSeatOwner(bmItems,itemId,setting);
  if(!res)return;
  seatMetaCache={at:0,owners:{},neighbours:{}};
  bmMarkDirty();
  var label=setting==='public'?'公共':seatOwnerLabel(setting);
  var msg='工位歸屬已改做'+label;
  if(res.demotedIds.length)
    msg+='；'+label+' 舊主櫈已變公共';
  /* someone sitting/reserved there keeps their seat; the new rule
     bites at their next planning round */
  var holder=null;
  Object.keys(seatLocks).forEach(function(k){
    if(k.indexOf(itemId+':')===0)holder=seatLocks[k];});
  if(holder&&setting!=='public'&&setting!==holder)
    msg+='；'+seatOwnerLabel(holder)+' 坐緊，起身後生效';
  if(bmOpen){
    bmRenderSel();
    bmToast(msg+'（套用場景先儲存）');
  }else if(wasDirty){
    bmToast(msg+'；有未儲存變更，入建造模式套用場景先會存');
  }else{
    /* non-build: save now so refresh keeps the assignment */
    bmToast(msg+'，儲存緊…');
    bmSave(false);
  }
  if(setting!=='public'&&!holder){var spot=deskSpot(setting);if(spot)goToSpot(setting,spot,180,null);}
  fiRenderCard();
}
/* Spot for one specific piece: seat kinds take a free slot;
   desk/table/workstation sit the neighbouring chair when there is
   one (typing/meeting pose), else stand at the piece; everything
   else stands in front of it. Null = no free seat slot. */
function itemSpotsFor(who,item){
  if(!item)return[];
  if(isSeatKind(item.kind)&&item.kind!=='desk'
      &&item.kind!=='workstation'){
    var out=[];
    for(var s=0;s<seatSlotCount(item);s++){
      var held=seatLocks[seatKeyOf(item,s)];
      if(!held||held===who)out.push(spotForItem(item,who,s));
    }
    return out;
  }
  if(item.kind==='desk'||item.kind==='workstation'
      ||item.kind==='pc_desk'||item.kind==='table'){
    /* every neighbouring chair, nearest first — not just the
       nearest, which may be locked or unreachable */
    var cands=[];
    bmItems.forEach(function(o){
      if(o.hidden||o===item)return;
      if(['chair','cat_chair','armchair','bench'].indexOf(o.kind)<0)return;
      var dist=Math.hypot(o.x-item.x,o.z-item.z);
      if(dist>1.9||!canSitOn(who,o,bmItems))return;
      for(var s2=0;s2<seatSlotCount(o);s2++){
        var held2=seatLocks[seatKeyOf(o,s2)];
        if(!held2||held2===who)
          cands.push({item:o,slot:s2,dist:dist});
      }
    });
    cands.sort(function(p,q){return p.dist-q.dist;});
    var spots=cands.map(function(c){
      var chairSpot=spotForItem(c.item,who,c.slot);
      chairSpot.use=item.kind;chairSpot.label=item.label;
      return chairSpot;
    });
    var stand=spotForItem(item,who,0);
    stand.sitting=false;stand.atDesk=false;stand.seatPose=null;
    stand.key=item.id+':stand';
    spots.push(stand); /* last resort: stand by the piece */
    return spots;
  }
  return[spotForItem(item,who,0)];
}
function fiCallToItem(who,item){
  var elig=interactionEligibility(who,item,bmItems,seatLocks);
  if(!elig.ok){bmToast(elig.reason);fiRenderCard();return;}
  var ok=executeCharCommand(who,'use-item',null,null,item.id);
  bmToast(ok?'叫咗 '+charName(who)+' 去「'+item.label+'」'
    :charName(who)+' 去唔到「'+item.label+'」（位俾人坐緊或者條路唔通）');
  fiRenderCard(); /* locks changed: refresh grey-outs */
}
function fiLampOn(item){
  var ov=lampOverrides[item.id];
  return lampEffectiveLevel(lampLevel,ov)>0.5;
}
function fiToggleLamp(item){
  var next=nextLampOverride(fiLampOn(item),lampLevel);
  if(next)lampOverrides[item.id]=next;
  else delete lampOverrides[item.id];
  refreshLampFixtures();
  bmToast(item.label+(fiLampOn(item)?' 開咗':' 關咗')
    +(next?'（手動，日夜切換後跟返自動）':'（跟返日夜自動）'));
  fiRenderCard();
}
function fiDoorGroup(item){
  for(var i=0;i<doorGroupList.length;i++){
    var g=doorGroupList[i];
    if(g.id===item.id||g.id.split('+').indexOf(item.id)>=0)return g;
  }
  return null;
}
function fiToggleDoor(item){
  var grp=fiDoorGroup(item);
  if(!grp){bmToast('呢道門未連到門系統');return;}
  var now=performance.now();
  var t=doorManualToggle(grp.state,now);
  grp.manualUntil=t.manualUntil;
  if(t.action==='open'){
    /* swing away from furniture when that arc is free */
    var colliders=bmColliders();
    grp.swingSide=!doorArcBlocked(grp,1,colliders)?1
      :(!doorArcBlocked(grp,-1,colliders)?-1:(grp.swingSide||1));
    grp.state='opening';grp.stateSince=now;
    bmToast(item.label+' 開緊，5 秒後自動閂');
  }else{
    grp.state='closing';grp.stateSince=now;
    bmToast(item.label+' 閂緊');
  }
  fiRenderCard();
}
function fiRenderCard(){
  var item=fiItem();
  if(!item||bmOpen){fiCloseCard();return;}
  var act=classifyInteraction(item);
  if(!act){fiCloseCard();return;}
  fiEnsureStyles();
  if(!fiCardEl){
    fiCardEl=document.createElement('div');
    fiCardEl.id='fiCard';
    fiCardEl.setAttribute('role','dialog');
    fiCardEl.setAttribute('aria-label','家具互動');
    document.body.appendChild(fiCardEl);
  }
  fiShowHighlight(item);
  var kindLabel=(BM_KINDS[item.kind]||{}).label||item.kind;
  var badge=isSeatKind(item.kind)
    ?'<span class="fiBadge fiPublic">公共</span>':'';
  var sub=(item.label&&item.label!==kindLabel?kindLabel:'');
  var body='';
  if(act.group==='lamp'){
    var on=fiLampOn(item);
    body='<div class="fiRow"><button type="button" data-fi-lamp="1">'
      +(on?'關燈':'開燈')+'</button></div>'
      +'<div class="fiNote">'+(lampOverrides[item.id]
        ?'手動狀態，日夜切換後跟返自動'
        :'跟日夜自動（夜晚開、日抖關）')+'</div>';
  }else if(act.group==='door'){
    var grp=fiDoorGroup(item);
    var open=grp&&(grp.state==='open'||grp.state==='opening');
    body='<div class="fiRow"><button type="button" data-fi-door="1">'
      +(open?'關門':'開門（5 秒自動閂）')+'</button></div>';
  }else{
    /* all three call buttons, nearest character first */
    var people=FI_PEOPLE.slice().sort(function(a,b){
      var pa=actorOf(a.who).g.position,pb=actorOf(b.who).g.position;
      return Math.hypot(pa.x-item.x,pa.z-item.z)
        -Math.hypot(pb.x-item.x,pb.z-item.z);
    });
    body='<div class="fiRow">'+people.map(function(p){
      var elig=interactionEligibility(p.who,item,bmItems,seatLocks);
      return '<button type="button" data-fi-call="'+p.who+'"'
        +(elig.ok?'':' disabled')
        +' aria-label="叫 '+p.label+' '+act.verb
        +(elig.ok?'':'（'+elig.reason+'）')+'">叫 '+p.label+' '
        +act.verb+(elig.ok?''
          :'<span class="fiWhy">'+elig.reason+'</span>')
        +'</button>';
    }).join('')+'</div>';
  }
  fiCardEl.innerHTML=
    '<div class="fiHead"><span class="fiName"></span>'+badge
    +'<button type="button" class="fiClose" data-fi-close="1"'
    +' aria-label="關閉家具卡">✕</button></div>'
    +'<div class="fiSub"></div>'+body+fiOwnerRowHtml(item);
  fiCardEl.querySelector('.fiName').textContent=item.label||kindLabel;
  fiCardEl.querySelector('.fiSub').textContent=sub;
  fiCardEl.style.display='block';
  fiCardEl.querySelector('[data-fi-close]')
    .addEventListener('click',fiCloseCard);
  fiCardEl.querySelectorAll('button[data-fi-call]').forEach(function(b){
    b.addEventListener('click',function(){
      var it=fiItem();if(it)fiCallToItem(b.dataset.fiCall,it);
    });
  });
  var lampBtn=fiCardEl.querySelector('[data-fi-lamp]');
  if(lampBtn)lampBtn.addEventListener('click',function(){
    var it=fiItem();if(it)fiToggleLamp(it);});
  var doorBtn=fiCardEl.querySelector('[data-fi-door]');
  if(doorBtn)doorBtn.addEventListener('click',function(){
    var it=fiItem();if(it)fiToggleDoor(it);});
  fiWireOwnerRow(fiCardEl,item);
}
function fiOpenCard(item){
  if(fiSelectedId===item.id){fiCloseCard();return;} /* tap again closes */
  fiSelectedId=item.id;
  fiRenderCard();
}
window.__officeFurnitureCard=function(){
  var item=fiItem();
  return{open:!!item,id:fiSelectedId,
    kind:item?item.kind:null,
    seatOwner:item?(item.seatOwner||null):null,
    lampOverrides:Object.keys(lampOverrides)};
};

function charState(who){
  var a=actorOf(who);
  return{mode:charModes[who],
    lastCommandId:lastCommandId[who],queue:a.queue.length,
    x:a.g.position.x,z:a.g.position.z,y:a.g.position.y,
    plan:a.plan?a.plan.state:null,
    target:a.plan&&a.plan.spot?a.plan.spot.label:null,
    sitting:a.sitting,atDesk:a.atDesk,using:a.using||null};
}
window.__officeCeoState=function(){return charState('ceo');};
window.__officeCooState=function(){return charState('coo');};
window.__officeVivyState=function(){return charState('vivy');};
function moveActor(a,dt){
  a.moving=false;
  /* stepping aside for a swinging door beats the queue: move to the
     hinge pocket, wait there until the leaf settles / closes */
  if(a.doorStepAside){
    var sa=a.doorStepAside;
    var sdx=sa.x-a.g.position.x,sdz=sa.z-a.g.position.z;
    var sd=Math.hypot(sdx,sdz);
    if(sd<0.07){
      var sgrp=doorGroups[sa.gid];
      if(!sgrp||sgrp.state==='closed'
        ||(!sa.forWaiter&&sgrp.state!=='opening'))
        a.doorStepAside=null;
      a.vel=0;return;
    }
    var sStep=Math.min(sd,a.speed*0.85*dt);
    a.g.position.x+=sdx/sd*sStep;a.g.position.z+=sdz/sd*sStep;
    charCollidePush(a);
    a.moving=true;a.vel=a.speed*0.85;
    var sYaw=Math.atan2(sdx,sdz),sdy=sYaw-a.g.rotation.y;
    while(sdy>Math.PI)sdy-=Math.PI*2;while(sdy<-Math.PI)sdy+=Math.PI*2;
    a.g.rotation.y+=sdy*Math.min(1,dt*6.5);
    return;
  }
  if(!a.queue.length){a.vel=0;return;}
  var tgt=a.queue[0];
  var dx=tgt[0]-a.g.position.x,dz=tgt[1]-a.g.position.z;
  var dist=Math.hypot(dx,dz);
  /* door stand point: stop aligned with the handle, face it, reach,
     and only proceed once the leaf is ~100 degrees open (or the
     door is gone / a follow-through is possible) */
  if(tgt.door&&tgt.door.phase==='stand'
    &&dist<=Math.max(a.speed*dt,0.09)){
    a.g.position.x=tgt[0];a.g.position.z=tgt[1];
    charCollidePush(a);
    if(doorEngage(a,tgt.door)==='go'){
      a.queue.shift();a.faceYaw=null;a.doorWait=null;
    }else a.vel=0;
    return;
  }
  /* separation: never walk into the other character — queue behind
     them at a door; sidestep when passing head-on */
  var dirx=dist>0.001?dx/dist:0,dirz=dist>0.001?dz/dist:0;
  var other=null,odist=1e9;
  allActors().forEach(function(o){
    if(o===a)return;
    var d=Math.hypot(o.g.position.x-a.g.position.x,
      o.g.position.z-a.g.position.z);
    if(d<odist){odist=d;other=o;}
  });
  var odx=other?other.g.position.x-a.g.position.x:0;
  var odz=other?other.g.position.z-a.g.position.z:0;
  if(odist<0.54&&odist>0.001&&dist>0.01){
    var toward=dirx*(odx/odist)+dirz*(odz/odist);
    if(toward>0.25){
      var otherHead=other.queue[0];
      if(!other.moving||other.doorStepAside
        ||(otherHead&&otherHead.door)){
        a.vel=0;
        if(tgt.door)a.faceYaw=Math.atan2(
          tgt.door.handle[0]-a.g.position.x,
          tgt.door.handle[1]-a.g.position.z);
        return;
      }
      var px2=-dirz,pz2=dirx;dirx+=px2*0.55;dirz+=pz2*0.55;
      var dl=Math.hypot(dirx,dirz)||1;dirx/=dl;dirz/=dl;
    }
  }
  /* ease in from a standstill, ease out approaching the final waypoint */
  var last=a.queue[a.queue.length-1];
  var remain=Math.hypot(last[0]-a.g.position.x,last[1]-a.g.position.z);
  var want=a.speed*Math.min(1,0.35+remain/1.6);
  a.vel=(a.vel||0)+(want-(a.vel||0))*Math.min(1,dt*3.2);
  var stepLen=Math.max(a.vel,0.35)*dt;
  if(dist<=Math.max(stepLen,0.03)){
    a.g.position.x=tgt[0];a.g.position.z=tgt[1];
    var done=a.queue.shift();
    if(done.door&&done.door.phase==='exit')
      doorPassComplete(done.door,a.who);
    if(!a.queue.length)a.vel=0;
  }else{
    a.g.position.x+=dirx*stepLen;a.g.position.z+=dirz*stepLen;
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
    a.armL.rotation.x=Math.sin(a.phase)*(a.waveArm==='ceo'?0.14:0.5);
  }else{
    var baseY=a.sitY*(a.sitBlend||0);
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
  var waving=now<waveUntilOf(a.who);
  /* during the character preview she faces the camera and beckons
     instead of typing, even seated at her desk */
  var previewing=a.waveArm==='ceo'&&now<previewHoldUntil;
  if(a.waveArm==='ceo'&&!previewing&&previewHoldUntil&&a.atDesk&&!a.moving){
    previewHoldUntil=0;a.faceYaw=Math.PI; /* preview over: back to work */
  }
  /* seated at the desk: lean in, arms forward on the desk, typing */
  var lean=((a.sitBlend||0)>0.5&&!a.moving&&!previewing)
    ?(a.seatPose==='desk'?0.09:(a.seatPose==='meeting'?0.03:-0.045))
    :(a.doorReach||0)*0.14; /* lean into the door handle */
  a.body.rotation.x+=(lean-a.body.rotation.x)*Math.min(1,dt*6);
  if(a.seatPose==='desk'&&(a.sitBlend||0)>0.5&&!a.moving&&!waving&&!previewing){
    if(a.waveArm==='ceo'){
      a.armR.rotation.x+=(2.0+Math.sin(t*9)*0.07*amp-a.armR.rotation.x)*Math.min(1,dt*7);
      a.armR.rotation.z+=(-0.12-a.armR.rotation.z)*Math.min(1,dt*7);
      a.armL.rotation.x=Math.sin(t*9+1.4)*0.06*amp;
    }else{
      a.armR.rotation.x+=(-0.85+Math.sin(t*8.4)*0.06*amp-a.armR.rotation.x)*Math.min(1,dt*7);
      a.armR.rotation.z+=(0.12-a.armR.rotation.z)*Math.min(1,dt*7);
    }
    return;
  }
  if(a.waveArm==='coo')a.armR.rotation.x*=0.88;
  if(a.waveArm==='ceo'){
    /* CEO wave arm: faster when greeting / high-five (GLB wave clip runs on top) */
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
  var a=actorOf(who);
  var arrive=charArrives[who];
  var mode=charModes[who];
  if(!mode||!arrive||a.queue.length||a.seatAnim)return;
  if(arrive.sitting&&arrive.spot&&!a.sitting){
    startSitAnim(who,arrive.spot);return;
  }
  a.pendingSeat=null;
  if(arrive.spot)a.lastWasMain=!!arrive.spot.isMain;
  a.faceYaw=arrive.faceYaw;a.using=arrive.use||null;
  if(arrive.wave)setWave(who,2000);
  if(arrive.use)burst(a.g.position.x,1.8,a.g.position.z,8);
  if(['sofa','armchair','cat_chair','chair','bench','bed','smallbed',
      'coffee_machine','fridge','vending','water_dispenser']
      .indexOf(arrive.use)>=0)
    showEmoji(who,'rest');
  if(arrive.release)charModes[who]=null;
  charArrives[who]=null;
}
function updateRoutine(dt,t){
  var amp=reduced?0.3:1;
  /* CEO preview holds the scene until dismissed (a CEO command also
     ends it via executeCharCommand) */
  if(previewHoldUntil&&performance.now()<previewHoldUntil&&!charModes.ceo){
    updateDoors(dt);
    poseActor(actors.ceo,dt,t,amp);
    poseActor(actors.coo,dt,t,amp);
    poseActor(actors.vivy,dt,t,amp);
    ceoBody.userData.head.rotation.y=Math.sin(t*0.6)*0.09*amp;
    cooBody.userData.head.rotation.y=Math.sin(t*0.55+2)*0.09*amp;
    vivyBody.userData.head.rotation.y=Math.sin(t*0.5+4)*0.09*amp;
    return;
  }
  /* each character follows its own scene-driven plan; a command hold
     (charModes) overrides that character's plan */
  updatePlan('ceo');updatePlan('coo');updatePlan('vivy');
  updateDoors(dt);
  /* seat departure gate: stand-up animation before walking;
     sit-down animation runs here too (queue already empty) */
  ['ceo','coo','vivy'].forEach(function(who){
    var a=actorOf(who);
    if(seatDepartureGate(who,dt)){a.moving=false;return;}
    if(a.queue.length||a.doorStepAside)moveActor(a,dt);
    else a.moving=false;
  });
  commandArrive('ceo');commandArrive('coo');commandArrive('vivy');
  applySeatVisuals();
  /* ground height follows the scene: office slab y=0, grass y=-0.62 */
  allActors().forEach(function(a){
    var gy=bmGroundY(a.g.position.x,a.g.position.z);
    a.g.position.y+=(gy-a.g.position.y)*Math.min(1,dt*6);
    if(!a.queue.length&&!a.sitting)charCollidePush(a);
  });
  poseActor(actors.ceo,dt,t,amp);
  poseActor(actors.coo,dt,t,amp);
  poseActor(actors.vivy,dt,t,amp);
  ceoBody.userData.head.rotation.y=Math.sin(t*0.6)*0.09*amp;
  cooBody.userData.head.rotation.y=Math.sin(t*0.55+2)*0.09*amp;
  vivyBody.userData.head.rotation.y=Math.sin(t*0.5+4)*0.09*amp;
  var ceoHeadPivot=ceoBody.userData.head,cooHeadPivot=cooBody.userData.head;
  ceoHeadPivot.rotation.x+=(((actors.ceo.atDesk&&!actors.ceo.moving)?0.15:0)-ceoHeadPivot.rotation.x)*Math.min(1,dt*5);
  cooHeadPivot.rotation.x+=(((actors.coo.atDesk&&!actors.coo.moving)?0.15:0)-cooHeadPivot.rotation.x)*Math.min(1,dt*5);
  cooBody.userData.head.rotation.z=Math.sin(t*0.8+1)*0.035*amp;
}

/* click a character / place: wave, burst, camera — never canned
   speech (dialogue only via the say API) */
var ray=new THREE.Raycaster(),pointer=new THREE.Vector2();
guestLayer(THREE,scene,bmGroundY);
let staffColliderCache={at:-Infinity,rows:[]};
function staffCurrentColliders(){
  if(performance.now()-staffColliderCache.at>350)staffColliderCache={at:performance.now(),rows:bmColliders()};
  return staffColliderCache.rows;
}
function staffFree(x,z,colliders){
  colliders??=staffCurrentColliders();
  return Math.abs(x)<=40&&Math.abs(z)<=40&&z>=islandZmin(x)+0.9
    &&!colliders.some(c=>bmPointInRect(x,z,c,CHAR_R));
}
function staffRoute(from,to){
  const colliders=bmColliders();
  if(!staffFree(...from,colliders)||!staffFree(...to,colliders))return null;
  const clear=(a,b)=>{
    const n=Math.max(1,Math.ceil(Math.hypot(b[0]-a[0],b[1]-a[1])/.10));
    for(let i=1;i<=n;i++)if(!staffFree(a[0]+(b[0]-a[0])*i/n,a[1]+(b[1]-a[1])*i/n,colliders))return false;
    return true;
  };
  if(clear(from,to))return [to];
  const bounds=charGridBounds(colliders,from,to),blocked=charBlockedGrid(colliders,bounds);
  // Exact chair approaches often lie in a grid cell whose centre is
  // inside the chair. Connect to a clear adjacent cell, do not
  // unconditionally unblock the endpoint neighbourhood.
  function connect(p){
    const cx=Math.floor((p[0]-bounds.minX)/BM_CELL),cz=Math.floor((p[1]-bounds.minZ)/BM_CELL),out=[];
    for(let z=Math.max(0,cz-2);z<=Math.min(bounds.rows-1,cz+2);z++)
      for(let x=Math.max(0,cx-2);x<=Math.min(bounds.cols-1,cx+2);x++){
        if(blocked[z*bounds.cols+x])continue;
        const q=[bounds.minX+(x+.5)*BM_CELL,bounds.minZ+(z+.5)*BM_CELL];
        if(clear(p,q))out.push(q);
      }
    return out.sort((a,b)=>Math.hypot(a[0]-p[0],a[1]-p[1])-Math.hypot(b[0]-p[0],b[1]-p[1]))[0];
  }
  const start=connect(from),end=connect(to);if(!start||!end)return null;
  const path=charLegPath(start,end,blocked,bounds,0,true);
  if(!path)return null;
  const result=[];let p=from;
  for(const q of [...path,to]){
    if(Math.hypot(q[0]-p[0],q[1]-p[1])<.001)continue;
    if(!clear(p,q))return null;
    result.push(q);p=q;
  }
  return result.length?result:[to];
}
// Shared seat geometry and reservation table; NPCs never invent a
// virtual chair at a desk. Cache only geometry, check occupancy at planning.
let staffDestinationCache={at:-Infinity,rows:[]};
function staffSeatAvailable(id,goal){
  if(!goal.seat)return true;
  const key='staff:'+id,item=visibleItem(goal.seat.itemId),desk=goal.deskId?visibleItem(goal.deskId):null;
  return !!item&&staffSeatSignature(item,desk)===goal.signature&&canSitOn(key,item,bmItems)
    &&(!desk||canSitOn(key,desk,bmItems))&&(!seatLocks[goal.seat.key]||seatLocks[goal.seat.key]===key)
    &&(!desk||!staffDeskKinds.has(desk.kind)||!seatLocks[seatKeyOf(desk,0)]||seatLocks[seatKeyOf(desk,0)]===key)
    &&(!goal.dock||dockSweepClear(goal.dock,staffCurrentColliders()));
}
function staffReserveSeat(id,goal){
  staffColliderCache.at=-Infinity;
  if(!staffSeatAvailable(id,goal)||!reserveSeat('staff:'+id,goal.seat))return false;
  if(goal.dock){
    const key='staff:'+id,deskKey=goal.deskId+':0';
    if(!reserveSeat(key,{sitting:true,key:deskKey})){releaseSeatKey(key,goal.seat.key);return false;}
    staffDockReservations[id]={dock:goal.dock,goal};
    staffColliderCache.at=-Infinity;
  }
  return true;
}
function staffDockVisual(id,goal,amount){
  const r=staffDockReservations[id],item=visibleItem(goal?.seat?.itemId);
  if(!r||!item||!goal.dock||r.goal!==goal)return;
  const grp=bmItemGroup(item);if(!grp)return;
  // Apply relative to current saved item, never assign item.x/item.z.
  grp.position.x=item.x+goal.dock.dx*amount;
  grp.position.z=item.z+goal.dock.dz*amount;
}
function staffReleaseSeat(id,goal){
  const r=staffDockReservations[id];
  if(r&&r.goal===goal){
    staffDockVisual(id,goal,0);
    releaseSeatKey('staff:'+id,goal.deskId+':0');
    delete staffDockReservations[id];staffColliderCache.at=-Infinity;
  }
  releaseSeatKey('staff:'+id,goal?.seat?.key);
}
function staffDestinations(from){
  const now=performance.now();
  if(now-staffDestinationCache.at>1800){
    const rows=[],colliders=bmColliders();
    const pantry=new Set(['coffee_machine','water_dispenser','snack_rack','fridge','counter']);
    for(const item of bmItems){
      if(item.hidden)continue;
      if(staffSeatKinds.has(item.kind)){
        const serve=seatServeTarget(item,bmItems),desk=serve?.item||null;
        const work=!!desk&&staffDeskKinds.has(desk.kind)&&Math.abs(serve.dot)>.45&&['chair','cat_chair','armchair'].includes(item.kind);
        for(let slot=0;slot<seatSlotCount(item);slot++){
          const spot=spotForItem(item,'staff',slot,{buttY:.58,forward:.06});
          // Need an open approach/exit. Never pathfind into a solid chair.
          if(!spot.approach||!staffFree(...spot.approach,colliders))continue;
          const keyboard=work?keyboardAt(desk,spot):null;
          const dock=work?workstationDock(item,desk,spot,colliders):null;
          rows.push({x:spot.approach[0],z:spot.approach[1],kind:work?'work':'rest',faceYaw:spot.faceYaw,
            seat:spot,deskId:desk?.id||null,keyboard,dock,signature:staffSeatSignature(item,desk)});
        }
        continue;
      }
      if(item.kind==='toilet'){
        const spot=spotForItem(item,'staff',0,{buttY:.58,forward:.06});
        if(staffFree(spot.x,spot.z,colliders)){
          const lbl=item.label||'';
          rows.push({x:spot.x,z:spot.z,kind:'toilet',faceYaw:spot.faceYaw,
            gender:/女|female|women/i.test(lbl)?'female':/男|male|men/i.test(lbl)?'male':null});
        }
        continue;
      }
      if(!pantry.has(item.kind))continue;
      const t=(item.rot||0)*Math.PI/180,cs=Math.cos(t),sn=Math.sin(t);
      for(const [lx,lz] of [[0,item.d/2+.66],[0,-item.d/2-.66],[item.w/2+.66,0],[-item.w/2-.66,0]]){
        const x=item.x+lx*cs+lz*sn,z=item.z-lx*sn+lz*cs;
        if(staffFree(x,z,colliders))rows.push({x,z,kind:'pantry',faceYaw:Math.atan2(item.x-x,item.z-z)});
      }
    }
    staffDestinationCache={at:now,rows};
  }
  const fallback=[];
  for(let i=0;i<8;i++){
    const a=i*Math.PI/4,x=from[0]+3*Math.cos(a),z=from[1]+3*Math.sin(a);
    fallback.push({x,z,kind:'roam',faceYaw:a});
  }
  return staffDestinationCache.rows.concat(fallback);
}
const staff=staffLayer(THREE,scene,api,{
  ground:bmGroundY,point:bmFloorPoint,valid:staffFree,route:staffRoute,
  candidates:staffDestinations,camera,
  seatAvailable:staffSeatAvailable,
  seatReserve:staffReserveSeat,seatRelease:staffReleaseSeat,seatDockVisual:staffDockVisual,
  reduced:()=>reduced,
  spawn:(x,z)=>{
    const cols=bmColliders();
    if(staffFree(x,z,cols))return [x,z];
    for(let r=.5;r<=16;r+=.5)for(let i=0;i<24;i++){
      const xx=x+r*Math.cos(i*Math.PI/12),zz=z+r*Math.sin(i*Math.PI/12);
      if(staffFree(xx,zz,cols))return [xx,zz];
    }
    return [x,z];
  },
  notify:bmToast,decode:decodeEmbeddedGlbBytes,canShow:()=>!bmOpen
});
const placeGuest=dashboard(api,controls,()=>{
  for(const [key,bar] of [['ceo',ceoQuota],['coo',leoQuota],['vivy',vivyQuota]]){
    bar.userData.refreshColor();
    const val=bar.userData.getQuota();
    if(val!=null)el(key+'QuotaVal').style.color=selectedColor(val);
  }
},bmFloorPoint,{
  staffSection:staff.section,
  setVariant:v=>library.setVariant(v,bmItems),
  visualMode:()=>visualQuality.mode(),
  setVisualMode:v=>visualQuality.setMode(v),
  previewQuality:()=>{
    const room=bmItems.find(i=>!i.hidden&&i.kind==='room'&&/CEO/i.test(i.label||''));
    if(room){flyToRoom(room.id);return true;}
    const desk=bmItems.find(i=>!i.hidden&&/CEO/i.test(i.label||'')&&['desk','workstation','pc_desk'].includes(i.kind));
    if(!desk)return false;
    stopFollow();
    const toP=new THREE.Vector3(desk.x+3.8,7,desk.z+8);
    const toT=new THREE.Vector3(desk.x,1,desk.z+1.5);
    if(reduced){camAnim=null;camera.position.copy(toP);controls.target.copy(toT);controls.update();}
    else camAnim={t:0,fromP:camera.position.clone(),fromT:controls.target.clone(),toP,toT};
    return true;
  },
  variant:()=>library.variant,
  setBatching:on=>{
    batchingEnabled=on;
    try{localStorage.setItem('office.batchFloors',on?'on':'off')}catch{}
    instanceFloors.rebuild(bmItems,bmAddedGroups,on&&!bmOpen);
  },
  stats:()=>({batchingEnabled,...staff.stats(),...instanceFloors.stats(),...library.stats(),
    propBatches:propBatchStats.batches,propInstances:propBatchStats.instances,
    calls:renderer.info?.render?.calls??null,triangles:renderer.info?.render?.triangles??null,qualityStep,
    ...visualQuality.stats(),...finishes.stats(),...materialLibrary.stats(),...cinematic.stats(),...sunlightVolumes.stats(),...frameMonitor.stats(),
    geometries:renderer.info?.memory?.geometries??null,textures:renderer.info?.memory?.textures??null,
    contactDrawCalls:contactShadowBatch.count?1:0})
});
window.__officeQualityDebug=()=>({...visualQuality.stats(),...finishes.stats(),...materialLibrary.stats(),...cinematic.stats(),...sunlightVolumes.stats(),...frameMonitor.stats(),qualityStep,
  calls:renderer.info.render.calls,triangles:renderer.info.render.triangles,
  textures:renderer.info.memory.textures,geometries:renderer.info.memory.geometries,
  contactDrawCalls:contactShadowBatch.count?1:0});
window.__officeAssetDebug=()=>({batchingEnabled,...instanceFloors.stats(),...library.stats(),
  calls:renderer.info?.render?.calls??null,triangles:renderer.info?.render?.triangles??null});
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
  if(dx*dx+dy*dy>121||performance.now()-downTime>600){
    fiCloseCard();return; /* was a camera drag: never a furniture tap */
  }
  if(staff.place(e)){fiCloseCard();return;}
  var quotaWho=null,quotaDist=Infinity;
  ['ceo','coo','vivy'].forEach(function(who){
    var q=hudDebugState[who];
    if(!q||typeof q.left!=='number')return;
    var cx=(q.left+q.right)/2,cy=(q.top+q.bottom)/2;
    var hw=Math.max((q.right-q.left)/2,22),hh=Math.max((q.bottom-q.top)/2,22);
    if(Math.abs(e.clientX-cx)<=hw&&Math.abs(e.clientY-cy)<=hh){
      var d=(e.clientX-cx)*(e.clientX-cx)+(e.clientY-cy)*(e.clientY-cy);
      if(d<quotaDist){quotaDist=d;quotaWho=who;}
    }
  });
  if(quotaWho){fiCloseCard();focusChar(quotaWho);return;}
  var rect=renderer.domElement.getBoundingClientRect();
  pointer.set(((e.clientX-rect.left)/rect.width)*2-1,-((e.clientY-rect.top)/rect.height)*2+1);
  ray.setFromCamera(pointer,camera);
  var hits=ray.intersectObjects(clickables,false);
  if(!hits.length){
    /* furniture interaction (Leo 2026-12-31): same short-click gate
       as above, build-mode pick raycast; non-interactive pieces
       (floor/wall/decor) and blank ground close the card and keep
       the existing guest behaviour */
    var pk=bmPick(e);
    if(pk&&pk.item&&classifyInteraction(pk.item)){
      fiOpenCard(pk.item);return;
    }
    fiCloseCard();placeGuest(e);return;
  }
  fiCloseCard();
  var action=hits[0].object.userData.action;
  if(action==='ceo'){
    waveUntil=performance.now()+1600;
    burst(ceoRoot.position.x,2.15,ceoRoot.position.z,10);
    previewCeo(false);
  }else if(action==='leo'){
    cooWaveUntil=performance.now()+1600;
    burst(cooRoot.position.x,2.3,cooRoot.position.z,10);
    showEmoji('coo','greet'); /* flyToChar's greet is cooldown-blocked */
    if(followWho!=='coo')flyToChar('coo');
  }else if(action==='vivy'){
    vivyWaveUntil=performance.now()+1600;
    burst(vivyRoot.position.x,2.3,vivyRoot.position.z,10);
    showEmoji('vivy','greet');
    if(followWho!=='vivy')flyToChar('vivy');
  }else if(action==='board'){
    openPanel(true);
  }else if(action==='coffee'){
    burst(-11.9,1.9,2.6,10);
  }else if(action==='ceo-room'||action==='ceo-desk'||action==='reception'){
    waveUntil=performance.now()+1400;
  }else if(action==='pantry'||action==='leo-desk'
      ||action==='open-work'){
    cooWaveUntil=performance.now()+1400;
  }
});

/* ---------- animation ---------- */
var clock=new THREE.Clock();

var bubbleV=new THREE.Vector3();
function ease(t){return t<0.5?2*t*t:1-Math.pow(-2*t+2,2)/2;}

var frameCount=0;
var __lastFrame=0;
var firstFrameDrawn=false;
/* Adaptive render quality (2026-12-30 startup freeze, pixel-clarity
   revision same day): on slow GPUs (software WebGL, low-end phones)
   a full-res frame of the 572-item scene can take so long the page
   looks dead, so sustained slowness steps quality down — shadow
   refresh + frame-rate cap first (step 1, ratio untouched), ratio
   to the 1.5 soft floor next (step 2), and the 1.25 absolute floor
   only under extreme sustained slowness (step 3). A single hitch
   (GLB decode, texture upload) never degrades: thresholds are
   time-sustained, and recovery needs a long fast stretch
   (hysteresis 24ms up vs 90ms down) so quality cannot flap.
   Fast devices never step down; layout/camera/materials untouched.
   Constants live with the renderer above; check-pixel-ratio.mjs
   pins the numbers. */
var frameCostEma=0;
var QUALITY_SLOW_MS=90;        /* EMA frame cost above this = slow */
var QUALITY_SLOW_SUSTAIN_MS=3000;
var QUALITY_EXTREME_MS=200;    /* EMA above this may reach step 3 */
var QUALITY_EXTREME_SUSTAIN_MS=6000;
var QUALITY_RECOVER_MS=24;     /* EMA below this = fast again */
var QUALITY_RECOVER_SUSTAIN_MS=8000;
var QUALITY_GRACE_MS=5000;     /* no step-down right after load/step */
var qualitySlowSince=0,qualityExtremeSince=0,qualityFastSince=0;
var qualityGraceUntil=performance.now()+QUALITY_GRACE_MS;
var qualityPinned=false;       /* software renderer: no step-up */
function applyQualityStep(step){
  step=Math.max(0,Math.min(QUALITY_RATIO_CAPS.length-1,step));
  if(step===qualityStep)return;
  qualityStep=step;
  shadowEvery=QUALITY_SHADOW_EVERY[qualityStep];
  /* Slow devices also get idle gaps between frames so input,
     timers and the loader stay responsive instead of the render
     loop saturating the main thread back-to-back. */
  frameIntervalMs=QUALITY_FRAME_MS[qualityStep];
  if(qualityPinned){
    /* Software rasteriser at the 1.25 ratio floor costs ~2.8x the
       pixels of the old 0.75 step; shed shadow refresh and frame
       rate further instead of dropping ratio below the floor. */
    shadowEvery=30;
    frameIntervalMs=150;
    if(typeof sun!=='undefined')sun.castShadow=false;
  }
  applyPixelRatio();
  qualitySlowSince=0;qualityExtremeSince=0;qualityFastSince=0;
  qualityGraceUntil=performance.now()+QUALITY_GRACE_MS;
}
function adaptRenderQuality(costMs){
  /* One-off spikes (texture upload, GC) are not sustained slowness:
     clamp their EMA contribution instead of jumping steps. */
  var clamped=Math.min(costMs,250);
  frameCostEma=frameCostEma?frameCostEma*0.9+clamped*0.1:clamped;
  var now=performance.now();
  if(frameCostEma>QUALITY_SLOW_MS){
    if(!qualitySlowSince)qualitySlowSince=now;
    qualityFastSince=0;
  }else qualitySlowSince=0;
  if(frameCostEma>QUALITY_EXTREME_MS){
    if(!qualityExtremeSince)qualityExtremeSince=now;
  }else qualityExtremeSince=0;
  if(frameCostEma<QUALITY_RECOVER_MS){
    if(!qualityFastSince)qualityFastSince=now;
  }else qualityFastSince=0;
  if(now<qualityGraceUntil)return;
  var maxStep=QUALITY_RATIO_CAPS.length-1;
  if(qualityStep<maxStep&&qualitySlowSince
      &&now-qualitySlowSince>=QUALITY_SLOW_SUSTAIN_MS){
    /* Step 3 (ratio 1.25) is reserved for extreme sustained
       slowness; ordinary slowness stops at the 1.5 soft floor. */
    if(qualityStep+1<maxStep
        ||(qualityExtremeSince
          &&now-qualityExtremeSince>=QUALITY_EXTREME_SUSTAIN_MS))
      applyQualityStep(qualityStep+1);
    return;
  }
  if(!qualityPinned&&qualityStep>0&&qualityFastSince
      &&now-qualityFastSince>=QUALITY_RECOVER_SUSTAIN_MS)
    applyQualityStep(qualityStep-1);
}
/* Software rasterisers (SwiftShader/llvmpipe — audit renderer,
   some low-end devices) start at the lowest step immediately
   instead of discovering it frame by frame, and stay pinned there
   (ratio 1.25, never the old 0.75). */
if(isSoftwareRenderer()){
  qualityPinned=true;
  visualQuality.refreshDevice();
  applyQualityStep(QUALITY_RATIO_CAPS.length-1);
}
/* three version-drift guard (Leo local 2026-12-31): newer three
   renderers call object.intersectsFrustum(frustum); objects built
   by an older duplicate three copy (e.g. 0.160 addons/chunks mixed
   with a newer renderer) lack it and crash the frame. Give any
   scene object missing the method a correct fallback: geometry
   objects defer to frustum.intersectsObject, groups/plain nodes
   always pass. Pinning one three version remains the real fix. */
function ensureFrustumCompat(root){
  root.traverse(function(o){
    if(typeof o.intersectsFrustum!=="function"){
      o.intersectsFrustum=function(frustum){
        if(!this.geometry||!frustum||!frustum.intersectsObject)return true;
        return frustum.intersectsObject(this);
      };
    }
  });
}
function animate(now){
  requestAnimationFrame(animate);
  if(now&&now-__lastFrame<frameIntervalMs)return; /* ~30fps cap (slower on weak GPUs): plenty for a diorama, halves software-GL load */
  __lastFrame=now||0;
  var frameStart=performance.now();
  try{
    if((frameCount++%shadowEvery)===0)renderer.shadowMap.needsUpdate=true;
    var dt=Math.min(clock.getDelta(),0.05);
    var t=clock.elapsedTime;

    /* camera fly; while flying to a character the destination tracks
       them, so a character who starts walking mid-flight is still
       framed on arrival */
    if(camAnim){
      if(camAnim.follow){
        var fp0=charGroup(camAnim.follow).position;
        camAnim.toP.set(fp0.x+3.1,5.6,fp0.z+7.6);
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
    updateNearWalls(dt);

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
    const profile=visualQuality.apply(qualityStep,camera.position.distanceTo(controls.target),controls.target,bmOpen||bmTopDown);
    visualQuality.styleSky(skyDayF,wxState.cloud,hemi,fill,sun,skyElevNow);
    finishes.update(profile,scene.background,hemi,sun,skyDayF,!!bmDrag);
    materialLibrary.update(profile);
    sunlightVolumes.update((profile.refined&&!bmOpen&&!bmTopDown&&qualityStep<2),sun,controls.target,skyDayF,wxState.cloud);
    updateGlb(dt,t);
    staff.tick(dt,profile);
    updateCeoGlb(dt,t);
    updateVivyGlb(dt,t);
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
      shoreFoam.material.opacity=0.53+0.12*Math.sin(t*1.3)*amp;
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
      bubbleV.y+=bubbleAnchor===cooRoot?3.25:3.25;
      bubbleV.project(camera);
      var srect=renderer.domElement.getBoundingClientRect();
      /* translate(-50%,-100%) + who-badge above (-13px) + tail below
         (-9px): clamp the measured box inside the viewport with the
         same safe margin as the quota bars and emoji bubbles */
      var bw=bubble.offsetWidth||260,bh=bubble.offsetHeight||80;
      bubble.style.left=clampHud(
        srect.left+(bubbleV.x*0.5+0.5)*srect.width,
        bw/2+HUD_MARGIN,innerWidth-bw/2-HUD_MARGIN)+'px';
      bubble.style.top=clampHud(
        srect.top+(-bubbleV.y*0.5+0.5)*srect.height,
        bh+HUD_MARGIN+16,innerHeight-HUD_MARGIN-10)+'px';
      bubble.style.visibility=bubbleV.z<1?'visible':'hidden';
    }

    bmUpdateSpawnFlash();
    clampCharacterHud();
    ensureFrustumCompat(scene);
    cinematic.render(profile,qualityStep,bmOpen||bmTopDown,skyDayF,skyElevNow,controls.target,dt);
    if(!firstFrameDrawn){
      firstFrameDrawn=true;
      if(window.__officeLoader)window.__officeLoader.mark('scene');
    }
    const frameCost=performance.now()-frameStart;
    frameMonitor.sample(frameCost);
    adaptRenderQuality(frameCost);
  }catch(e){showErr(e.message||String(e));}
}
animate(); /* first frame synchronously, then rAF loop */
/* loading screen hides once the layout is in AND the first frame
   has drawn; characters stream in sequentially behind it. App.tsx
   owns the safety timeout (error + reload button, never a silent
   infinite spinner). */
/* Load on 全景: the initial camera above is the all-zone framing
   (portrait / landscape-phone / desktop variants match flyTo('all'))
   and nothing flies away from it on load. Tapping 高速ババア still
   opens her preview. */

window.addEventListener('resize',visualQuality.refreshDevice);
window.addEventListener('resize',layoutScene);
window.addEventListener('orientationchange',function(){
  layoutScene();
  /* Some browsers report pre-rotation sizes on orientationchange;
     re-check once the new viewport settles. */
  setTimeout(layoutScene,300);
});
if(document.fonts&&document.fonts.ready)document.fonts.ready.then(function(){
  boardTex.redraw();whiteboard.redraw();
  refreshIdentity();
});

}
