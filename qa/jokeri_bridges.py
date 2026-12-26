"""CPU bridge fixture. Run with python -m qa.jokeri_bridges."""
import json
from types import SimpleNamespace
from unittest.mock import patch

import numpy as np
import rasterio
import shapely as sh
from scipy.ndimage import map_coordinates

from compiler import geo, jokeri, jokeri_bridges, jokeri_grade, jokeri_platforms, landings
from compiler.geo import CACHE, ORIGIN, Feature, Layer, along, compact, xz
from compiler.height_owners import Ground


def fixture():
    profile = jokeri_platforms.fit(jokeri.load())
    inventory = jokeri_grade.fit(profile)
    for r in profile.routes.values():
        r.finish()
    ways = []
    with (CACHE/'extent/osm/features.jsonl').open() as stream:
        for line in stream:
            if line.startswith('["w') and ('"bridge"' in line or '"tunnel"' in line):
                key, tags, coords = json.loads(line)
                ways.append(Feature(key, sh.LineString(xz(coords)), tags))
    with patch.object(geo, 'HEL', CACHE/'extent/helsinki/normalized'):
        water = geo.registry('water')
        streets = Layer(f for f in geo.registry('streets') if f.get('paatyyppi') == 'Silta')
    return profile, inventory, Layer(ways), water, streets


def build(profile, inventory, ways, sea, streets):
    # Allocate only the touched pages of the expanded terrain lattice.
    x0,z0,x1,z1 = np.array([-42,-39,39,13])*192
    shape = (z1-z0+1, x1-x0+1)
    h = np.zeros(shape, dtype=np.float32)
    water = np.zeros(shape, dtype=bool)

    def height(xy):
        return map_coordinates(h, (xy[:,1]-z0, xy[:,0]-x0), order=1)

    land = Ground(jokeri=profile, jokeri_inventory=inventory, h=h, water=water, height=height)
    city = SimpleNamespace(land=land, ways=ways, streets=streets, surfaces=Layer([]), crossings=Layer([]),
                           shore=SimpleNamespace(layer=Layer([]), by_way={}))
    with rasterio.open(CACHE/'extent/helsinki/raw/terrain.tif') as src:
        for row in inventory['15-1']:
            if row['kind'] not in ('bridge', 'lower'):
                continue
            r = profile.routes['15-1']
            xy = r.xy[(r.station >= row['start']) & (r.station <= row['end'])]
            a,b = np.floor(xy.min(axis=0)).astype(int)-65
            c,d = np.ceil(xy.max(axis=0)).astype(int)+65
            i,j = src.index(*(ORIGIN+[a,-b]))
            h[b-z0:d-z0,a-x0:c-x0] = src.read(1,window=((i,i+d-b),(j,j+c-a)))
            for area in sea.near(sh.box(a,b,c,d)):
                water[b-z0:d-z0,a-x0:c-x0] |= sh.intersects_xy(area.g, np.arange(a,c), np.arange(b,d)[:,None])
    h[water] = -1.6
    wet_heights = h[water].copy()
    with patch.multiple(landings, X0=x0, Z0=z0, X1=x1, Z1=z1):
        jokeri_bridges.prepare(city)
    np.testing.assert_array_equal(h[water], wet_heights)
    compact([deck.p for deck in city.crossings])
    return city


def mesh(deck, xy):
    triangles = np.concatenate([np.reshape(face[2], (-1,3,3)) for face in deck.get('faces')])
    vertices = triangles[:,:,[0,2]]
    result = np.full(len(xy), np.nan)
    points, faces = sh.STRtree(sh.polygons(vertices)).query(sh.points(xy), predicate='intersects')
    a,b,c = vertices[faces].transpose(1,0,2)
    uv = np.linalg.solve(np.stack([b-a,c-a],axis=2), (xy[points]-a)[...,None])[...,0]
    result[points] = (triangles[faces,:,1]*np.column_stack((1-uv.sum(axis=1), uv))).sum(axis=1)
    return result


def audit(city):
    land = city.land
    for deck in land.jokeri_decks:
        for r in land.jokeri.routes.values():
            stations = along(r.line, sh.get_coordinates(deck.g.intersection(r.line)))
            lo,hi = stations.min(), stations.max()
            xyz = r.pose(np.arange(lo-4, hi+4, .2))
            xy = xyz[:,[0,2]]
            top = mesh(deck, xy)
            ground = land.height(xy)
            on = sh.contains_xy(deck.g.buffer(-.002), *xy.T)
            gap = np.abs(xyz[:,1]-.035-np.where(on,top,ground))
            yield dict(deck=deck.id, route=r.key, mesh=float(gap[on].max()),
                       seam=float(gap[~on].max()), protrusion=float((ground-xyz[:,1]).max()))


if __name__ == '__main__':
    for record in audit(build(*fixture())):
        print(json.dumps(record, allow_nan=False))
