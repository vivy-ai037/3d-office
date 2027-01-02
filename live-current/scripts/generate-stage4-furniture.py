"""Original coastal office furniture, reproducible offline with Python stdlib.
Run from live-current: python3 scripts/generate-stage4-furniture.py
Outputs one static, vertex-coloured, indexed GLB per design and runtime payload.
"""
import base64, gzip, hashlib, json, math, struct
from pathlib import Path
ROOT = Path(__file__).resolve().parents[1]
ART = {}
def box(a, x,y,z,w,h,d,c,r=.012):
    a.append(['box', [x,y,z], [w,h,d], c, r])
def ell(a,x,y,z,w,h,d,c):
    a.append(['ell', [x,y,z], [w,h,d], c, 0])

a=[]
wood=0xba8a5c; edge=0xd5ac7b; backing=0x967453; sage=0x86a98c
box(a,0,.06,0,1.44,.12,.46,wood)
for x in [-.705,.705]: box(a,x,1.02,0,.09,1.96,.5,edge,.022)
box(a,0,1.02,-.222,1.32,1.84,.056,backing)
box(a,0,1.95,0,1.5,.10,.5,edge,.024)
for y in [.44,.91,1.39]: box(a,0,y,0,1.33,.065,.46,edge)
for x in [-.335,.335]:
    box(a,x,.245,.19,.65,.32,.075,sage,.016)
    box(a,x+(.21 if x<0 else -.21),.255,.234,.09,.035,.026,0xd7ad72,.008)
cols=[0xd0b68b,0x8dab99,0xbb846a,0xf0d4a2,0x9bafc3,0xe5d6bd]
for row,y in enumerate([.475,.945,1.425]):
    x=-.61
    for j in range(6 if row==1 else 8):
        w=.093+((j*3+row)%4)*.013; h=.23+((j*5+row)%5)*.03
        box(a,x+w/2,y+h/2,.025,w,h,.31,cols[(j+row*2)%len(cols)],.008)
        box(a,x+w/2,y+h*.72,.183,w*.72,.014,.008,0xf1e1bd,.002)
        x+=w+.013
    if row==1:
        for j in range(3): box(a,.39,y+.025+j*.049,.026,.38,.046,.27,cols[(j+2)%6],.008)
    if row==0:
        box(a,.48,y+.11,.025,.25,.22,.27,0xbfa58a,.015)
        box(a,.48,y+.15,.165,.12,.036,.015,0xe4d5b4,.003)
ART['bookshelf']={'id':'coastal-bookshelf-v1','label':'海港收納書架','w':1.5,'d':.5,'parts':a}
a=[]
box(a,0,.045,0,1.92,.09,.92,0xb38b6b,.025)
box(a,0,.17,0,2,.25,1,0xc6a27e,.04)
box(a,0,.298,0,1.82,.055,.82,0x745d42,.014)
for z in [-.455,.455]: box(a,0,.30,z,1.98,.09,.09,0xe0bb87,.018)
for x in [-.955,.955]: box(a,x,.30,0,.09,.09,.82,0xe0bb87,.018)
for j in range(7):
    x=-.73+j*.242; z=(-1 if j%2 else 1)*.21
    h=.19+(j%3)*.065; y=.32+h
    ell(a,x,.36+h/2,z,.034,h+.08,.034,0x588459)
    for sign in [-1,1]:
        ell(a,x+sign*.068,.38+h*.22,z,.145,.065,.07,0x82aa64)
    for k in range(5):
        t=k*math.tau/5
        ell(a,x+math.cos(t)*.058,y,z+math.sin(t)*.058,.095,.054,.095,[0xf1b8bc,0xf2cc77,0xf3ede0,0xc8abd1][j%4])
    ell(a,x,y+.027,z,.072,.045,.072,0xe6ac57)
ART['flowerbed']={'id':'coastal-flowerbed-v1','label':'海港小花圃','w':2,'d':1,'parts':a}

def linear(c):
    v=c/255
    return v/12.92 if v<=.04045 else ((v+.055)/1.055)**2.4
