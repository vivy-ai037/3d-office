"""Offline regression for 4C GLBs: payloads, materials, bounds and contact points."""
import base64,gzip,hashlib,json,math,re,struct
from pathlib import Path
root=Path(__file__).resolve().parents[1]
data=(root/'client/src/office/stage4cFurnitureData.js').read_text()
catalog=json.loads(re.search(r'export const stage4cAssets = (.*);',data)[1])
specs=json.loads(re.search(r'export const stage4cParts = (.*);',data)[1])
server=json.loads(re.search(r'furnitureCatalog = (.*?) as const;',(root/'server/src/assets/furniture.ts').read_text())[1])
assert len(catalog)==7
for a in catalog:
    name=a['id']; kind=a['kind']; raw=(root/'assets/stage4c'/f'{name}.glb').read_bytes()
    payload=json.loads((root/'server/src/assets/furniture'/f'{name}.ts').read_text().split(' = ',1)[1].strip().rstrip(';'))
    assert len(raw)==payload['bytes']==a['bytes'] and hashlib.sha256(raw).hexdigest()==a['sha256']
    assert gzip.decompress(base64.b64decode(payload['chunk']))==raw
    assert a in server and sum(v['kind']==kind for v in server)==1
    assert struct.unpack_from('<4sII',raw)==(b'glTF',2,len(raw))
    n,typ=struct.unpack_from('<I4s',raw,12); assert typ==b'JSON'
    j=json.loads(raw[20:20+n]);bn,bt=struct.unpack_from('<I4s',raw,20+n); binary=raw[28+n:]
    assert bt==b'BIN\0' and bn==len(binary)==j['buffers'][0]['byteLength']
    assert len(j['meshes'])==1 and not j.get('animations') and 1<=len(j['materials'])<=4
    for im in j.get('images',[]):
        v=j['bufferViews'][im['bufferView']];assert im['mimeType']=='image/png' and binary[v['byteOffset']:v['byteOffset']+8]==b'\x89PNG\r\n\x1a\n'
    if kind in ('counter','coffee_machine','microwave','snack_rack','armchair'):
        assert any(m['pbrMetallicRoughness'].get('metallicRoughnessTexture') for m in j['materials'])
    def get(i,fmt,ch):
        ac=j['accessors'][i];v=j['bufferViews'][ac['bufferView']]
        vals=struct.unpack_from('<'+str(ac['count']*ch)+fmt,binary,v['byteOffset'])
        return [vals[k:k+ch] for k in range(0,len(vals),ch)] if ch>1 else vals
    allps=[]; tris=[]; total=0
    for p in j['meshes'][0]['primitives']:
        at=p['attributes'];ps=get(at['POSITION'],'f',3);ns=get(at['NORMAL'],'f',3);cs=get(at['COLOR_0'],'f',3);uv=get(at['TEXCOORD_0'],'f',2);idx=get(p['indices'],'H',1)
        assert len(ps)==len(ns)==len(cs)==len(uv) and max(idx)<len(ps)
        assert all(math.isfinite(x) for v in ps+uv for x in v)
        assert all(abs(sum(x*x for x in v)-1)<.001 for v in ns)
        assert all(0<=x<=1 for v in cs for x in v)
        allps+=ps;total+=len(idx)//3
        for i in range(0,len(idx),3):
            k,l,m=idx[i:i+3];v0,v1,v2=ps[k],ps[l],ps[m]
            u=[v1[d]-v0[d] for d in range(3)];v=[v2[d]-v0[d] for d in range(3)]
            cross=[u[(d+1)%3]*v[(d+2)%3]-u[(d+2)%3]*v[(d+1)%3] for d in range(3)]
            if sum(x*x for x in cross)<1e-18:continue
            normal=[ns[k][d]+ns[l][d]+ns[m][d] for d in range(3)]
            assert sum(x*y for x,y in zip(cross,normal))>0
            if cross[1]>1e-10:tris.append((v0,v1,v2))
    lo=[min(p[k] for p in allps) for k in range(3)];hi=[max(p[k] for p in allps) for k in range(3)]
    assert abs(lo[1])<.001 and hi[0]-lo[0]<=a['w']+.001 and hi[2]-lo[2]<=a['d']+.001
    assert total<17000
    def hits(x,z):
        out=[]
        for p,q,r in tris:
            x1,z1=q[0]-p[0],q[2]-p[2];x2,z2=r[0]-p[0],r[2]-p[2];dx,dz=x-p[0],z-p[2]
            den=x1*z2-z1*x2
            if abs(den)<1e-12:continue
            u=(dx*z2-dz*x2)/den;v=(x1*dz-z1*dx)/den
            if u>=-1e-6 and v>=-1e-6 and u+v<=1+1e-6:out.append(p[1]+u*(q[1]-p[1])+v*(r[1]-p[1]))
        return out
    if kind=='counter':
        for x,z in [(0,0),(-.5,.3)]:assert abs(max(hits(x,z))-1.04)<.001
    if kind=='fridge':assert abs(max(hits(0,0))-1.9)<.001
    if kind=='armchair':
        assert a['seatTop']==.63
        assert abs(max(hits(0,-.04))-.63)<.001
        assert max(hits(0,.345))>1
    print(name,len(raw),'bytes',total,'triangles',len(j['materials']),'PBR materials: OK')
scene=(root/'client/src/office/scene.ts').read_text()
for snippet in ["registerLampFixture(g,0,1.8,0,{kind:'lamp',itemId:item.id", "registerLampFixture(g,0,2.5,0,{kind:'pendant_light',itemId:item.id", "shadeEmissive:0.95,intensity:20,distance:10,glowScale:1.7", "intensity:26,distance:11,glowScale:1.8"]:
    assert snippet in scene
assert not any(a['kind'] in ('lamp','pendant_light') for a in catalog)
print('Phase 4C contact surfaces, orientation, payloads and lamp contracts passed.')
