"""Survey packed top faces and ground-bound lane profiles for terrain intrusion."""
import argparse
from collections import Counter
import gzip
import hashlib
import json
from pathlib import Path
from compiler.surface_cover import bridge_faces, crossing_faces, witnesses
from .packed_lanes import City, stations, tile_key


def snap(value):
    # Interpolating a point on a seam may produce -1e-15 instead of zero.
    # In that case subtracting the western tile origin rounds up to its size.
    integer = round(value)
    return integer if abs(integer-value)<1e-9 else value


def inspect(city, paths):
    for category,faces in [('bridges',bridge_faces),('crossings',crossing_faces)]:
        for deck in paths[category]:
            peaks = {}
            missing = 0
            count = 0
            for kind,source,tri in faces(deck):
                for x,y,z in witnesses(*tri):
                    x,z = snap(x),snap(z)
                    hit = city.at(x,z)
                    if hit is None:
                        missing += 1
                        continue
                    count += 1
                    mat,ground,blocked = hit
                    key = kind,source
                    depth = ground-y
                    if key not in peaks or depth>peaks[key]['depth']:
                        peaks[key] = dict(depth=depth,x=x,z=z,y=y,ground=ground,material=mat,
                                          blocked=blocked,tile=tile_key(x,z,city.size))
            yield dict(way=deck['way'],name=deck['name'],category=category,
                       levels='mesh' if deck.get('meshLevels') else 'profile',
                       samples=count,missing=missing,
                       peaks=[dict(kind=k,source=s,**p) for (k,s),p in peaks.items()])


def lanes(city):
    counts = Counter()
    rows = []
    for key in sorted(city.keys):
        raw,_ = city.load(key)
        counts['tiles'] += 1
        for mode in ('roads','paths'):
            for ident,points in raw[mode]:
                counts[mode] += 1
                peak = None
                for d,(x,y,z) in stations(points):
                    x,z = snap(x),snap(z)
                    hit = city.at(x,z)
                    if hit is None:
                        counts['missing'] += 1
                        continue
                    mat,ground,blocked = hit
                    depth = ground-y
                    if depth>.1 and (peak is None or depth>peak['depth']):
                        peak = dict(owner=key,mode=mode,id=ident,d=d,x=x,y=y,z=z,ground=ground,
                                    depth=depth,material=mat,blocked=blocked,tile=tile_key(x,z,city.size))
                if peak:
                    rows.append(peak)
    return dict(counts=counts,peaks=rows)


def ordinary(city, source):
    """OSM ground ways, including those outside the actor-generation corridor."""
    import numpy as np
    import shapely as sh
    from compiler.geo import xz
    from compiler.layout import PATH_WIDTH, ROAD_WIDTH
    from .packed_lanes import WALK

    digest = hashlib.sha256()
    by_tile = {}
    counts = Counter()
    with source.open('rb') as stream:
        for line in stream:
            digest.update(line)
            if b'"highway"' not in line:
                continue
            ident,tags,coords = json.loads(line)
            kind = tags.get('highway','')
            if not ident.startswith('w') or len(coords)<2:
                continue
            if kind not in PATH_WIDTH and kind.removesuffix('_link') not in ROAD_WIDTH:
                continue
            if (tags.get('area')=='yes' or tags.get('indoor') or tags.get('incline') or
                    tags.get('layer','0')!='0' or tags.get('level','0')!='0' or
                    any(tags.get(k,'no')!='no' for k in ('bridge','tunnel','covered'))):
                counts['excludedWays'] += 1
                continue
            line = sh.LineString(xz(coords))
            if line.is_empty or line.length==0:
                continue
            counts['ways'] += 1
            points = sh.get_coordinates(line.segmentize(1.0))
            keys = np.floor(points/city.size).astype(int)
            for batch in np.split(points,np.flatnonzero(np.any(np.diff(keys,axis=0),axis=1))+1):
                key = tile_key(*batch[0],city.size)
                if key in city.keys:
                    by_tile.setdefault(key,[]).append((ident,kind,batch))
                else:
                    counts['outside'] += len(batch)
    rows = []
    for key,batches in sorted(by_tile.items()):
        for ident,kind,points in batches:
            peak = None
            for x,z in points:
                mat,y,blocked = city.at(float(x),float(z))
                counts['samples'] += 1
                if mat not in WALK:
                    counts['otherMaterial'] += 1
                if y<city.meta['sea']+.048:
                    counts['wet'] += 1
                    if peak is None or y<peak['y']:
                        peak = dict(source=ident,kind=kind,tile=key,x=x,z=z,y=y,
                                    material=mat,blocked=blocked)
            if peak:
                rows.append(peak)
    return dict(sha256=digest.hexdigest(),tiles=len(by_tile),counts=counts,wet=rows)


def overlap(city, deck):
    """Approximate exposed area on one single-level crossing at 10 cm spacing."""
    import numpy as np

    if deck.get('meshLevels'):
        raise ValueError('Select a single-level crossing')
    samples = {}
    for _,_,tri in crossing_faces(deck):
        (x,y,z),(a,h,c),(r,k,t) = tri
        u,v,r,t = a-x,c-z,r-x,t-z
        det = u*t-v*r
        if abs(det)<1e-8:
            continue
        coords = np.array(tri)[:,[0,2]]
        i,j = np.floor(coords.min(0)*10).astype(int)
        l,n = np.ceil(coords.max(0)*10).astype(int)
        xx,zz = (np.mgrid[i:l,j:n].reshape(2,-1)+.5)/10
        f = ((xx-x)*t-(zz-z)*r)/det
        g = ((zz-z)*u-(xx-x)*v)/det
        keep = (f>=0)&(g>=0)&(f+g<=1)
        for px,pz,py in zip(xx[keep],zz[keep],(y+f*(h-y)+g*(k-y))[keep]):
            samples[px,pz] = max(py,samples.get((px,pz),py))
    covered = missing = 0
    for (x,z),y in samples.items():
        hit = city.at(float(x),float(z))
        if hit is None:
            missing += 1
        elif hit[1]-y>.1:
            covered += 1
    return dict(way=deck['way'],areaM2=len(samples)/100,missingM2=missing/100,
                above10cmM2=covered/100)


def audit(root, source=None, areas=()):
    city = City(lambda name:(root/name).read_bytes())
    raw = city.read('paths.rc')
    paths = json.loads(gzip.decompress(raw))
    crossings = {b['way']:b for b in paths['crossings']}
    return dict(areas=[overlap(city,crossings[key]) for key in areas],
                manifest=city.manifest_hash,paths=hashlib.sha256(raw).hexdigest(),
                ordinary=ordinary(city,source) if source else None,
                decks=list(inspect(city,paths)),lanes=lanes(city))


if __name__=='__main__':
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('city',type=Path)
    parser.add_argument('--osm',type=Path,help='Matching normalized features.jsonl')
    parser.add_argument('--area',action='append',default=[],help='Estimate overlap for crossing way ID')
    args = parser.parse_args()
    print(json.dumps(audit(args.city,args.osm,args.area),allow_nan=False))
