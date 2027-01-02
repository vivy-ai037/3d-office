import numpy as np
from PIL import Image, ImageDraw
from poses import skin, pose_idle, pose_walk, pose_sit_type, pose_wave
d=np.load('merged.npz'); pos=d['pos'].astype(float); uv=d['uv'].astype(float); idx=d['idx'].reshape(-1,3)
s=np.load('skin.npz'); J=s['joints']; W=s['weights']
tex=np.asarray(Image.open('base-fixed.png').convert('RGB'))
def render(out,p,view='front'):
 if view=='front': u,v,depth=p[:,0],p[:,1],p[:,2]
 else: u,v,depth=p[:,2],p[:,1],-p[:,0]
 Wd,Hd=640,860; umin,umax,vmin,vmax=-0.55,0.55,-0.05,1.18
 if view=='side': umin,umax=-0.45,0.55
 sc=min(Wd/(umax-umin),Hd/(vmax-vmin))*0.97
 px=(u-(umin+umax)/2)*sc+Wd/2; py=Hd/2-(v-(vmin+vmax)/2)*sc
 img=Image.new('RGB',(Wd,Hd),(24,24,30)); dr=ImageDraw.Draw(img)
 order=np.argsort(depth[idx].mean(1)); th,tw=tex.shape[:2]
 for t in idx[order]:
  col=np.mean([tex[min(th-1,int(uv[i,1]*th)),min(tw-1,int(uv[i,0]*tw))].astype(float) for i in t],0)
  dr.polygon([(px[i],py[i]) for i in t],fill=tuple(int(x*0.9) for x in col))
 img.save(out); print(out)
for name,(a,off) in [('idle',pose_idle(0.8)),('walk',pose_walk(0.9)),('sit',pose_sit_type(0.4)),('wave',pose_wave(0.3))]:
 p=skin(pos,J,W,a,off)
 render(f'p-{name}-front.png',p); render(f'p-{name}-side.png',p,'side')
