// Bounded collision projection for the fused, skinned Vivy mesh.
// Rest-space masks are derived from the existing secondary joint weights.
// GPU projects movable hem/hair against posed capsule proxies and the seat
// plane. It does not mutate GLB, bone pose, or DB furniture.
const sat=x=>Math.max(0,Math.min(1,x));
export function clothMask(T,mesh){
  const g=mesh.geometry,p=g.attributes.position,idx=g.attributes.skinIndex,w=g.attributes.skinWeight;
  const a=new Float32Array(p.count*2),names=mesh.skeleton.bones.map(b=>b.name);
  let hem=0,hair=0;
  for(let i=0;i<p.count;i++){
    let h=0,s=0;
    for(let k=0;k<4;k++){const name=names[idx.array[i*4+k]]||'',v=w.array[i*4+k];if(name.startsWith('hair'))h+=v;if(name.startsWith('skirt'))s+=v;}
    // Reject almost entirely primary-skin vertices; fade anchor edges.
    a[i*2]=sat((s-.10)*2.8);a[i*2+1]=sat((h-.12)*2.4);
    if(a[i*2]>.05)hem++;if(a[i*2+1]>.05)hair++;
  }
  g.setAttribute('vivyCloth',new T.BufferAttribute(a,2));return {hem,hair};
}
export const CLOTH_GLSL=`
attribute vec2 vivyCloth;
uniform vec4 vivyCapsulesA[8];
uniform vec4 vivyCapsulesB[8];
uniform vec4 vivySeat;
uniform float vivyClothStrength;
vec3 vivyProjectCapsule(vec3 p, vec4 a, vec4 b, float mask, float maxPush) {
  vec3 axis=b.xyz-a.xyz;
  float u=clamp(dot(p-a.xyz,axis)/max(dot(axis,axis),0.000001),0.0,1.0);
  vec3 d=p-mix(a.xyz,b.xyz,u);
  float len=length(d),r=mix(a.w,b.w,u);
  vec3 n=len>0.00001?d/len:vec3(0.0,0.0,1.0);
  return p+n*min(maxPush,max(0.0,r-len))*mask;
}
vec3 vivyCollide(vec3 p){
  vec3 base=p;
  float h=vivyCloth.x*vivyClothStrength, r=vivyCloth.y*vivyClothStrength;
  if(h>0.001){
    p=vivyProjectCapsule(p,vivyCapsulesA[0],vivyCapsulesB[0],h,0.028);
    p=vivyProjectCapsule(p,vivyCapsulesA[1],vivyCapsulesB[1],h,0.028);
    // Seat plane only under the actual seat/hip, not the front of the hem.
    float footprint=(1.0-smoothstep(0.135,0.18,abs(p.x-vivySeat.y)))*
      (1.0-smoothstep(0.095,0.145,abs(p.z-vivySeat.z)));
    p.y+=min(0.028,max(0.0,vivySeat.x-p.y))*footprint*h*vivySeat.w;
  }
  if(r>0.001){
    p=vivyProjectCapsule(p,vivyCapsulesA[2],vivyCapsulesB[2],r,0.024);
    p=vivyProjectCapsule(p,vivyCapsulesA[3],vivyCapsulesB[3],r,0.024);
    // Upper arms and forearms move with waving and working.
    for(int c=4;c<8;c++){p=vivyProjectCapsule(p,vivyCapsulesA[c],vivyCapsulesB[c],r,0.018);}
  }
  vec3 d=p-base;
  return base+d*min(1.0,0.045/max(length(d),0.000001));
}
`;
export function projectCapsule(T,p,a,b,mask=1,maxPush=.028){
  const axis=new T.Vector3(b.x-a.x,b.y-a.y,b.z-a.z),ap=p.clone().sub(new T.Vector3(a.x,a.y,a.z));
  const u=sat(ap.dot(axis)/Math.max(axis.lengthSq(),1e-6)),d=ap.addScaledVector(axis,-u),len=d.length(),r=a.w+(b.w-a.w)*u;
  return p.clone().addScaledVector(len>1e-5?d.divideScalar(len):new T.Vector3(0,0,1),Math.min(maxPush,Math.max(0,r-len))*mask);
}
export function createVivyCloth(T,mesh,root,rig,uniforms){
  const counts=clothMask(T,mesh),b=rig.bones,tmp=new T.Vector3();
  const local=name=>mesh.worldToLocal(b[name].getWorldPosition(tmp)).clone();
  function capsule(i,a,b,ra,rb){
    uniforms.vivyCapsulesA.value[i].set(a.x,a.y,a.z,ra);
    uniforms.vivyCapsulesB.value[i].set(b.x,b.y,b.z,rb);
  }
  function tick(input,rootY=0){
    root.updateWorldMatrix(true,true);
    const hip=local('hips'),chest=local('chest'),neck=local('neck'),head=local('head');
    capsule(0,local('thigh_L'),local('shin_L'),.057,.032);
    capsule(1,local('thigh_R'),local('shin_R'),.057,.032);
    // A pair of narrow torso/head proxies; not inflated shoulder spheres.
    capsule(2,hip,chest,.071,.081);
    capsule(3,chest,neck.clone().lerp(head,.45),.081,.048);
    capsule(4,local('upperArm_L'),local('foreArm_L'),.030,.026);
    capsule(5,local('foreArm_L'),local('hand_L'),.026,.018);
    capsule(6,local('upperArm_R'),local('foreArm_R'),.030,.026);
    capsule(7,local('foreArm_R'),local('hand_R'),.026,.018);
    const seat=mesh.worldToLocal(root.localToWorld(tmp.set(0,(input.seatTop??.54)-rootY,0))).y;
    uniforms.vivySeat.value.set(seat+.002,hip.x,hip.z,sat(input.sitBlend||0));
    uniforms.vivyClothStrength.value=input.reduced?.65:1;
  }
  return {tick,counts};
}
