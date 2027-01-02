import numpy as np, struct, json, os
pos=np.load('pos.npy'); uv=np.load('uv.npy'); idx=np.load('idx.npy').reshape(-1,3)
# normals from source
d=open('source.glb','rb').read(); clen,=struct.unpack('<I',d[12:16]); g=json.loads(d[20:20+clen])
off=20+clen; blen,=struct.unpack('<I',d[off:off+4]); buf=d[off+8:off+8+blen]
bv=g['bufferViews'][3]; nrm=np.frombuffer(buf,dtype=np.float32,count=len(pos)*3,offset=bv['byteOffset']).reshape(-1,3)
np.save('nrm.npy',nrm)
c=pos[idx].mean(1)
defs=[
 ('head',11000,(c[:,1]>0.90)&(np.abs(c[:,0])<0.15)),
 ('hands',3600,np.abs(c[:,0])>0.40),
 ('skirt',9500,(c[:,1]>0.46)&(c[:,1]<0.68)&(np.abs(c[:,0])<0.16)),
 ('legs',3400,(c[:,1]>0.08)&(c[:,1]<=0.46)),
 ('shoes',4200,c[:,1]<=0.08),
 ('arms',5200,(np.abs(c[:,0])>0.15)&(c[:,1]>0.75)),
 ('rest',13100,np.ones(len(c),bool)),
]
os.makedirs('regions',exist_ok=True)
used=np.zeros(len(c),bool); manifest=[]
def write_glb(path,p,n,u,tri):
 # remap
 verts=np.unique(tri); remap=np.full(len(pos),-1,np.int64); remap[verts]=np.arange(len(verts))
 tri2=remap[tri].astype(np.uint32)
 arrays=[('POSITION',p[verts].astype(np.float32),'VEC3'),('NORMAL',n[verts].astype(np.float32),'VEC3'),('TEXCOORD_0',u[verts].astype(np.float32),'VEC2')]
 blob=b''; bvs=[]; accs=[]
 for name,arr,typ in arrays:
  b=arr.tobytes(); bvs.append({'buffer':0,'byteOffset':len(blob),'byteLength':len(b)}); blob+=b
  acc={'bufferView':len(bvs)-1,'componentType':5126,'count':len(arr),'type':typ}
  if name=='POSITION': acc['min']=arr.min(0).tolist(); acc['max']=arr.max(0).tolist()
  accs.append(acc)
 b=tri2.tobytes(); bvs.append({'buffer':0,'byteOffset':len(blob),'byteLength':len(b)}); blob+=b
 accs.append({'bufferView':len(bvs)-1,'componentType':5125,'count':tri2.size,'type':'SCALAR'})
 gltf={'asset':{'version':'2.0'},'scene':0,'scenes':[{'nodes':[0]}],'nodes':[{'mesh':0}],
  'meshes':[{'primitives':[{'attributes':{'POSITION':0,'NORMAL':1,'TEXCOORD_0':2},'indices':3}]}],
  'accessors':accs,'bufferViews':bvs,'buffers':[{'byteLength':len(blob)}]}
 js=json.dumps(gltf).encode(); js+=b' '*((4-len(js)%4)%4); blob+=b'\0'*((4-len(blob)%4)%4)
 out=struct.pack('<III',0x46546C67,2,12+8+len(js)+8+len(blob))+struct.pack('<II',len(js),0x4E4F534A)+js+struct.pack('<II',len(blob),0x004E4942)+blob
 open(path,'wb').write(out)
 return len(verts),len(tri2)
for name,target,m in defs:
 m=m&~used; used|=m
 tri=idx[m]; ratio=target/len(tri)
 nv,nt=write_glb(f'regions/{name}.glb',pos,nrm,uv,tri)
 manifest.append({'name':name,'target':target,'orig':int(len(tri)),'ratio':ratio})
 print(name,'orig',len(tri),'target',target,'ratio',round(ratio,4),'verts',nv)
json.dump(manifest,open('regions/manifest.json','w'),indent=1)
print('total orig',used.sum(),'target sum',sum(x['target'] for x in manifest))
