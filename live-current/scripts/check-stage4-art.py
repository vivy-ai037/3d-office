"""Offline regression: GLBs, transport metadata, normals and footprint."""
import base64,gzip,hashlib,json,math,re,struct
from pathlib import Path
root=Path(__file__).resolve().parents[1]
client=(root/'client/src/office/stage4FurnitureData.js').read_text()
metas=json.loads(re.search(r'export const stage4Assets = (.*);',client)[1])
server=(root/'server/src/assets/furniture.ts').read_text()
server_metas=json.loads(re.search(r'export const furnitureCatalog = (.*) as const;',server)[1])
for a in metas:
    name=a['id']; glb=(root/'assets/stage4'/f'{name}.glb').read_bytes()
    payload=json.loads((root/'server/src/assets/furniture'/f'{name}.ts').read_text().split(' = ',1)[1].strip().rstrip(';'))
    assert gzip.decompress(base64.b64decode(payload['chunk']))==glb
    assert len(glb)==payload['bytes']==a['bytes'] and hashlib.sha256(glb).hexdigest()==a['sha256']
    assert a in server_metas
    assert struct.unpack_from('<4sII',glb)==(b'glTF',2,len(glb))
    n,typ=struct.unpack_from('<I4s',glb,12); assert typ==b'JSON'
    j=json.loads(glb[20:20+n]); bn,bt=struct.unpack_from('<I4s',glb,20+n); assert bt==b'BIN\0' and bn==j['buffers'][0]['byteLength']
    binary=glb[28+n:]; assert len(binary)==bn
    assert len(j['meshes'])==len(j['materials'])==1 and len(j['meshes'][0]['primitives'])==1 and not j.get('animations')
    def get(i,fmt,ch):
        ac=j['accessors'][i]; view=j['bufferViews'][ac['bufferView']]
        raw=struct.unpack_from('<'+str(ac['count']*ch)+fmt,binary,view['byteOffset'])
        return [raw[k:k+ch] for k in range(0,len(raw),ch)] if ch>1 else raw
    ps,ns,cs,idx=get(0,'f',3),get(1,'f',3),get(2,'f',3),get(3,'H',1)
    assert all(math.isfinite(v) for p in ps for v in p)
    assert all(-.0001<=c<=1.0001 for p in cs for c in p)
    assert len(ps)==len(ns)==len(cs) and max(idx)<len(ps)
    assert all(abs(sum(c*c for c in p)-1)<.001 for p in ns)
    lo=[min(p[k] for p in ps) for k in range(3)]; hi=[max(p[k] for p in ps) for k in range(3)]
    assert abs(lo[1])<.001 and abs(lo[0]+hi[0])<.001 and abs(lo[2]+hi[2])<.001
    assert hi[0]-lo[0]<=a['w']+.001 and hi[2]-lo[2]<=a['d']+.001
    if a['kind']=='bookshelf': assert abs(hi[1]-2)<.001
    for i in range(0,len(idx),3):
        k,l,m=idx[i:i+3]; p,q,r=ps[k],ps[l],ps[m]
        u=[q[d]-p[d] for d in range(3)]; v=[r[d]-p[d] for d in range(3)]
        cross=[u[(d+1)%3]*v[(d+2)%3]-u[(d+2)%3]*v[(d+1)%3] for d in range(3)]
        if sum(x*x for x in cross)<1e-18: continue
        norm=[ns[k][d]+ns[l][d]+ns[m][d] for d in range(3)]
        assert sum(x*y for x,y in zip(cross,norm))>0,(name,i)
    print(name,len(glb),'bytes',len(idx)//3,'triangles: OK')
print('Phase 4 GLB checks passed.')
