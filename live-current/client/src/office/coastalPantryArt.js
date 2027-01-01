// Phase 4C: shared build-preview and runtime fallback silhouettes.
// GLB parts share the exact source descriptors; lamps remain interactive.
import {stage4cParts} from './stage4cFurnitureData.js';
import {CREAM_KIND_CONTEXT,creamRemapHex} from './creamStyle.js';
export const isCoastalPantryFurniture=kind=>Object.hasOwn(stage4cParts,kind);
const FINISH={wood:[.82,0],paint:[.52,.12],fabric:[.98,0],screen:[.30,.05],ceramic:[.36,0]};
export function buildCoastalPantryFurniture(g,item,{T,box,sph}){
  const spec=stage4cParts[item.kind];if(!spec)return false;
  const sx=item.w/spec.w,sz=item.d/spec.d,materials=new Map();
  for(const [kind,[x,y,z],[w,h,d],color,r,finish,profile,segments] of spec.parts){
    const context=finish==='screen'?'screen':CREAM_KIND_CONTEXT[item.kind]||'furniture';
    const [roughness,metalness]=FINISH[finish]||FINISH.wood;
    const key=finish+':'+color;
    let material=materials.get(key);
    if(!material){material=new T.MeshStandardMaterial({color:creamRemapHex(color,{context}),roughness,metalness});materials.set(key,material);}
    if(kind==='box')box(g,w*sx,h,d*sz,color,x*sx,y,z*sz,{round:Math.min(r*sx,r*sz,r),material});
    else if(kind==='ell')sph(g,1,color,x*sx,y,z*sz,{sx:w*sx/2,sy:h/2,sz:d*sz/2,seg:14,material});
    else if(kind==='lathe'){
      const mesh=new T.Mesh(new T.LatheGeometry(profile.map(([r,y])=>new T.Vector2(r,y)),segments),material);
      mesh.position.set(x*sx,y,z*sz);mesh.scale.set(sx,1,sz);
      mesh.castShadow=true;mesh.receiveShadow=true;g.add(mesh);
    }
  }
  return true;
}
export function buildCoastalLamp(g,item,{T,cyl,sph,box}){
  const pendant=item.kind==='pendant_light';
  const bronze=0xb89765,oak=0xd1ad81;
  function ring(radius,tube,y,color){
    const m=new T.Mesh(new T.TorusGeometry(radius,tube,8,32),
      new T.MeshStandardMaterial({color:creamRemapHex(color),roughness:.5,metalness:.22}));
    m.rotation.x=Math.PI/2;m.position.y=y;m.castShadow=true;m.receiveShadow=true;g.add(m);
  }
  const sy=pendant?2.72:1.85,rb=pendant?.34:.36,rt=pendant?.09:.24,sh=pendant?.36:.48;
  if(pendant){
    cyl(g,.018,.018,1.35,bronze,0,3.55,0,{cast:false,rough:.5});
    cyl(g,.09,.13,.10,bronze,0,4.18,0,{rough:.5});
    cyl(g,.09,.08,.13,oak,0,3.015,0,{rough:.7,seg:20});
  }else{
    cyl(g,.26,.30,.06,oak,0,.03,0,{rough:.76,seg:28});
    cyl(g,.19,.23,.055,bronze,0,.081,0,{rough:.5,seg:24});
    cyl(g,.032,.035,1.60,bronze,0,.85,0,{rough:.5});
    cyl(g,.066,.055,.18,oak,0,1.56,0,{rough:.7,seg:20});
    box(g,.055,.045,.045,bronze,.14,.115,.04,{round:.01,rough:.5});
  }
  // Open tapered shade with independent rims; same emitter height and
  // material references used by the existing switch and daylight system.
  const shade=new T.Mesh(new T.CylinderGeometry(rt,rb,sh,32,1,true),
    new T.MeshStandardMaterial({color:creamRemapHex(pendant?0x93ae91:0xf6d488),
      roughness:pendant?.52:.85,metalness:pendant?.16:0,
      emissive:pendant?0x000000:0xffbe55,emissiveIntensity:pendant?0:.7,side:T.DoubleSide}));
  shade.position.y=sy;shade.castShadow=true;shade.receiveShadow=true;g.add(shade);
  ring(rb,.012,sy-sh/2,bronze);ring(rt,.011,sy+sh/2,oak);
  const bulb=sph(g,pendant?.1:.09,0xffe2ae,0,pendant?2.52:1.72,0,{cast:false,
    material:new T.MeshBasicMaterial({color:0xffe2ae})});
  return {shade,bulb};
}
