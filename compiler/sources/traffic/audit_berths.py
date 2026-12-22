"""Sample road movement overlap and geometric receiving space; cannot establish stopping legality."""
import bisect,gzip,itertools,json,math,sys
DIMS={'car':(2.4,.97,1.75),'cycle':(1,.38,.8),'bus':(6,1.28,3)}
M=.20
STEPS=(.5,.25,.125)
LOOK_BEHIND_M=22
LOOK_PAST_CONNECTOR_M=32
class Movement:
 def __init__(self,mode,fr,to,ins,connector,outs):
  self.mode=mode;self.fr=fr;self.to=to;self.h,self.w,self.chord=DIMS[mode]
  self.pts=ins+connector[1:]+outs[1:];self.s=[0.]
  for a,b in itertools.pairwise(self.pts):
   self.s.append(self.s[-1]+math.hypot(a[0]-b[0],a[2]-b[2]))
  self.start=self.s[len(ins)-1];self.end=self.s[len(ins)+len(connector)-2];self.last=self.s[-1]
 @property
 def key(self):return f'{self.mode}:{self.fr}>{self.to}'
 def xyz(self,s):
  j=min(len(self.s)-1,bisect.bisect_right(self.s,s,lo=1));a,b=self.pts[j-1:j+1]
  l=self.s[j]-self.s[j-1]
  t=(s-self.s[j-1])/l if l else 0
  return tuple(x+t*(y-x) for x,y in zip(a,b))
 def poses(self,ds):
  lo=max(0,self.start-LOOK_BEHIND_M);hi=min(self.last-.025,self.end+LOOK_PAST_CONNECTOR_M)
  data=[]
  for n in range(math.floor((hi-lo)/ds)+1):
   s=lo+n*ds;x,y,z=self.xyz(s)
   xx,_,zz=self.xyz(min(s+self.chord,self.last))
   d=math.hypot(xx-x,zz-z)
   if d<.025:continue
   data.append((s,x,y,z,(xx-x)/d,(zz-z)/d,self.h,self.w))
  return data
def intersect(a,b):
 _,x,y,z,ux,uz,h,w=a;_,X,Y,Z,vx,vz,H,W=b
 dx,dz=X-x,Z-z
 if abs(y-Y)>2.6 or abs(dx)>h+H+w+W+M or abs(dz)>h+H+w+W+M:return False
 c=abs(ux*vx+uz*vz);s=abs(ux*vz-uz*vx)
 return (abs(dx*ux+dz*uz)<h+H*c+W*s+M and abs(dx*uz-dz*ux)<w+W*c+H*s+M and
         abs(dx*vx+dz*vz)<H+h*c+w*s+M and abs(dx*vz-dz*vx)<W+w*c+h*s+M)
def metrics(m,s):
    return {'center_m':round(s-m.start,3),'xyz':[round(x,3) for x in m.xyz(s)]}
def evaluate(a,b,ds):
    A=a.poses(ds); B=b.poses(ds)
    hits=[i for i,pose in enumerate(A) if any(intersect(pose,other) for other in B)]
    def covered(m, poses):
        return [round(poses[0][0]-m.start,3),round(poses[-1][0]-m.start,3)] if poses else None

    report={'legality':'unknown: packed traffic lanes do not establish legal stopping or right of way',
        'live_occupancy':'unknown: this offline audit has no live actors',
        'sampled_center_m':{'movement':covered(a,A),'opposing':covered(b,B)}}
    if not A or not B:
        return {**report,'status':'insufficient sampled poses'}
    if not hits:
        return {**report,'status':'no sampled intersection'}
    lo,hi=A[hits[0]][0],A[hits[-1]][0]
    # Conservative inside this discrete audit; not a continuous clearance guarantee.
    upstream=min(lo-2*ds,a.start-a.h-M)
    downstream=hi+2*ds
    report.update(status='sampled intersection',
        contact_m=[round(lo-a.start,3),round(hi-a.start,3)],
        upstream_stop=metrics(a,upstream) if upstream>=A[0][0] else None,
        tail_clear=metrics(a,downstream) if downstream<=A[-1][0] else None,
        geometric_berth=None, berth_status='clear boundary not observed in sample window')
    if downstream>A[-1][0]:
        return report
    report['berth_status']='no whole body fits in the supplied receiving lanes'
    for lane,start,end in a.receiving:
        stop=max(downstream,start+a.h+M)
        if stop+a.h+M<=end:
            if stop>A[-1][0]:
                report['berth_status']='first geometric fit is beyond the sampled movement extent'
                break
            report.update(geometric_berth={'packed_lane':lane,**metrics(a,stop)},
                berth_status='geometric candidate only')
            break
    return report


def packed(data, selector):
    """Parse mode:from>to[>selected continuation ...] against this pack."""
    mode, ids=selector.split(':',1)
    ids=[int(part) for part in ids.split('>')]
    edges=data['modes'][mode]
    if len(ids)<2 or any(i<0 or i>=len(edges) for i in ids):
        raise ValueError(f'Bad packed itinerary: {selector}')
    approach=edges[ids[0]]
    first=edges[ids[1]]
    points=list(first['p'])
    connector=None
    receiving=[]
    for i,j in itertools.pairwise(ids):
        a,b=edges[i],edges[j]
        join=next((pts for dest,pts in a['next'] if dest==j),None)
        if (join is None or a['b']!=b['a'] or join[0]!=a['p'][-1] or join[-1]!=b['p'][0]):
            raise ValueError(f'Not a continuous packed transition: {mode}:{i}>{j}')
        if connector is None:
            connector=join
            s=length(join)
        else:
            points.extend(join[1:]); points.extend(b['p'][1:])
            s+=length(join)
        receiving.append((j,s,s+length(b['p'])))
        s=receiving[-1][2]
    move=Movement(mode,ids[0],ids[1],approach['p'],connector,points)
    move.receiving=[(i,x+move.start,y+move.start) for i,x,y in receiving]
    return move,approach['b']


def length(points):
    return sum(math.hypot(a[0]-b[0],a[2]-b[2]) for a,b in itertools.pairwise(points))


def main():
    import argparse
    parser=argparse.ArgumentParser(description=__doc__)
    parser.add_argument('traffic_rc')
    parser.add_argument('movement',help='mode:from>to[>selected continuation ...]')
    parser.add_argument('opposing',help='mode:from>to[>selected continuation ...]')
    args=parser.parse_args()
    with gzip.open(args.traffic_rc) as f:
        data=json.load(f)
    if data['version']!=1:
        parser.error('expected traffic.rc version 1')
    try:
        a,an=packed(data,args.movement); b,bn=packed(data,args.opposing)
    except (ValueError, KeyError) as error:
        parser.error(str(error))
    if an!=bn:
        parser.error('the two initial movements must start at the same OSM junction')
    print(json.dumps({'osm':data.get('osm'),'city':data.get('city'),'junction':an,
        'pairs':{key:{str(ds):evaluate(u,v,ds) for ds in STEPS}
                 for key,u,v in ((args.movement,a,b),(args.opposing,b,a))}},indent=2))


if __name__=='__main__':
    main()
