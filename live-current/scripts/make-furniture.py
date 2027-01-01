"""Generate original compact GLBs with metre units and PBR material colours."""
import json, struct, pathlib, gzip, base64, math, hashlib, argparse
parser=argparse.ArgumentParser(description="Historical R3 furniture generator (isolated output only).")
parser.add_argument("--output",required=True,help="New empty output directory outside the repository")
root=pathlib.Path(parser.parse_args().output).resolve()
repo=pathlib.Path(__file__).resolve().parents[1]
if root == repo or repo in root.parents or root in repo.parents:
    parser.error("Choose a new directory outside the live repository")
if root.exists() and any(root.iterdir()):
    parser.error("Output directory must be empty")

out=root/'client/src/assets/furniture'
server=root/'server/src/assets/furniture'
out.mkdir(parents=True,exist_ok=True);server.mkdir(parents=True,exist_ok=True)
models=[]
def write(id,kind,label,w,d,parts,seat=None):
    data=bytearray();views=[];access=[];mats=[];prims=[]
    def accessor(values,typ,n,component=5126):
        while len(data)%4:data.append(0)
        start=len(data);flat=[x for v in values for x in v]
        data.extend(struct.pack('<'+'f'*len(flat),*flat))
        views.append(dict(buffer=0,byteOffset=start,byteLength=len(data)-start,target=34962))
        a=dict(bufferView=len(views)-1,componentType=component,count=len(values),type=typ)
        if n==3 and typ=='VEC3':
            a.update(min=[min(v[i] for v in values) for i in range(3)],max=[max(v[i] for v in values) for i in range(3)])
        access.append(a);return len(access)-1
    # Per colour one primitive, each box has face normals and CCW winding.
    bins={}
    for centre,size,color,rough,metal in parts:
        pos,norm=bins.setdefault((color,rough,metal),([],[]))
        for axis in range(3):
            for sign in (-1,1):
                u=(axis+1)%3;v=(axis+2)%3
                corners=[(-1,-1),(1,-1),(1,1),(-1,1)]
                order=[0,1,2,0,2,3] if sign==1 else [0,2,1,0,3,2]
                for k in order:
                    co=list(centre);co[axis]+=sign*size[axis]/2
                    co[u]+=corners[k][0]*size[u]/2;co[v]+=corners[k][1]*size[v]/2
                    no=[0,0,0];no[axis]=sign;pos.append(co);norm.append(no)
    for (color,rough,metal),(p,n) in bins.items():
        def linear(x):return x/12.92 if x<=.04045 else ((x+.055)/1.055)**2.4
        rgb=[linear(int(color[i:i+2],16)/255) for i in (0,2,4)]
        mats.append(dict(name=color,pbrMetallicRoughness=dict(baseColorFactor=rgb+[1],roughnessFactor=rough,metallicFactor=metal)))
        prims.append(dict(attributes=dict(POSITION=accessor(p,'VEC3',3),NORMAL=accessor(n,'VEC3',3)),material=len(mats)-1))
    g=dict(asset=dict(version='2.0',generator='3D Office original furniture'),scene=0,scenes=[dict(nodes=[0])],nodes=[dict(mesh=0)],meshes=[dict(primitives=prims)],materials=mats,buffers=[dict(byteLength=len(data))],bufferViews=views,accessors=access)
    j=json.dumps(g,separators=(',',':')).encode();j+=b' '*(-len(j)%4)
    blob=struct.pack('<4sII',b'glTF',2,12+8+len(j)+8+len(data))+struct.pack('<I4s',len(j),b'JSON')+j+struct.pack('<I4s',len(data),b'BIN\0')+data
    (out/(id+'.glb')).write_bytes(blob)
    payload=dict(bytes=len(blob),chunk=base64.b64encode(gzip.compress(blob,mtime=0)).decode())
    (server/(id+'.ts')).write_text('export const payload = '+json.dumps(payload,separators=(',',':'))+';\n')
    models.append(dict(id=id,kind=kind,label=label,w=w,d=d,seatTop=seat,sha256=hashlib.sha256(blob).hexdigest(),bytes=len(blob)))
def p(x,y,z,w,h,d,c,r=.8,m=0):return ((x,y,z),(w,h,d),c,r,m)
# Chair: seat at 0.57m, face -Z; meeting-chair labels keep the procedural model.
chair=[p(0,.475,-.05,.66,.07,.62,'394a4d'),p(0,.53,-.05,.66,.08,.62,'278d83'),p(0,.98,.33,.60,.76,.12,'278d83'),p(0,.8,.255,.42,.18,.035,'86c7ba'),p(0,.27,-.05,.10,.39,.10,'899ca4',.3,.7)]
for s in [-1,1]:
    chair += [p(s*.36,.68,0,.045,.25,.045,'899ca4',.35,.7),p(s*.36,.81,0,.09,.045,.4,'394a4d'),p(s*.18,.035,-.05,.43,.07,.10,'394a4d')]
chair += [p(0,.035,-.05,.10,.07,.76,'394a4d')]
write('chair-teal','chair','流線辦公椅',1,1,chair,.57)
sofa=[p(0,.40,0,2.5,.52,.94,'386f65'),p(0,1.06,.35,2.5,.72,.24,'386f65')]
for x in [-.48,.48]:
    sofa += [p(x,.72,-.08,.92,.20,.62,'85c5ac'),p(x,1.08,.22,.92,.44,.15,'6aaa91')]
for s in [-1,1]:
    sofa += [p(s*1.075,.81,0,.35,.44,.92,'386f65'),p(s*1.075,1.065,-.03,.35,.07,.8,'85c5ac')]
    for z in [-.31,.31]:sofa.append(p(s*1.0,.08,z,.14,.16,.14,'805735'))
write('sofa-sage','sofa','青綠雙人梳化',2.5,1,sofa,.82)
table=[p(0,.80,0,1.5,.09,1,'986d49',.45),p(0,.72,0,1.32,.08,.84,'795236')]
for x in [-.59,.59]:
    for z in [-.34,.34]:table.append(p(x,.36,z,.09,.72,.09,'394a4d',.45,.5))
write('table-oak','table','木面會議枱',1.5,1,table)
imports=''.join(f"import {{payload as p{i}}} from './furniture/{m['id']}';\n" for i,m in enumerate(models))
(server.parent/'furniture.ts').write_text(imports+'export const furnitureCatalog = '+json.dumps(models,ensure_ascii=False,separators=(',',':'))+' as const;\nexport const furniturePayloads = {'+','.join(f"'{m['id']}':p{i}" for i,m in enumerate(models))+'};\n')
