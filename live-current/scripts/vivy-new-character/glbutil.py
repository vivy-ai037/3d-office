import struct,json
import numpy as np
def read_glb(path):
 d=open(path,'rb').read(); clen,=struct.unpack('<I',d[12:16]); g=json.loads(d[20:20+clen])
 off=20+clen; blen,=struct.unpack('<I',d[off:off+4]); buf=d[off+8:off+8+blen]
 return g,buf
def acc(g,buf,i):
 a=g['accessors'][i]; bv=g['bufferViews'][a['bufferView']]
 dt={5125:np.uint32,5123:np.uint16,5126:np.float32,5121:np.uint8,5122:np.int16}[a['componentType']]
 n={'SCALAR':1,'VEC2':2,'VEC3':3,'VEC4':4}[a['type']]
 stride=bv.get('byteStride')
 if stride:
  raw=np.frombuffer(buf,dtype=np.uint8,offset=bv.get('byteOffset',0)+a.get('byteOffset',0),count=stride*(a['count']-1)+np.dtype(dt).itemsize*n)
  raw=np.lib.stride_tricks.as_strided(raw,shape=(a['count'],np.dtype(dt).itemsize*n),strides=(stride,1))
  return np.ascontiguousarray(raw).view(dt).reshape(-1,n)
 return np.frombuffer(buf,dtype=dt,count=a['count']*n,offset=bv.get('byteOffset',0)+a.get('byteOffset',0)).reshape(-1,n)
