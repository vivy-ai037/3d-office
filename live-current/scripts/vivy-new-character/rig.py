import numpy as np, math, json
# Bone definitions: name, parent, joint position (model space, +z front, L=-x)
B=[]
def add(name,parent,pos): B.append({'name':name,'parent':parent,'pos':tuple(pos)})
add('hips',None,(0,0.620,0.000))
add('spine','hips',(0,0.685,0.000))
add('chest','spine',(0,0.760,0.005))
add('neck','chest',(0,0.895,0.010))
add('head','neck',(0,0.955,0.015))
for s,sg in [('L',-1),('R',1)]:
 add(f'shoulder_{s}','chest',(sg*0.075,0.880,0.005))
 add(f'upperArm_{s}',f'shoulder_{s}',(sg*0.130,0.882,0.005))
 add(f'foreArm_{s}',f'upperArm_{s}',(sg*0.285,0.872,0.008))
 add(f'hand_{s}',f'foreArm_{s}',(sg*0.425,0.868,0.010))
 add(f'thigh_{s}','hips',(sg*0.052,0.605,0.005))
 add(f'shin_{s}',f'thigh_{s}',(sg*0.055,0.325,0.010))
 add(f'foot_{s}',f'shin_{s}',(sg*0.055,0.095,0.005))
 add(f'toe_{s}',f'foot_{s}',(sg*0.055,0.035,0.085))
 add(f'breast_{s}','chest',(sg*0.042,0.800,0.055))
# face (9)
add('jaw','head',(0,0.962,0.045)); add('lips','head',(0,0.985,0.075)); add('nose','head',(0,1.005,0.082))
for s,sg in [('L',-1),('R',1)]:
 add(f'eye_{s}','head',(sg*0.028,1.028,0.068))
 add(f'brow_{s}','head',(sg*0.028,1.050,0.064))
 add(f'cheek_{s}','head',(sg*0.044,0.995,0.052))
# fingers (30): bases at hand end, extend outward; thumb front-low
FINGERS=[('thumb',0.440,0.856,0.040),('index',0.458,0.870,0.028),('middle',0.462,0.871,0.010),
         ('ring',0.458,0.870,-0.008),('pinky',0.452,0.869,-0.024)]
for s,sg in [('L',-1),('R',1)]:
 for fname,bx,by,bz in FINGERS:
  parent=f'hand_{s}'
  for seg in (1,2,3):
   off=[0,0.020,0.037][seg-1]
   if fname=='thumb':
    p=(sg*(bx+off*0.8),by-off*0.25,bz+off*0.45)
   else:
    p=(sg*(bx+off),by,bz)
   add(f'finger_{fname}_{seg}_{s}',parent,p); parent=f'finger_{fname}_{seg}_{s}'
# hair (18)
for nm,x in [('L',-0.045),('C',0.0),('R',0.045)]:
 add(f'hairBack{nm}_1','head',(x,1.060,-0.045))
 add(f'hairBack{nm}_2',f'hairBack{nm}_1',(x*1.25,0.880,-0.078))
 add(f'hairBack{nm}_3',f'hairBack{nm}_2',(x*1.35,0.680,-0.088))
for s,sg in [('L',-1),('R',1)]:
 add(f'hairSide_{s}_1','head',(sg*0.068,1.020,0.010))
 add(f'hairSide_{s}_2',f'hairSide_{s}_1',(sg*0.086,0.840,-0.012))
 add(f'hairSide_{s}_3',f'hairSide_{s}_2',(sg*0.092,0.660,-0.022))
for nm,x in [('L',-0.035),('C',0.0),('R',0.035)]:
 add(f'hairFront{nm}','head',(x,1.078,0.052))
# skirt (16): 8 sectors x2
SECTORS=[('front',0),('frontL',-45),('left',-90),('backL',-135),('back',180),('backR',135),('right',90),('frontR',45)]
for nm,deg in SECTORS:
 th=math.radians(deg)
 add(f'skirt_{nm}_1','hips',(0.102*math.sin(th),0.638,0.082*math.cos(th)))
 add(f'skirt_{nm}_2',f'skirt_{nm}_1',(0.132*math.sin(th),0.545,0.108*math.cos(th)))
