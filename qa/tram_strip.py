"""Replay changed material texels over a packed city, never altering the source."""
from base64 import b64decode, b64encode
import gzip
import json
from types import SimpleNamespace

import numpy as np
import shapely as sh

from compiler.geo import CACHE, xz, Layer, ROOT, OUT, T, registry, osm
from compiler.layout import City, municipal, ROAD
from compiler.space import Space
from compiler.tram_strip import resolve_reservations, outside_run, skewed_pair
from qa.packed_lanes import City as PackedCity


def compare(strip, out):
    def read(name):
        replacement = out / name.removeprefix('tiles/')
        return (replacement if replacement.exists() else OUT/name).read_bytes()

    before = PackedCity(lambda name: (OUT/name).read_bytes())
    after = PackedCity(read)
    with gzip.open(OUT/'paths.rc') as stream:
        routes = json.load(stream)['routes']
    matched = json.loads((CACHE/'rails/routes.json').read_bytes())['routes']
    lines = {k: sh.LineString(np.array(routes[k]['points'])[:,[0,2]])
             for k in ('13-0','13-1','11-0','11-1')}
    ends = [lines['13-0'].interpolate(s) for s in (3290,3750)]
    for key,line in lines.items():
        a,b = sorted(line.project(p) for p in ends)
        points = line.interpolate(np.arange(a,b,1.))
        original = sh.LineString(xz(matched[key]['points']))
        error = max(sh.distance(points,original))
        counts = [sum(city.at(*p.coords[0])[0]=='asphalt' for p in points)
                  for city in (before,after)]
        print(key,a,b,'matched error',error,'outside',max(sh.distance(points,strip.g)),
              'asphalt samples',counts)
        assert error < .01 and counts[0] > 100 and counts[1] == 0


def replay(streets, ways):
    strip = streets.by_id['s644610']
    strip.p.update(material=municipal(strip), priority=14)
    tracks = City.collect_tracks(SimpleNamespace(routes=[]))
    city = SimpleNamespace(streets=Layer([strip]), ways=ways, tracks=tracks,
                           platforms=Layer([]), grass_beds=Layer([]),
                           issue=lambda f,code,reason: print(f.id,code,reason))
    for f in streets:
        if f.get('alatyyppi') == 'Ajorata, muu':
            f.p.update(material=municipal(f))
            if skewed_pair(city,f):
                print('candidate before platform exclusions',f.id)
    city.surfaces = city.streets
    space = Space.__new__(Space)
    space.city = city
    space.trackbeds = space.make_beds()
    for t in tracks.near(strip.g):
        print(t.id, outside_run(t.g,strip.g))
    out = ROOT/'.local/tram-strip'
    out.mkdir(exist_ok=True,parents=True)
    tiles = []
    x,z,u,v = np.floor(np.array(strip.g.bounds)/T).astype(int)
    for i in range(x,u+1):
        for k in range(z,v+1):
            path = OUT/f'tiles/{i}_{k}.rc'
            tile = json.loads(gzip.decompress(path.read_bytes()))
            for _,points,*_ in tile['roads']:
                assert not sh.LineString(np.array(points)[:,[0,2]]).intersects(strip.g)
            tiles.append((tile,path.name,space.textures(i,k,tile['factor'])))
    resolve_reservations(city)
    assert strip.get('material') != ROAD
    for tile,name,before in tiles:
        after = space.textures(tile['i'],tile['k'],tile['factor'])
        packed = np.frombuffer(b64decode(tile['ground']),dtype='uint8').reshape(before.shape).copy()
        mask = (before != after) & (packed == before)
        print(name,mask.sum(), 'protected', ((before != after) & ~mask).sum())
        packed[mask] = after[mask]
        tile['ground'] = b64encode(packed.tobytes()).decode()
        tile.pop("edges",None)
        (out/name).write_bytes(gzip.compress(json.dumps(tile).encode()))
    compare(strip,out)


if __name__ == '__main__':
    replay(registry('streets'),osm()[0])
