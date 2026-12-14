"""Line 12 material cross-sections, including adjacent tile interiors."""
import argparse
import gzip
import hashlib
import json
from pathlib import Path
import numpy as np
import shapely as sh
from compiler.path_gaps import F, HALO, MODES, sections, samples, level_ok
from compiler.layout import MATERIALS
from .packed_lanes import City, tile_key


def window(city, i, k):
    n = city.size*F
    a = np.full((n+2*HALO,)*2, 255, dtype=np.uint8)
    for di in (-1,0,1):
        for dk in (-1,0,1):
            key = f'{i+di}_{k+dk}'
            if key not in city.keys:
                continue
            _, (_,g,_,f) = city.load(key)
            pixels = np.frombuffer(g, np.uint8).reshape((city.size*f+2,)*2)[1:-1,1:-1]
            if f != F:
                pixels = pixels.repeat(F,0).repeat(F,1)
            x,z = HALO+di*n, HALO+dk*n
            u,v = max(0,x), max(0,z)
            w,h = min(n+2*HALO,x+n), min(n+2*HALO,z+n)
            a[v:h,u:w] = pixels[v-z:h-z,u-x:w-x]
    return a


def audit(city, radius):
    if city.names != MATERIALS:
        raise ValueError('Unexpected material dictionary')
    raw = city.read('paths.rc')
    payload = hashlib.sha256(raw)
    paths = json.loads(gzip.decompress(raw))
    route = sh.MultiLineString([np.array(paths['routes'][key]['points'])[:,[0,2]]
                                for key in ('12-0','12-1')])
    tracks = sh.MultiLineString([np.array(r['points'])[:,[0,2]] for r in paths['routes'].values()])
    masks = [sh.Polygon(r['outline']).buffer(1) for r in paths['crossings']]
    for r in paths['bridges']+paths['platforms']:
        width = max(r.get('width',0),r.get('left',0),r.get('right',0))
        masks.append(sh.LineString(np.array(r['points'])[:,[0,2]]).buffer(width+2))
    mask = sh.union_all(masks)
    sh.prepare(mask)
    s = city.size
    rows = []
    for key in sorted(city.keys):
        i,k = map(int,key.split('_'))
        x,z = i*s,k*s
        if route.distance(sh.box(x,z,x+s,z+s)) > radius:
            continue
        grid = window(city,i,k)
        payload.update(key.encode())
        payload.update(grid)
        for axis,m,b in sections(grid,x-HALO/F,z-HALO/F):
            x0,z0,x1,z1 = b
            cx,cz = (x0+x1)/2,(z0+z1)/2
            distance = route.distance(sh.Point(cx,cz))
            if tile_key(cx,cz,s) != key or distance > radius:
                continue
            points = samples(axis,b)
            hits = [city.at(*p) for p in points]
            ys = [h[1] for h in hits]
            materials = sorted({h[0] for h in hits} - {MATERIALS[m]})
            reasons = []
            if not level_ok(points,ys):
                reasons.append('grade')
            if any(h[2] for h in hits):
                reasons.append('blocked')
            if tracks.distance(sh.box(*b))<=4:
                reasons.append('track')
            if mask.intersects(sh.box(*b)):
                reasons.append('structure')
            if materials != ['ground']:
                reasons.append('mapped-cover')
            status = 'unknown' if reasons else 'candidate'
            length,width = (x1-x0,z1-z0) if axis=="x" else (z1-z0,x1-x0)
            level = round(city.at(cx,cz)[1],2)
            feature = f'{MODES[m]}:{m}:{axis}'
            ident = f'{feature}:{level:.2f}:' + ','.join(str(round(t*F)) for t in b)
            rows.append(dict(id=ident,feature=feature,levelM=level,status=status,reasons=reasons,
                             bounds=[round(t,3) for t in b],materials=materials,
                             tiles=sorted({tile_key(*p,s) for p in points}),
                             lengthM=round(length,3),widthM=round(width,3),
                             line12M=round(distance,2)))
    rows.sort(key=lambda r:(r['status'], -r['lengthM']*r['widthM']/(10+r['line12M']),r['id']))
    return dict(manifestSHA256=city.manifest_hash,pathsAndMaterialSHA256=payload.hexdigest(),
                radiusM=radius,findings=rows)


if __name__ == '__main__':
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('city',type=Path)
    parser.add_argument('--radius',type=float,default=150)
    args = parser.parse_args()
    print(json.dumps(audit(City(lambda name:(args.city/name).read_bytes()),args.radius),
                     indent=2,allow_nan=False))
