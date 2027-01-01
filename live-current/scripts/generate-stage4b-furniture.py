"""Original coastal office 4B assets. Python standard library only.
Run from live-current: python3 scripts/generate-stage4b-furniture.py
Geometry descriptors are also exported for matching build previews.
"""
import base64, gzip, hashlib, json, math, random, struct, zlib
from pathlib import Path
ROOT=Path(__file__).resolve().parents[1]
ART={}
MATERIALS={
 "wood": {"roughness":.82,"metallic":0,"texture":"wood"},
 "paint": {"roughness":.52,"metallic":.12},
 "fabric": {"roughness":.98,"metallic":0,"texture":"weave"},
 "screen": {"roughness":.30,"metallic":.05},
 "ceramic": {"roughness":.36,"metallic":0},
}
def box(a,x,y,z,w,h,d,color,r=.012,mat="wood"):
    a.append(["box",[x,y,z],[w,h,d],color,r,mat])
def ell(a,x,y,z,w,h,d,color,mat="paint"):
    a.append(["ell",[x,y,z],[w,h,d],color,0,mat])

# Desk faces +Z as the existing desk does. Surface remains 0.87 m.
a=[]
oak=0xc59b70; edge=0xe1be91; frame=0xa58c76; cream=0xefdcc2; sage=0xa0b69a; dark=0x605b53
box(a,0,.8275,0,2,.085,1,oak,.032)
box(a,0,.765,-.035,1.88,.045,.87,edge,.013)
for z in [-.36,.36]:
    box(a,-.83,.375,z,.105,.75,.105,frame,.019,"paint")
box(a,-.83,.17,0,.095,.09,.77,frame,.01,"paint")
box(a,-.12,.56,-.395,1.39,.29,.06,cream,.025)
# Storage pedestal on the right, with feet and drawer fronts; central knee space remains open.
for x in [.48,.88]:
    for z in [-.29,.27]:
        box(a,x,.045,z,.075,.09,.075,frame,.012,"paint")
box(a,.68,.405,-.015,.54,.62,.72,cream,.036)
for y,h in [(.225,.22),(.447,.205),(.626,.13)]:
    box(a,.68,y,.35,.48,h,.045,sage,.012,"paint")
    box(a,.68,y+.018,.384,.125,.032,.025,edge,.009)
# Monitor: stand, rounded housing, inset separate polished screen.
box(a,-.22,.887,-.234,.36,.034,.225,dark,.012,"paint")
box(a,-.22,1.0,-.28,.07,.21,.065,dark,.012,"paint")
box(a,-.22,1.225,-.28,.92,.55,.078,cream,.035,"paint")
box(a,-.22,1.235,-.233,.858,.48,.020,0x424b52,.016,"paint")
box(a,-.22,1.235,-.219,.812,.425,.009,0x9ec9dc,.012,"screen")
box(a,-.22,.979,-.223,.16,.014,.014,0x8b998b,.004,"paint")
# Keyboard, sculpted key rows, mouse and note book.
box(a,-.24,.891,.135,.64,.042,.215,0xece3cf,.014,"paint")
for row in range(4):
    z=.058+row*.045
    for col in range(10):
        box(a,-.508+col*.058,.919,z,.048,.013,.034,0xf9efdc,.005,"paint")
ell(a,.23,.907,.16,.105,.075,.16,0xd4dec8,"paint")
box(a,.23,.942,.16,.009,.007,.037,0x747b6d,.002,"paint")
box(a,.63,.887,-.08,.27,.034,.22,0xa6907d,.010)
box(a,.63,.909,-.08,.247,.012,.20,0xf7e7cb,.004)
box(a,.64,.925,-.08,.019,.02,.18,0x947452,.006)
ART["desk"]={"id":"coastal-executive-desk-v1","label":"海港行政書枱","w":2,"d":1,"surface":.87,"parts":a}

# Meeting table: no baked props, so players can attach desk props anywhere.
a=[]
box(a,0,.8,0,1.5,.09,1,oak,.04)
box(a,0,.742,0,1.37,.043,.87,edge,.012)
for z in [-.37,.37]:
    box(a,0,.686,z,1.16,.075,.075,frame,.014,"paint")
for x in [-.60,.60]:
    box(a,x,.686,0,.075,.075,.72,frame,.014,"paint")
    for z in [-.36,.36]:
        box(a,x,.35,z,.09,.70,.09,frame,.018,"paint")
        box(a,x,.025,z,.11,.05,.11,0x736455,.009,"paint")
# Small inlaid underside detail, keeps top clear and chair approach unobstructed.
for x in [-.58,.58]:
    box(a,x,.704,0,.055,.032,.76,edge,.008)
ART["table"]={"id":"coastal-meeting-table-v1","label":"海港木面會議枱","w":1.5,"d":1,"surface":.845,"parts":a}

# Sofa authored front +Z, assetLibrary rotates 180° as for old sofa.
# Two cushions centre x=±.475, top exactly .44; back stays behind anchors.
a=[]
linen=0xe5d4ba; upholstery=0xb7c3aa; accent=0xd1b49b
for x in [-.75,.75]:
    for z in [-.30,.30]:
        box(a,x,.065,z,.14,.13,.14,frame,.025)
