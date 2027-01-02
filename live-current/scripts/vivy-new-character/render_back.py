import numpy as np
from PIL import Image, ImageDraw
from poses import skin, pose_idle
d=np.load('merged.npz'); pos=d['pos'].astype(float); uv=d['uv'].astype(float); idx=d['idx'].reshape(-1,3)
s=np.load('skin.npz'); J=s['joints']; W=s['weights']
def render(out,texfile,view):
    tex=np.asarray(Image.open(texfile).convert('RGB')).astype(float)
    a,off=pose_idle(0.8); p=skin(pos,J,W,a,off)
    if view=='front': u,v,depth=p[:,0],p[:,1],p[:,2]
    elif view=='back': u,v,depth=-p[:,0],p[:,1],-p[:,2]
    else: u,v,depth=p[:,2],p[:,1],-p[:,0]
    Wd,Hd=560,860; umin,umax,vmin,vmax=-0.42,0.42,-0.05,1.18
    sc=min(Wd/(umax-umin),Hd/(vmax-vmin))*0.97
    px=(u-(umin+umax)/2)*sc+Wd/2; py=Hd/2-(v-(vmin+vmax)/2)*sc
    img=Image.new('RGB',(Wd,Hd),(235,228,214)); dr=ImageDraw.Draw(img)
    order=np.argsort(depth[idx].mean(1)); th,tw=tex.shape[:2]
    # simple lambert: light from upper front-right of camera
    n=d['nrm'].astype(float)
    for t in idx[order]:
        col=np.mean([tex[min(th-1,int(uv[i,1]*th)),min(tw-1,int(uv[i,0]*tw))] for i in t],0)
        dr.polygon([(px[i],py[i]) for i in t],fill=tuple(int(min(255,c)) for c in col))
    img.save(out); print(out)
for view in ('back','front','side'):
    render(f'q-idle-{view}.png','base-fixed2.png',view)
