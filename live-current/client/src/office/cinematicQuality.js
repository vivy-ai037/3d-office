import {EffectComposer} from 'three/addons/postprocessing/EffectComposer.js';
import {RenderPass} from 'three/addons/postprocessing/RenderPass.js';
import {GTAOPass} from 'three/addons/postprocessing/GTAOPass.js';
import {UnrealBloomPass} from 'three/addons/postprocessing/UnrealBloomPass.js';
import {BokehPass} from 'three/addons/postprocessing/BokehPass.js';
import {OutputPass} from 'three/addons/postprocessing/OutputPass.js';
import {ShaderPass} from 'three/addons/postprocessing/ShaderPass.js';
import {FXAAShader} from 'three/addons/shaders/FXAAShader.js';
export function cinematicBudget(tier,step,building,capable=true,close=false){
  const high=tier==='cinema'||tier==='refined',film=tier==='cinema';
  const enable=capable&&step<2&&!building&&high;
  return {post:enable,ao:enable, bloom:enable, dof:enable&&film&&close&&step===0,
    maxPixels:film?1800000:1250000, aoSamples:film?12:8,aoBlend:film?.45:.32,
    environment:tier!=='classic'&&tier!=='efficient',beams:!building&&step<2&&high,
    materialDetail:tier==='classic'?0:tier==='efficient'?.16:tier==='balanced'?.6:1};
}
// Synthetic HDR studio/sky/ground environment, no external image requests.
// Three PMREM handles roughness-dependent filtering, not screen-space reflections.
export function environmentPixels(T,band,width=128,height=64){
  const data=new Float32Array(width*height*4),night=band==='night',dusk=band==='dusk';
  const sky=new T.Color(night?0x809bc4:dusk?0xe7a987:0xd9edf9);
  const ground=new T.Color(night?0x8d9aae:0xd4c0a0),white=new T.Color(night?0xa3c4ff:0xfff4e3);
  const intensity=night?.28:dusk?.62:.88;
  for(let y=0;y<height;y++)for(let x=0;x<width;x++){
    const phi=(x+.5)/width*2*Math.PI,theta=(y+.5)/height*Math.PI,hy=Math.cos(theta);
    const t=Math.max(0,Math.min(1,hy*.65+.5));
    const lobe=Math.exp(-Math.pow(Math.sin(phi-.5)*3,2)-Math.pow((hy-.32)*5,2));
    const panel=lobe*(night?.25:1.1),i=(y*width+x)*4;
    for(const [j,k] of ['r','g','b'].entries())data[i+j]=(ground[k]*(1-t)+sky[k]*t)*intensity+white[k]*panel;
    data[i+3]=1;
  }return data;
}
export function createCinematicQuality(T,renderer,scene,camera){
  let composer=null,passes=[],ao=null,bloom=null,dof=null,grade=null,fxaa=null,env=null,envBand='',failed=false,envFailed=false,width=0,height=0,readyFrames=0,lastBudget={},lastError='',aoMaskActive=false;
  const size=new T.Vector2(),camPoint=new T.Vector3(),cache=new Map();
  const capable=!!renderer.capabilities.isWebGL2&&renderer.extensions.has('EXT_color_buffer_float');
  function destroy(){
    // Three r160 GTAOPass.dispose omits two ShaderMaterials.
    ao?.gtaoMaterial?.dispose();ao?.blendMaterial?.dispose();
    for(const p of passes)p.dispose?.();
    composer?.dispose();composer=null;passes=[];ao=bloom=dof=grade=fxaa=null;width=height=0;
  }
  function make(){
    composer=new EffectComposer(renderer);
    composer.setPixelRatio(1);
    const render=new RenderPass(scene,camera);
    ao=new GTAOPass(scene,camera,256,256,undefined,{radius:.65,thickness:.6,distanceFallOff:.9,samples:8});
    // Transparent glass/volume helpers are not opaque geometry for AO.
    const hideForDepth=n=>n.isMesh&&([n.material].flat().some(m=>m?.transparent)||n.userData.noOfficeAO);
    const orig=ao.overrideVisibility.bind(ao),restore=ao.restoreVisibility.bind(ao);
    ao.overrideVisibility=()=>{orig();aoMaskActive=true;scene.traverse(n=>{if(hideForDepth(n))n.visible=false;});};
    ao.restoreVisibility=()=>{if(aoMaskActive){restore();aoMaskActive=false;}};
    bloom=new UnrealBloomPass(new T.Vector2(256,256),.20,.35,1.30);
    dof=new BokehPass(scene,camera,{focus:10,aperture:.00055,maxblur:.007});
    const depthRender=dof.render.bind(dof);
    dof.render=(...args)=>{const hidden=[];scene.traverse(n=>{if(n.visible&&hideForDepth(n)){hidden.push(n);n.visible=false;}});try{depthRender(...args);}finally{for(const n of hidden)n.visible=true;}};
    grade=new ShaderPass({uniforms:{tDiffuse:{value:null},day:{value:1},amount:{value:.5}},
      vertexShader:'varying vec2 vUv;void main(){vUv=uv;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}',
      fragmentShader:`varying vec2 vUv;uniform sampler2D tDiffuse;uniform float day,amount;
      void main(){vec4 c=texture2D(tDiffuse,vUv);float l=dot(c.rgb,vec3(.2126,.7152,.0722));
      vec3 tint=mix(vec3(.96,1.,1.065),vec3(1.035,1.,.975),day);
      vec3 graded=mix(vec3(l),c.rgb,1.+.045*amount)*mix(vec3(1.),tint,amount);
      gl_FragColor=vec4(max(graded,vec3(0.)),c.a);}`});
    fxaa=new ShaderPass(FXAAShader);
    passes=[render,ao,bloom,dof,grade,new OutputPass(),fxaa];for(const p of passes)composer.addPass(p);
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
    const close=camera.position.distanceTo(target)<16;
    const b=cinematicBudget(profile.tier,step,building,capable&&!failed,close);
    lastBudget=b;
    renderer.info.reset();const reset=renderer.info.autoReset;renderer.info.autoReset=false;
    const originalClear=renderer.getClearColor(new T.Color()),originalAlpha=renderer.getClearAlpha(),originalAutoClear=renderer.autoClear,originalOverride=scene.overrideMaterial;
    try{
      environment(b,day,elev);
      if(!b.post||readyFrames<12){if(composer&&!b.post)destroy();renderer.setRenderTarget(null);renderer.render(scene,camera);return;}
      if(!composer)make();
      renderer.getDrawingBufferSize(size);
      const scale=Math.min(1,Math.sqrt(b.maxPixels/Math.max(1,size.x*size.y)));
      const w=Math.max(2,Math.round(size.x*scale)),h=Math.max(2,Math.round(size.y*scale));
      if(w!==width||h!==height){width=w;height=h;composer.setSize(w,h);fxaa.uniforms.resolution.value.set(1/w,1/h);}
      ao.blendIntensity=b.aoBlend;ao.updateGtaoMaterial({samples:b.aoSamples});
      bloom.strength=day>.4?.12:.24;dof.enabled=b.dof;grade.uniforms.day.value=day;grade.uniforms.amount.value=profile.tier==='cinema'?1:.55;
      camPoint.copy(target).applyMatrix4(camera.matrixWorldInverse);
      dof.uniforms.focus.value=Math.max(1,-camPoint.z);
      composer.render(delta);
    }catch(e){
      // If optional effects fail, restore renderer and clear scene override.
      failed=true;lastError=String(e?.message||e);console.warn('[office6 post] direct fallback',e);
      scene.overrideMaterial=originalOverride;ao?.restoreVisibility?.();destroy();renderer.setClearColor(originalClear,originalAlpha);renderer.autoClear=originalAutoClear;renderer.setRenderTarget(null);
      renderer.render(scene,camera);
    }finally{renderer.info.autoReset=reset;}
  }
  return {render,stats:()=>({postEffects:!!composer&&!failed,postAo:!!composer&&lastBudget.ao,postDof:!!composer&&lastBudget.dof,postSize:[width,height],hdrEnvironment:!!scene.environment,environmentBand:envBand,postError:lastError,postCapable:capable}),dispose(){destroy();for(const t of cache.values())t.dispose();scene.environment=null;}};
}
