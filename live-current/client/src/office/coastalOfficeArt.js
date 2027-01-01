// Exact part descriptions from the GLB generator. The cached GLB is preferred;
// this fallback handles catalogue/ghost previews, offline and custom sizes.
import {stage4bParts} from './stage4bFurnitureData.js';
import {CREAM_KIND_CONTEXT,creamRemapHex} from './creamStyle.js';
export const isCoastalOfficeFurniture=kind=>Object.hasOwn(stage4bParts,kind);
const surfaces={
  wood:[.82,0],paint:[.52,.12],fabric:[.98,0],screen:[.30,.05],ceramic:[.36,0]
};
export function buildCoastalOfficeFurniture(g,item,{T,box,sph,slotCenters}){
  const spec=stage4bParts[item.kind];
  if(!spec)return false;
  const sx=item.w/spec.w,sz=item.d/spec.d;
  // The loader turns the +Z-facing authored sofa by pi exactly once.
  // Apply the same transform to the procedural version, not its parent.
  const facing=spec.front===1?-1:1;
  const materials=new Map();
  function draw(part,xOverride=null,widthFactor=1){
    const [kind,[x,y,z],[w,h,d],color,r,finish]=part;
    const context=finish==='screen'?'screen':CREAM_KIND_CONTEXT[item.kind]||'furniture';
    const [roughness,metalness]=surfaces[finish]||surfaces.wood;
    const key=finish+':'+color;
    let material=materials.get(key);
    if(!material){
      material=new T.MeshStandardMaterial({color:creamRemapHex(color,{context}),roughness,metalness});
      materials.set(key,material);
    }
    const px=xOverride===null?x*sx*facing:xOverride;
    const pz=z*sz*facing;
    if(kind==='box')box(g,w*sx*widthFactor,h,d*sz,color,px,y,pz,
      {round:Math.min(r*sx*widthFactor,r*sz,r),material});
    else sph(g,1,color,px,y,pz,{sx:w*sx/2,sy:h/2,sz:d*sz/2,seg:14,material});
  }
  // The locked 2.5m sofa uses the original two exact slots. Legacy
  // resized sofas remain sit-able: resize and repeat cushion components
  // at the actual seat-system slot centres, without changing the layout.
  const customSlots=item.kind==='sofa'&&Math.abs(item.w-spec.w)>.0001&&slotCenters?.length;
  for(const p of spec.parts){
    if(customSlots&&Math.abs(Math.abs(p[1][0])-.475)<1e-6){
      if(p[1][0]<0)continue;
      for(const x of slotCenters){
        const maxWidth=Math.max(.08,2*(.95*sx-Math.abs(x)));
        const factor=Math.min(2/slotCenters.length,maxWidth/(p[2][0]*sx));
        draw(p,x,factor);
      }
    }else draw(p);
  }
  return true;
}
