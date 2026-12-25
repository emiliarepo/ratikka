"""Survey every packed street and path, including the edges between tiles."""
import argparse
from concurrent.futures import ProcessPoolExecutor
import gzip
import hashlib
import json
from multiprocessing import get_context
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


def context(paths, radius, line):
    """What every tile is compared with: sections of the tracks, those of one line, and places with a structure."""
    sections_by_route = []
    for key,r in sorted(paths['routes'].items()):
        if 'of' in r:  # A train that runs only part of a line
            continue
        p = np.array(r['points'])[:,[0,2]]
        sections_by_route.extend((key,sh.LineString(p[i:i+65])) for i in range(0,len(p)-1,64))
    tracks = sh.STRtree([g for _,g in sections_by_route])
    focus = [g for key,g in sections_by_route if key.rsplit('-',1)[0]==line]
    if line is not None and not focus:
        raise ValueError('Unknown line '+line)
    nearby = sh.STRtree(focus) if line is not None else tracks
    masks = [sh.Polygon(r['outline']).buffer(1) for r in paths['crossings']]
    for r in paths['bridges']+paths['platforms']:
        width = max(r.get('width',0),r.get('left',0),r.get('right',0))
        masks.append(sh.LineString(np.array(r['points'])[:,[0,2]]).buffer(width+2))
    mask = sh.STRtree(sh.get_parts(sh.union_all(masks)))
    return sections_by_route, tracks, nearby, mask, radius


def tile_rows(city, key, sections_by_route, tracks, nearby, mask, radius):
    """The gaps of one tile, and a digest of the ground that they were found on."""
    def included(g):
        return radius is None or nearby.geometries[nearby.nearest(g)].distance(g)<=radius
    s = city.size
    i,k = map(int,key.split('_'))
    x,z = i*s,k*s
    if not included(sh.box(x,z,x+s,z+s)):
        return b'', []
    grid = window(city,i,k)
    rows = []
    for axis,m,b in sections(grid,x-HALO/F,z-HALO/F):
        x0,z0,x1,z1 = b
        cx,cz = (x0+x1)/2,(z0+z1)/2
        centre = sh.Point(cx,cz)
        if tile_key(cx,cz,s) != key or not included(centre):
            continue
        indices,distances = tracks.query_nearest(centre,return_distance=True)
        nearest = min(sections_by_route[i][0] for i in indices) if len(indices) else None
        points = samples(axis,b)
        hits = [city.at(*p) for p in points]
        ys = [h[1] for h in hits]
        materials = sorted({h[0] for h in hits} - {MATERIALS[m]})
        reasons = []
        if not level_ok(points,ys):
            reasons.append('grade')
        if any(h[2] for h in hits):
            reasons.append('blocked')
        if len(tracks.query(sh.box(*b),predicate='dwithin',distance=4)):
            reasons.append('track')
        if len(mask.query(sh.box(*b),predicate='intersects')):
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
                         nearestRoute=nearest,distanceM=round(float(min(distances)),2) if nearest else None))
    return hashlib.sha256(key.encode()+grid.tobytes()).digest(), rows


_job = []


def _part(keys):
    return [tile_rows(_job[0],key,*_job[1]) for key in keys]


def audit(city, radius=None, line=None, jobs=1):
    if city.names != MATERIALS:
        raise ValueError('Unexpected material dictionary')
    raw = city.read('paths.rc')
    if radius is not None and (not np.isfinite(radius) or radius<0):
        raise ValueError('Expected a finite non-negative radius')
    if line is not None and radius is None:
        raise ValueError('Choose a radius for a line-specific survey')
    _job[:] = city, context(json.loads(gzip.decompress(raw)),radius,line)
    keys = sorted(city.keys)
    # Neighbours in the list are neighbours in the city, so a worker keeps what it has just unpacked.
    parts = [keys[n:n+50] for n in range(0,len(keys),50)]
    if jobs>1:
        with ProcessPoolExecutor(jobs,mp_context=get_context('fork')) as pool:
            done = list(pool.map(_part,parts))
    else:
        done = map(_part,parts)
    payload,rows = hashlib.sha256(raw),[]
    for digest,found in (tile for part in done for tile in part):
        payload.update(digest)
        rows += found
    rows.sort(key=lambda r:(r['status'], -r['lengthM']*r['widthM']/(10+(r['distanceM'] or 0)),r['id']))
    return dict(manifestSHA256=city.manifest_hash,pathsAndMaterialSHA256=payload.hexdigest(),
                radiusM=radius,line=line,findings=rows)


if __name__ == '__main__':
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('city',type=Path)
    parser.add_argument('--radius',type=float)
    parser.add_argument('--line')
    parser.add_argument('--jobs',type=int,default=1)
    args = parser.parse_args()
    print(json.dumps(audit(City(lambda name:(args.city/name).read_bytes()),args.radius,args.line,args.jobs),
                     indent=2,allow_nan=False))