box(a,0,.158,0,1.84,.105,.806,edge,.035)
box(a,0,.247,0,1.9,.20,.84,linen,.08,"fabric")
box(a,0,.53,-.321,1.86,.68,.25,linen,.12,"fabric")
for x in [-.475,.475]:
    box(a,x,.382,.067,.875,.116,.635,upholstery,.054,"fabric")
    box(a,x,.615,-.236,.86,.43,.205,upholstery,.085,"fabric")
    # low contrast seam at cushion's front edge; below sitting contact plane.
    box(a,x,.366,.375,.76,.021,.018,0xa2ad95,.009,"fabric")
for x in [-.822,.822]:
    box(a,x,.475,.014,.255,.43,.81,linen,.113,"fabric")
    box(a,x,.696,.025,.21,.045,.65,edge,.021)
# Small decorative side bolsters deliberately outside both seat contacts.
for x in [-.70,.70]:
    box(a,x,.615,-.1,.165,.22,.20,accent,.069,"fabric")
ART["sofa"]={"id":"coastal-lounge-sofa-v1","label":"海港雙人梳化","w":2.5,"d":1,"seat":.44,"front":1,"parts":a}

def lin(v):
    v=v/255
    return v/12.92 if v<=.04045 else ((v+.055)/1.055)**2.4

def geometry(parts,mat):
    P=[]; N=[]; C=[]; U=[]; I=[]
    def add(p,n,c,uv):
        P.extend(p);N.extend(n);C.extend(c);U.extend(uv)
    for shape,center,size,color,r,pm in parts:
        if pm!=mat: continue
        h=[x/2 for x in size]; c=[lin((color>>k)&255) for k in (16,8,0)]
        if shape=="box":
            r=min(r,min(h)*.9)
            # Extra bevel segments only on larger pieces. Rounded corners
            # are projected onto the sphere around the inner cuboid.
            seg=3 if r>=.045 else 2 if r>=.016 else 1
            def coords(t):
                return [-t+r*i/seg for i in range(seg+1)]+[t-r+r*i/seg for i in range(seg+1)]
            for ax in range(3):
                u=(ax+1)%3;v=(ax+2)%3; us=coords(h[u]);vs=coords(h[v]); nx=len(us);ny=len(vs)
                for sign in [-1,1]:
                    base=len(P)//3
                    for pv in vs:
                        for pu in us:
                            p=[0.]*3;p[ax]=sign*h[ax];p[u]=pu;p[v]=pv
                            inner=[max(-h[k]+r,min(h[k]-r,p[k])) for k in range(3)]
                            n=[p[k]-inner[k] for k in range(3)]; nl=math.sqrt(sum(t*t for t in n))
                            n=[t/nl for t in n]; pos=[center[k]+inner[k]+n[k]*r for k in range(3)]
                            # Fine roughness maps tile in approximate metres.
                            add(pos,n,c,[pu/.32,pv/.32])
                    for j in range(ny-1):
                        for k in range(nx-1):
                            b=base+j*nx+k; q=b+nx
                            I.extend([b,b+1,q+1,b,q+1,q] if sign>0 else [b,q+1,b+1,b,q,q+1])
        else:
            base=len(P)//3;nx=14;ny=8
            for j in range(ny+1):
                th=math.pi*j/ny
                for k in range(nx+1):
                    ph=math.tau*k/nx; p=[math.sin(th)*math.cos(ph),math.cos(th),math.sin(th)*math.sin(ph)]
                    n=[p[t]/h[t] for t in range(3)];nl=math.sqrt(sum(t*t for t in n))
                    add([center[t]+p[t]*h[t] for t in range(3)],[t/nl for t in n],c,[k/nx,j/ny])
            for j in range(ny):
                for k in range(nx):
                    b=base+j*(nx+1)+k;q=b+nx+1
                    if j:I.extend([b,b+1,q])
                    if j<ny-1:I.extend([b+1,q+1,q])
    return P,N,C,U,I

def rough_png(kind):
    """Tiny repeating roughness-only map: G=roughness, B=metalness=0."""
    rng=random.Random(451 if kind=="wood" else 452); n=64; rows=[]
    for y in range(n):
        row=bytearray([0])
        for x in range(n):
            if kind=="wood":
                g=210+13*math.sin(math.tau*(4*x/n+.18*math.sin(math.tau*y/n)))+rng.randint(-6,6)
            else:
                g=230+9*math.sin(math.tau*x/4)*math.sin(math.tau*y/4)+rng.randint(-5,5)
            row.extend([255,max(0,min(255,int(g))),0,255])
        rows.append(row)
    def chunk(k,v):return struct.pack(">I",len(v))+k+v+struct.pack(">I",zlib.crc32(k+v)&0xffffffff)
    return b"\x89PNG\r\n\x1a\n"+chunk(b"IHDR",struct.pack(">IIBBBBB",n,n,8,6,0,0,0))+chunk(b"IDAT",zlib.compress(b"".join(rows),9))+chunk(b"IEND",b"")

