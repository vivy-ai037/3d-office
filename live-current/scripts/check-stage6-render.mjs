import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {applyLampEmission,createLampHalo,disposeLampHalo,lampHaloProfile,lampHaloFalloff} from '../client/src/office/lampVisuals.js';
import * as T from 'three';
import {qualityProfile} from '../client/src/office/renderQuality.js';
import {cinematicBudget,environmentPixels,budgetSize,isOfficeOverlay,excludesOfficeDepth,maskOfficeLayers,withOfficeLayerMask,applyOfficeWallFade,compositeOfficeAO,drawOfficeOverlays} from '../client/src/office/cinematicQuality.js';
import {microAtlas,surfaceKind,createMaterialLibrary} from '../client/src/office/materialLibrary.js';
import {windowSources,selectShafts} from '../client/src/office/sunShafts.js';
assert.equal(qualityProfile('cinema',0,8192).size,4096);
assert.equal(qualityProfile('cinema',1).tier,'balanced');
assert.equal(qualityProfile('cinema',2).tier,'efficient');
assert.equal(cinematicBudget('cinema',0,false,true).dof,false);
for(const tier of ['classic','efficient','balanced'])assert.equal(cinematicBudget(tier,0,false).post,false);
assert.equal(cinematicBudget('cinema',0,true).post,false);
assert.equal(cinematicBudget('cinema',0,false,false).post,false);
for(const band of ['day','dusk','night']){const a=environmentPixels(T,band);assert.equal(a.length,128*64*4);assert.ok(a.every(x=>Number.isFinite(x)&&x>=0));}
assert.ok(environmentPixels(T,'day').some(x=>x>1));
assert.deepEqual(microAtlas(16),microAtlas(16));
const lib=createMaterialLibrary(T),m=new T.MeshStandardMaterial({roughness:.5});
let old=false;m.onBeforeCompile=()=>{old=true};lib.apply(m,'desk','oak');
const shader={uniforms:{},vertexShader:'#include <worldpos_vertex>',fragmentShader:'#include <map_fragment>\n#include <roughnessmap_fragment>\n#include <normal_fragment_maps>'};
m.onBeforeCompile(shader);assert.ok(old);assert.ok(shader.fragmentShader.includes('office6Strength>.001'));
assert.equal(surfaceKind(new T.MeshPhysicalMaterial({transparent:true}),'wall'),'glass');
lib.apply(m,'desk','oak');assert.equal(lib.stats().surfaceMaterials,1);lib.dispose();
const items=[{kind:'floor',x:0,z:0},{kind:'wall',x:0,z:2,rot:0,attachments:[{type:'window',w:1,h:1,sill:1,along:0}]}];
const sources=windowSources(items);assert.equal(sources.length,1);assert.equal(selectShafts(sources,{x:0,y:.5,z:1},{x:0,z:0}).length,1);
assert.equal(selectShafts(sources,{x:0,y:.05,z:1},{x:0,z:0}).length,0);
console.log('PASS Stage 6 render budgets, material hooks, HDR and window selection');

