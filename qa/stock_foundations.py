"""Replay partial registry matches on an unmodified packed city. No tile writes."""
from base64 import b64decode
from collections import Counter
import json
from pathlib import Path
import sys
from types import SimpleNamespace

import numpy as np
from scipy.ndimage import map_coordinates
import shapely as sh

sys.path.insert(0,str(Path(__file__).resolve().parents[1]))
from compiler.geo import CACHE, Feature, GRID, Layer, OUT, T, X0, Z0, osm, read, registry, xz
from compiler.perustus import FITTED, ORDINARY, SPECIAL, fit, floor_edges, protected, trace
from compiler.terrain import completed_water
from qa.perustus import PackedCity


def decode(b):
    kind = '<i4' if b.get('wide') else '<i2'
    return np.frombuffer(b64decode(b['tri']),kind).reshape(-1,3,3).astype(np.int64)


def candidates(city, buildings, counts):
    for key,b,o in city.buildings(city.keys):
        f = buildings.get(b['id'])
        if (not f or not b['mesh'] or b.get('landmark') or f.id in SPECIAL or b['ratu'] in FITTED
                or f.get('tyyppi') not in ORDINARY or f.g.geom_type!='Polygon'
                or not f.g.is_valid or f.g.interiors or f.g.area<25):
            counts['outside scope'] += 1
            continue
        t = decode(b)
        base = t[:,:,1].min()
        edges = floor_edges(t)
        if base < round(b['base']*100) or edges is None:
            counts['already lowered or no simple floor'] += 1
            continue
        world = edges*.01+o[[0,2]]
        matched = sh.covers(f.g.boundary.buffer(.35),sh.linestrings(world))
        if matched.all() or not matched.any():
            counts['complete or zero match'] += 1
            continue
        points,_ = trace(world)
        h = city.sample(points)[0]
        if not (h.min()>=35 and 2<=base-h.min()<=165 and base-h.max()>=-360):
            counts['grade or missing tile'] += 1
            continue
        yield key,f,b,o


def replay(select=candidates, verify=None, *, approach_only=False):
    packed = PackedCity(OUT)
    registry_layer = registry('buildings')
    buildings = registry_layer.by_id
    ways,nodes = osm()
    bridges = Layer(f for f in ways if f.get('bridge') not in (None,'no'))
    sea = completed_water(ways)[0]
    rails = read(CACHE/'rails/tracks.geojson')['features']
    tracks = Layer(Feature(str(i),sh.LineString(xz(f['geometry']['coordinates'])),{})
                   for i,f in enumerate(rails))
    h = np.zeros(GRID,'f')

    def height(xy):
        return map_coordinates(h,[xy[:,1]-Z0,xy[:,0]-X0],order=1)

    def water(xy):
        return np.array([sea.touches(sh.MultiPoint(xy),1)])

    land = SimpleNamespace(h=h,height=height,in_water=water)
    city = SimpleNamespace(buildings=registry_layer,land=land,ways=ways,nodes=nodes,bridges=bridges,
                           crossings=Layer([]),tracks=tracks,counts=Counter())
    counts = Counter()
    changes = {}
    for key,f,b,o in select(packed,buildings,counts):
        blocked = protected(city,f.g,f.g,separate_doors=True)
        if approach_only:
            if not blocked or protected(city,f.g,f.g,separate_doors=True,approaches={}):
                counts['no exterior approach exemption'] += 1
                continue
        elif blocked:
            counts['protected registry'] += 1
            continue
        # The local replay loads a one-tile halo only.
        if abs(decode(b)[:,:,[0,2]]).max()>(T*1.5-2)*100:
            counts['outside halo'] += 1
            continue
        i,k = map(int,key.split('_'))
        for u in range(i-1,i+2):
            for v in range(k-1,k+2):
                tile = packed.tile(f'{u}_{v}')
                if tile:
                    x,z = u*T-X0,v*T-Z0
                    h[z:z+T+1,x:x+T+1] = tile[1]*.01
        first,second = b.copy(),b.copy()
        n = fit(city,f,first,o)
        if not n:
            counts['slab, terrain or edge veto'] += 1
            continue
        assert fit(city,f,second,o)==n and first==second
        if verify:
            verify(packed,city,key,b,first,o)
        t = decode(first)
        assert np.array_equal(t[:-n],decode(b))
        faces = t[-n::2]
        world = faces[:,:2,:][:,:,[0,2]]*.01+o[[0,2]]
        points,owner = trace(world)
        grade = packed.sample(points)[0]
        assert (grade-faces[owner,2,1]>=7.99).all()
        gap = faces[owner,0,1]-grade
        print(key,f.id,n//2,round(gap.max()),world[owner[gap.argmax()]].tolist(),b['address'],flush=True)
        changes.setdefault(key,{})[f.id] = first['tri']
        counts['supported'] += 1
        counts['panels'] += n//2
    print(len(changes),'tiles',counts)
    return changes


if __name__=='__main__':
    changes = replay()
    if len(sys.argv)==2:
        Path(sys.argv[1]).write_text(json.dumps(changes))
