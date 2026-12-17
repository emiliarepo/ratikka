"""Generate candidate deltas without modifying live or copied city archives."""
import numpy as np,shapely
from base64 import b64decode
from hashlib import sha256
from pathlib import Path
import argparse,math,json,gzip,rasterio
import laspy
from scipy.spatial import cKDTree

parser=argparse.ArgumentParser(description=__doc__)
parser.add_argument("city",type=Path)
parser.add_argument("terrain",type=Path)
parser.add_argument("lidar",type=Path)
parser.add_argument("output",type=Path)
args=parser.parse_args()

root=args.city
data=json.load(gzip.open(root/'metro-east-preview.rc'))
file=args.terrain
source=rasterio.open(file)
PACK='7ce1eb8d8147b5ef4843a95297652e5a001216a3b93fa2cd3b06ec88557c8a54'
CITY='8e7505b4fc7f6c947dd0cfe675021f831aa3c503f678217f23e0c9689bc880e1'
with file.open('rb') as f:
 from hashlib import file_digest
 terrain=file_digest(f,'sha256').hexdigest()
with args.lidar.open('rb') as f:
 cloud=file_digest(f,'sha256').hexdigest()
assert cloud=='1234ccd12e5aeeabb6941f3e6170f9188af631c1546f72336273d5dae14c9708'
# Open-level contacts at the measured oblique mouths. The upper paved
# returns remain actual road. A raster cannot express both surfaces.
lowReturns=[]
with laspy.open(args.lidar) as f:
 for q in f.chunk_iterator(600000):
  x=np.asarray(q.x)-25497000;z=6673000-np.asarray(q.y)
  bucket=(7150<x)&(x<7171)&(-4427<z)&(z<-4391)
  if bucket.any():
   lowReturns.append(np.c_[x[bucket],z[bucket],np.asarray(q.z)[bucket],np.asarray(q.classification)[bucket]])
lidar=np.vstack(lowReturns)
tree=cKDTree(lidar[:,:2])
fused=set()
assert source.crs.to_epsg()==3879 and source.res==(1,1),'must be the georeferenced metre source'
assert terrain=='ec1eb610ff4e44283fa6fc3fbebcf199217a820b7616ae2b768683d0644c06d5'
assert sha256((root/'metro-east-preview.rc').read_bytes()).hexdigest()==PACK
assert sha256((root/'city.json').read_bytes()).hexdigest()==CITY
keys=['37_-24','37_-23','36_-23','36_-24']
tiles={}
for key in keys:
 f=root/f'tiles/{key}.rc';raw=f.read_bytes();d=json.loads(gzip.decompress(raw))
 values=np.frombuffer(b64decode(d['h']),dtype='<i2').reshape((193,193))
 tiles[key]={'source':sha256(raw).hexdigest(),'i':d['i'],'k':d['k'],'old':values,'new':values.copy()}
for direction,bound in [(0,21129.143852),(1,281.940674)]:
 p=np.array(data['directions'][direction]['points'])
 sign=1 if direction else -1
 steps=np.arange(-3,126.001,.25)
 q=bound+sign*steps
 pts=np.column_stack([np.interp(q,p[:,0],p[:,i]) for i in [1,2,3]])
 axis=shapely.LineString(pts[:,[0,2]])
 bb=axis.bounds
 for key,tile in tiles.items():
  vx=192*tile['i'];vz=192*tile['k']
  xa,xb=max(vx,math.floor(bb[0]-5)),min(vx+192,math.ceil(bb[2]+5))
  za,zb=max(vz,math.floor(bb[1]-5)),min(vz+192,math.ceil(bb[3]+5))
  if xb<xa or zb<za:continue
  x,z=np.meshgrid(np.arange(xa,xb+1),np.arange(za,zb+1))
  v=np.column_stack([x.ravel(),z.ravel()])
  geometries=shapely.points(v)
  pos=shapely.line_locate_point(axis,geometries)
  d=shapely.distance(geometries,axis)
  # Preserve only the lower envelope of the exposed trapezoidal cut.
  for point,D,length in zip(v,d,pos):
   along=length-3
   if along < -2.45 or along>123.5 or D>=3.65:continue
   x,z=[int(k)for k in point];n=z-vz;m=x-vx
   y=float(np.interp(along,steps,pts[:,1]))
   raw=float(next(source.sample([(25497000+x+.5,6673000-z-.5)]))[0])
   # Open strip is supported by DTM unless the road and track genuinely
   # overlap in XY. Only permit a separately well-sampled lower surface
   # inside the measured mouth footprint; never change the raised layer.
   if raw >= min(y+.12,6.4):
    if not (-2.45<=along<=6 and D<2.85):continue
    values=lidar[tree.query_ball_point([x,z],.68)]
    measured=values[(values[:,3]==2)&(values[:,2]>=4.2)&(values[:,2]<y+.06),2]
    if len(measured)<18 or len(measured)<.21*len(values):continue
    raw=float(np.median(measured))
    fused.add((x,z,len(measured)))
   n0=int(tile['old'][n,m]);limit=max(raw-.16,min(raw+.09,y-.13))
   if n0 > 680 or n0 < limit*100+10:continue
   def curve(u):
    p=min(1.,max(0.,u));return p*p*(3.-2.*p)
   weight=curve((3.65-D)/1.50)*curve((along+2.45)/1.4)*curve((123.5-along)/5.)
   val=round(n0-max(0,n0-limit*100)*weight)
   if val>=n0:continue
   tile['new'][n,m]=min(tile['new'][n,m],val)
out={}
for key,tile in tiles.items():
 net=np.where(tile['old']!=tile['new'])
 arr=[[int(i*193+j),int(tile['old'][i,j]),int(tile['new'][i,j])]for i,j in zip(*net)]
 if not arr:continue
 out[key]={'sha':tile['source'],'rows':arr}
 print(key,'pixels',len(arr),'max lower cm',max(u-v for _,u,v in arr),'extent',tuple([int(np.min(g)),int(np.max(g))]for g in net),flush=True)
for key,tile in tiles.items():
 for edge,delta,n in [('w',(-1,0),0),('e',(1,0),192),('n',(0,-1),0),('s',(0,1),192)]:
  axis=1 if edge in 'we'else 0
  i,j=tile['i']+delta[0],tile['k']+delta[1]
  other=tiles.get(f'{i}_{j}')
  if other:
   a=tile['new'].take(n,axis=axis)
   b=other['new'].take(192-n,axis=axis)
   assert np.array_equal(a,b),(key,edge,np.where(a!=b))
  else:assert np.array_equal(tile['new'].take(n,axis=axis),tile['old'].take(n,axis=axis)),(key,edge)
receipt=dict(schema='ratikka:itis-open-trench-study:v1',notDeployable=True,pack=PACK,
 city=CITY,terrainSource=terrain,lidarSource='1234ccd12e5aeeabb6941f3e6170f9188af631c1546f72336273d5dae14c9708',tiles=out)
args.output.write_text(json.dumps(receipt,separators=(',',':')))
print('lower LiDAR controls',sorted(fused),flush=True)
print(sha256(args.output.read_bytes()).hexdigest(),flush=True)
