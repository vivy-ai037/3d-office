// Stage 6.3: physical bulb + bounded, soft halo on spherical geometry.
// No sprite, rectangular billboard, alpha texture, or shadow-casting helper.
// Use an additive radial fade, depth-test it, and omit it from AO geometry.
export function lampHaloProfile(kind,hasBulb=true){
  if(kind==='desk_lamp')return {radius:.24,strength:.46};
  if(kind==='pendant'||kind==='pendant_light')return {radius:.46,strength:.55};
  return hasBulb?{radius:.40,strength:.46}:{radius:.32,strength:.32};
}
// Projected spherical opacity: zero at the silhouette, strongest at center.
// Keep in sync with the GLSL falloff below for numeric regression testing.
export function lampHaloFalloff(mu){
  mu=Math.max(0,Math.min(1,mu));
  const t=Math.max(0,Math.min(1,(mu-.05)/.45));
  return Math.pow(mu,3.2)*t*t*(3-2*t);
}
export function createLampHalo(T,kind,hasBulb=true){
  const {radius,strength}=lampHaloProfile(kind,hasBulb);
  const geometry=new T.SphereGeometry(radius,24,14);
  const material=new T.ShaderMaterial({
    uniforms:{officeHaloLevel:{value:0},officeHaloStrength:{value:strength},
      officeHaloTint:{value:new T.Color(0xffd7a0)}},
    transparent:true,depthTest:true,depthWrite:false,side:T.FrontSide,
    blending:T.AdditiveBlending,toneMapped:true,
    vertexShader:`varying vec3 vHaloNormal,vHaloView;
      void main(){
        vec4 positionView=modelViewMatrix*vec4(position,1.);
        vHaloNormal=normalMatrix*normal;vHaloView=-positionView.xyz;
        gl_Position=projectionMatrix*positionView;
      }`,
    fragmentShader:`varying vec3 vHaloNormal,vHaloView;
      uniform float officeHaloLevel,officeHaloStrength;
      uniform vec3 officeHaloTint;
      void main(){
        float mu=clamp(dot(normalize(vHaloNormal),normalize(vHaloView)),0.,1.);
        float a=pow(mu,3.2)*smoothstep(.05,.5,mu)*officeHaloLevel*officeHaloStrength;
        if(a<.00098)discard;
        gl_FragColor=vec4(officeHaloTint,a);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`
  });
  const halo=new T.Mesh(geometry,material);
  halo.name='office-lamp-soft-halo';halo.visible=false;halo.castShadow=false;halo.receiveShadow=false;
  halo.userData.noOfficeAO=true;halo.raycast=()=>{};halo.renderOrder=7;
  return halo;
}
export function disposeLampHalo(halo){
  if(!halo)return;
  halo.removeFromParent();halo.geometry.dispose();halo.material.dispose();
}
export function applyLampEmission(f,level){
  level=Math.max(0,Math.min(1,Number.isFinite(level)?level:0));
  const bulb=f.bulbMat;
  if(bulb?.color){
    bulb.color.copy(f.bulbOff).lerp(f.bulbOn,level);
    // MeshBasicMaterial is the actual bulb's unlit surface; linear HDR color
    // triggers Bloom on capable tiers and tone maps normally on direct paths.
    if(bulb.isMeshBasicMaterial)bulb.color.multiplyScalar(1+3.2*level);
    else if(bulb.emissive){
      bulb.emissive.copy(f.bulbOn);bulb.emissiveIntensity=3.2*level;
    }
  }
  if(f.shadeMat?.emissive)f.shadeMat.emissiveIntensity=f.shadeEmissive*level;
  if(f.halo){
    f.halo.material.uniforms.officeHaloLevel.value=level;
    f.halo.visible=level>.02;
  }
}
