"""Measure the line 3 street corridor and compare a partial bake with its input tiles."""
import argparse
import json
from base64 import b64decode
from pathlib import Path

import numpy as np
from scipy.spatial import cKDTree

from qa.streetlevels import PAVED, measure, read


def report(city, base):
    meta = json.loads((city/'city.json').read_text())
    paths = read(city/'paths.rc')
    points = {k: np.asarray(v['points'])[:, [0,2]] for k,v in paths['routes'].items()}
    rail = cKDTree(np.concatenate(list(points.values())))
    line = cKDTree(np.concatenate([points['3-0'],points['3-1']]))
    stops = cKDTree(np.concatenate([np.asarray(v['points'])[:, [0,2]] for v in paths['platforms']]))
    size = meta['tileSize']
    paved = np.asarray([m in PAVED for m in meta['materials']])
    changes = set()
    counts = np.zeros(7,dtype=int)

    def heights(tile):
        return np.frombuffer(b64decode(tile['h']),'<i2').reshape((size+1,)*2)

    for name in meta['cells']:
        i,k = map(int,name.split('_'))
        x0,z0 = i*size,k*size
        if z0+size < -2460 or z0 > -1050 or x0+size < -160:
            continue
        if line.query([x0+size/2,z0+size/2])[0] > 100+size*.71:
            continue
        path = city/'tiles'/f'{name}.rc'
        row = read(path)
        old = read(base/path.name) if (base/path.name).exists() else row
        before,after = heights(old),heights(row)
        assert all(old.get(f)==row.get(f) for f in ('rails','roads','ground','buildings','blocked')),name
        if not np.array_equal(before,after):
            z,x = np.nonzero(before!=after)
            changes.update(zip(x+x0,z+z0))
            for u,v in ((1,0),(-1,0),(0,1),(0,-1)):
                other = heights(read(city/'tiles'/f'{i+u}_{k+v}.rc'))
                if u:
                    assert np.array_equal(after[:,size if u>0 else 0], other[:,0 if u>0 else size]),name
                else:
                    assert np.array_equal(after[size if v>0 else 0], other[0 if v>0 else size]),name
        f = row['factor']
        surface = np.frombuffer(b64decode(row['ground']),'u1').reshape((size*f+2,)*2)[1:-1,1:-1]
        tiled = surface.reshape(size,f,size,f)
        valid = (paved[tiled].sum((1,3))>=.67*f*f)&paved[surface[f//2::f,f//2::f]]
        z,x = np.nonzero(valid)
        pos = np.column_stack((x+x0+.5,z+z0+.5))
        valid[z,x] = (pos[:,0]>=-160)&(pos[:,1]>=-2460)&(pos[:,1]<=-1050)&(line.query(pos)[0]<100)
        a,h,_ = measure(before*.01,valid)
        b,g,_ = measure(after*.01,valid)
        counts += [valid.sum(),h.sum(),g.sum(),(h&(a>.5)).sum(),(g&(b>.5)).sum(),
                   (g&~h).sum(),(g&(b>a+.2)).sum()]
        if x0<=242<x0+size and z0<=-1341<z0+size:
            index = -1341-z0,242-x0
            print('Kolmas linja',a[index],b[index])
            assert b[index]<.15
        for j,l in zip(*np.nonzero(g&(b>a+.2))):
            print('Review',x0+l+.5,z0+j+.5,round(a[j,l],3),round(b[j,l],3))
    print('Paved, >=.16 before/after, >.5 before/after, new >=.16, worse by >.2',*counts)
    if changes:
        xy = np.array(list(changes))
        near,far,station = rail.query(xy)[0].min(),line.query(xy)[0].max(),stops.query(xy)[0].min()
        print('Changed vertices, nearest rail, farthest from line 3, nearest platform sample',
              len(xy),near,far,station)
        assert near>=6 and far<=100 and station>=6
        assert np.all((xy[:,0]>=-160)&(xy[:,1]>=-2460)&(xy[:,1]<=-1050))


if __name__=='__main__':
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('--city',type=Path,default=Path('web/city'))
    parser.add_argument('--base',type=Path,required=True,help='Pre-patch tile directory')
    args = parser.parse_args()
    report(args.city,args.base)
