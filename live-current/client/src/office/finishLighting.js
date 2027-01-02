// Local Three r160 material extensions. No extra scene render, depth buffer
// or post-process pass. Shared uniforms work across floor instances and
// per-wall clones. Neither characters nor HUD materials are decorated.
import { ambientFootprints, bakeAmbientField } from './ambientField.js'

// Seamless wood fibres, plaster speckle and woven thread channels in one
// small repeating map. Mipmapping prevents shimmer across the whole room.
export function finishTextureData(size=256){
  const bytes=new Uint8Array(size*size*4)
  let seed=19461
  const noise=()=>{seed=(Math.imul(1664525,seed)+1013904223)>>>0;return seed/4294967296-.5}
  const tau=Math.PI*2
  for(let y=0;y<size;y++)for(let x=0;x<size;x++){
    const u=x*tau/size, v=y*tau/size, i=(y*size+x)*4
    const twist=v+.030*Math.sin(2*u+2*Math.sin(v))+.014*Math.cos(u-3*v)
    const grain=Math.sin(19*twist+Math.sin(5*twist+u))*.54+Math.cos(47*twist)*.24
    bytes[i]=128+Math.round(105*grain+35*noise())
    bytes[i+1]=128+Math.round(125*noise()+17*Math.cos(11*u)*Math.sin(7*v))
    bytes[i+2]=128+Math.round(50*Math.sin(64*u)+43*Math.sin(64*v)+33*noise())
    bytes[i+3]=255
  }
  return bytes
}

const surfaceVertex=`
#include <worldpos_vertex>
vec4 officeVertex = vec4(transformed,1.);
#ifdef USE_INSTANCING
  officeVertex = instanceMatrix * officeVertex;
#endif
vOfficePoint = (modelMatrix * officeVertex).xyz;
`
const grainFragment=`
#include <map_fragment>
if (officeFinish.x > 0.0) {
  vec2 coord = vOfficePoint.xz;
  #ifdef OFFICE_WALL
    coord = vec2(vOfficePoint.y, vOfficePoint.x+vOfficePoint.z);
  #endif
  vec3 fibres = texture2D(officeGrain,coord * vec2(.52,1.32)).rgb - .5;
  float grit = dot(fibres,officeSurface);
  diffuseColor.rgb *= 1. + grit * officeFinish.x;
}
`
const floorFragment=`
#include <aomap_fragment>
if (officeFinish.y > 0.) {
  vec2 uvAO=(vOfficePoint.xz-officeBounds.xy)*officeBounds.zw;
  vec4 field=texture2D(officeField,uvAO);
  float blocked=1.-(1.-field.r)*(1.-field.g)*(1.-field.b);
  float occlusion=blocked*officeFinish.y;
  reflectedLight.indirectDiffuse *= 1.-.57*occlusion;
  reflectedLight.indirectSpecular *= 1.-.42*occlusion;
  reflectedLight.directDiffuse *= 1.-.115*occlusion;
  reflectedLight.indirectDiffuse += diffuseColor.rgb * field.a * officeBounce * officeFinish.y;
}
`
const wallFragment=`
#include <aomap_fragment>
if (officeFinish.y > 0.) {
  float base = 1.-smoothstep(0.,.70,vOfficeLocalY);
  reflectedLight.indirectDiffuse *= 1.-base*.32*officeFinish.y;
  reflectedLight.indirectDiffuse += diffuseColor.rgb * officeBounce * base * officeFinish.y;
}
`
// Fresnel response uses a sky/ground gradient and the real sun direction.
// Alpha follows near-wall fading, including while orbiting through a room.
const glassFragment=`
if(officeFinish.z>0.) {
  vec3 viewRay=normalize(vViewPosition);
  vec3 reflected=inverseTransformDirection(reflect(-viewRay,normal),viewMatrix);
  float facing=1.-clamp(abs(dot(viewRay,normal)),0.,1.);
  float fresnel=.04+.96*pow(facing,5.);
  float skyWeight=smoothstep(-.3,.34,reflected.y);
  vec3 radiance=mix(officeGround,officeSky,skyWeight);
  radiance+=officeKey.rgb*pow(max(0.,dot(reflected,officeSun)),32.)*.42;
  float sheen=(.08+.68*fresnel)*officeFinish.z*(1.-.65*roughnessFactor);
  // Thin-pane absorption approximation; preserve existing fade/alpha.
  vec3 absorption=exp(-vec3(.065,.025,.04)*min(3.,1./max(.2,1.-facing)));
  outgoingLight*=mix(vec3(1.),absorption,officeFinish.z*.55);
  outgoingLight=mix(outgoingLight,radiance,sheen);
  diffuseColor.a=clamp(diffuseColor.a*(1.+.40*fresnel*officeFinish.z),0.,1.);
}
#include <opaque_fragment>
`

