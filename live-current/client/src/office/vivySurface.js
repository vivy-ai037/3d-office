// Vivy-only PBR extension. Uses the original atlas, standard lighting and
// shadow attenuation. No global lights or postprocessing passes are added.
import {CLOTH_GLSL,createVivyCloth} from './vivyCloth.js';
import {installVivyFace,createVivyFaceController} from './vivyFace.js';
const DECL=`
varying vec3 vVivyBind;
uniform vec4 vivyExpression;
uniform float vivyLighting;
uniform float vivyDetail;
float vivySkin;
float vivyHair;
vec3 vivyStrand;
`;
const FACE=`
vec3 pV=vVivyBind;
float axV=abs(pV.x);
float frontV=smoothstep(0.048,0.061,pV.z);
float lumaV=dot(diffuseColor.rgb,vec3(0.2126,0.7152,0.0722));
float warmV=smoothstep(0.020,0.10,diffuseColor.r-diffuseColor.b);
float faceV=smoothstep(0.959,0.972,pV.y)*(1.0-smoothstep(1.038,1.052,pV.y))*(1.0-smoothstep(0.045,0.059,axV))*frontV;
float handsV=smoothstep(0.402,0.425,axV)*smoothstep(0.82,0.85,pV.y)*(1.0-smoothstep(0.90,0.925,pV.y));
float neckV=smoothstep(0.935,0.960,pV.y)*(1.0-smoothstep(0.038,0.048,axV))*frontV;
vivySkin=clamp(max(max(faceV,handsV),neckV)*warmV,0.0,1.0);
float rearV=(1.0-smoothstep(-0.04,-0.015,pV.z))*smoothstep(0.60,0.67,pV.y);
float crownV=smoothstep(1.028,1.075,pV.y);
float sideV=smoothstep(0.040,0.060,axV)*smoothstep(0.65,0.81,pV.y)*(1.0-smoothstep(0.115,0.15,axV));
vivyHair=clamp(max(max(rearV,crownV),sideV)*(1.0-smoothstep(0.022,0.115,lumaV))*(1.0-warmV),0.0,1.0);
// Source eye dimensions from the measured front orthographic projection.
// Close the existing eye region with a shaded lid and curved lash line;
// this is a surface expression, not a separate eyeball or eyelid mesh.
float exV=(axV-0.0265)/0.020;
float eyV=(pV.y-1.0257)/0.014;
float eyeV=(1.0-smoothstep(0.91,1.13,abs(exV)))*(1.0-smoothstep(0.83,1.10,abs(eyV)))*frontV;
// Preserve the bangs above the eyelashes.
eyeV*=(1.0-smoothstep(0.085,0.091,pV.z))*(1.0-smoothstep(1.037,1.041,pV.y));
float blinkV=vivyExpression.x;
float lidV=smoothstep(0.05,0.85,blinkV);
float curveV=1.0235+0.0033*exV*exV;
float lashV=(1.0-smoothstep(0.00045,0.00125,abs(pV.y-curveV)))*(1.0-smoothstep(0.66,0.84,abs(exV)));
vec3 lidColorV=mix(vec3(0.82,0.56,0.44),vec3(0.74,0.43,0.31),smoothstep(1.016,1.037,pV.y));
vec3 closedV=mix(lidColorV,vec3(0.032,0.014,0.014),lashV);
diffuseColor.rgb=mix(diffuseColor.rgb,closedV,eyeV*lidV);
// Mouth cavity follows the same restrained morph controls. No painted
// teeth are invented; round/open shapes are subtle, text-driven.
float mouthX=pV.x/(0.010+0.002*vivyExpression.z-0.0035*vivyExpression.w);
float mouthY=(pV.y-0.988)/(0.00085+0.0026*vivyExpression.y);
float mouthV=(1.0-smoothstep(0.76,1.10,length(vec2(mouthX,mouthY))))*frontV*smoothstep(.08,.4,vivyExpression.y);
diffuseColor.rgb=mix(diffuseColor.rgb,vec3(0.095,0.018,0.024),mouthV*.96);
`;
const DIRECT=`
  // Wrapped diffuse / warm forward-scattering approximation evaluated
  // per incident light; shadow attenuation stays in directLight.color.
  float vnl=dot(geometryNormal,directLight.direction);
  float wrapped=max(0.0,(vnl+0.32)/1.32)-max(0.0,vnl);
  reflectedLight.directDiffuse += directLight.color*material.diffuseColor*vec3(1.0,0.42,0.27)*max(0.0,wrapped)*vivySkin*0.37;
  // Two directionally stretched Kajiya-Kay style strand lobes, tangent
  // from the rest-y gradient on the posed surface, not UV atlas axes.
  if(vivyDetail>0.1 && vivyHair>0.01){
    vec3 hv=normalize(directLight.direction+geometryViewDir+vec3(0.00001));
    float th=dot(vivyStrand,hv);
    float a1=pow(max(0.0,1.0-(th+0.115)*(th+0.115)),22.0);
    float a2=pow(max(0.0,1.0-(th-0.20)*(th-0.20)),9.0);
    float front=clamp(vnl*1.5+0.15,0.0,1.0);
    reflectedLight.directSpecular += directLight.color*front*vivyHair*(vec3(0.070,0.060,0.054)*a1+vec3(0.027,0.040,0.055)*a2)*vivyDetail;
  }
`;
export function patchVivyVertex(src,shaded){
  return src.replace('#include <common>', '#include <common>\n'+CLOTH_GLSL+(shaded?'\nvarying vec3 vVivyBind;\n':''))
    .replace('#include <skinning_vertex>','#include <skinning_vertex>\ntransformed=vivyCollide(transformed);')
    .replace('#include <begin_vertex>','#include <begin_vertex>\n'+(shaded?'vVivyBind=position;':''));
}
export function patchVivyFragment(T,src){
  const physical=T.ShaderChunk.lights_physical_pars_fragment;
  const anchor='reflectedLight.directDiffuse += irradiance * BRDF_Lambert( material.diffuseColor );';
  if(!physical.includes(anchor))throw Error('Vivy shader: unsupported Three lighting chunk');
  return src.replace('#include <common>','#include <common>\n'+DECL)
    .replace('#include <lights_physical_pars_fragment>',physical.replace(anchor,anchor+DIRECT))
    .replace('#include <map_fragment>','#include <map_fragment>\n'+FACE)
    .replace('#include <roughnessmap_fragment>','#include <roughnessmap_fragment>\nroughnessFactor=mix(roughnessFactor,clamp(roughnessFactor,0.36,0.65),vivySkin*0.45);')
    .replace('#include <normal_fragment_maps>',`#include <normal_fragment_maps>
    // Rest-y gradient projected to the posed surface yields strand direction.
    #ifndef FLAT_SHADED
    normal=normalize(mix(normal,normalize(vNormal),eyeV*lidV*.86));
    #endif
    vec3 dpdx=dFdx(-vViewPosition),dpdy=dFdy(-vViewPosition);
    float dyx=dFdx(vVivyBind.y),dyy=dFdy(vVivyBind.y);
    vec3 grad=cross(dpdy,normal)*dyx+cross(normal,dpdx)*dyy;
    vec3 tang=grad-normal*dot(grad,normal);
    vivyStrand=normalize(tang+vec3(0.00001,0.00002,0.00003));
    `)
    .replace('#include <opaque_fragment>',`// Gentle local key/fill/rim, limited by existing daylight exposure.
    float rimV=pow(1.0-clamp(dot(normal,geometryViewDir),0.0,1.0),3.0);
    float keyV=clamp(dot(normal,normalize(vec3(-0.45,0.65,0.6))),0.0,1.0);
    outgoingLight += vivyLighting*(diffuseColor.rgb*(0.025+0.035*keyV)+rimV*(0.026*vivySkin+0.048*vivyHair)*vec3(0.7,0.82,1.0));
    #include <opaque_fragment>`);
}
export function createVivySurface(T,model,root,rig,{lite=false}={}){
  const meshes=[];model.traverse(m=>{if(m.isSkinnedMesh)meshes.push(m);});
  if(meshes.length!==1)throw Error('Vivy surface expects one measured mesh');
  const mesh=meshes[0],uniforms={vivyCapsulesA:{value:Array.from({length:8},()=>new T.Vector4())},vivyCapsulesB:{value:Array.from({length:8},()=>new T.Vector4())},
    vivySeat:{value:new T.Vector4()},vivyClothStrength:{value:1},vivyExpression:{value:new T.Vector4()},vivyLighting:{value:.7},vivyDetail:{value:lite?.35:1}};
  const faceVertices=installVivyFace(T,mesh),face=createVivyFaceController(mesh,uniforms),cloth=createVivyCloth(T,mesh,root,rig,uniforms);
  const attach=(m,shade)=>{
    const prior=m.onBeforeCompile.bind(m);
    m.onBeforeCompile=(shader,renderer)=>{prior(shader,renderer);Object.assign(shader.uniforms,uniforms);shader.vertexShader=patchVivyVertex(shader.vertexShader,shade);if(shade)shader.fragmentShader=patchVivyFragment(T,shader.fragmentShader);};
    m.customProgramCacheKey=()=>shade?'vivy-5i-surface-v1':'vivy-5i-depth-v1';
    m.needsUpdate=true;
  };
  for(const m of [mesh.material].flat())attach(m,true);
  const depth=new T.MeshDepthMaterial({depthPacking:T.RGBADepthPacking,side:mesh.material.side});
  const distance=new T.MeshDistanceMaterial({side:mesh.material.side});
  attach(depth,false);attach(distance,false);mesh.customDepthMaterial=depth;mesh.customDistanceMaterial=distance;
  function tick(input,dt,rootY,snap){
    face.tick(input,dt,snap);cloth.tick(input,rootY);
    uniforms.vivyLighting.value=Math.max(.15,Math.min(1,input.lightLevel??.7));
    uniforms.vivyDetail.value=input.reduced?.25:lite?.35:Math.max(.25,Math.min(1,input.detailLevel??1));
  }
  return {tick,face,cloth,faceVertices,uniforms,mesh,dispose(){depth.dispose();distance.dispose();}};
}
