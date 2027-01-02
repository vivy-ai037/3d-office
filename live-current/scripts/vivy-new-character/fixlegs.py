import numpy as np, io
from PIL import Image, ImageDraw, ImageFilter
from glbutil import read_glb
g,buf=read_glb('source.glb')
def image(i):
 bv=g['bufferViews'][g['images'][i]['bufferView']]
 return Image.open(io.BytesIO(buf[bv.get('byteOffset',0):bv.get('byteOffset',0)+bv['byteLength']])).convert('RGB')
base=image(0); print('base',base.size)
pos=np.load('pos.npy'); uv=np.load('uv.npy'); idx=np.load('idx.npy').reshape(-1,3)
c=pos[idx].mean(1)
leg=(c[:,1]>0.09)&(c[:,1]<0.58)&(np.abs(c[:,0])<0.115)
print('leg tris',leg.sum())
W,H=base.size
mask=Image.new('L',(W,H),0); dr=ImageDraw.Draw(mask)
for t in idx[leg]:
 dr.polygon([(uv[i,0]*(W-1),uv[i,1]*(H-1)) for i in t],fill=255)
mask_np=np.asarray(mask)>0
print('mask px',mask_np.sum(), mask_np.mean())
# overlap check: other regions UV centroids inside mask
other=~leg
oc=uv[idx[other]].mean(1)
ox=np.clip((oc[:,0]*(W-1)).astype(int),0,W-1); oy=np.clip((oc[:,1]*(H-1)).astype(int),0,H-1)
print('other tri centroids in leg mask', mask_np[oy,ox].sum(), '/', other.sum())
arr=np.asarray(base).astype(np.float64)
sel=arr[mask_np]
print('leg tex mean',sel.mean(0),'median',np.median(sel,axis=0))
# brown stocking pixels: warm, mid-dark
r,gg,b=arr[:,:,0],arr[:,:,1],arr[:,:,2]
lum=0.299*r+0.587*gg+0.114*b
brown=mask_np&(r>gg+6)&(gg>=b-4)&(lum>18)&(lum<190)
print('brown px',brown.sum(),'of mask',mask_np.sum())
# dilate brown within mask a bit for edges: use max filter on brown, intersect mask dilated
brown_img=Image.fromarray((brown*255).astype(np.uint8)).filter(ImageFilter.MaxFilter(5))
mask_dil=Image.fromarray((mask_np*255).astype(np.uint8)).filter(ImageFilter.MaxFilter(5))
apply=(np.asarray(brown_img)>0)&(np.asarray(mask_dil)>0)
print('apply px',apply.sum())
out=arr.copy()
# black stocking: keep shading gradient, crush to near-black neutral with faint cool sheen
new_lum=np.clip(lum*0.38,5,62)
out[apply,0]=new_lum[apply]*0.96
out[apply,1]=new_lum[apply]*0.98
out[apply,2]=new_lum[apply]*1.06
Image.fromarray(np.clip(out,0,255).astype(np.uint8)).save('base-fixed.png')
base.save('base-orig.png')
print('fixed mean in mask',out[mask_np].mean(0))
