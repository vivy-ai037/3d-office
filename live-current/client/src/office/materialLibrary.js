// Stage 6B: one shared procedural micro-surface atlas, no downloaded maps.
// Keep the existing PBR/vertex colors/maps and floor/wall shader hooks.
export const SURFACE_PRESETS=Object.freeze({
  wood:{grain:[1,.12,0],rough:.025,bump:.025,scale:1.4},
  fabric:{grain:[0,.10,1],rough:.12,bump:.035,scale:2.5},
  plaster:{grain:[0,1,0],rough:.075,bump:.016,scale:1.7},
  metal:{grain:[.65,.15,0],rough:-.055,bump:.008,scale:3},
  ceramic:{grain:[0,.06,0],rough:-.065,bump:.003,scale:1.5},
  stone:{grain:[.08,.6,.02],rough:.025,bump:.018,scale:1.1},
  glass:{grain:[0,0,0],rough:0,bump:0,scale:1},
  mixed:{grain:[.10,.20,.08],rough:.012,bump:.008,scale:1.2}
});
const wood=/wood|oak|walnut|timber|slat|plank/i,fabric=/fabric|cloth|woven|carpet|tatami|padded|upholster/i;
export function surfaceKind(material,kind='',style=''){
  const name=(material.name||'')+' '+style;
  if(material.transparent||material.transmission>0||/glass|window/i.test(name))return 'glass';
  if(wood.test(name))return 'wood';
  if(fabric.test(name))return 'fabric';
  if(/marble|stone|tile|concrete/i.test(name))return 'stone';
  if(/ceramic|porcelain/i.test(name)||kind==='toilet'||kind==='sink')return 'ceramic';
  if(/metal|steel|chrome|brass/i.test(name)||(material.metalness??0)>.45)return 'metal';
  if(/wall|plaster|paint/i.test(name)||kind==='wall')return 'plaster';
  if(material.vertexColors)return 'mixed';
  if(['chair','sofa','armchair','rug','bed'].includes(kind)&&(material.roughness??0)>.62)return 'fabric';
  if(['desk','table','bookshelf','counter'].includes(kind)&&!material.map)return 'wood';
  return 'mixed';
}
export function microAtlas(size=128){
  const a=new Uint8Array(size*size*4);let seed=941;
  for(let j=0;j<size;j++)for(let i=0;i<size;i++){
    const x=i/size*2*Math.PI,y=j/size*2*Math.PI,k=(j*size+i)*4;
    seed=(Math.imul(seed,1664525)+1013904223)>>>0;const n=seed/4294967296-.5;
    a[k]=Math.round(128+72*Math.sin(15*y+.5*Math.sin(2*x)) + 20*Math.cos(31*y+Math.sin(x)));
    a[k+1]=Math.round(128+105*n+18*Math.cos(8*x)*Math.sin(11*y));
    a[k+2]=Math.round(128+52*Math.sin(31*x)+42*Math.sin(31*y));a[k+3]=255;
  }return a;
}
export function createMaterialLibrary(T){
  const size=128,atlas=new T.DataTexture(microAtlas(size),size,size,T.RGBAFormat);
  atlas.wrapS=atlas.wrapT=T.RepeatWrapping;atlas.generateMipmaps=true;atlas.magFilter=T.LinearFilter;atlas.minFilter=T.LinearMipmapLinearFilter;atlas.needsUpdate=true;
  const strength={value:0},seen=new WeakSet();let count=0;
  function apply(m,kind,style){
    if(!m?.isMeshStandardMaterial||seen.has(m)||m.userData?.officeSharedCharacter)return;
    seen.add(m);const tag=surfaceKind(m,kind,style);
    if(tag==='glass')return; // original transparent glazing and fade retained
    const p=SURFACE_PRESETS[tag];count++;
    const before=m.onBeforeCompile.bind(m),key=m.customProgramCacheKey.bind(m),originalKey=key();
    const params={value:new T.Vector3(p.rough,p.bump,p.scale)},grain={value:new T.Vector3(...p.grain)};
    m.onBeforeCompile=(shader,r)=>{
      before(shader,r);
      Object.assign(shader.uniforms,{office6Atlas:{value:atlas},office6Strength:strength,office6Params:params,office6Grain:grain});
      shader.vertexShader='varying vec3 vOffice6World;\n'+shader.vertexShader.replace('#include <worldpos_vertex>',`#include <worldpos_vertex>
      vec4 office6Pos=vec4(transformed,1.);
      #ifdef USE_INSTANCING
      office6Pos=instanceMatrix*office6Pos;
      #endif
      vOffice6World=(modelMatrix*office6Pos).xyz;`);
      shader.fragmentShader='varying vec3 vOffice6World;\nuniform sampler2D office6Atlas;\nuniform float office6Strength;\nuniform vec3 office6Params,office6Grain;\n'+shader.fragmentShader
      .replace('#include <map_fragment>',`#include <map_fragment>
        float detail6=0.,detailFade6=0.;
        if(office6Strength>.001){
        vec3 p6=vOffice6World*office6Params.z;
        vec3 n6=abs(normalize(cross(dFdx(vOffice6World),dFdy(vOffice6World))+vec3(.00001)));
        n6/=max(n6.x+n6.y+n6.z,.00001);
        vec3 grain6=texture2D(office6Atlas,p6.yz).rgb*n6.x+texture2D(office6Atlas,p6.xz).rgb*n6.y+texture2D(office6Atlas,p6.xy).rgb*n6.z;
        // Fade fine bump/color grain before it becomes subpixel shimmer.
        vec3 footprint6=fwidth(p6);
        float density6=max(max(footprint6.x,footprint6.y),footprint6.z);
        detailFade6=1.-smoothstep(.0078,.03125,density6);
        detail6=dot(grain6-.5,office6Grain);
        diffuseColor.rgb*=1.+detail6*.12*office6Strength*detailFade6;}`)
      .replace('#include <roughnessmap_fragment>',`#include <roughnessmap_fragment>
        if(office6Strength>.001) roughnessFactor=clamp(roughnessFactor+office6Strength*(office6Params.x+detail6*.11*detailFade6),.06,1.);`)
      .replace('#include <normal_fragment_maps>',`#include <normal_fragment_maps>
        if(office6Strength>.001){
        vec3 dx6=dFdx(-vViewPosition),dy6=dFdy(-vViewPosition);
        vec3 r16=cross(dy6,normal),r26=cross(normal,dx6);
        float det6=dot(dx6,r16);
        vec3 bump6=(r16*dFdx(detail6)+r26*dFdy(detail6))*sign(det6)/max(abs(det6),.00001);
        normal=normalize(normal-clamp(bump6,vec3(-2.),vec3(2.))*office6Params.y*office6Strength*detailFade6);}`);
    };
    m.customProgramCacheKey=()=>originalKey+'|office7-'+tag;m.needsUpdate=true;
  }
  function decorate(group,kind,style){group.traverse(n=>{if(n.isMesh&&!n.isSkinnedMesh&&!n.userData.contactShadow)for(const m of [n.material].flat())apply(m,kind,style);});}
  return {apply,decorate,update(p){strength.value=p.materialDetail||0},stats:()=>({surfaceMaterials:count,materialDetail:strength.value}),dispose:()=>atlas.dispose()};
}
