"""Produce a pinned, private A/B-only street threshold tile delta, never a deployment."""
import argparse
from base64 import b64decode
import gzip
import hashlib
import json
from pathlib import Path

ROOT=Path(__file__).resolve().parents[1]

import numpy as np
import shapely as sh
from shapely import Polygon

CITY_SHA='8e7505b4fc7f6c947dd0cfe675021f831aa3c503f678217f23e0c9689bc880e1'
TILE='24_-15'
ACCEPTED_BORE_SHA='c0510e51de55eab98ee3f358c636872877d3278c45f3ee28db45820b2446b10d'
SOURCE_SHA='1c610334a9127b972178c65de4c85d86f1edb56c3e9b74da0f2efc25cd58811a'
SHELL='b743328'
SHELL_SHA='eb50f8ee3f6d10282eee55259afc4e9f29c1f68844c8d62f5aa119297a68ece4'
ORIGIN=np.array([4718.321,0.,-2791.092])
d=np.array([.722,0.,-.692]);d/=np.linalg.norm(d)
FRAME=np.stack([d,[0,1,0],[-d[2],0,d[0]]],axis=1)
# A's source wall crosses 1.25m outside the mapped door; B's is 0.21m inside.
# Walk-only cuts span both sides of those planes. The height range covers
# the invited public entries, not the roof, street slab, or rail.
BOXES=[
  (np.array([-1.26,11.58,8.64]),np.array([1.26,14.24,11.23])),
  (np.array([-1.26,11.48,-10.51]),np.array([1.26,14.17,-8.60])),
]

def require(ok,why):
    if not ok:
        raise ValueError(why)

def sha(b):
    return hashlib.sha256(b).hexdigest()

def local(p):
    return (p-ORIGIN)@FRAME

def world(p):
    return p@FRAME.T+ORIGIN

def project_polygon(vertices):
    return Polygon(np.asarray(vertices)[:,[0,2]])

def outlines(shape):
    return [[[(round(x,3),round(z,3)) for x,z in part.exterior.coords[:-1]],
             *[[(round(x,3),round(z,3)) for x,z in ring.coords[:-1]] for ring in part.interiors]]
            for part in sh.get_parts(sh.orient_polygons(shape)) if part.area>1e-6]

def clip(tri,boxes):
    delta0=tri[1]-tri[0];delta1=tri[2]-tri[0]
    area2=np.linalg.norm(np.cross(delta0,delta1))
    if area2<=1e-10:
        return None,0.
    p=delta0/np.linalg.norm(delta0);q=delta1-p*(p@delta1);q/=np.linalg.norm(q)
    def plane(u):
        return Polygon(np.c_[(u-tri[0])@p,(u-tri[0])@q])
    original=plane(tri)
    pieces=[]
    for lo,hi in boxes:
        poly=tri
        for sign,bound in [(1,hi),(-1,lo)]:
            for axis in range(3):
                if not len(poly):
                    break
                after=[]
                for a,b in zip(np.roll(poly,1,axis=0),poly):
                    v=(a[axis]-bound[axis])*sign;w=(b[axis]-bound[axis])*sign
                    if (v>1e-9)!=(w>1e-9): after.append(a+(b-a)*v/(v-w))
                    if w<=1e-9: after.append(b)
                poly=np.asarray(after)
        if len(poly)>2:
            patch=plane(poly)
            if patch.area>1e-7: pieces.append(patch)
    if not pieces:
        return None,0.
    removed=sh.union_all(pieces)
    keep=original.difference(removed)
    dist=original.area-keep.area
    if dist<1e-7: return None,0.
    if keep.is_empty: return [],dist
    facets=sh.get_parts(sh.constrained_delaunay_triangles(keep))
    require(abs(sum(t.area for t in facets)-keep.area)<1e-5,'source face area not conserved')
    out=[]
    for t in facets:
        require(t.intersection(removed).area<1e-7,'retained source portion inside a door')
        coords=np.asarray(sh.orient_polygons(t).exterior.coords)[:3]
        out.append(tri[0]+coords[:,0,None]*p+coords[:,1,None]*q)
    return out,dist

