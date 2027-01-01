"""Phase 4C original pantry and lounge furniture. Python stdlib only.
Reuses 4B's rounded geometry and embedded PBR roughness pipeline.
Run from live-current: python3 scripts/generate-stage4c-furniture.py
"""
import importlib.util, math, json, gzip, base64, hashlib
from pathlib import Path
ROOT=Path(__file__).resolve().parents[1]
spec=importlib.util.spec_from_file_location("coastal4b",ROOT/"scripts/generate-stage4b-furniture.py")
b=importlib.util.module_from_spec(spec);spec.loader.exec_module(b)
box=b.box;ell=b.ell
ART={}
oak=0xc59b70;edge=0xe1be91;frame=0x9a8066;cream=0xeadbc5;sage=0x94ae94;dark=0x555e60
white=0xf5ead7; brass=0xb89765; blue=0x75b7cf
def lathe(a,x,y,z,profile,c,mat="ceramic",seg=20):
    a.append(["lathe",[x,y,z],[1,1,1],c,0,mat,profile,seg])
def cup(a,x,y,z,c):
    lathe(a,x,y,z,[[0,0],[.046,0],[.051,.012],[.055,.085],[.049,.093],[.041,.088],[.038,.015],[0,.015]],c)
    # side handle with genuine opening, formed by three rounded struts
    box(a,x+.060,y+.072,z,.036,.014,.021,c,.006,"ceramic")
    box(a,x+.077,y+.048,z,.014,.058,.021,c,.006,"ceramic")
    box(a,x+.060,y+.023,z,.036,.014,.021,c,.006,"ceramic")
def cabinet(a,w,d,h):
    box(a,0,.045,0,w*.9,.09,d*.85,frame,.018)
    box(a,0,(h-.12)/2+.09,0,w*.96,h-.12,d*.86,cream,.026)
    box(a,0,h-.03,0,w,.06,d,oak,.022)
    for x in [-w*.235,w*.235]:
        box(a,x,h*.48,d*.42,w*.44,h*.70,.045,sage,.019,"paint")
        box(a,x,h*.64,d*.42+.028,w*.16,.029,.022,brass,.007,"paint")

# Counter: actual clear worktop exactly 1.04, small tea tray at far edge only.
a=[];cabinet(a,2,1,1.04)
box(a,.56,1.055,-.20,.53,.03,.38,edge,.014)
cup(a,.43,1.07,-.20,white);cup(a,.67,1.07,-.20,0xa4b9a1)
ART["counter"]=dict(id="coastal-pantry-counter-v1",label="海港茶水櫃",w=2,d=1,surface=1.04,parts=a)

# Coffee station: espresso cavity, cup, drip tray and knobs.
a=[];cabinet(a,1,.5,.88)
box(a,-.02,.92,-.015,.79,.08,.42,cream,.027,"paint")
box(a,-.02,1.20,-.155,.77,.50,.10,sage,.026,"paint")
box(a,-.02,1.44,-.02,.79,.22,.40,cream,.036,"paint")
box(a,.29,1.18,-.005,.16,.47,.36,cream,.025,"paint")
box(a,-.12,.966,.075,.50,.032,.26,dark,.009,"paint")
for x in [-.29,-.21,-.13,-.05,.03,.11]:
    box(a,x,.987,.075,.018,.012,.21,brass,.004,"paint")
lathe(a,-.16,1.265,.015,[[0,0],[.045,0],[.045,.09],[0,.09]],brass,"paint")
cup(a,-.16,.997,.075,white)
for x,c in [(-.29,0xa0b69a),(-.16,brass),(-.03,dark)]:
    ell(a,x,1.44,.192,.066,.066,.041,c,"paint")
box(a,.29,1.28,.188,.115,.075,.018,dark,.008,"paint")
ART["coffee_machine"]=dict(id="coastal-coffee-station-v1",label="海港咖啡站",w=1,d=.5,parts=a)

# Microwave is a complete floor unit, as before.
a=[];cabinet(a,1,.5,.88)
box(a,0,1.155,-.015,.93,.51,.44,cream,.052,"paint")
box(a,-.105,1.16,.209,.66,.405,.048,dark,.027,"paint")
box(a,-.12,1.16,.237,.56,.315,.018,0x819297,.020,"screen")
box(a,-.12,1.293,.249,.48,.018,.002,0xb5c4c1,.002,"screen")
box(a,.205,1.16,.237,.041,.245,.023,brass,.009,"paint")
box(a,.343,1.285,.209,.13,.07,.035,0x9ebfb0,.009,"screen")
ell(a,.343,1.13,.227,.088,.088,.041,brass,"paint")
for y in [1.025,1.075]:ell(a,.343,y,.23,.042,.042,.021,sage,"paint")
ART["microwave"]=dict(id="coastal-microwave-station-v1",label="海港微波爐站",w=1,d=.5,parts=a)

