"""Optional line 12 landing kit. Read the finished bake without modifying it."""
import argparse
import base64
import gzip
import hashlib
import json
import math
from pathlib import Path

import numpy as np
import osmium
import shapely as sh
from pyproj import Transformer

from .geo import CACHE, ORIGIN, OUT, T, pack, xz

GATES = {1375221198: 'no', 1375221354: 'no', 6461325192: 'permissive',
         8935618296: 'permissive', 13056089621: 'locked'}
AREAS = (122522041, 1571371700, 480191028, 576081576, 1293087515)
WAYS = {*AREAS, *range(688861634, 688861639), 123263492, 123263501, 965902555,
        965902556, 1032714874, 1164347708, 1293087514}


def compile_piers(city, osm):
    hashes = {}

    def read(path, key):
        data = path.read_bytes()
        hashes[key] = hashlib.sha256(data).hexdigest()
        return json.loads(gzip.decompress(data) if path.suffix == '.rc' else data)

    meta = read(city/'city.json', 'city.json')
    if (meta['origin'] != ORIGIN.tolist() or meta['tileSize'] != T or
            meta['crs'] != 'EPSG:3879' or meta['verticalDatum'] != 'N2000'):
        raise ValueError('Unexpected city coordinate system')
    paths = read(city/'paths.rc', 'paths.rc')
    crossing, = [c for c in paths['crossings'] if c['way'] == 'w1032714874']
    tiles = {}

    def terrain(x, z):
        i, k = math.floor(x/T), math.floor(z/T)
        if (i, k) not in tiles:
            key = f'tiles/{i}_{k}.rc'
            tile = read(city/key, key)
            h = np.frombuffer(base64.b64decode(tile['h']), '<i2').reshape(T+1, T+1)
            tiles[i, k] = tile, h
        return float(tiles[i, k][1][round(z-k*T), round(x-i*T)])*.01

    # Read raw gates as the shared normalised extract omits access tags.
    pbf = osm/'Helsinki.osm.pbf'
    with pbf.open('rb') as f:
        hashes[pbf.name] = hashlib.file_digest(f, 'sha256').hexdigest()
    project = Transformer.from_crs(4326, 3879, always_xy=True)
    gates = {}
    for n in osmium.FileProcessor(pbf, osmium.osm.NODE).with_filter(osmium.filter.KeyFilter('barrier')):
        if n.id in GATES:
            state = 'locked' if n.tags.get('locked') == 'yes' else n.tags.get('access')
            if n.tags['barrier'] != 'gate' or state != GATES[n.id]:
                raise ValueError(f'Recheck gate n{n.id}')
            gates[n.id] = xz(project.transform(n.location.lon, n.location.lat)).round(3)
    ways = {}
    with (osm/'features.jsonl').open('rb') as f:
        digest = hashlib.sha256()
        for row in f:
            digest.update(row)
            name, _, coords = json.loads(row)
            if name.startswith('w') and int(name[1:]) in WAYS:
                ways[int(name[1:])] = xz(coords).round(3)
        hashes['features.jsonl'] = digest.hexdigest()
    if ways.keys() != WAYS or gates.keys() != GATES.keys():
        raise ValueError('Landing source IDs changed. Review outlines and access.')
    areas = {key: sh.Polygon(ways[key]) for key in AREAS}
    sea = meta['sea']
    decks = []

    def make(key, outline, axis, profile, angle):
        # Split the outline at each grade break. The shader and Ground share
        # these linear grades. No deck vertices are sampled from wet cells.
        outline = sh.orient_polygons(outline)
        if not outline.is_valid or outline.geom_type != 'Polygon' or outline.interiors:
            raise ValueError(f'Check landing topology w{key}')
        deck = dict(source=f'w{key}', ring=list(outline.exterior.coords)[:-1],
                    axis=axis, profile=profile, angle=angle, parts=[], edges=[],
                    barriers=[], fixtures=[], areas=[])
        decks.append(deck)
        for id_, area in areas.items():
            if outline.covers(area.representative_point()):
                deck['areas'].append([f'w{id_}', ways[id_].tolist()])
        for (lo, _), (hi, _) in zip(profile, profile[1:]):
            band = sh.box(lo, -9000, hi, 9000) if axis == 0 else sh.box(-9000, lo, 9000, hi)
            for part in sh.get_parts(outline.intersection(band)):
                if part.area > .0001:
                    deck['parts'].append(list(part.exterior.coords)[:-1])
            for line in sh.get_parts(outline.boundary.intersection(band)):
                if line.length < .001:
                    continue
                for a, b in zip(line.coords, list(line.coords)[1:]):
                    x, z = (np.array(a)+b)/2
                    # Keep shore ends and berthing faces clear of handrails.
                    if key == 122522041:
                        rail = (x > 1852 and x < 1876) or (1849 < x < 1853 and -603 < z < -570)
                    elif key == 480191028:
                        rail = 3542 < x < 3577 and abs(a[0]-b[0]) > .45
                    elif key == 576081576:
                        rail = 425 < z < 435 and abs(a[1]-b[1]) > .6
                    else:
                        rail = 3656 < x < 3670 and abs(a[0]-b[0]) > .6
                    deck['edges'].append([a, b, bool(rail)])
        return deck

    def barrier(deck, a, b, kind='fence'):
        deck['barriers'].append([list(a), list(b), kind])

    def fixture(deck, kind, x, z, angle):
        if not sh.Polygon(deck['ring']).covers(sh.Point(x, z)):
            raise ValueError(f'Fixture off deck at {x}, {z}')
        deck['fixtures'].append([kind, x, z, angle])

    # The two paved paths bridge the last raster cell at the closed end.
    north = [sh.LineString(ways[i]).buffer(1.05) for i in (123263492, 123263501)]
    apron = sh.union_all(north).convex_hull.intersection(sh.box(1874, -612, 1879, -603))
    west = sh.union_all([areas[122522041], areas[1571371700], apron])
    for key in range(688861634, 688861639):
        walk = sh.LineString(ways[key])
        # Changed geometry should trigger a new review, not a floating gate.
        if not west.buffer(.01).covers(walk.intersection(sh.box(1840, -615, 1886, -550))):
            raise ValueError(f'West float no longer covers w{key}')
    level = max(terrain(1879, -607), terrain(1885, -565), terrain(1890, -562))+.075
    zoo = make(122522041, west, 0, [(1840, sea+.83), (1861, sea+.83),
                                     (1876, level), (1900, level)], .054)
    booth, = [b for b in tiles[9, -3][0]['buildings'] if b['id'] == 'b832854']
    zoo['obstacle'] = booth['rings'][0][0]
    a, b = gates[1375221198], gates[1375221354]
    delta = (b-a)*.49
    barrier(zoo, a-delta, b+delta, 'gate')
    for a, b in zip(ways[965902555], ways[965902555][1:]):
        barrier(zoo, a, b)
    # Leave both permissive openings clear at the transverse fence.
    for a, b in zip(ways[965902556], ways[965902556][1:]):
        v = (b-a)/np.linalg.norm(b-a)
        if min(np.linalg.norm(a-gates[g]) for g in (6461325192, 8935618296)) < .05:
            a = a+v*.78
        else:
            b = b-v*.78
        barrier(zoo, a, b)
    fixture(zoo, 'ring', 1857, -610.94, .054)
    fixture(zoo, 'ring', 1859, -561.03, .054)
    fixture(zoo, 'lamp', 1871, -609.91, .054)
    fixture(zoo, 'lamp', 1872, -565.65, .054)
    fixture(zoo, 'ring', 1851.85, -588, 1.625)

    # Replace the estimated-width bridge, including its shore approach. The
    # baked causeway has a pronounced crest above the old bridge at x=3566.
    crest = max(terrain(x, 81) for x in range(3563, 3573))+.09
    shore = terrain(3578, 76)+.07
    ferry = make(480191028, areas[480191028].union(sh.Polygon(crossing['outline'])), 0,
                 [(3520, sea+1.05), (3539, sea+1.05), (3563, crest), (3572, crest),
                  (3578, shore), (3582, shore)], -.167)
    ferry['areas'].append(['w1032714874', crossing['outline']])
    x, z = gates[13056089621]
    barrier(ferry, (x-.52, z-3.35), (x+.52, z+3.35), 'gate')
    shed, = [b for b in tiles[18, 0][0]['buildings'] if b['id'] == 'b831889']
    ferry['shed'] = shed['rings'][0][0]
    fixture(ferry, 'ring', 3542, 88.8, -.167)
    fixture(ferry, 'ring', 3527.25, 82.1, 1.714)
    fixture(ferry, 'lamp', 3559, 79.35, -.167)
    fixture(ferry, 'lamp', 3531, 99.8, -.167)

    # South pair: extend along the wood / gravel walks to dry support only.
    neck = sh.LineString(ways[1164347708][:2]).buffer(.66, cap_style='square')
    south = make(576081576, areas[576081576].union(neck), 1,
                 [(400, sea+.85), (426, sea+.85), (434, terrain(3676, 435)+.08),
                  (440, terrain(3676, 436)+.08)], 1.509)
    south['areas'].append(['w1164347708', list(neck.exterior.coords)])
    path = sh.LineString(ways[1293087514][::-1])
    neck = sh.LineString([path.coords[0], path.interpolate(5.2)]).buffer(1.18, cap_style='square')
    end = terrain(3673, 436)+.08
    outer = make(1293087515, areas[1293087515].union(neck), 0,
                 [(3640, sea+.85), (3660, sea+.85), (3671, end), (3680, end)], .677)
    outer['areas'].append(['w1293087514', list(neck.exterior.coords)])
    for deck, (x, z), light, ring in [
            (south, (3676.22, 420), (3673.75, 424.8), (3672.62, 410)),
            (outer, (3652, 420.8), (3659, 424), (3648, 415.6))]:
        fixture(deck, 'shelter', x, z, deck['angle'] + (math.pi if deck is south else 0))
        fixture(deck, 'lamp', *light, deck['angle'])
        fixture(deck, 'ring', *ring, deck['angle'])
    return dict(version=1, sea=sea, hashes=hashes, decks=decks,
                gates={f'n{k}': [v.tolist(), GATES[k]] for k, v in gates.items()},
                ways=sorted(f'w{i}' for i in WAYS))


if __name__ == '__main__':
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('--city', type=Path, default=OUT)
    parser.add_argument('--osm', type=Path, default=CACHE/'osm')
    parser.add_argument('--output', type=Path, required=True)
    args = parser.parse_args()
    pack(args.output, compile_piers(args.city, args.osm))