// Stage 6.1 regression: glow sprites and HUD labels must never be depth geometry.
const scene=new T.Scene();scene.background=new T.Color(0xabcdef);
const solid=new T.Mesh(new T.BoxGeometry(),new T.MeshStandardMaterial());
const sprite=new T.Sprite(new T.SpriteMaterial({transparent:true,depthWrite:false}));
const wall=new T.Mesh(new T.BoxGeometry(),new T.MeshStandardMaterial({transparent:true,opacity:.4,depthWrite:false}));
const helper=new T.Mesh(new T.BoxGeometry(),new T.MeshBasicMaterial({colorWrite:false,depthWrite:false}));
const cutout=new T.Mesh(new T.BoxGeometry(),new T.MeshStandardMaterial({alphaTest:.5}));
const hidden=new T.Sprite();hidden.visible=false;
const light=new T.PointLight();
scene.add(solid,sprite,wall,helper,cutout,hidden,light);wall.add(solid);
sprite.layers.enable(3);const spriteMask=sprite.layers.mask;
for(const n of [sprite,wall,helper,hidden]){assert.ok(isOfficeOverlay(n));assert.ok(excludesOfficeDepth(n));}
assert.ok(excludesOfficeDepth(cutout));assert.ok(!isOfficeOverlay(cutout));assert.ok(!excludesOfficeDepth(solid));
let restore=maskOfficeLayers(scene,excludesOfficeDepth);
assert.equal(sprite.layers.mask,0);assert.equal(wall.layers.mask,0);assert.equal(solid.layers.mask,1);assert.equal(light.layers.mask,1);assert.equal(cutout.layers.mask,0);restore();
assert.equal(sprite.layers.mask,spriteMask);assert.equal(hidden.visible,false);assert.equal(cutout.layers.mask,1);
assert.throws(()=>withOfficeLayerMask(scene,isOfficeOverlay,()=>{throw Error('fallback');}),/fallback/);
assert.equal(sprite.layers.mask,spriteMask);assert.equal(wall.layers.mask,1);
const fakeRenderer={autoClear:true,setRenderTarget(t){this.target=t;},render(s,c){
  assert.equal(s.background,null);assert.equal(this.autoClear,false);
  assert.equal(solid.layers.mask,0);assert.equal(wall.layers.mask,1);
  assert.equal(sprite.layers.mask,spriteMask);assert.equal(light.layers.mask,1);
  assert.equal(hidden.visible,false);
}};
const read={texture:{name:'opaque'},depthTexture:{name:'original depth'}},write={texture:{name:'ao'}};
drawOfficeOverlays(fakeRenderer,scene,new T.PerspectiveCamera(),read);
assert.equal(fakeRenderer.target,read);assert.equal(fakeRenderer.autoClear,true);assert.ok(scene.background.isColor);assert.equal(solid.layers.mask,1);
const copy={material:{uniforms:{tDiffuse:{value:null}}},render(r){assert.equal(r.target,read);assert.equal(r.autoClear,false);assert.equal(this.material.uniforms.tDiffuse.value,write.texture);}};
compositeOfficeAO(fakeRenderer,scene,{render(r,w,b){assert.equal(w,write);assert.equal(b,read);}},copy,write,read);
assert.equal(read.depthTexture.name,'original depth');assert.equal(fakeRenderer.autoClear,true);
const fadeMat=new T.MeshStandardMaterial();solid.castShadow=true;
const entry={mat:fadeMat,mesh:solid,baseTr:false,baseDw:true,baseCast:true};
const v=fadeMat.version;
assert.equal(applyOfficeWallFade(entry,true,.4),true);assert.equal(fadeMat.transparent,true);assert.equal(fadeMat.depthWrite,false);assert.equal(solid.castShadow,false);assert.equal(fadeMat.version,v+1);
assert.equal(applyOfficeWallFade(entry,true,.3),false);assert.equal(fadeMat.version,v+1);
assert.equal(applyOfficeWallFade(entry,false,1),true);assert.equal(fadeMat.depthWrite,true);assert.equal(fadeMat.transparent,false);assert.equal(solid.castShadow,true);assert.equal(fadeMat.version,v+2);
const budget=cinematicBudget('refined',0,false);assert.deepEqual(budgetSize(1920,1080,budget.maxPixels),[1920,1080]);
assert.deepEqual(budgetSize(2560,1440,budget.maxPixels),[2560,1440]);
const [aw,ah]=budgetSize(2560,1440,budget.aoPixels);assert.ok(aw*ah<=budget.aoPixels);assert.ok(aw<2560);
assert.ok(budgetSize(7680,4320,budget.maxPixels,2048).every(x=>x<=2048));
console.log('PASS Stage 6.1 sprite / transparent overlay isolation, original depth, exception restoration, wall fade, native color resolution');