def delta(city,bore=None):
    require(sha((city/'city.json').read_bytes())==CITY_SHA,'Only the reviewed city manifest is eligible')
    raw=(city/'tiles'/(TILE+'.rc')).read_bytes()
    require(sha(raw)==SOURCE_SHA,'Only the reviewed origin tile is eligible')
    tile=json.loads(gzip.decompress(raw))
    shell,=[b for b in tile['buildings'] if b['id']==SHELL]
    body=b64decode(shell['tri'])
    require(sha(body)==SHELL_SHA and not shell.get('wide'),'Unexpected source hull')
    source=np.frombuffer(body,'<i2').reshape(-1,3,3)
    cm0=np.array([tile['i']*192+96,0,tile['k']*192+96])
    saved={r[0]:r[1:] for r in shell.get('cuts',[])}
    if bore:
        require(sha(bore)==ACCEPTED_BORE_SHA,'Bore proof bytes differ')
        bore=json.loads(bore)
        # Bind composition to exact analyst-reviewed building/tri SHA. Existing
        # lower cut planes are consumed as retained triangles, never reapplied
        # to an intact shell or allowed to replace a different footprint.
        require(bore.get('schema')=='ratikka:herttoniemi-portal-subtraction-study:v1' and
            bore.get('levelStudySha')=='6bea665d82a975740330a1b1972d6fb65bb991943dcae047d27b23f10f35803e',
            'Not the accepted lower-bore source')
        report,=[r for r in bore['buildingCuts'] if r['building']==SHELL]
        require(report['sourceMeshSha']==SHELL_SHA and report['sourceTile']==TILE and
            report['removedArea']>73 and report['removedArea']<73.3,'Unexpected reviewed rail aperture')
        for i,*sub in report['previewCuts']:
            require(saved.get(i,sub)==sub,'Existing cuts may not be overwritten')
            saved[i]=sub
    cuts=saved.copy();area=0.;indices=[]
    for index,face in enumerate(source):
        if face[:,1].min()>=1440 or face[:,1].max()<1130:
            continue
        parts=np.asarray(saved[index]).reshape(-1,3,3) if index in saved else [face]
        output=[];changed=False
        for part in parts:
            raw=local(part*.01+cm0)
            retain,removed=clip(raw,BOXES)
            if retain is None: output.extend(part.ravel().tolist());continue
            changed=True;area+=removed
            for hit in retain:
                output.extend(np.round((world(hit)-cm0)*100,5).ravel().tolist())
        if changed:
            cuts[index]=output;indices.append(index)
    require(11.9<area<15.2 and len(indices) in (2,3,4),'Wrong two doorway opening surface areas')
    require(all(i in cuts and cuts[i]==r for i,r in saved.items() if i not in indices),
            'Unrelated source clipping changed')
    shell['cuts']=[[i,*cuts[i]] for i in sorted(cuts)]
    gates=sh.union_all([project_polygon(world(np.array([[a,y,c],[b,y,c],[b,y,d],[a,y,d]])))
        for (a,y,c),(b,h,d) in BOXES])
    walls=[]
    area_walk=0.
    for id,rows in tile['walls']:
        if id!=SHELL:
            walls.append([id,rows]);continue
        walkway=Polygon(rows[0],rows[1:])
        keep=walkway.difference(gates)
        area_walk+=walkway.area-keep.area
        walls.extend([id,r] for r in outlines(keep))
    require(abs(area_walk-6.54974)<.0001,'Touch only the known A/B footprint slivers')
    tile['walls']=walls
    statistics={'source':SOURCE_SHA,'shell':SHELL_SHA,'bounds':TILE,'faces':indices,
        'wallArea':round(area_walk,5),'claddingArea':round(area,5),
        'lowerBoreComposed':bool(bore),'cAccessUntouched':True}
    return tile,statistics

def main():
    parser=argparse.ArgumentParser(description=__doc__)
    parser.add_argument('city',type=Path)
    parser.add_argument('output',type=Path)
    parser.add_argument('--bore',type=Path)
    args=parser.parse_args()
    require(args.output.resolve()!=args.city.resolve() and
        not args.output.resolve().is_relative_to(args.city.resolve()),'Cannot overwrite source city')
    city,stats=delta(args.city,args.bore.read_bytes() if args.bore else None)
    args.output.mkdir(parents=True,exist_ok=True)
    (args.output/(TILE+'.rc')).write_bytes(gzip.compress(json.dumps(city,separators=(',',':')).encode(),mtime=0))
    print(json.dumps(stats))
if __name__=='__main__':
    main()
