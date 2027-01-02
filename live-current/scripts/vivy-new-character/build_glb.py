import numpy as np, json, struct, io, math, hashlib
from PIL import Image
from rig import B, IDX, JOINT
from poses import quat_euler, pose_idle, pose_walk, pose_sit_type, pose_wave
from glbutil import read_glb
d=np.load('merged.npz'); pos=d['pos'].astype(np.float32); nrm=d['nrm'].astype(np.float32)
uv=d['uv'].astype(np.float32); idx=d['idx'].astype(np.uint32)
s=np.load('skin.npz'); J=s['joints']; W=s['weights']
# textures
g0,buf0=read_glb('source.glb')
def src_image(i):
 bv=g0['bufferViews'][g0['images'][i]['bufferView']]
 return Image.open(io.BytesIO(buf0[bv.get('byteOffset',0):bv.get('byteOffset',0)+bv['byteLength']])).convert('RGB')
base=Image.open('base-fixed2.png')  # 2027-01-02 back-view shadow-lift + hand tone (fixback.py).convert('RGB')
normal=src_image(2)
def webp(img,q):
 b=io.BytesIO(); img.save(b,'WEBP',quality=q,method=6); return b.getvalue()
base_bytes=webp(base,84); normal_bytes=webp(normal,82)
print('base webp',len(base_bytes),'normal webp',len(normal_bytes))
# quantized attrs
nrm_q=np.clip(np.round(nrm*127),-127,127).astype(np.int8)
uv_q=np.clip(np.round(uv*65535),0,65535).astype(np.uint16)
w_q=np.clip(np.round(W*255),0,255).astype(np.uint8)
# renormalize quantized weights rows to sum 255 approx (three normalizes anyway)
blob=bytearray(); bvs=[]; accs=[]
def add_buffer(data,target=None):
 off=len(blob); blob.extend(data)
 while len(blob)%4: blob.append(0)
 bvs.append({'buffer':0,'byteOffset':off,'byteLength':len(data),**({'target':target} if target else {})})
 return len(bvs)-1