// Stage 6.2: no lamp billboard can become a rectangular depth/alpha artifact.
const bulbMat=new T.MeshBasicMaterial(),shadeMat=new T.MeshStandardMaterial({emissive:0xffbe55});
const lamp={bulbMat,shadeMat,shadeEmissive:.3,bulbOff:new T.Color(0xd8d2c4),bulbOn:new T.Color(0xffe9bb)};
applyLampEmission(lamp,0);
assert.ok(bulbMat.color.equals(lamp.bulbOff));assert.equal(shadeMat.emissiveIntensity,0);
applyLampEmission(lamp,1);
assert.ok(bulbMat.color.r>2.5);assert.equal(shadeMat.emissiveIntensity,.3);
const full=bulbMat.color.clone();applyLampEmission(lamp,1);assert.ok(bulbMat.color.equals(full));
applyLampEmission(lamp,.5);assert.ok(bulbMat.color.r>1&&bulbMat.color.r<full.r);assert.equal(shadeMat.emissiveIntensity,.15);
applyLampEmission(lamp,0);assert.ok(bulbMat.color.equals(lamp.bulbOff));
applyLampEmission({shadeMat,shadeEmissive:.95},1);assert.equal(shadeMat.emissiveIntensity,.95);
const sceneSource=readFileSync(new URL('../client/src/office/scene.ts',import.meta.url),'utf8');
const lampSection=sceneSource.slice(sceneSource.indexOf('function lampFixtureState'),sceneSource.indexOf('function setLampLevel'));
assert.ok(!/Sprite|PlaneGeometry|glowScale|lampGlowTexture/.test(lampSection),'lamp registration must create no glow plane');
assert.ok(sceneSource.includes('new THREE.PointLight(0xffd9a0,0,11,1.8)'), 'keep actual lamp illumination pool');
assert.ok(!sceneSource.includes('lampGlowTexture')&&!sceneSource.includes('glowScale'));
console.log('PASS Stage 6.2 no lamp glow quad, HDR bulb on/off/dimming, unchanged PointLight pool');

// Stage 6.3: restore a compact glow without bringing back the square sprite.
// Real round geometry, no opacity at the silhouette, additive-only color,
// occlusion-aware, no depth writes, picking, shadows, or AO contribution.
assert.equal(lampHaloFalloff(0),0);assert.equal(lampHaloFalloff(1),1);
assert.ok(lampHaloFalloff(.25)<.001&&lampHaloFalloff(.5)<.04);
for(let i=1;i<=100;i++)assert.ok(lampHaloFalloff(i/100)>=lampHaloFalloff((i-1)/100));
for(const kind of ['desk_lamp','pendant','pendant_light','lamp','floor_lamp']){
  const profile=lampHaloProfile(kind,kind!=='floor_lamp');
  assert.ok(profile.radius<=.34&&profile.strength<=.30);
  const halo=createLampHalo(T,kind,kind!=='floor_lamp');
  assert.equal(halo.geometry.type,'SphereGeometry');assert.equal(halo.geometry.parameters.radius,profile.radius);
  assert.equal(halo.material.blending,T.AdditiveBlending);assert.ok(halo.material.transparent&&halo.material.depthTest);
  assert.equal(halo.material.depthWrite,false);assert.equal(halo.castShadow,false);assert.equal(halo.receiveShadow,false);
  assert.ok(isOfficeOverlay(halo)&&excludesOfficeDepth(halo));assert.equal(halo.visible,false);
  assert.equal(halo.userData.noOfficeAO,true);
  assert.ok(halo.material.fragmentShader.includes('smoothstep(.08,.46,mu)')&&halo.material.fragmentShader.includes('discard'));
  scene.add(halo);const haloRestore=maskOfficeLayers(scene,excludesOfficeDepth);assert.equal(halo.layers.mask,0);haloRestore();
  assert.equal(halo.layers.mask,1);
  applyLampEmission({...lamp,halo},.65);assert.equal(halo.visible,true);assert.equal(halo.material.uniforms.officeHaloLevel.value,.65);
  applyLampEmission({...lamp,halo},0);assert.equal(halo.visible,false);assert.equal(halo.material.uniforms.officeHaloLevel.value,0);
  const hits=[];halo.raycast(new T.Raycaster(),hits);assert.equal(hits.length,0);
  let gd=0,md=0;halo.geometry.addEventListener('dispose',()=>gd++);halo.material.addEventListener('dispose',()=>md++);
  disposeLampHalo(halo);assert.equal(halo.parent,null);assert.equal(gd,1);assert.equal(md,1);
}
assert.ok(lampSection.includes('createLampHalo')&&sceneSource.includes('disposeLampHalo(f.halo)'));
console.log('PASS Stage 6.3 compact spherical glow, soft silhouette, additive/depth/AO isolation, dimming and disposal');
