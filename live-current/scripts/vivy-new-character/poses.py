import numpy as np, math
from rig import B, IDX, JOINT
def quat_euler(x,y,z):
 # THREE Euler XYZ: q = qx * qy * qz
 cx,sx,cy,sy,cz,sz=[f(a/2) for a in (x,y,z) for f in (math.cos,math.sin)]
 # qx=(sx,0,0,cx) etc, multiply qx*qy*qz
 return np.array([
  sx*cy*cz+cx*sy*sz,
  cx*sy*cz-sx*cy*sz,
  cx*cy*sz+sx*sy*cz,
  cx*cy*cz-sx*sy*sz])
def quat_mat(q):
 x,y,z,w=q
 return np.array([
  [1-2*(y*y+z*z),2*(x*y-z*w),2*(x*z+y*w)],
  [2*(x*y+z*w),1-2*(x*x+z*z),2*(y*z-x*w)],
  [2*(x*z-y*w),2*(y*z+x*w),1-2*(x*x+y*y)]])
def bone_world(angles,hips_offset=(0,0,0)):
 world={}
 for b in B:
  name=b['name']; parent=b['parent']
  local_t=JOINT[name]-(JOINT[parent] if parent else np.zeros(3))
  if name=='hips': local_t=JOINT[name]+np.array(hips_offset)
  R=quat_mat(quat_euler(*angles.get(name,(0,0,0))))
  M=np.eye(4); M[:3,:3]=R; M[:3,3]=local_t
  world[name]=world[parent]@M if parent else M
 return world
def skin(pos,J,W,angles,hips_offset=(0,0,0)):
 world=bone_world(angles,hips_offset)
 mats=[]
 for b in B:
  inv=np.eye(4); inv[:3,3]=-JOINT[b['name']]
  mats.append(world[b['name']]@inv)
 mats=np.array(mats)
 out=np.zeros_like(pos,dtype=float)
 ph=np.hstack([pos,np.ones((len(pos),1))])
 for k in range(4):
  m=mats[J[:,k]]
  out+=W[:,k:k+1]*np.einsum('nij,nj->ni',m,ph)[:,:3]
 return out

def arm(a,sign,sh,ua,fa,ha):
 s='L' if sign>0 else 'R'
 a[f'shoulder_{s}']=(sh[0],sign*sh[1],sign*sh[2])
 a[f'upperArm_{s}']=(ua[0],sign*ua[1],sign*ua[2])
 a[f'foreArm_{s}']=(fa[0],sign*fa[1],sign*fa[2])
 a[f'hand_{s}']=(ha[0],sign*ha[1],sign*ha[2])
def hang(a,sign,swing=0.0):
 arm(a,sign,(0,0,0.04),(swing,0,1.30),(-0.10,0,0.08),(0,0,0.04))  # 2027-01-02 back-view fix: upper arm close to torso, elbow nearly straight (was 1.02+0.38 elbow kink)
def fingers(a,curl=0.25,phase=0.0,amp=0.0):
 for s,sg in [('L',1),('R',-1)]:  # curl sign: L +z, R -z
  for fi,fname in enumerate(['thumb','index','middle','ring','pinky']):
   c=curl+amp*math.sin(phase+fi*1.3+(0 if s=='L' else 2.1))
   for seg in (1,2,3):
    a[f'finger_{fname}_{seg}_{s}']=(0,0,sg*c*(0.7 if seg==1 else 0.55))
def hair_skirt(a,t=0.0,sway=0.0,sit=0.0):
 for sec in ['L','C','R']:
  for lvl in (1,2,3):
   a[f'hairBack{sec}_{lvl}']=(sway*0.05*math.sin(t*2.2-lvl*0.7),0,sway*0.03*math.sin(t*1.7+lvl))
 for s in ['L','R']:
  for lvl in (1,2,3):
   a[f'hairSide_{s}_{lvl}']=(sway*0.04*math.sin(t*2.0-lvl*0.6),0,sway*0.025*math.sin(t*1.9+lvl))
 for sec in ['front','frontL','frontR']:
  a[f'skirt_{sec}_1']=(-0.95*sit,0,0); a[f'skirt_{sec}_2']=(-0.35*sit,0,0)
 for sec in ['left','right']:
  a[f'skirt_{sec}_1']=(-0.45*sit,0,0)
 for sec in ['backL','back','backR']:
  a[f'skirt_{sec}_1']=(0.30*sit,0,0)
 if sway:
  for sec in ['front','frontL','left','backL','back','backR','right','frontR']:
   x,z=a.get(f'skirt_{sec}_2',(0,0,0))[0],0
   a[f'skirt_{sec}_2']=(x+sway*0.06*math.sin(t*4.4),0,sway*0.05*math.sin(t*4.4+1.2))

def pose_idle(t=0.0):
 a={}; breath=math.sin(t*1.8)
 a['chest']=(0.025*breath,0,0); a['spine']=(0.012*breath,0,0)
 a['head']=(0,0.10*math.sin(t*0.5+4),0.03*math.sin(t*0.8+1))
 hang(a,1,0.04*breath); hang(a,-1,-0.04*breath)
 fingers(a,0.22); hair_skirt(a,t,sway=0.35)
 return a,(0,0.010*breath,0)
def pose_walk(phase=0.0):
 a={}; s=math.sin(phase)
 a['thigh_L']=(-0.55*s,0,0); a['thigh_R']=(0.55*s,0,0)
 a['shin_L']=(0.18+0.50*max(0,math.sin(phase+0.7)),0,0)
 a['shin_R']=(0.18+0.50*max(0,math.sin(phase+math.pi+0.7)),0,0)
 a['foot_L']=(-0.12*s,0,0); a['foot_R']=(0.12*s,0,0)
 a['toe_L']=(0.25*max(0,-s),0,0); a['toe_R']=(0.25*max(0,s),0,0)
 hang(a,1,0.28*s); hang(a,-1,-0.28*s)
 a['chest']=(0.05,0.07*s,0); a['hips']=(0,-0.05*s,0.03*s); a['head']=(0,-0.04*s,0)
 fingers(a,0.30); hair_skirt(a,phase/4.4,sway=1.0)
 return a,(0,0.030*abs(math.cos(phase)),0)
def pose_sit_type(t=0.0):
 a={}
 a['thigh_L']=a['thigh_R']=(-1.32,0,0)
 a['shin_L']=a['shin_R']=(1.28,0,0)
 a['foot_L']=a['foot_R']=(0.06,0,0)
 a['spine']=(0.10,0,0); a['chest']=(0.08,0,0); a['head']=(0.14,0,0)
 for sign in (1,-1):
  arm(a,sign,(0,0,0.07),(-0.55,0,1.25),
      (-0.15+math.sin(t*8.4+(0 if sign>0 else 1.4))*0.06,1.65,0.95),(-0.10,0.10,0.10))
 fingers(a,0.55,phase=t*8.4,amp=0.35)
 hair_skirt(a,t,sway=0.15,sit=1.0)
 return a,(0,-0.270,0.010)
def pose_wave(t=0.0):
 a={}; hang(a,1,0)
 a['shoulder_R']=(0,0,-0.04); a['upperArm_R']=(-0.12,0,2.20)
 a['foreArm_R']=(-0.35,0,-0.50+math.sin(t*11)*0.38); a['hand_R']=(0,0,-0.10)
 a['head']=(0,0,0.05*math.sin(t*2.2))
 fingers(a,0.05); hair_skirt(a,t,sway=0.3)
 return a,(0,0.03*abs(math.sin(t*7)),0)
