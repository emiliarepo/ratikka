"""List wall/terrain outliers near operating routes in an already packed city."""
import argparse
from base64 import b64decode
import gzip
import json
from pathlib import Path
import sys

import numpy as np
from scipy.spatial import cKDTree

sys.path.insert(0,str(Path(__file__).resolve().parents[1]))
from compiler.geo import OUT, T, X0, Z0, X1, Z1, read
from compiler.perustus import SPECIAL, elevation, trace


def load(path):
    meta = read(path/'city.json')
    if meta['bounds'] != [X0,Z0,X1,Z1]:
        raise ValueError('Set RATIKKA_LINES to match the packed city extent')
    h = np.full((Z1-Z0+1,X1-X0+1),np.nan,dtype='float32')
    with gzip.open(path/'paths.rc') as src:
        paths = json.load(src)
    records = {}
    for key in meta['cells']:
        with gzip.open(path/'tiles'/(key+'.rc')) as src:
            tile = json.load(src)
        x,z = tile['i']*T,tile['k']*T
        h[z-Z0:z-Z0+T+1,x-X0:x-X0+T+1] = np.frombuffer(
            b64decode(tile['h']),'<i2').reshape(T+1,T+1)*.01
        for b in tile['buildings']:
            records[b['id']] = b,np.array([x+T//2,0,z+T//2])
    return records,h,paths


def bottom(b,origin):
    """Lowest horizontal foot of each near-vertical panel, including extensions."""
    t = np.frombuffer(b64decode(b['tri']),'<i4' if b.get('wide') else '<i2')
    t = t.reshape(-1,3,3).astype(np.int64)
    low = t[:,:,1].min(axis=1)
    n = np.cross(t[:,1]-t[:,0],t[:,2]-t[:,0])
    ids = np.flatnonzero((((t[:,:,1]==low[:,None]).sum(axis=1)==2)
                          & (low<=round(b['base']*100))
                          & (abs(n[:,1])<=.04*np.linalg.norm(n,axis=1))))
    high = t[ids,:,1].argmax(axis=1)
    edges = t[ids[:,None],(high[:,None]+[2,1])%3][:,:,[0,2]]
    by_edge = {}
    for e,y in zip(edges,low[ids]):
        k = tuple(e.ravel())
        by_edge[k] = min(by_edge.get(k,y),y)
    e = np.array(list(by_edge)).reshape(-1,2,2)*.01+origin[[0,2]]
    return e,np.array(list(by_edge.values()))


def audit(b,origin,h):
    edges,foot = bottom(b,origin)
    d = edges[:,1]-edges[:,0]
    length = np.linalg.norm(d,axis=1)
    use = length>.1
    if not use.any():
        return
    edges,foot = edges[use],foot[use]
    tangent = d[use]/length[use,None]
    points,owner = trace(edges)
    normal = tangent[owner][:,[1,0]]*[1,-1]
    samples = [elevation(h,p) for p in (points,points+normal,
                points+normal-tangent[owner],points+normal+tangent[owner])]
    if any(v is None or not np.isfinite(v).all() for v in samples):
        return
    grade,outside,left,right = samples
    # The window datum differs from the buried toe on extrusions. Report
    # visible burial against that datum and daylight against real geometry.
    return points,dict(gap=foot[owner]-grade,burial=grade-100*b['base'],
                       crossfall=abs(outside-grade),step=abs(2*outside-left-right))


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('city',type=Path,nargs='?',default=OUT)
    parser.add_argument('--radius',type=float,default=80)
    parser.add_argument('--limit',type=int,default=5)
    args = parser.parse_args()
    buildings,h,paths = load(args.city)
    lines = {}
    for route in paths['routes'].values():
        lines.setdefault(str(route['line']),[]).extend(route['points'])
    rows = []
    skipped = 0
    for key,(b,o) in buildings.items():
        if b.get('landmark') or key in SPECIAL:
            continue
        result = audit(b,o,h)
        if result is None:
            skipped += 1
            continue
        points,values = result
        rows.append((key,b['address'],points,values))
    print('audited',len(rows),'incomplete terrain or geometry',skipped)
    for line,track in lines.items():
        tree = cKDTree(np.asarray(track)[:,[0,2]])
        hits = {name:[] for name in ('gap','burial','crossfall','step')}
        for key,address,p,values in rows:
            # First reject distant blocks with a conservative bounding circle.
            c = (p.min(axis=0)+p.max(axis=0))*.5
            if tree.query(c)[0] > args.radius+np.linalg.norm(np.ptp(p,axis=0))*.5:
                continue
            d = tree.query(p,distance_upper_bound=args.radius)[0]
            if not np.isfinite(d).any():
                continue
            for name,v in values.items():
                j = np.argmax(np.where(np.isfinite(d),v,-np.inf))
                hits[name].append((round(v[j],1),key,address,*p[j].round(2),round(d[j],1)))
        for name,threshold in zip(hits,(5,120,25,25)):
            cases = [v for v in hits[name] if v[0]>threshold]
            print('line',line,name,'>',threshold,'cm',len(cases),'of',len(hits[name]))
            for row in sorted(cases,reverse=True)[:args.limit]:
                print(' ',*row)


if __name__ == '__main__':
    main()
