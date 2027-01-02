// Stage 6C: bounded, additive window-ray volumes. Analytic ray-box integration
// with soft density, ordinary depth testing, no global fog or shadow changes.
// This is a visual approximation, not shadow-map raymarching through walls.
export function windowSources(items){
  const floors=items.filter(i=>!i.hidden&&['floor','room'].includes(i.kind));
  const xs=floors.map(i=>i.x),zs=floors.map(i=>i.z);
  const cx=xs.length?(Math.min(...xs)+Math.max(...xs))/2:0,cz=zs.length?(Math.min(...zs)+Math.max(...zs))/2:0;
  const result=[];
  for(const i of items){
    if(i.hidden||!['wall','doorwall'].includes(i.kind))continue;
    const a=(i.rot||0)*Math.PI/180,ux=Math.cos(a),uz=-Math.sin(a),nx=Math.sin(a),nz=Math.cos(a);
    const inward=(cx-i.x)*nx+(cz-i.z)*nz<0?-1:1;
    const list=(Array.isArray(i.attachments)?i.attachments:[]).filter(x=>x.type==='window');
    if(/glass/.test(i.style||'')&&!list.length)list.push({along:0,w:i.w,h:2.3,sill:.1});
    for(const w of list){
      if(!Number.isFinite(w.w+w.h)||w.w<.25||w.h<.25)continue;
      result.push({x:i.x+ux*(w.along||0),z:i.z+uz*(w.along||0),y:(w.sill||0)+w.h*.62,w:w.w,h:w.h,nx:nx*inward,nz:nz*inward});
    }
  }
  return result;
}
export function selectShafts(sources,sunDir,center,limit=6){
  if(sunDir.y<.12)return [];
  return sources.map(s=>({...s,incidence:-(sunDir.x*s.nx+sunDir.z*s.nz),distance:Math.hypot(s.x-center.x,s.z-center.z)}))
    .filter(s=>s.incidence>.18&&s.distance<25)
    .sort((a,b)=>a.distance-b.distance).slice(0,limit);
}
export function createSunShafts(T,scene){
  const group=new T.Group();group.name='office6-window-volumes';scene.add(group);
  const geometry=new T.BoxGeometry(1,1,1);
  const uniforms={office6Eye:{value:new T.Vector3()},office6Density:{value:0},office6Tint:{value:new T.Color(0xffe2ad)}};
  const material=new T.ShaderMaterial({uniforms,transparent:true,depthWrite:false,depthTest:true,side:T.FrontSide,blending:T.AdditiveBlending,
    vertexShader:`varying vec3 vBox;void main(){vBox=position;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}`,
    fragmentShader:`varying vec3 vBox;uniform vec3 office6Eye,office6Tint;uniform float office6Density;
    void main(){
      vec3 ray=normalize(vBox-office6Eye);
      vec3 inv=1./(sign(ray)*max(abs(ray),vec3(.00001))+vec3(.000001));
      vec3 t0=(-vec3(.5)-office6Eye)*inv,t1=(vec3(.5)-office6Eye)*inv;
      vec3 nearT=min(t0,t1),farT=max(t0,t1);
      float a=max(0.,max(nearT.x,max(nearT.y,nearT.z))),b=min(farT.x,min(farT.y,farT.z));
      if(b<=a)discard;
      float sum=0.;for(int i=0;i<8;i++){
        vec3 p=office6Eye+ray*mix(a,b,(float(i)+.5)/8.);
        float crossSection=(1.-smoothstep(.15,.5,abs(p.x)))*(1.-smoothstep(.15,.5,abs(p.y)));
        float lengthFade=smoothstep(-.5,-.28,p.z)*(1.-smoothstep(.20,.5,p.z));
        sum+=crossSection*lengthFade;
      }
      gl_FragColor=vec4(office6Tint,clamp(sum/8.*office6Density*min(b-a,1.3),0.,.13));
      #include <tonemapping_fragment>
      #include <colorspace_fragment>
    }`});
  const pool=[],dir=new T.Vector3(),center=new T.Vector3(),axis=new T.Vector3(0,0,1),eye=new T.Vector3();
  let sources=[],active=0;
  for(let i=0;i<6;i++){
    const mesh=new T.Mesh(geometry,material);mesh.visible=false;mesh.renderOrder=8;mesh.userData.noOfficeAO=true;mesh.raycast=()=>{};
    mesh.onBeforeRender=(r,s,c)=>{mesh.worldToLocal(c.getWorldPosition(eye));uniforms.office6Eye.value.copy(eye);material.uniformsNeedUpdate=true;};
    group.add(mesh);pool.push(mesh);
  }
  function sync(items){sources=windowSources(items);}
  function update(enabled,sun,cameraTarget,day,cloud){
    if(!enabled||day<.28||cloud>.8){group.visible=false;active=0;return;}
    dir.copy(sun.position).sub(sun.target.position).normalize();
    const chosen=selectShafts(sources,dir,cameraTarget,pool.length);group.visible=true;active=chosen.length;
    uniforms.office6Density.value=.11*day*(1-cloud);uniforms.office6Tint.value.copy(sun.color);
    for(let i=0;i<pool.length;i++){
      const m=pool[i],s=chosen[i];m.visible=!!s;if(!s)continue;
      const len=Math.min(5.5,Math.max(.25,(s.y-.16)/Math.max(.1,dir.y)));
      center.set(s.x,s.y,s.z).addScaledVector(dir,-len*.49);
      m.position.copy(center);m.quaternion.setFromUnitVectors(axis,dir.clone().negate());m.scale.set(Math.min(s.w*.9,2.8),Math.min(s.h*.45,.8),len);m.updateMatrixWorld();
    }
  }
  return {sync,update,stats:()=>({sunShafts:active,windowSources:sources.length}),dispose(){scene.remove(group);geometry.dispose();material.dispose();}};
}
