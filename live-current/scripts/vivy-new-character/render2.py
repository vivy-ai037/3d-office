import numpy as np, sys
from PIL import Image, ImageDraw
d=np.load('merged.npz'); pos=d['pos'].astype(float); nrm=d['nrm'].astype(float); uv=d['uv'].astype(float); idx=d['idx'].reshape(-1,3)
tex=np.asarray(Image.open(sys.argv[1] if len(sys.argv)>1 else 'base-fixed.png').convert('RGB'))
def render(out,view='front',box=None,W=700,H=900):
 if view=='front': u,v,depth,nd=pos[:,0],pos[:,1],pos[:,2],nrm[:,2]
 elif view=='back': u,v,depth,nd=-pos[:,0],pos[:,1],-pos[:,2],-nrm[:,2]
 else: u,v,depth,nd=pos[:,2],pos[:,1],-pos[:,0],nrm[:,0]
 umin,umax,vmin,vmax=box if box else (u.min(),u.max(),v.min(),v.max())
 s=min(W/(umax-umin),H/(vmax-vmin))*0.96
 px=(u-(umin+umax)/2)*s+W/2; py=H/2-(v-(vmin+vmax)/2)*s
 img=Image.new('RGB',(W,H),(24,24,30)); dr=ImageDraw.Draw(img)
 order=np.argsort(depth[idx].mean(1)); th,tw=tex.shape[:2]
 # smooth-ish: per-vertex color averaged
 for t in idx[order]:
  cols=[]
  for i in t:
   cols.append(tex[min(th-1,int(uv[i,1]*th)),min(tw-1,int(uv[i,0]*tw))].astype(float))
  col=np.mean(cols,0); shade=0.62+0.38*max(0.0,nd[t].mean())
  dr.polygon([(px[i],py[i]) for i in t],fill=tuple(int(min(255,x*shade)) for x in col))
 img.save(out); print(out)
render('m-front.png'); render('m-back.png','back'); render('m-side.png','side')
render('m-face.png','front',box=(-0.11,0.11,0.86,1.14))
render('m-hand.png','front',box=(0.30,0.53,0.76,0.98),W=900,H=700)
render('m-legs.png','front',box=(-0.18,0.18,0.0,0.62))