def glb(parts):
    doc={"asset":{"version":"2.0","generator":"3d-office coastal 4B"},"scene":0,"scenes":[{"nodes":[0]}],"nodes":[{"mesh":0}],"meshes":[{"primitives":[]}],"materials":[],"bufferViews":[],"accessors":[],"buffers":[{}]}
    binary=bytearray(); allpos=[]; tris=0
    def view(data,target=None):
        i=len(doc["bufferViews"]); v={"buffer":0,"byteOffset":len(binary),"byteLength":len(data)}
        if target:v["target"]=target
        doc["bufferViews"].append(v);binary.extend(data);binary.extend(b"\0"*(-len(binary)%4));return i
    def accessor(values,fmt,typ,ctype,target):
        i=len(doc["accessors"]); count=len(values)//({"VEC3":3,"VEC2":2,"SCALAR":1}[typ])
        a={"bufferView":view(struct.pack("<"+str(len(values))+fmt,*values),target),"componentType":ctype,"count":count,"type":typ}
        if target==34962 and typ=="VEC3" and i%5==0:
            a.update(min=[min(values[k::3]) for k in range(3)],max=[max(values[k::3]) for k in range(3)])
        doc["accessors"].append(a);return i
    for mat,settings in MATERIALS.items():
        P,N,C,U,I=geometry(parts,mat)
        if not P:continue
        allpos.extend(P); tris+=len(I)//3; assert max(I)<65536
        attrs={}
        for name,values,ty in [("POSITION",P,"VEC3"),("NORMAL",N,"VEC3"),("COLOR_0",C,"VEC3"),("TEXCOORD_0",U,"VEC2")]:
            attrs[name]=accessor(values,"f",ty,5126,34962)
        idx=accessor(I,"H","SCALAR",5123,34963)
        pbr={"baseColorFactor":[1,1,1,1],"metallicFactor":settings["metallic"],"roughnessFactor":settings["roughness"]}
        if "texture" in settings:
            if "samplers" not in doc:doc.update(samplers=[{"magFilter":9729,"minFilter":9987,"wrapS":10497,"wrapT":10497}],images=[],textures=[])
            image=len(doc["images"]);doc["images"].append({"bufferView":view(rough_png(settings["texture"])),"mimeType":"image/png"})
            tex=len(doc["textures"]);doc["textures"].append({"sampler":0,"source":image})
            pbr["roughnessFactor"]=1;pbr["metallicFactor"]=0;pbr["metallicRoughnessTexture"]={"index":tex}
        mi=len(doc["materials"]);doc["materials"].append({"name":"CoastalDisplay" if mat=="screen" else mat,"pbrMetallicRoughness":pbr})
        doc["meshes"][0]["primitives"].append({"attributes":attrs,"indices":idx,"material":mi})
    doc["buffers"][0]["byteLength"]=len(binary)
    j=json.dumps(doc,separators=(",",":")).encode();j+=b" "*(-len(j)%4)
    raw=struct.pack("<4sII",b"glTF",2,12+8+len(j)+8+len(binary))+struct.pack("<I4s",len(j),b"JSON")+j+struct.pack("<I4s",len(binary),b"BIN\0")+binary
    bounds=[[min(allpos[k::3]) for k in range(3)],[max(allpos[k::3]) for k in range(3)]]
    return raw,bounds,tris,len(doc["materials"])

def main():
    metas=[]
    for kind,spec in ART.items():
        raw,bounds,tris,materials=glb(spec["parts"])
        assert abs(bounds[0][1])<1e-6 and bounds[1][0]-bounds[0][0]<=spec["w"]+.001 and bounds[1][2]-bounds[0][2]<=spec["d"]+.001
        assert tris<17000 and materials<=4
        m=dict(id=spec["id"],kind=kind,label=spec["label"],w=spec["w"],d=spec["d"],seatTop=spec.get("seat"),sha256=hashlib.sha256(raw).hexdigest(),bytes=len(raw),variant=None,instanced=False,color=None,always=True)
        metas.append(m)
        payload={"bytes":len(raw),"chunk":base64.b64encode(gzip.compress(raw,mtime=0)).decode()}
        (ROOT/"server/src/assets/furniture"/f"{spec['id']}.ts").write_text("export const payload = "+json.dumps(payload,separators=(",",":"))+";\n")
        out=ROOT/"assets/stage4b";out.mkdir(parents=True,exist_ok=True);(out/f"{spec['id']}.glb").write_bytes(raw)
        print(spec["id"],len(raw),"bytes",tris,"triangles",materials,"materials",bounds)
    (ROOT/"client/src/office/stage4bFurnitureData.js").write_text("// Generated by scripts/generate-stage4b-furniture.py.\nexport const stage4bAssets = "+json.dumps(metas,ensure_ascii=False,separators=(",",":"))+";\nexport const stage4bParts = "+json.dumps(ART,ensure_ascii=False,separators=(",",":"))+";\n")
if __name__=="__main__":main()
