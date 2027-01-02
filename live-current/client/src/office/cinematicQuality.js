import {EffectComposer} from 'three/addons/postprocessing/EffectComposer.js';
import {RenderPass} from 'three/addons/postprocessing/RenderPass.js';
import {GTAOPass} from 'three/addons/postprocessing/GTAOPass.js';
import {UnrealBloomPass} from 'three/addons/postprocessing/UnrealBloomPass.js';
import {Pass,FullScreenQuad} from 'three/addons/postprocessing/Pass.js';
import {CopyShader} from 'three/addons/shaders/CopyShader.js';
import {OutputPass} from 'three/addons/postprocessing/OutputPass.js';
import {ShaderPass} from 'three/addons/postprocessing/ShaderPass.js';
import {FXAAShader} from 'three/addons/shaders/FXAAShader.js';
export function cinematicBudget(tier,step,building,capable=true){
  const high=tier==='cinema'||tier==='refined',film=tier==='cinema';
  const enable=capable&&step<2&&!building&&high;
  return {post:enable,ao:enable,bloom:enable,dof:false, // interactive orbit stays sharp
    maxPixels:film?6000000:4200000,aoPixels:film?1800000:1250000,
    aoSamples:film?12:8,aoBlend:film?.26:.19,
    environment:tier!=='classic'&&tier!=='efficient',beams:!building&&step<2&&high,
    materialDetail:tier==='classic'?0:tier==='efficient'?.16:tier==='balanced'?.6:1};
}
// Color stays at native drawing-buffer size up to a bounded GPU memory budget;
// only the expensive depth/normal/AO targets use the smaller budget.
export function budgetSize(w,h,pixels,maxTextureSize=Infinity){
  const scale=Math.min(1,Math.sqrt(pixels/Math.max(1,w*h)),maxTextureSize/Math.max(1,w,h));
  return [Math.max(2,Math.floor(w*scale)),Math.max(2,Math.floor(h*scale))];
}
const renderable=n=>n.isMesh||n.isSprite||n.isLine||n.isPoints;
const materials=n=>[n.material].flat().filter(Boolean);
export function isOfficeOverlay(n){
  return !!(renderable(n)&&(n.isSprite||n.isLine||n.isPoints||
    n.userData?.noOfficeAO||materials(n).some(m=>m.transparent||m.transmission>0||m.depthWrite===false||m.colorWrite===false)));
}
export function excludesOfficeDepth(n){
  return !!(renderable(n)&&(isOfficeOverlay(n)||materials(n).some(m=>m.alphaTest>0||m.alphaHash||m.visible===false)));
}
// Mask per drawable, not parent visibility: a transparent mesh can have opaque
// children, and must not hide those children nor accidentally re-show hidden nodes.
export function maskOfficeLayers(scene,predicate){
  const saved=[];
  scene.traverse(n=>{if(renderable(n)&&predicate(n)&&n.layers.mask!==0){saved.push([n,n.layers.mask]);n.layers.mask=0;}});
  return ()=>{for(const [n,mask] of saved)n.layers.mask=mask;};
}
export function withOfficeLayerMask(scene,predicate,fn){
  const restore=maskOfficeLayers(scene,predicate);
  try{return fn();}finally{restore();}
}
// Update shader variant once per opaque/transparent transition; a faded wall
// should not cast a second solid shadow through its own transparent surface.
export function applyOfficeWallFade(entry,faded,opacity){
  const {mat,mesh,baseTr,baseDw,baseCast}=entry;
  const transparent=faded||baseTr,depthWrite=faded?false:baseDw;
  const shadow=faded?false:baseCast,changed=mesh.castShadow!==shadow;
  if(mat.transparent!==transparent){mat.transparent=transparent;mat.needsUpdate=true;}
  mat.depthWrite=depthWrite;mat.opacity=opacity;mesh.castShadow=shadow;
  return changed;
}
// GTAO composites into a different color buffer. Copy the result back into
// the opaque render target without clearing/writing its depth, then blend
// glass, faded walls, lights and labels over that original opaque depth.
export function compositeOfficeAO(renderer,scene,ao,copy,write,read,delta,mask){
  ao.render(renderer,write,read,delta,mask);
  copy.material.uniforms.tDiffuse.value=write.texture;
  renderer.setRenderTarget(read);
  const auto=renderer.autoClear;
  renderer.autoClear=false;
  try{copy.render(renderer);}finally{renderer.autoClear=auto;}
}
export function drawOfficeOverlays(renderer,scene,camera,read){
  const background=scene.background,auto=renderer.autoClear;
  try{
    scene.background=null;renderer.autoClear=false;renderer.setRenderTarget(read);
    withOfficeLayerMask(scene,n=>!isOfficeOverlay(n),()=>renderer.render(scene,camera));
  }finally{scene.background=background;renderer.autoClear=auto;}
}
// Synthetic HDR studio/sky/ground environment, no external image requests.
// Three PMREM handles roughness-dependent filtering, not screen-space reflections.
export function environmentPixels(T,band,width=128,height=64){
  const data=new Float32Array(width*height*4),night=band==='night',dusk=band==='dusk';
  const sky=new T.Color(night?0x809bc4:dusk?0xe7a987:0xd9edf9);
  const ground=new T.Color(night?0x8d9aae:0xd4c0a0),white=new T.Color(night?0xa3c4ff:0xfff4e3);
  const intensity=night?.18:dusk?.38:.58;
  for(let y=0;y<height;y++)for(let x=0;x<width;x++){
    const phi=(x+.5)/width*2*Math.PI,theta=(y+.5)/height*Math.PI,hy=Math.cos(theta);
    const t=Math.max(0,Math.min(1,hy*.65+.5));
    const lobe=Math.exp(-Math.pow(Math.sin(phi-.5)*3,2)-Math.pow((hy-.32)*5,2));
    const panel=lobe*(night?.24:.78),i=(y*width+x)*4;
    for(const [j,k] of ['r','g','b'].entries())data[i+j]=(ground[k]*(1-t)+sky[k]*t)*intensity+white[k]*panel;
    data[i+3]=1;
  }return data;
}
export function createCinematicQuality(T,renderer,scene,camera){
  let composer=null,passes=[],ao=null,bloom=null,grade=null,fxaa=null,env=null,envBand='',failed=false,envFailed=false,width=0,height=0,aoWidth=0,aoHeight=0,readyFrames=0,lastBudget={},lastError='',restoreDepth=null;
  const size=new T.Vector2(),cache=new Map();
  const capable=!!renderer.capabilities.isWebGL2&&renderer.extensions.has('EXT_color_buffer_float');
  function destroy(){
    // Three r160 GTAOPass.dispose omits two ShaderMaterials.
    ao?.gtaoMaterial?.dispose();ao?.blendMaterial?.dispose();
    for(const p of passes)p.dispose?.();
    composer?.dispose();composer=null;passes=[];ao=bloom=grade=fxaa=null;width=height=aoWidth=aoHeight=0;
  }
  function make(){
    composer=new EffectComposer(renderer);
    composer.setPixelRatio(1);
    const render=new RenderPass(scene,camera);
    ao=new GTAOPass(scene,camera,256,256,undefined,{radius:.38,thickness:.32,distanceFallOff:.8,samples:8});
    const baseRender=render.render.bind(render);
    render.render=(...args)=>withOfficeLayerMask(scene,isOfficeOverlay,()=>baseRender(...args));
    ao.overrideVisibility=()=>{restoreDepth?.();restoreDepth=maskOfficeLayers(scene,excludesOfficeDepth);};
    ao.restoreVisibility=()=>{restoreDepth?.();restoreDepth=null;};
    const normalRender=ao.renderOverride.bind(ao);
    ao.renderOverride=(...args)=>{const bg=scene.background;scene.background=null;try{return normalRender(...args);}finally{scene.background=bg;}};
    const copy=new FullScreenQuad(new T.ShaderMaterial({
      uniforms:T.UniformsUtils.clone(CopyShader.uniforms),
      vertexShader:CopyShader.vertexShader,fragmentShader:CopyShader.fragmentShader,
      depthWrite:false,depthTest:false,blending:T.NoBlending,toneMapped:false
    }));
    const layeredAO=new Pass();layeredAO.needsSwap=false;
    layeredAO.render=(r,write,read,delta,mask)=>compositeOfficeAO(r,scene,ao,copy,write,read,delta,mask);
    layeredAO.dispose=()=>{copy.material.dispose();copy.dispose();ao.dispose();};
    const overlay=new Pass();overlay.needsSwap=false;
    overlay.render=(r,write,read)=>drawOfficeOverlays(r,scene,camera,read);
    bloom=new UnrealBloomPass(new T.Vector2(256,256),.08,.28,1.65);
    grade=new ShaderPass({uniforms:{tDiffuse:{value:null},day:{value:1},amount:{value:.5}},
      vertexShader:'varying vec2 vUv;void main(){vUv=uv;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}',
      fragmentShader:`varying vec2 vUv;uniform sampler2D tDiffuse;uniform float day,amount;
      void main(){vec4 c=texture2D(tDiffuse,vUv);float l=dot(c.rgb,vec3(.2126,.7152,.0722));
      vec3 tint=mix(vec3(.96,1.,1.065),vec3(1.035,1.,.975),day);
      vec3 graded=mix(vec3(l),c.rgb,1.+.045*amount)*mix(vec3(1.),tint,amount);
      gl_FragColor=vec4(max(graded,vec3(0.)),c.a);}`});
    fxaa=new ShaderPass(FXAAShader);
    passes=[render,layeredAO,overlay,bloom,grade,new OutputPass(),fxaa];for(const p of passes)composer.addPass(p);
  }
  function environment(budget,day,elev){
    if(!budget.environment||!capable||envFailed||readyFrames<12){scene.environment=null;return;}
    const band=day<.24?'night':day<.68||elev<8?'dusk':'day';
    try{
      if(!cache.has(band)){
        const t=new T.DataTexture(environmentPixels(T,band),128,64,T.RGBAFormat,T.FloatType);
        t.mapping=T.EquirectangularReflectionMapping;t.needsUpdate=true;
        const pmrem=new T.PMREMGenerator(renderer),target=pmrem.fromEquirectangular(t);
        pmrem.dispose();t.dispose();cache.set(band,target);
      }
      env=cache.get(band);envBand=band;scene.environment=env.texture;
    }catch(e){envFailed=true;scene.environment=null;console.warn('[office6 environment] fallback',e);}
  }
  function render(profile,step,building,day,elev,target,delta){
    readyFrames++;
    const b=cinematicBudget(profile.tier,step,building,capable&&!failed);
    lastBudget=b;
    renderer.info.reset();const reset=renderer.info.autoReset;renderer.info.autoReset=false;
    const originalClear=renderer.getClearColor(new T.Color()),originalAlpha=renderer.getClearAlpha(),originalAutoClear=renderer.autoClear,originalOverride=scene.overrideMaterial;
    try{
      environment(b,day,elev);
      if(!b.post||readyFrames<12){if(composer&&!b.post)destroy();renderer.setRenderTarget(null);renderer.render(scene,camera);return;}
      if(!composer)make();
      renderer.getDrawingBufferSize(size);
      const maxSize=renderer.capabilities.maxTextureSize||4096;
      const [w,h]=budgetSize(size.x,size.y,b.maxPixels,maxSize);
      const [aw,ah]=budgetSize(w,h,b.aoPixels,maxSize);
      if(w!==width||h!==height){width=w;height=h;composer.setSize(w,h);fxaa.uniforms.resolution.value.set(1/w,1/h);}
      if(aw!==aoWidth||ah!==aoHeight){aoWidth=aw;aoHeight=ah;ao.setSize(aw,ah);}
      ao.blendIntensity=b.aoBlend;ao.updateGtaoMaterial({samples:b.aoSamples});
      bloom.strength=day>.4?.055:.095;grade.uniforms.day.value=day;grade.uniforms.amount.value=profile.tier==='cinema'?.55:.35;
      composer.render(delta);
    }catch(e){
      // If optional effects fail, restore renderer and clear scene override.
      failed=true;lastError=String(e?.message||e);console.warn('[office6 post] direct fallback',e);
      scene.overrideMaterial=originalOverride;ao?.restoreVisibility?.();destroy();renderer.setClearColor(originalClear,originalAlpha);renderer.autoClear=originalAutoClear;renderer.setRenderTarget(null);
      renderer.render(scene,camera);
    }finally{renderer.info.autoReset=reset;}
  }
  return {render,stats:()=>({postEffects:!!composer&&!failed,postAo:!!composer&&lastBudget.ao,postDof:false,postSize:[width,height],postAoSize:[aoWidth,aoHeight],layeredTransparency:!!composer&&!failed,hdrEnvironment:!!scene.environment,environmentBand:envBand,postError:lastError,postCapable:capable}),dispose(){destroy();for(const t of cache.values())t.dispose();scene.environment=null;}};
}