# Retro rounded fridge, split door fronts and magnets. Top stays 1.9.
a=[]
box(a,0,.05,-.025,.87,.10,.84,frame,.025,"paint")
box(a,0,1.00,-.035,.98,1.80,.85,cream,.066,"paint")
box(a,0,.72,.40,.90,1.18,.15,sage,.038,"paint")
box(a,0,1.60,.40,.90,.58,.15,sage,.038,"paint")
for y,h in [(.84,.40),(1.61,.24)]:
    box(a,.32,y,.478,.055,h,.039,brass,.016,"paint")
box(a,-.21,1.57,.478,.20,.22,.024,white,.010)
box(a,-.21,1.65,.492,.16,.022,.012,0xd3b180,.004)
ell(a,-.21,1.69,.497,.05,.05,.005,0xab7e65,"paint")
ell(a,.02,1.48,.482,.058,.058,.025,0xb4a36e,"paint")
for y in [1.535,1.58,1.625]:box(a,-.21,y,.491,.125,.008,.006,0x9c987c,.002)
ART["fridge"]=dict(id="coastal-retro-fridge-v1",label="海港雙門雪櫃",w=1,d=1,surface=1.9,parts=a)

# Water dispenser, real recessed serving bay and moulded frosted bottle.
a=[]
box(a,0,.04,0,.46,.08,.46,frame,.02,"paint")
box(a,0,.48,-.09,.44,.84,.29,cream,.026,"paint")
box(a,0,.24,.075,.48,.40,.32,cream,.03,"paint")
for x in [-.19,.19]:box(a,x,.69,.07,.08,.50,.32,cream,.024,"paint")
box(a,0,.95,0,.48,.16,.47,sage,.026,"paint")
box(a,0,.445,.103,.31,.035,.26,dark,.010,"paint")
for x,c in [(-.085,0xca8172),(.085,0x6da7c8)]:
    box(a,x,.83,.225,.071,.067,.038,c,.012,"paint")
    lathe(a,x,.64,.12,[[0,0],[.03,0],[.03,.14],[0,.14]],brass,"paint")
cup(a,0,.465,.12,white)
lathe(a,0,1.03,0,[[0,0],[.11,0],[.17,.07],[.19,.12],[.19,.16],[.173,.19],[.19,.22],[.19,.35],[.174,.38],[.19,.41],[.19,.48],[.15,.55],[.075,.58],[.075,.63],[0,.63]],blue,"ceramic",24)
lathe(a,0,1.66,0,[[0,0],[.078,0],[.078,.035],[0,.035]],0x789a9d,"paint")
ART["water_dispenser"]=dict(id="coastal-water-station-v1",label="海港飲水機",w=.5,d=.5,parts=a)

# Armchair: native back +Z, front -Z, seat top .63 exactly.
a=[]
for x in [-.34,.34]:
    for z in [-.34,.34]:box(a,x,.09,z,.12,.18,.12,frame,.024)
box(a,0,.265,0,.92,.22,.90,edge,.05)
box(a,0,.43,0,.94,.27,.91,cream,.105,"fabric")
box(a,0,.83,.345,.91,.77,.25,cream,.12,"fabric")
box(a,0,.55,-.055,.67,.16,.64,0xaabca4,.075,"fabric")
box(a,0,.88,.235,.69,.47,.22,0xaabca4,.10,"fabric")
for x in [-.375,.375]:
    box(a,x,.71,-.015,.22,.42,.86,cream,.10,"fabric")
    box(a,x,.935,-.02,.19,.055,.69,edge,.024)
ART["armchair"]=dict(id="coastal-lounge-armchair-v1",label="海港單人梳化",w=1,d=1,seat=.63,parts=a)

