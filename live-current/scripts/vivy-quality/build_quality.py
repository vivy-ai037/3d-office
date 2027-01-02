"""Rig the measured Vivy T-pose, using identity-orientation joints and normalized 4-weight skinning."""
from pathlib import Path
import json, struct, io, numpy as np
from PIL import Image, ImageDraw, ImageFilter
import argparse
parser=argparse.ArgumentParser(description=__doc__)
parser.add_argument("--original",type=Path,required=True)
parser.add_argument("--standard",type=Path,required=True,help="Decimated unskinned T-pose GLB")
parser.add_argument("--lite",type=Path,required=True,help="Decimated unskinned T-pose GLB")
parser.add_argument("--output",type=Path,required=True)
args=parser.parse_args()
args.output.mkdir(parents=True,exist_ok=True)
def read(path):
 b=path.read_bytes();n=struct.unpack_from('<I',b,12)[0];return json.loads(b[20:20+n]),b[28+n:]
def view(j,b,i):
 v=j['bufferViews'][i];o=v.get('byteOffset',0);return b[o:o+v['byteLength']]
orig,ob=read(args.original)
def smooth(a,b,x):
 t=np.clip((x-a)/(b-a),0,1);return t*t*(3-2*t)
def build(src,dest,lite):
 j,raw=read(src);prim=j['meshes'][0]['primitives'][0];p=j['accessors'][prim['attributes']['POSITION']];pos=np.frombuffer(view(j,raw,p['bufferView']),'<f4').reshape(-1,3);x,y,z=pos.T;ax=abs(x)
 # Joint coordinates measured against front/side orthographic slices; glTF +Z front.
 names=[];joints=[];parents=[]
 def joint(n,p,par=None):
  names.append(n);joints.append(np.array(p,dtype=np.float32));parents.append(names.index(par) if par else -1)
 joint('hips',(0,.610,-.004));joint('spine',(0,.706,.008),'hips');joint('chest',(0,.838,.012),'spine');joint('neck',(0,.946,.004),'chest');joint('head',(0,.983,.005),'neck')
 for side,s in [('L',1),('R',-1)]:
  def point(x,y,z):return(s*x,y,z)
  joint('shoulder_'+side,point(.035,.899,.006),'chest')
  joint('upperArm_'+side,point(.096,.899,.002),'shoulder_'+side)
  joint('foreArm_'+side,point(.260,.878,0),'upperArm_'+side)
  joint('hand_'+side,point(.410,.873,.004),'foreArm_'+side)
  joint('fingers_'+side,point(.456,.870,.006),'hand_'+side)
  joint('fingers2_'+side,point(.490,.870,.006),'fingers_'+side)
  joint('thigh_'+side,point(.056,.610,-.006),'hips')
  joint('shin_'+side,point(.057,.344,.016),'thigh_'+side)
  joint('foot_'+side,point(.054,.106,-.010),'shin_'+side)
 # Secondary bones are children of the original donor joints. With a
 # neutral secondary transform, the existing seated/standing skin is preserved.
 joint('hairHead',(0,.955,-.052),'head')
 joint('hairUpper',(0,.865,-.077),'chest')
 joint('hairLower',(0,.730,-.104),'spine')
 joint('hairSide_L',(.075,.858,-.037),'chest')
 joint('hairSide_R',(-.075,.858,-.037),'chest')
 joint('skirtFront',(0,.605,.035),'hips')
 joint('skirtBack',(0,.605,-.039),'hips')
 joint('skirtThigh_L',(.056,.583,0),'thigh_L')
 joint('skirtThigh_R',(-.056,.583,0),'thigh_R')
 W=np.zeros((len(pos),len(names)),np.float32)
 def mix(weights,t):
  nonlocal W
  t=np.asarray(t,dtype=np.float32)
  W[:]*=(1-t[:,None])
  for n,v in weights.items():W[:,names.index(n)]+=t*v
 W[:,0]=1
 # pelvis to torso and head; hair receives separate weights below.
 mix({'spine':1},smooth(.64,.745,y));mix({'chest':1},smooth(.75,.855,y));mix({'neck':1},smooth(.906,.955,y));mix({'head':1},smooth(.953,.987,y))
 for side,s in [('L',1),('R',-1)]:
  mask=(x*s>=0).astype(np.float32)
  # independent legs only below skirt. Blend skirt with pelvis/thighs,
  # keeping center front continuous under sitting and walking.
  leg=(1-smooth(.46,.60,y))*mask
  mix({'thigh_'+side:1},leg)
  mix({'shin_'+side:1},(1-smooth(.30,.385,y))*mask)
  mix({'foot_'+side:1},(1-smooth(.082,.142,y))*mask)
 skirt=smooth(.49,.525,y)*(1-smooth(.60,.65,y))
 sideMix=smooth(-.075,.075,x)
 mix({'hips':.48,'thigh_L':.52*sideMix,'thigh_R':.52*(1-sideMix)},skirt)
 # Upper arm begins at armpit, not hair; T pose sleeve through wrist.
 for side,s in [('L',1),('R',-1)]:
  mask=(x*s>=0).astype(np.float32)
  arm=smooth(.095,.155,ax)*np.maximum(smooth(.155,.19,ax),smooth(.805,.85,y)*(1-smooth(.925,.96,y)))*mask
  mix({'upperArm_'+side:1},arm)
  mix({'foreArm_'+side:1},smooth(.225,.295,ax)*mask)
  mix({'hand_'+side:1},smooth(.388,.43,ax)*mask)
  mix({'fingers_'+side:1},smooth(.444,.473,ax)*mask)
  mix({'fingers2_'+side:1},smooth(.480,.506,ax)*mask)
 # Long hair falls behind shoulders and along sides: keep lower hair with
 # chest/spine, gradually attach upper hair to head. Prevent elbow entanglement.
 rear=(1-smooth(-.042,-.015,z))*smooth(.59,.64,y)*(1-smooth(.945,.985,y))*(1-smooth(.17,.22,ax))
 side=smooth(.075,.10,ax)*(1-smooth(.13,.17,ax))*smooth(.59,.64,y)*(1-smooth(.805,.85,y))
 hair=np.maximum(rear,side)
 h=smooth(.77,.96,y)
 mix({'head':h,'chest':(1-h)*.85,'spine':(1-h)*.15},hair)
 # Transfer only the original joint contribution (not the whole vertex).
 # Keep face, upper sleeves, knees and feet on primary joints.
 def transfer(donor,child,mask):
  d,c=names.index(donor),names.index(child)
  w=W[:,d]*np.clip(mask,0,1);W[:,d]-=w;W[:,c]+=w
 hairPhysics=np.clip(hair*(1-smooth(.925,.965,y)),0,1)
 sides=smooth(.047,.104,ax)
 transfer('head','hairHead',hairPhysics)
 transfer('spine','hairLower',hairPhysics)
 transfer('chest','hairSide_L',hairPhysics*sides*(x>=0))
 transfer('chest','hairSide_R',hairPhysics*sides*(x<0))
 transfer('chest','hairUpper',hairPhysics*(1-sides))
 # A continuous hem mask excludes the legs and waistband. Donor-relative
 # secondary bones preserve the sitting pose when spring motion is neutral.
 hem=smooth(.493,.515,y)*(1-smooth(.573,.627,y))*np.maximum(smooth(.065,.10,ax),smooth(.035,.072,abs(z)))
 front=smooth(-.025,.025,z)
 transfer('hips','skirtFront',hem*front*.90)
 transfer('hips','skirtBack',hem*(1-front)*.90)
 transfer('thigh_L','skirtThigh_L',hem*.92)
 transfer('thigh_R','skirtThigh_R',hem*.92)
 order=np.argsort(-W,axis=1)[:,:4];weights=np.take_along_axis(W,order,axis=1);weights/=weights.sum(1)[:,None]
 # Use normalized unsigned short weights. Largest influence absorbs rounding error.
 q=np.rint(weights*65535).astype(np.int64);q[:,0]+=65535-q.sum(1);assert q.min()>=0
 # Rebuild buffer keeping geometry views, replacing the JPEG exports with
 # original-source resize. Standard base 1536, lite 768. Preserve all 3 maps.
 out=bytearray()
 def append_view(data,target=None):
  while len(out)%4:out.append(0)
  v={'buffer':0,'byteOffset':len(out),'byteLength':len(data)}
  if target:v['target']=target
  j['bufferViews'].append(v);out.extend(data);return len(j['bufferViews'])-1
 oldviews=j['bufferViews'];j['bufferViews']=[]
 for v in oldviews:
  o=v.get('byteOffset',0);data=raw[o:o+v['byteLength']]
  append_view(data,v.get('target'))
 # Rasterize the measured long-hair region into UV atlas coordinates.
 # Only adjust roughness there; keep the source metalness, AO/R and colors.
 uv=np.frombuffer(view(j,out,j['accessors'][prim['attributes']['TEXCOORD_0']]['bufferView']),'<f4').reshape(-1,2)
 ia=j['accessors'][prim['indices']];index=np.frombuffer(view(j,out,ia['bufferView']),'<u2' if ia['componentType']==5123 else '<u4').reshape(-1,3)
 masksize=1024 if lite else 1536
 hairmap=Image.new('L',(masksize,masksize));draw=ImageDraw.Draw(hairmap)
 # Upper scalp is also hair: avoid face by back depth and edge-of-head bands.
 scalp=smooth(.92,.975,y)*np.maximum(1-smooth(-.012,.019,z),smooth(.046,.07,ax))
 mask=np.clip(np.maximum(hair,scalp),0,1)
 for tri in index:
  val=float(mask[tri].mean())
  if val<.08:continue
  coords=(uv[tri]*(masksize-1)).tolist()
  draw.polygon([tuple(v) for v in coords],fill=round(val*255))
 hairmap=hairmap.filter(ImageFilter.MaxFilter(5)).filter(ImageFilter.GaussianBlur(1.4))
 for im in j['images']:
  idx=int(im['name'].split('_')[-1]);origimg=orig['images'][idx];img=Image.open(io.BytesIO(view(orig,ob,origimg['bufferView']))).convert('RGB')
  size=(1024 if lite else 2048) if idx==0 else (768 if lite else 1536)
  img.thumbnail((size,size),Image.Resampling.LANCZOS)
  if idx==0:
   # Recover source-resolution face/cloth detail; mild source-only sharpening.
   img=img.filter(ImageFilter.UnsharpMask(radius=.8,percent=48,threshold=4))
  if idx==1:
   ar=np.asarray(img).astype(np.float32).copy()
   hm=np.asarray(hairmap.resize(img.size,Image.Resampling.LANCZOS),dtype=np.float32)/255
   # Hair receives smoother but still broad, non-mirror highlights.
   ar[:,:,1]=ar[:,:,1]*(1-hm*.80)+np.clip(ar[:,:,1]*.66,93,155)*hm*.80
   img=Image.fromarray(np.uint8(np.clip(ar,0,255)))
  if idx==2:
   # Normal-vector-aware normalization after texture resampling.
   ar=np.asarray(img,dtype=np.float32)/127.5-1
   ar/=np.maximum(np.linalg.norm(ar,axis=-1,keepdims=True),1e-6)
   img=Image.fromarray(np.uint8(np.clip((ar+1)*127.5,0,255)))
  buf=io.BytesIO()
  if idx==2:
   img.save(buf,format='PNG',optimize=True);mime='image/png'
  else:
   img.save(buf,format='JPEG',quality=94 if idx==0 else 94,subsampling=0,optimize=True);mime='image/jpeg'
  # Mark unused old image views empty; rebuild buffer again below.
  j['bufferViews'][im['bufferView']]['byteLength']=0
  im['bufferView']=append_view(buf.getvalue());im['mimeType']=mime
 def accessor(data,component,typ,count,normalized=False,target=None):
  a={'bufferView':append_view(data,target),'componentType':component,'count':count,'type':typ}
  if normalized:a['normalized']=True
  j['accessors'].append(a);return len(j['accessors'])-1
 prim['attributes']['JOINTS_0']=accessor(order.astype('u1').tobytes(),5121,'VEC4',len(pos),target=34962)
 prim['attributes']['WEIGHTS_0']=accessor((q.astype('<f4')/65535).tobytes(),5126,'VEC4',len(pos),False,34962)
 inv=np.tile(np.eye(4,dtype='<f4'),(len(names),1,1));inv[:,3,:3]=-np.array(joints)
 ib=accessor(inv.tobytes(),5126,'MAT4',len(names))
 j['nodes'][0]['skin']=0;j['nodes'][0]['name']='VivyNewMesh'
 for i,n in enumerate(names):
  parent=parents[i];v=joints[i]-(joints[parent] if parent>=0 else 0)
  nd={'name':n,'translation':[float(t) for t in v]};children=[k+1 for k,p in enumerate(parents) if p==i]
  if children:nd['children']=children
  j['nodes'].append(nd)
 j['scenes'][0]['nodes']=[0,1];j['skins']=[{'name':'OfficeHumanoid','skeleton':1,'joints':list(range(1,len(names)+1)),'inverseBindMatrices':ib}]
 j['asset']['generator']='Office Vivy quality/secondary rig optimizer';j['asset']['extras']={'source':'20270102163801_46d74451.glb','rig':'OfficeHumanoid','lod':'lite' if lite else 'standard'}
 # Compact away old texture view payloads; only referenced views retained.
 views=j['bufferViews'];keep=[i for i,v in enumerate(views) if v['byteLength']>0];mapping={i:k for k,i in enumerate(keep)};new=bytearray()
 for i in keep:
  v=views[i];off=v['byteOffset'];size=v['byteLength']
  while len(new)%4:new.append(0)
  v['byteOffset']=len(new);new.extend(out[off:off+size])
 for a in j['accessors']+j['images']:a['bufferView']=mapping[a['bufferView']]
 j['bufferViews']=[views[i] for i in keep]
 while len(new)%4:new.append(0)
 j['buffers']=[{'byteLength':len(new)}]
 s=json.dumps(j,separators=(',',':')).encode();s+=b' '*((-len(s))%4);dest.write_bytes(struct.pack('<III',0x46546c67,2,12+8+len(s)+8+len(new))+struct.pack('<I4s',len(s),b'JSON')+s+struct.pack('<I4s',len(new),b'BIN\x00')+new)
 print(dest,len(pos),j['accessors'][prim['indices']]['count']//3,len(names),dest.stat().st_size,flush=True)
build(args.standard,args.output/'vivy-new-standard.glb',False)
build(args.lite,args.output/'vivy-new-lite.glb',True)
