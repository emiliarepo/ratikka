"""Locate large local changes of grade near every operating tram route.

This is a screening report. Stairs, quay walls and approaches on separate
decks require a second look in the game before changing the underlying hill.
"""
import argparse
from base64 import b64decode
from collections import Counter
import gzip
import json
from pathlib import Path

import numpy as np
from scipy.ndimage import maximum_filter
from scipy.spatial import cKDTree

PAVED = frozenset(('asphalt','asphalt pavement','asphalt cycleway','concrete roadway',
                   'roadsetts','setts','cycle','crossing','pavement','tracks','platform'))
ROADS = frozenset(('asphalt','concrete roadway','roadsetts','tracks','cycle','crossing'))


def read(path):
    with gzip.open(path) as f:
        return json.load(f)


def measure(h, paved, threshold=.16):
    """Scan both triangles of every 1 m square, including north/west seams."""
    dx=np.diff(h,axis=1)
    dz=np.diff(h,axis=0)
    steep=np.maximum(np.hypot(dx[:-1,:],dz[:,:-1]),np.hypot(dx[1:,:],dz[:,1:]))
    # Include the single worst corner of a corner transition. Use a second
    # metre to distinguish long ridges from isolated one-vertex artefacts.
    enough=steep>=threshold
    inside=enough&paved
    peaks=inside&(steep>=maximum_filter(np.where(inside,steep,0),size=9))
    return steep,inside,peaks


def audit(city,radius=75):
    meta=json.loads((city/'city.json').read_text())
    size=meta['tileSize']
    paths=read(city/'paths.rc')
    points=[]; stations=[]; labels=[]
    for key,route in paths['routes'].items():
        if 'of' in route:  # A train that runs only part of a line
            continue
        arr=np.array(route['points'])
        points.append(arr)
        labels.extend([key]*len(arr))
        stations.append(np.linspace(0,route['length'],len(arr)))
    points=np.concatenate(points)
    stations=np.concatenate(stations)
    tree=cKDTree(points[:,[0,2]])
    close=radius+size*np.sqrt(.5)
    names=meta['materials']
    by_id=np.array([name in PAVED for name in names])
    major=np.array([name in ROADS for name in names])
    result=[]; counts=Counter()
    for key in meta['cells']:
        i,k=map(int,key.split('_'))
        x0,z0=i*size,k*size
        if tree.query([x0+size/2,z0+size/2])[0]>close:
            continue
        row=read(city/'tiles'/f'{key}.rc')
        f=row['factor']
        h=np.frombuffer(b64decode(row['h']),'<i2').reshape((size+1,)*2).astype(float)*.01
        surface=np.frombuffer(b64decode(row['ground']),'u1').reshape((f*size+2,)*2)[1:-1,1:-1]
        tiled=surface.reshape((size,f,size,f))
        sample=surface[f//2::f,f//2::f]
        paved=(by_id[tiled].sum((1,3))>=.67*f*f)&by_id[sample]
        slope,hot,peaks=measure(h,paved)
        z,x=np.nonzero(paved)
        if not len(z):continue
        pos=np.column_stack((x+x0+.5,z+z0+.5))
        d,idx=tree.query(pos,distance_upper_bound=radius)
        valid=d<radius
        counts['paved']+=int(valid.sum())
        counts['steep']+=int((valid&hot[z,x]).sum())
        counts['steepRoad']+=int((valid&hot[z,x]&major[sample[z,x]]).sum())
        counts['fine']+=int(valid.sum()) if f==3 else 0
        for n in np.where(valid&peaks[z,x])[0]:
            a,b=z[n],x[n]
            j=idx[n]; symbol=sample[a,b]
            y=h[a:a+2,b:b+2].mean()
            window=hot[max(0,a-3):a+4,max(0,b-3):b+4]
            result.append(dict(route=labels[j],s=round(float(stations[j]),1),
              x=float(pos[n,0]),z=float(pos[n,1]),y=round(float(y),2),
              trackY=round(float(points[j,1]),2),distance=round(float(d[n]),1),
              slope=round(float(slope[a,b]),3),material=names[symbol],
              road=bool(major[symbol]),adjacent=int(window.sum())))
    result.sort(key=lambda r:r['slope']*min(1,r['adjacent']/6)*(1.3 if r['road'] else 1)/(1+r['distance']/21),reverse=True)
    return dict(radius=radius,partial=meta.get('partial',False),area=dict(counts),findings=result)


def main():
    parser=argparse.ArgumentParser(description=__doc__)
    parser.add_argument('city',type=Path)
    parser.add_argument('--out',type=Path)
    parser.add_argument('--radius',type=float,default=75)
    options=parser.parse_args()
    report=audit(options.city,options.radius)
    if options.out:
        options.out.parent.mkdir(parents=True,exist_ok=True)
        options.out.write_text(json.dumps(report,indent=2))
    print(report['area'],len(report['findings']),'review locations')
    for key in sorted({p['route'] for p in report['findings']}):
        group=[p for p in report['findings'] if p['route']==key]
        print(key,len(group),'locations, metres along line and local steepness')
        for p in group[:8]:
            print(' ',p['s'],p['material'],p['slope'],'at',p['x'],p['z'],'distance',p['distance'])


if __name__=='__main__':
    main()
