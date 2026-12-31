"""One horizontal convention throughout the compiler: x east, z south, y up."""
from dataclasses import dataclass
import os
import gzip
import json
from pathlib import Path
import zlib

import numpy as np
import shapely as sh
from shapely import LineString, Point, Polygon, STRtree, box

from . import robust

robust.install()

ROOT = Path(__file__).resolve().parents[1]
CACHE = ROOT / '.local/sources'
# A subset build uses the same geographic IDs. Keep this explicit so that
# a partially downloaded northern cache cannot silently change the world.
CENTRAL = ('12','13','11','2','3','5','7','9','1','1T','5T','4','10','6','8')
LINES = tuple(os.environ.get('RATIKKA_LINES', ','.join(CENTRAL)).split(','))
JOKERI = LINES == (*CENTRAL,'15')
FULL = LINES == CENTRAL or JOKERI
if not FULL and LINES not in (('12',), ('12','13'), ('12','13','11'), ('12','13','11','2','3')):
    raise ValueError('Use the central service set, optionally followed by 15, or the ordered prefix through 12, 13, 11 or 3')
NORTH = '13' in LINES
SOUTH = '2' in LINES
GEODATA = Path(os.environ.get('RATIKKA_GEODATA', CACHE/'extent' if JOKERI else CACHE/'kaari' if FULL else CACHE/'etela' if SOUTH else CACHE/'north' if NORTH else CACHE))
HEL = GEODATA / 'helsinki/normalized'
OUT = Path(os.environ.get('RATIKKA_OUT', ROOT / 'web/city'))
T = 192
# Tile names are the multiple of T at each northwest corner, in metres from ORIGIN.
if JOKERI:
    extent = json.loads((GEODATA/'manifest.json').read_text())
    bounds = extent['tiles']
    if (len(bounds)!=4 or not all(type(v) is int for v in bounds) or
            bounds[0]>-42 or bounds[1]>-39 or bounds[2]<39 or bounds[3]<13):
        raise ValueError('Extent requires a complete grid through Keilaniemi and Itäkeskus')
    X0, Z0, X1, Z1 = (i*T for i in bounds)
    # Players stay inside. The strip gets full tiles, and the rest of the margin is seen from far away only.
    INNER, STRIP = extent.get('inner', bounds), set(map(tuple, extent.get('strip', ())))
else:
    X0, Z0, X1, Z1 = (-24*T,-29*T,37*T,13*T) if FULL else (-15*T,-21*T,37*T,13*T) if SOUTH else (-10*T, -21*T, 37*T, 5*T) if NORTH else (-5*T, -14*T, 37*T, 5*T)
    INNER, STRIP = [v//T for v in (X0, Z0, X1, Z1)], set()
ORIGIN = np.array([25497000.,6673000.])
BOUND = box(X0, Z0, X1, Z1)
GRID = (Z1-Z0+1, X1-X0+1)


def xz(en):
    return (np.asarray(en, dtype='float64') - ORIGIN) * (1.,-1.)


def digest(key):
    return zlib.crc32(str(key).encode()) & 0x7fffffff


def compact(data):
    return json.dumps(data, ensure_ascii=False, separators=(',',':'), allow_nan=False).encode()


def own_city(text):
    """A city that a tool may change in place. A link would change the city of somebody else."""
    path = Path(text)
    if path.is_symlink():
        raise ValueError
    return path


def write(path, data):
    path.parent.mkdir(parents=True, exist_ok=True)
    part = path.with_suffix(path.suffix+'.tmp')
    part.write_bytes(data)
    part.replace(path)


def pack(path, obj):
    write(path, gzip.compress(compact(obj), compresslevel=5, mtime=0))


def read(path):
    return json.loads(path.read_bytes())


def points_at(line, station):
    return sh.get_coordinates(sh.line_interpolate_point(line, np.clip(station,0,line.length)))


def along(line, xyz):
    return sh.line_locate_point(line, sh.points(xyz))


def parts(g):
    if g.is_empty:
        return
    if hasattr(g,'geoms'):
        for component in g.geoms:
            yield from parts(component)
    else:
        yield g


def area_only(g):
    if not g.is_valid:
        g = sh.make_valid(g)
    if g.geom_type in ('Polygon','MultiPolygon'):
        return g
    return sh.union_all([p for p in parts(g) if p.geom_type=='Polygon'])


def minus(a, b):
    """a without b. Dense land cover can defeat the exact overlay, so retry on a millimetre grid."""
    try:
        return a.difference(b)
    except sh.errors.GEOSException:
        return sh.difference(sh.make_valid(a), sh.make_valid(b), grid_size=.001)


@dataclass(slots=True)
class Feature:
    id: str
    g: object
    p: dict

    def get(self, name, default=None):
        return self.p.get(name, default)

    def cut(self, shape):
        return Feature(self.id, self.g.difference(shape), self.p)


class Layer:
    """Immutable geometry index, stable IDs and deterministic spatial queries."""
    def __init__(self, features):
        self.features = list(features)
        self.by_id = {f.id:f for f in self.features}
        self.index = STRtree([f.g for f in self.features])
        if len(self.by_id) != len(self.features):
            raise ValueError(f'Duplicate feature in {self.features[0].id} layer')

    def __iter__(self):
        return iter(self.features)

    def __len__(self):
        return len(self.features)

    def near(self, geometry, d=0):
        indices = self.index.query(geometry, predicate='dwithin', distance=d) if d else \
                  self.index.query(geometry, predicate='intersects')
        return [self.features[i] for i in np.sort(indices)]

    def union(self, geometry, d=0):
        return sh.union_all([f.g for f in self.near(geometry,d)])

    def touches(self, geometry, d=0):
        return bool(self.index.query(geometry, predicate='dwithin', distance=d).size)

    def nearest(self, geometry):
        return self.features[self.index.nearest(geometry)]


def registry(name):
    features = read(HEL / f'{name}.geojson')['features']
    shapes = sh.from_geojson([compact(f['geometry']) for f in features])
    shapes = sh.transform(shapes,xz)
    return Layer(Feature(name[0]+str(f['properties']['source_id']), g, f['properties'])
                 for f,g in zip(features,shapes) if not g.is_empty)


def osm():
    ways,nodes = [],[]
    with (GEODATA/'osm/features.jsonl').open() as source:
        for record in source:
            ident,tags,positions = json.loads(record)
            if ident[0]=='n':
                nodes.append(Feature(ident,Point(xz(positions)),tags))
            else:
                x = xz(positions)
                if len(x)<2:
                    continue
                g = LineString(x)
                if g.length > 0.02:
                    ways.append(Feature(ident,g,tags))
    return Layer(ways),Layer(nodes)


def inside(i,k):
    return INNER[0]<=i<INNER[2] and INNER[1]<=k<INNER[3]


def cells():
    for k in range(Z0//T,Z1//T):
        for i in range(X0//T,X1//T):
            yield i,k,box(i*T,k*T,(i+1)*T,(k+1)*T)