IDX={b['name']:i for i,b in enumerate(B)}
JOINT={b['name']:np.array(b['pos'],float) for b in B}
print('bones',len(B))
assert len(B)==96, len(B)

def smooth(a,b,v):
 t=max(0.0,min(1.0,(v-a)/(b-a))); return t*t*(3-2*t)
def segdist(p,a,b):
 ab=b-a; t=np.clip(np.dot(p-a,ab)/max(np.dot(ab,ab),1e-9),0,1)
 return np.linalg.norm(p-(a+ab*t))

def weights_for(p):
 x,y,z=p; ax=abs(x); scores={}
 def add_s(name,v):
  if v>0: scores[name]=scores.get(name,0)+v
 def band(c,w): d=(y-c)/w; return math.exp(-d*d)
 arm_zone=smooth(0.11,0.16,ax)*(1-smooth(0.90,0.95,y))*smooth(0.80,0.85,y)
 torso_fade=1-0.92*arm_zone
 add_s('hips',1.15*band(0.60,0.10)*torso_fade)
 add_s('spine',1.00*band(0.685,0.060)*torso_fade)
 add_s('chest',1.05*band(0.765,0.065)*torso_fade)
 add_s('neck',0.85*band(0.895,0.038))
 add_s('head',1.35*band(1.02,0.10)*smooth(0.905,0.95,y))
 # limbs
 for s,sg in [('L',-1),('R',1)]:
  gate=smooth(-0.02,0.03,sg*x)
  for name,a,b,r,w in [
   (f'shoulder_{s}','chest',f'shoulder_{s}',0.050,3.0),
   (f'upperArm_{s}',f'shoulder_{s}',f'foreArm_{s}',0.048,3.4),
   (f'foreArm_{s}',f'upperArm_{s}',f'hand_{s}',0.046,3.4),
   (f'hand_{s}',f'foreArm_{s}',None,0.045,3.4),
   (f'thigh_{s}','hips',f'shin_{s}',0.075,2.8),
   (f'shin_{s}',f'thigh_{s}',f'foot_{s}',0.058,2.8),
   (f'foot_{s}',f'shin_{s}',f'toe_{s}',0.055,2.8)]:
   bb=JOINT[b] if b else JOINT[f'hand_{s}']+np.array([sg*0.05,0,0])
   d=segdist(p,JOINT[a],bb)
   add_s(name,w*math.exp(-(d/r)**2)*gate)
 # --- redistribution targets (blend strength, distribution) ---
 targets=[]
 # hair back: outer back layer
 hair_back=smooth(-0.045,-0.075,-z if False else 0) # placeholder
 hb=(1-smooth(-0.075,-0.045,z))*smooth(0.52,0.58,y)*(1-smooth(1.06,1.12,y))*(1-smooth(0.085,0.115,ax))
 # dress back is shallower (z>-0.06 at torso); hair outer z<-0.06 mostly below head
 if y<0.94: hb*=1-smooth(-0.085,-0.058,z)*0+ (smooth(0.055,0.085,-z))
 if hb>0.02:
  sec='L' if x<-0.022 else ('R' if x>0.022 else 'C')
  lvl=1 if y>0.97 else (2 if y>0.78 else 3)
  dist={f'hairBack{sec}_{lvl}':0.75,'head' if lvl==1 else 'chest':0.25}
  targets.append((min(0.92,hb),dist))
 # hair sides: long strands beside torso, inside arm span
 hs=smooth(0.052,0.070,ax)*(1-smooth(0.100,0.125,ax))*smooth(0.54,0.62,y)*(1-smooth(1.02,1.08,y))*(1-smooth(0.015,0.040,z))
 # exclude sleeve/arm band
 hs*=1-arm_zone*0.9
 if hs>0.02:
  s='L' if x<0 else 'R'; lvl=1 if y>0.94 else (2 if y>0.76 else 3)
  targets.append((min(0.90,hs),{f'hairSide_{s}_{lvl}':0.8,'head' if lvl==1 else 'chest':0.2}))
 # fringe
 hf=smooth(1.035,1.065,y)*smooth(0.028,0.048,z)*(1-smooth(0.060,0.085,ax))
 if hf>0.02:
  sec='L' if x<-0.018 else ('R' if x>0.018 else 'C')
  targets.append((min(0.85,hf),{f'hairFront{sec}':0.8,'head':0.2}))
 # skirt: pleated band, radial outside legs, below waist
 if 0.46<y<0.67:
  r=math.sqrt((x/0.138)**2+(z/0.112)**2)
  sk=smooth(0.50,0.72,r)*smooth(0.46,0.495,y)*(1-smooth(0.645,0.67,y))
  # back hair overlaps upper back skirt; hair wins there
  if z<-0.065 and y>0.56: sk*=0.35
  if sk>0.02:
   ang=math.degrees(math.atan2(x,z))  # 0 front, +right
   sec=min(SECTORS,key=lambda t:abs((ang-t[1]+180)%360-180))[0]
   lvl=1 if y>0.595 else 2
   # front centre shares both thighs a little so panel follows sit
   dist={f'skirt_{sec}_{lvl}':0.78,'hips':0.22}
   targets.append((min(0.92,sk),dist))
 # fingers
 if ax>0.432 and 0.838<y<0.892:
  s='L' if x<0 else 'R'
  if z>0.030 and y<0.868: fname='thumb'
  elif z>0.019: fname='index'
  elif z>0.001: fname='middle'
  elif z>-0.016: fname='ring'
  else: fname='pinky'
  seg=1 if ax<0.468 else (2 if ax<0.488 else 3)
  if fname=='thumb': seg=1 if ax<0.452 else (2 if ax<0.466 else 3)
  targets.append((0.88,{f'finger_{fname}_{seg}_{s}':0.85,f'hand_{s}':0.15}))
 # face features (gentle)
 if 0.94<y<1.075 and z>0.032 and ax<0.072:
  best=None;bd=1e9
  for nm in ['jaw','lips','nose','eye_L','eye_R','brow_L','brow_R','cheek_L','cheek_R']:
   d=np.linalg.norm(p-JOINT[nm])
   if d<bd: bd=d;best=nm
  strg=0.45*math.exp(-(bd/0.030)**2)
  if strg>0.03: targets.append((strg,{best:1.0}))
 # breasts
 if 0.755<y<0.855 and z>0.048 and 0.012<ax<0.080:
  s='L' if x<0 else 'R'
  targets.append((0.38*smooth(0.048,0.075,z),{f'breast_{s}':1.0}))
 # toes / shoe front
 if y<0.075 and z>0.055:
  s='L' if x<0 else 'R'
  targets.append((0.72*smooth(0.055,0.095,z),{f'toe_{s}':0.85,f'foot_{s}':0.15}))
 # apply strongest target only (avoids diluting), face/breast may stack after
 targets.sort(key=lambda t:-t[0])
 total=sum(scores.values()) or 1.0
 dist={k:v/total for k,v in scores.items()}
 for blend,td in targets[:2]:
  nd={k:v*(1-blend) for k,v in dist.items()}
  for k,v in td.items(): nd[k]=nd.get(k,0)+v*blend
  dist=nd
 top=sorted(dist.items(),key=lambda kv:-kv[1])[:4]
 ssum=sum(v for _,v in top) or 1.0
 return [(IDX[k],v/ssum) for k,v in top if v>0.001]

if __name__=='__main__':
 d=np.load('merged.npz'); pos=d['pos']
 J=np.zeros((len(pos),4),np.uint8); W=np.zeros((len(pos),4),np.float32)
 from collections import Counter
 cnt=Counter()
 for i,p in enumerate(pos):
  pairs=weights_for(p.astype(float))
  for k,(bi,w) in enumerate(pairs): J[i,k]=bi;W[i,k]=w;cnt[B[bi]['name']]+=w
 np.savez('skin.npz',joints=J,weights=W)
 print('weight sums',W.sum(1).min(),W.sum(1).max())
 zero=[b['name'] for b in B if cnt[b['name']]<0.5]
 print('bones with <0.5 total influence:',zero)
 for b in B: print(b['name'],round(cnt[b['name']],1))