def add_acc(data,comp,typ,normalized=False,minmax=None):
 bv=add_buffer(data)
 a={'bufferView':bv,'componentType':comp,'count':len(data)//(np.dtype({5126:'f4',5125:'u4',5123:'u2',5121:'u1',5120:'i1'}[comp]).itemsize*{'SCALAR':1,'VEC2':2,'VEC3':3,'VEC4':4,'MAT4':16}[typ]),'type':typ}
 if normalized: a['normalized']=True
 if minmax: a['min'],a['max']=minmax
 accs.append(a); return len(accs)-1
acc_pos=add_acc(pos.tobytes(),5126,'VEC3',minmax=(pos.min(0).tolist(),pos.max(0).tolist()))
acc_nrm=add_acc(nrm_q.tobytes(),5120,'VEC3',normalized=True)
acc_uv=add_acc(uv_q.tobytes(),5123,'VEC2',normalized=True)
acc_j=add_acc(J.tobytes(),5121,'VEC4')
acc_w=add_acc(w_q.tobytes(),5121,'VEC4',normalized=True)
acc_idx=add_acc(idx.tobytes(),5125,'SCALAR')
# inverse bind matrices (column-major, translation only)
ibm=np.zeros((len(B),16),np.float32)
for i,b in enumerate(B):
 m=np.eye(4); m[:3,3]=-JOINT[b['name']]
 ibm[i]=m.T.ravel()  # column-major
acc_ibm=add_acc(ibm.tobytes(),5126,'MAT4')
# images
bv_base=add_buffer(base_bytes); bv_normal=add_buffer(normal_bytes)
# nodes: 0 root, 1 mesh, 2.. bones
bone_node={b['name']:2+i for i,b in enumerate(B)}
nodes=[{'name':'Vivy','children':[1,bone_node['hips']]},
       {'name':'VivyMesh','mesh':0,'skin':0}]
for b in B:
 parent=b['parent']
 local=JOINT[b['name']]-(JOINT[parent] if parent else np.zeros(3))
 node={'name':b['name'],'translation':local.tolist()}
 children=[bone_node[c['name']] for c in B if c['parent']==b['name']]
 if children: node['children']=children
 nodes.append(node)
# animations
def clip(name,frames):
 # frames: list of (time, angles, hips_offset)
 samplers=[]; channels=[]
 times=np.array([f[0] for f in frames],np.float32)
 acc_t=add_acc(times.tobytes(),5126,'SCALAR',minmax=([float(times.min())],[float(times.max())]))
 bone_names=sorted({k for _,a,_ in frames for k in a})
 for bn in bone_names:
  quats=[]
  for _,a,_ in frames:
   q=quat_euler(*a.get(bn,(0,0,0)))
   if quats and np.dot(q,quats[-1])<0: q=-q
   quats.append(q)
  acc_q=add_acc(np.array(quats,np.float32).tobytes(),5126,'VEC4')
  samplers.append({'input':acc_t,'output':acc_q,'interpolation':'LINEAR'})
  channels.append({'sampler':len(samplers)-1,'target':{'node':bone_node[bn],'path':'rotation'}})
 # hips translation
 trans=np.array([JOINT['hips']+np.array(off) for _,_,off in frames],np.float32)
 acc_tr=add_acc(trans.tobytes(),5126,'VEC3')
 samplers.append({'input':acc_t,'output':acc_tr,'interpolation':'LINEAR'})
 channels.append({'sampler':len(samplers)-1,'target':{'node':bone_node['hips'],'path':'translation'}})
 return {'name':name,'samplers':samplers,'channels':channels}
anims=[]
anims.append(clip('stand_idle',[(t,*pose_idle(t)) for t in np.linspace(0,3.6,13)]))
anims.append(clip('walk',[(i/8*0.9,*pose_walk(i/8*2*math.pi)) for i in range(9)]))
anims.append(clip('sit_type',[(t,*pose_sit_type(t)) for t in np.linspace(0,2.0,17)]))
anims.append(clip('wave',[(t,*pose_wave(t)) for t in np.linspace(0,1.6,17)]))
gltf={
 'asset':{'version':'2.0','generator':'Vivy GLB processor: region-weighted decimation 1996088->49978 tris, 96-bone rig, black-stocking texture fix',
  'extras':{'source':'github vivy-ai037/3d-office main 0c310bce0b870630250fa5a548580912099b2d8b 20270102163801_46d74451.glb',
   'sourceSha256':'b4366c502aa174a736581c1168a9b2352cb9e63fc580fe6fdef63533743ab2a1',
   'triangles':int(len(idx)//3),'vertices':int(len(pos)),'bones':len(B),
   'clips':[a['name'] for a in anims]}},
 'extensionsUsed':['EXT_texture_webp'],
 'scene':0,'scenes':[{'nodes':[0],'name':'Vivy'}],
 'nodes':nodes,
 'meshes':[{'name':'Vivy','primitives':[{'attributes':{'POSITION':acc_pos,'NORMAL':acc_nrm,'TEXCOORD_0':acc_uv,'JOINTS_0':acc_j,'WEIGHTS_0':acc_w},'indices':acc_idx,'material':0}]}],
 'skins':[{'name':'VivyRig96','inverseBindMatrices':acc_ibm,'skeleton':bone_node['hips'],'joints':[bone_node[b['name']] for b in B]}],
 'materials':[{'name':'Vivy','doubleSided':True,'pbrMetallicRoughness':{'baseColorFactor':[1,1,1,1],'metallicFactor':0.0,'roughnessFactor':0.70,'baseColorTexture':{'index':0}},'normalTexture':{'index':1,'scale':1.0}}],
 'textures':[{'extensions':{'EXT_texture_webp':{'source':0}},'sampler':0},{'extensions':{'EXT_texture_webp':{'source':1}},'sampler':0}],
 'images':[{'mimeType':'image/webp','bufferView':bv_base,'name':'baseColor2048'},{'mimeType':'image/webp','bufferView':bv_normal,'name':'normal2048'}],
 'samplers':[{'magFilter':9729,'minFilter':9987,'wrapS':10497,'wrapT':10497}],
 'accessors':accs,'bufferViews':bvs,'buffers':[{'byteLength':len(blob)}],
 'animations':anims,
}
js=json.dumps(gltf).encode(); js+=b' '*((4-len(js)%4)%4)
blob=bytes(blob); blob+=b'\0'*((4-len(blob)%4)%4)
out=struct.pack('<III',0x46546C67,2,12+8+len(js)+8+len(blob))+struct.pack('<II',len(js),0x4E4F534A)+js+struct.pack('<II',len(blob),0x004E4942)+blob
open('vivy-new.glb','wb').write(out)
import gzip,base64
gz=gzip.compress(out,compresslevel=9)
print('glb bytes',len(out),'sha256',hashlib.sha256(out).hexdigest())
print('gzip',len(gz),'b64 chars',len(base64.b64encode(gz)))