# Snack shelf: open shelves, jars & individually shaped packets.
a=[]
box(a,0,.055,0,1.47,.11,.48,oak,.018)
for x in [-.70,.70]:box(a,x,.95,0,.08,1.85,.46,edge,.022)
box(a,0,.96,-.214,1.35,1.74,.056,0xad8b67,.015)
box(a,0,1.85,0,1.5,.08,.5,edge,.025)
colors=[0xd5b589,0x94b29b,0xcf987d,0xe1cfad,0x9eafbe]
for row,y in enumerate([.30,.73,1.16,1.59]):
    box(a,0,y,0,1.36,.055,.46,edge,.012)
    for col in range(5):
        x=-.51+col*.255;c=colors[(row+col)%len(colors)];h=(.135+(col%3)*.016) if row==3 else (.18+(col%3)*.026)
        if (row+col)%3==0:
            lathe(a,x,y+.028,.045,[[0,0],[.075,0],[.083,.025],[.083,h-.028],[.073,h-.012],[.073,h],[0,h]],c,"ceramic",16)
            lathe(a,x,y+.028+h,.045,[[0,0],[.08,0],[.08,.024],[0,.024]],edge,"paint",16)
            box(a,x,y+.12,.125,.09,.067,.008,white,.004,"paint")
        else:
            box(a,x,y+.028+h/2,.055,.153,h,.12,c,.022,"paint")
            box(a,x,y+.028+h*.54,.122,.103,.068,.012,white,.004,"paint")
ART["snack_rack"]=dict(id="coastal-snack-rack-v1",label="海港零食架",w=1.5,d=.5,parts=a)

# Extend the previous mesh builder for rotationally symmetric profiles.
original=b.geometry
def geometry(parts,material):
    P,N,C,U,I=original([p for p in parts if p[0]!="lathe"],material)
    for shape,center,size,color,r,mat,profile,seg in [p for p in parts if p[0]=="lathe" and p[5]==material]:
        base=len(P)//3;c=[b.lin((color>>k)&255) for k in (16,8,0)]
        # Separate profile segment normals for clean rims, smooth around circumference.
        for j in range(len(profile)-1):
            r0,y0=profile[j];r1,y1=profile[j+1]
            dr=r1-r0;dy=y1-y0;l=math.hypot(dr,dy)
            if l<1e-9:continue
            start=len(P)//3
            for rr,yy in [(r0,y0),(r1,y1)]:
                for k in range(seg+1):
                    t=math.tau*k/seg;ct=math.cos(t);st=math.sin(t)
                    P.extend([center[0]+rr*ct,center[1]+yy,center[2]+rr*st])
                    N.extend([dy/l*ct,-dr/l,dy/l*st]);C.extend(c);U.extend([k/seg,yy/.32])
            for k in range(seg):
                p=start+k;q=p+seg+1
                if r0>0:I.extend([p,q,p+1])
                if r1>0:I.extend([p+1,q,q+1])
    return P,N,C,U,I
b.geometry=geometry

def main():
    metas=[]
    for kind,s in ART.items():
        raw,bounds,tris,materials=b.glb(s["parts"])
        assert abs(bounds[0][1])<1e-6 and bounds[1][0]-bounds[0][0]<=s["w"]+.001 and bounds[1][2]-bounds[0][2]<=s["d"]+.001,(kind,bounds)
        assert tris<17000 and materials<=4,(kind,tris,materials)
        m=dict(id=s["id"],kind=kind,label=s["label"],w=s["w"],d=s["d"],seatTop=s.get("seat"),sha256=hashlib.sha256(raw).hexdigest(),bytes=len(raw),variant=None,instanced=False,color=None,always=True);metas.append(m)
        payload={"bytes":len(raw),"chunk":base64.b64encode(gzip.compress(raw,mtime=0)).decode()}
        (ROOT/"server/src/assets/furniture"/f"{s['id']}.ts").write_text("export const payload = "+json.dumps(payload,separators=(",",":"))+";\n")
        out=ROOT/"assets/stage4c";out.mkdir(parents=True,exist_ok=True);(out/f"{s['id']}.glb").write_bytes(raw)
        print(s["id"],len(raw),"bytes",tris,"triangles",materials,"materials",bounds)
    (ROOT/"client/src/office/stage4cFurnitureData.js").write_text("// Generated by scripts/generate-stage4c-furniture.py.\nexport const stage4cAssets = "+json.dumps(metas,ensure_ascii=False,separators=(",",":"))+";\nexport const stage4cParts = "+json.dumps(ART,ensure_ascii=False,separators=(",",":"))+";\n")
if __name__=="__main__":main()