export function createFinishLighting(T){
  const texture=new T.DataTexture(finishTextureData(),256,256,T.RGBAFormat)
  texture.wrapS=texture.wrapT=T.RepeatWrapping
  texture.magFilter=T.LinearFilter;texture.minFilter=T.LinearMipmapLinearFilter
  texture.generateMipmaps=true;texture.needsUpdate=true
  const atlas=new T.DataTexture(new Uint8Array(384*384*4),384,384,T.RGBAFormat)
  atlas.minFilter=atlas.magFilter=T.LinearFilter
  atlas.needsUpdate=true
  const u={
    officeGrain:{value:texture},officeField:{value:atlas},
    officeBounds:{value:new T.Vector4(0,0,1,1)},
    officeFinish:{value:new T.Vector3()},officeSun:{value:new T.Vector3()},
    officeSky:{value:new T.Color()},officeGround:{value:new T.Color()},
    officeKey:{value:new T.Color()},officeBounce:{value:new T.Color()}
  }
  const warm=new T.Color(0xffd3a2),cool=new T.Color(0xb3c8ed)
  // Queue the latest layout. During a drag the moving contact shadow still
  // follows the object, but skip rebuilding/uploading the full field.
  let signature='',pending=null,revision=0,count=0
  function sync(items){pending=items}
  function update(profile,sky,hemi,sun,day,dragging=false){
    const {grain,ao,glass}=profile
    if(ao && pending && !dragging){
      const shapes=ambientFootprints(pending),key=JSON.stringify(shapes)
      pending=null
      if(key!==signature){
        const result=bakeAmbientField(shapes)
        atlas.image.data=result.data;atlas.needsUpdate=true
        u.officeBounds.value.fromArray(result.rect)
        count=shapes.length;signature=key;revision++
      }
    }
    u.officeFinish.value.set(grain,ao,glass)
    u.officeSun.value.copy(sun.position).sub(sun.target.position).normalize()
    u.officeSky.value.copy(sky).lerp(hemi.color,.42).multiplyScalar(.54+.46*day)
    u.officeGround.value.copy(hemi.groundColor).multiplyScalar(.16+.14*day)
    u.officeKey.value.copy(sun.color).multiplyScalar(sun.intensity)
    u.officeBounce.value.copy(cool).lerp(warm,day).multiplyScalar(.010+.023*day)
  }
  function apply(material,type,style=''){
    material.userData.officeFinish=[type,style]
    const wood=['oak','dark','plain','wood_slat','oak_plank'].includes(style)
    const weave=['carpet','tatami','cream_padded'].includes(style)
    const scale=wood?new T.Vector3(.22,.035,0):weave?new T.Vector3(0,.05,.16):new T.Vector3(0,.13,0)
    material.customProgramCacheKey=()=> 'office-4d-'+type
    material.onBeforeCompile=shader=>{
      Object.assign(shader.uniforms,u,{officeSurface:{value:scale}})
      if(type==='glass'){
        shader.fragmentShader='uniform vec3 officeFinish, officeSun, officeSky, officeGround, officeKey;\n'+shader.fragmentShader
          .replace('#include <opaque_fragment>',glassFragment)
        return
      }
      const wall=type==='wall'
      // Transformed V spans the entire 2.5m wall including opening cutouts.
      shader.vertexShader='varying vec3 vOfficePoint;\n'+(wall?'varying float vOfficeLocalY;\n':'')+
        shader.vertexShader.replace('#include <worldpos_vertex>',surfaceVertex+
          (wall?'\n#ifdef USE_MAP\nvOfficeLocalY = vMapUv.y * 2.5;\n#else\nvOfficeLocalY = uv.y * 2.5;\n#endif\n':''))
      shader.fragmentShader=(wall?'#define OFFICE_WALL\nvarying float vOfficeLocalY;\n':'')+
        'varying vec3 vOfficePoint;\nuniform sampler2D officeGrain, officeField;\nuniform vec4 officeBounds;\nuniform vec3 officeFinish,officeSurface,officeBounce;\n'+
        shader.fragmentShader.replace('#include <map_fragment>',grainFragment)
          .replace('#include <aomap_fragment>',wall?wallFragment:floorFragment)
    }
    return material
  }
  function clone(material){
    const next=material.clone()
    const meta=material.userData.officeFinish
    return meta?apply(next,...meta):next
  }
  return {apply,clone,sync,update,stats:()=>({ambientRevision:revision,ambientShapes:count})}
}
