"""Read-only threshold and building-assay for the eastern station studies.

This samples *existing* city bytes at real station-model thresholds. It does
not add collision, approve any replacement, or test a live entrance. A green
terrain row is not a continuous typed walk from public street to rail.
"""
from argparse import ArgumentParser
from base64 import b64decode
from hashlib import file_digest
import json
from math import floor, hypot
from pathlib import Path
import subprocess

import numpy as np

from qa.packed_lanes import City

ROOT = Path(__file__).resolve().parents[1]
MODEL = """
import {pathToFileURL} from 'node:url'
import {resolve} from 'node:path'
const get = p => import(pathToFileURL(resolve('web/metro',p)).href)
const H=await get('hertsi/survey.js'), I=await get('itakeskus/layout.js')
const doors=[]
for(const [door,p] of Object.entries(H.HERTSI_PORTALS)){
  const [x,y,z]=H.hertsiLocal(p.position), sign=Math.sign(z)
  doors.push(['Herttoniemi',door,p.id,p.position,H.hertsiWorld([x,y,z+3*sign])])
}
for(const [door,p] of Object.entries(I.doors)){
  const point=([x,z])=>I.itisWorld([x,I.streetY,z])
  doors.push(['Itäkeskus',door,p.id,point(p.at),point(p.outside)])
}
if(process.argv.includes('--siilitie')){
  const S=await get('siilitie/survey.js'), T=S.siiliThresholds
  for(const [letter,p,id] of [['a',T.a,S.SIILI_A],['b',T.b,S.SIILI_B]]){
    const y=S.siiliStudyLevels[letter]
    doors.push(['Siilitie',letter.toUpperCase(),id,S.siiliWorld([p.s,y,p.z]),S.siiliWorld([p.s+3,y,p.z])])
  }
}
process.stdout.write(JSON.stringify(doors))
"""
DISTANCE=(-.5, 0, .5, 1, 1.5, 2, 3, 5, 7, 9)
LATERAL=(-.31, 0, .31)
CLEARANCE_HEIGHTS=(.27, .92, 1.65, 2.15)

def emitted(current, siilitie=False):
    return json.loads(subprocess.check_output(
        ['node', '--input-type=module', '-e', MODEL, '--', *(['--siilitie'] if siilitie else [])],
        cwd=current, text=True,
    ))

def triangle_hit(p, q, triangles):
    v=q-p
    a,b=triangles[:,1]-triangles[:,0],triangles[:,2]-triangles[:,0]
    f=np.cross(v,b)
    d=np.einsum('ij,ij->i',a,f)
    j=np.abs(d)>1e-10
    inverse=np.zeros_like(d)
    inverse[j]=1/d[j]
    t=p-triangles[:,0]
    u=inverse*np.einsum('ij,ij->i',t,f)
    k=np.cross(t,a)
    w=inverse*(k@v)
    s=inverse*np.einsum('ij,ij->i',b,k)
    return s[j&(u>=0)&(w>=0)&(u+w<=1)&(s>.0001)&(s<.99999)]

def approach(city, model):
    station, door, sid, vector, outside=model
    x,y,z=vector
    dx,dz=outside[0]-x,outside[2]-z
    mag=hypot(dx,dz)
    assert mag>1, model
    ux,uz=dx/mag,dz/mag
    def at(d,l=0,h=0):
        return np.array([x+d*ux-l*uz,y+h,z+d*uz+l*ux])
    points=[(d,l,city.at(tx,tz)) for d in DISTANCE for l in LATERAL
            for tx,_,tz in [at(d,l)]]
    centres=[
        [d, None if a is None else round(a[1]-y,3), None if a is None else a[0], None if a is None else a[2]]
        for d,l,a in points if l==0
    ]
    too_high=[(d,l) for d,l,a in points if a and a[1]-y>.18]
    missing=[(d,l) for d,l,a in points if a is None]
    lower=[(d,l) for d,l,a in points if a and y-a[1]>.18]
    flagged=[(d,l) for d,l,a in points if a and a[2]]

    # This exactly mirrors the compiler's four-neighbour open-grid test.
    # Return nearest local observation even if no valid in-tolerance projection.
    nearby=[]
    for tx in range(floor(x)-10,floor(x)+11):
        for tz in range(floor(z)-10,floor(z)+11):
            a=city.at(tx,tz)
            if a and not a[2] and all(q and not q[2] for q in (
                    city.at(tx+1,tz),city.at(tx-1,tz),city.at(tx,tz+1),city.at(tx,tz-1))):
                nearby.append((hypot(tx-x,tz-z),tx,tz,a[1],a[0]))
    nearest=min(nearby,default=None)
    rays=[(at(-1.35,l,h),at(9.2,l,h),l,h) for l in LATERAL for h in CLEARANCE_HEIGHTS]
    # Buildings can be replicated into neighbour tiles and reach across the
    # centre sample. Keep the original tile IDs, and don't imply that the
    # 1-metre blocked raster and the visual shell are the same authority.
    tile_x, tile_z=floor(x/city.size),floor(z/city.size)
    hits={}
    for i in range(tile_x-1,tile_x+2):
        for k in range(tile_z-1,tile_z+2):
            key=f'{i}_{k}'
            if key not in city.keys:
                continue
            raw,_=city.load(key)
            for record in raw['buildings']:
                tri=np.frombuffer(b64decode(record['tri']),
                        dtype='<i4' if record.get('wide') else '<i2').reshape(-1,3,3)*.01
                tri+=np.array([(i+.5)*city.size,0,(k+.5)*city.size])
                lo,hi=tri.min(axis=(0,1)),tri.max(axis=(0,1))
                if min(hi[0]-x,hi[2]-z,x-lo[0],z-lo[2]) < -10:
                    continue
                ac=[(l,h,float(np.min(s))) for p,q,l,h in rays
                    if len(s:=triangle_hit(p,q,tri))]
                if ac:
                    hits[record['id'],key]={'rayCount':len(ac),'firstMetresFromThreshold':
                       round(-1.35+min(r[2] for r in ac)*10.55,3)}
    return dict(station=station,door=door,id=sid,threshold=[round(p,4) for p in vector],
        outward=[round(ux,5),round(uz,5)],centreDistancesHeightDeltaMaterialBlocked=centres,
        blockedCount=len(flagged),aboveThresholdCount=len(too_high),belowThresholdCount=len(lower),
        missingSamples=len(missing),n=len(points),
        nearestGrid=None if nearest is None else dict(distance=round(nearest[0],3),
          x=nearest[1],z=nearest[2],y=round(nearest[3],3), material=nearest[4],
          passesDistanceOnly=nearest[0]<3, levelDelta=round(nearest[3]-y,3),
          sameLevelCandidate=nearest[0]<3 and abs(nearest[3]-y)<=.18),
        shellHits=[dict(id=b,tile=k,**r) for (b,k),r in sorted(hits.items())])

def main():
    parser=ArgumentParser(description=__doc__)
    parser.add_argument('--city',type=Path,required=True)
    parser.add_argument('--manifest-sha',required=True)
    parser.add_argument('--siilitie',action='store_true')
    ns=parser.parse_args()
    with (ns.city/'city.json').open('rb') as f:
        if file_digest(f,'sha256').hexdigest()!=ns.manifest_sha:
            raise ValueError('City data manifest differs from the stated reference')
    city=City(lambda name: (ns.city/name).read_bytes())
    print(json.dumps(dict(manifest=city.manifest_hash, scope='old-city-threshold-assay',
        authorizesMovement=False, results=[approach(city, row) for row in emitted(ROOT,ns.siilitie)]),
        indent=2))

if __name__=='__main__':
    main()
