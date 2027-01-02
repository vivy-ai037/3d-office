import assert from 'node:assert/strict';
import {gunzipSync} from 'node:zlib';
import {createHash} from 'node:crypto';
import {mkdirSync,writeFileSync} from 'node:fs';
import * as f from '../client/src/assets/staffFemale.js';
import * as m from '../client/src/assets/staffMale.js';
import {HUMANOID_BONES} from '../client/src/office/humanoidRig.js';
for(const [id,p] of [['female',f],['male',m]]){
  const b=gunzipSync(Buffer.from(p.chunks.join(''),'base64'));
  assert.equal(b.length,p.bytes);assert.equal(createHash('sha256').update(b).digest('hex'),p.sha256);
  assert.equal(b.toString('ascii',0,4),'glTF');
  const jsonLength=b.readUInt32LE(12),j=JSON.parse(b.toString('utf8',20,20+jsonLength)),offset=28+jsonLength;
  const skin=j.skins[0];assert.equal(j.skins.length,1);
  assert.deepEqual(new Set(skin.joints.map(i=>j.nodes[i].name)),new Set(HUMANOID_BONES));
  assert.equal(j.images.length,3);assert(j.materials[0].pbrMetallicRoughness.baseColorTexture);
  const prim=j.meshes[0].primitives[0],inds=j.accessors[prim.indices];
  assert(inds.count/3<=33000);assert(prim.attributes.JOINTS_0!==undefined);
  const a=j.accessors[prim.attributes.WEIGHTS_0],v=j.bufferViews[a.bufferView];assert.equal(a.componentType,5126);
  for(let i=0;i<a.count;i++){
    let sum=0;for(let q=0;q<4;q++){const w=b.readFloatLE(offset+(v.byteOffset||0)+(a.byteOffset||0)+i*(v.byteStride||16)+q*4);assert(w>=0&&w<=1.00001);sum+=w;}
    assert(Math.abs(sum-1)<.001,'invalid skin weights');
  }
  if(process.argv.includes('--extract')){mkdirSync('assets/staff-optimized',{recursive:true});writeFileSync('assets/staff-optimized/'+(id==='female'?'F_Staff':'M_Staff')+'.glb',b);}
  console.log(id,inds.count/3,'triangles',skin.joints.length,'bones',b.length,'bytes; all weights normalized');
}