def mesh(parts):
    P=[]; N=[]; C=[]; I=[]
    def vertex(p,n,c):
        P.extend(p); N.extend(n); C.extend(c)
        return len(P)//3-1
    for shape,center,size,col,r in parts:
        c=[linear((col>>shift)&255) for shift in (16,8,0)]
        h=[x/2 for x in size]
        if shape=='box':
            r=min(r,min(h)*.8)
            for axis in range(3):
                u=(axis+1)%3; v=(axis+2)%3
                for sign in [-1,1]:
                    base=len(P)//3
                    for iy in range(4):
                        for ix in range(4):
                            p=[0.0]*3; p[axis]=sign*h[axis]
                            p[u]=[-h[u],-h[u]+r,h[u]-r,h[u]][ix]
                            p[v]=[-h[v],-h[v]+r,h[v]-r,h[v]][iy]
                            inner=[max(-h[k]+r,min(h[k]-r,p[k])) for k in range(3)]
                            n=[p[k]-inner[k] for k in range(3)]
                            l=math.sqrt(sum(nk*nk for nk in n)); n=[nk/l for nk in n]
                            vertex([center[k]+inner[k]+n[k]*r for k in range(3)],n,c)
                    for iy in range(3):
                        for ix in range(3):
                            b=base+iy*4+ix
                            tris=[b,b+1,b+5,b,b+5,b+4]
                            if sign<0: tris=[tris[0],tris[2],tris[1],tris[3],tris[5],tris[4]]
                            I.extend(tris)
        else:
            # UV ellipsoid, outward normals, 10x6 segments.
            base=len(P)//3; nx=10; ny=6
            for j in range(ny+1):
                theta=math.pi*j/ny
                for k in range(nx+1):
                    phi=math.tau*k/nx
                    p=[math.sin(theta)*math.cos(phi),math.cos(theta),math.sin(theta)*math.sin(phi)]
                    n=[p[i]/h[i] for i in range(3)]; l=math.sqrt(sum(v*v for v in n))
                    vertex([center[i]+p[i]*h[i] for i in range(3)],[v/l for v in n],c)
            for j in range(ny):
                for k in range(nx):
                    b=base+j*(nx+1)+k; q=b+nx+1
                    if j: I.extend([b,b+1,q])
                    if j<ny-1: I.extend([b+1,q+1,q])
    return P,N,C,I

def glb(parts):
    P,N,C,I=mesh(parts)
    bounds=[[min(P[k::3]) for k in range(3)],[max(P[k::3]) for k in range(3)]]
    data=[]; views=[]; access=[]; offset=0
    for values,fmt,typ,ctype,target in [(P,'f','VEC3',5126,34962),(N,'f','VEC3',5126,34962),(C,'f','VEC3',5126,34962),(I,'H','SCALAR',5123,34963)]:
        b=struct.pack('<'+str(len(values))+fmt,*values)
        views.append({'buffer':0,'byteOffset':offset,'byteLength':len(b),'target':target})
        acc={'bufferView':len(views)-1,'componentType':ctype,'count':len(values)//(3 if typ=='VEC3' else 1),'type':typ}
        if len(access)==0: acc.update(min=bounds[0],max=bounds[1])
        access.append(acc); b+=b'\0'*(-len(b)%4); data.append(b); offset+=len(b)
    doc={'asset':{'version':'2.0','generator':'3d-office coastal art'},'scene':0,'scenes':[{'nodes':[0]}],'nodes':[{'mesh':0}],
         'meshes':[{'primitives':[{'attributes':{'POSITION':0,'NORMAL':1,'COLOR_0':2},'indices':3,'material':0}]}],
         'materials':[{'pbrMetallicRoughness':{'baseColorFactor':[1,1,1,1],'metallicFactor':0,'roughnessFactor':.78}}],
         'buffers':[{'byteLength':offset}],'bufferViews':views,'accessors':access}
    j=json.dumps(doc,separators=(',',':')).encode(); j+=b' '*(-len(j)%4); binary=b''.join(data)
    out=struct.pack('<4sII',b'glTF',2,12+8+len(j)+8+len(binary))+struct.pack('<I4s',len(j),b'JSON')+j+struct.pack('<I4s',len(binary),b'BIN\0')+binary
    return out,bounds,len(I)//3

def main():
    catalogue=[]
    for kind,spec in ART.items():
        raw,bounds,tris=glb(spec['parts'])
        assert abs(bounds[0][1])<1e-6 and bounds[1][0]-bounds[0][0]<=spec['w']+.00001 and bounds[1][2]-bounds[0][2]<=spec['d']+.00001
        assert tris<12000
        meta=dict(id=spec['id'],kind=kind,label=spec['label'],w=spec['w'],d=spec['d'],seatTop=None,sha256=hashlib.sha256(raw).hexdigest(),bytes=len(raw),variant=None,instanced=False,color=None,always=True)
        catalogue.append(meta)
        payload={'bytes':len(raw),'chunk':base64.b64encode(gzip.compress(raw,mtime=0)).decode()}
        (ROOT/'server/src/assets/furniture'/f"{spec['id']}.ts").write_text('export const payload = '+json.dumps(payload,separators=(',',':'))+';\n')
        out=ROOT/'assets/stage4'; out.mkdir(parents=True,exist_ok=True)
        (out/f"{spec['id']}.glb").write_bytes(raw)
        print(spec['id'],len(raw),'bytes',tris,'triangles',bounds)
    (ROOT/'client/src/office/stage4FurnitureData.js').write_text('// Generated by scripts/generate-stage4-furniture.py; edit the generator.\nexport const stage4Assets = '+json.dumps(catalogue,ensure_ascii=False,separators=(',',':'))+';\nexport const stage4Parts = '+json.dumps(ART,ensure_ascii=False,separators=(',',':'))+';\n')
if __name__=='__main__': main()
