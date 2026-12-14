"""Find ground stairs by agreement of YLRE footprints, OSM ways and packed heights."""
from base64 import b64decode
from functools import cache
import gzip
import json

import numpy as np
import shapely as sh

from .geo import GEODATA, HEL, OUT, T, compact, pack, read, write, xz

# Reviewed source pairs only. Deck approaches and authored landmark meshes
# need review in the running client before promoting another candidate.
REVIEWED = {('s42886', 'w24284593'), ('s43303', 'w909296456')}


def ground_way(tags):
    return (tags.get('highway') == 'steps' and tags.get('incline') in ('up','down')
            and tags.get('layer','0') == '0' and tags.get('access') not in ('no','private')
            and all(tags.get(k,'no') == 'no' for k in
                    ('bridge','tunnel','indoor','covered','conveying','ramp')))


def footprint(poly, line):
    """Orient the long axis uphill. Reject bends, partial overlaps and plazas."""
    rect = poly.minimum_rotated_rectangle
    if rect.area == 0 or poly.area < .88*rect.area:
        return
    p = np.array(rect.exterior.coords[:4])
    if np.linalg.norm(p[1]-p[0]) > np.linalg.norm(p[2]-p[1]):
        p = np.roll(p,1,axis=0)
    width = np.linalg.norm(p[1]-p[0])
    a,b = (p[0]+p[1])/2,(p[2]+p[3])/2
    if not 1.5 <= width <= 7 or not 5 <= np.linalg.norm(b-a) <= 35:
        return
    if np.dot(b-a,np.subtract(line.coords[-1],line.coords[0])) < 0:
        a,b = b,a
    axis = sh.LineString([a,b])
    if (line.length <= axis.length*1.35 and line.intersection(poly).length >= .8*axis.length
            and line.within(axis.buffer(2.8))):
        return a,b,width


@cache
def inventory():
    ways = {}
    with (GEODATA/'osm/features.jsonl').open() as source:
        for row in source:
            if '"steps"' not in row:
                continue
            key,tags,points = json.loads(row)
            if key.startswith('w') and ground_way(tags):
                ways[key] = sh.LineString(xz(points if tags['incline']=='up' else points[::-1]))
    ids = list(ways)
    tree = sh.STRtree(list(ways.values()))
    tiles = {}
    for feature in read(HEL/'streets.geojson')['features']:
        tags = feature['properties']
        if not (tags.get('alatyyppi') or '').lower().endswith('portaat'):
            continue
        poly = sh.transform(sh.geometry.shape(feature['geometry']),xz)
        matches = tree.query(poly,predicate='intersects')
        if len(matches) != 1:
            continue
        way = ids[matches[0]]
        fit = footprint(poly,ways[way])
        if fit is None:
            continue
        lo,hi = np.array(poly.bounds).reshape(2,2)
        cell = tuple(np.floor((lo-3)/T).astype(int))
        if np.any(np.floor((hi+3)/T)!=cell):
            continue
        pair = ('s'+str(tags['source_id']),way)
        tiles.setdefault(cell,{})[pair] = fit
    return tiles


def flight(raw, fit):
    a,b,width = fit
    origin = np.array([raw['i'],raw['k']])*T
    h = np.frombuffer(b64decode(raw['h']),'<i2').reshape(T+1,T+1)
    def height(p):
        x,z = np.rint(p-origin).astype(int)
        return int(h[z,x])*.01
    length = np.linalg.norm(b-a)
    u = (b-a)/length
    low,high = height(a),height(b)
    rise = high-low
    if rise < 1 or not .16 <= rise/length <= .55:
        return
    count = round(rise/.165)
    if not .27 <= length/count <= 1.1:
        return
    # Keep a generous skirt around the flight for the 1 m terrain triangles.
    # Never modify source heights, so attaching again uses identical ties.
    z,x = np.indices(h.shape)
    dx,dz = x+origin[0]-a[0],z+origin[1]-a[1]
    s,t = dx*u[0]+dz*u[1],abs(dz*u[0]-dx*u[1])
    weight = np.clip(width/2+2.25-t,0,1)*np.clip(np.minimum(s,length-s)+1.55,0,1)
    bed = low+np.clip(s/length,0,1)*rise-.045
    samples = np.rint(h+weight*(bed*100-h)).astype(int)
    changed = np.flatnonzero(samples!=h)
    if np.max(abs(samples-h)) > 275:
        return
    # A transport surface, wet cell or platform takes priority over a stair.
    factor = raw['factor']
    ground = np.frombuffer(b64decode(raw['ground']),'u1').reshape((T*factor+2,)*2)
    rows,cols = np.unravel_index(changed,h.shape)
    if np.isin(ground[1+rows*factor,1+cols*factor],[7,13,16,20,22,25,255]).any():
        return
    return dict(axis=np.round([*a,*b,width,low,high,count],4).tolist(),
                bed=np.column_stack([changed,samples.flat[changed]]).tolist())


def attach(raw):
    rows = []
    for pair,fit in sorted(inventory().get((raw['i'],raw['k']),{}).items()):
        if pair in REVIEWED:
            section = flight(raw,fit)
            if section is None:
                raise ValueError(f'Recheck stair ties {pair}')
            rows.append(dict(source=pair,**section))
    if rows:
        raw['steps'] = rows
    else:
        raw.pop('steps',None)


def authored(paths):
    """Project existing Kansi tread meshes to avoid reporting their sloped beds."""
    for deck in paths['crossings']:
        for rows in [deck.get('kansiSteps',[]),*deck.get('bankSteps',[])]:
            if rows:
                yield sh.MultiPoint(np.array(rows).reshape(-1,3)[:,::2]).convex_hull


def update(apply=False):
    existing = sh.STRtree(list(authored(json.loads(gzip.decompress((OUT/'paths.rc').read_bytes())))))
    cells = set(read(OUT/'city.json')['cells'])
    for (i,k),pairs in sorted(inventory().items()):
        if f'{i}_{k}' not in cells:
            continue
        path = OUT/'tiles'/f'{i}_{k}.rc'
        raw = json.loads(gzip.decompress(path.read_bytes()))
        for pair,fit in sorted(pairs.items()):
            axis = sh.LineString(fit[:2])
            if existing.query(axis,predicate='intersects').size:
                print(path.stem,*pair,'authored')
                continue
            section = flight(raw,fit)
            if section:
                print(path.stem,*pair,section['axis'],'reviewed' if pair in REVIEWED else 'review')
        if apply and REVIEWED.intersection(pairs):
            attach(raw)
            pack(path,raw)
    if apply:
        audit = read(OUT/'audit.json')
        audit['bytes'] = sum((OUT/'tiles'/f'{cell}.rc').stat().st_size for cell in cells)
        write(OUT/'audit.json',compact(audit))


if __name__ == '__main__':
    import argparse
    parser = argparse.ArgumentParser()
    parser.add_argument('--apply',action='store_true')
    update(parser.parse_args().apply)
