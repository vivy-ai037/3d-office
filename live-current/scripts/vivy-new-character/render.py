import struct,json,io,sys
import numpy as np
from PIL import Image, ImageDraw
def load(path):
 d=open(path,'rb').read(); clen,=struct.unpack('<I',d[12:16]); g=json.loads(d[20:20+clen])
 off=20+clen; blen,=struct.unpack('<I',d[off:off+4]); buf=d[off+8:off+8+blen]
 def acc(i):
  a=g['accessors'][i]; bv=g['bufferViews'][a['bufferView']]
  dt={5125:np.uint32,5123:np.uint16,5126:np.float32,5121:np.uint8}[a['componentType']]
  n={'SCALAR':1,'VEC2':2,'VEC3':3,'VEC4':4}[a['type']]
  stride=bv.get('byteStride')
  if stride:
   raw=np.frombuffer(buf,dtype=np.uint8,offset=bv.get('byteOffset',0)+a.get('byteOffset',0),count=stride*a['count']).reshape(a['count'],stride)
   return raw[:,:np.dtype(dt).itemsize*n].copy().view(dt).reshape(-1,n)
  return np.frombuffer(buf,dtype=dt,count=a['count']*n,offset=bv.get('byteOffset',0)+a.get('byteOffset',0)).reshape(-1,n)
 prim=g['meshes'][0]['primitives'][0]
 pos=acc(prim['attributes']['POSITION']).astype(np.float64)
 nrm=acc(prim['attributes']['NORMAL']).astype(np.float64)
 uv=acc(prim['attributes']['TEXCOORD_0']).astype(np.float64)
 idx=acc(prim['indices']).ravel().astype(np.int64)
 # base color image: find material texture
 mat=g['materials'][prim.get('material',0)]
 tex=mat['pbrMetallicRoughness']['baseColorTexture']['index']
 src=g['textures'][tex].get('extensions',{}).get('EXT_texture_webp',{}).get('source',g['textures'][tex].get('source'))
 im=g['images'][src]; bv=g['bufferViews'][im['bufferView']]
 img=Image.open(io.BytesIO(buf[bv.get('byteOffset',0):bv.get('byteOffset',0)+bv['byteLength']])).convert('RGB')
 return pos,nrm,uv,idx,np.asarray(img)
def render(path,out,view='front',box=None,W=700,H=900):
 pos,nrm,uv,idx,tex=load(path)
 tri=idx.reshape(-1,3)
 if view=='front': u,v,depth=pos[:,0],pos[:,1],pos[:,2]; nu,nv,nd=nrm[:,0],nrm[:,1],nrm[:,2]
 elif view=='back': u,v,depth=-pos[:,0],pos[:,1],-pos[:,2]; nu,nv,nd=-nrm[:,0],nrm[:,1],-nrm[:,2]
 else: u,v,depth=pos[:,2],pos[:,1],-pos[:,0]; nu,nv,nd=nrm[:,2],nrm[:,1],-nrm[:,0]
 if box: umin,umax,vmin,vmax=box
 else: umin,umax,vmin,vmax=u.min(),u.max(),v.min(),v.max()
 s=min(W/(umax-umin),H/(vmax-vmin))*0.96
 px=(u-(umin+umax)/2)*s+W/2; py=H/2-(v-(vmin+vmax)/2)*s
 img=Image.new('RGB',(W,H),(24,24,30)); dr=ImageDraw.Draw(img)
 order=np.argsort(depth[tri].mean(1))
 th,tw=tex.shape[:2]
 for t in tri[order]:
  cu,cv=uv[t].mean(0)
  col=tex[min(th-1,int(cv*th)),min(tw-1,int(cu*tw))].astype(np.float64)
  shade=0.55+0.45*max(0.0,nd[t].mean())
  c=tuple(int(min(255,x*shade)) for x in col)
  dr.polygon([(px[i],py[i]) for i in t],fill=c)
 img.save(out); print(out,'tris',len(tri))
if __name__=='__main__':
 p=sys.argv[1]
 render(p,'r-front.png','front')
 render(p,'r-back.png','back')
 render(p,'r-side.png','side')
 render(p,'r-face.png','front',box=(-0.11,0.11,0.86,1.14),W=700,H=900)
 render(p,'r-hand.png','front',box=(0.30,0.53,0.76,0.98),W=900,H=700)
