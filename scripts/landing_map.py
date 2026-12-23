"""Draw the front page's map from a published city.

The page needs far less than the game: the lines, the shore, the rides of its trip, and
the houses, parks and streets around the tram part of it. Run this again when a new city
moves a line or a stop that the trip uses, and commit both files.

    .venv/bin/python scripts/landing_map.py web/city
"""
import argparse
import gzip
import json
from pathlib import Path

from shapely.geometry import LineString, Point, Polygon, box
from shapely.ops import substring, unary_union
from shapely.prepared import prep

OUT = Path(__file__).resolve().parents[1] / 'web/landing'
CENTRE = box(-3000, -3000, 6500, 2600)
TILE = 800  # metres, the squares that the page draws or skips
UNIT = 2    # metres per step in detail.json


def read(path):
    data = path.read_bytes()
    return json.loads(gzip.decompress(data) if data[:2] == b'\x1f\x8b' else data)


def flat(points):
    return [round(v) for point in points for v in point]


def pairs(points, tolerance):
    return flat(LineString(points).simplify(tolerance).coords)


def metro(city):
    """The two Metro branches as whole lines, and the stations of M1 from the east."""
    parts = {name: read(city / (name + '.json')) for name in ('kivenlahti', 'matinkyla', 'vuosaari', 'mellunmaki')}
    parts['metro'] = read(next(path for path in (city / 'metro.rc', city / 'trunk/metro.rc') if path.exists()))

    def track(name):
        part = parts[name]
        return [(p[1], p[3]) for p in (part['directions'] if 'directions' in part else part['tracks'])[0]['points']]

    west = track('kivenlahti') + track('matinkyla')
    m1 = LineString(west + track('metro') + track('vuosaari'))
    m2 = LineString(track('metro') + track('mellunmaki'))
    stations = {}
    for name in ('kivenlahti', 'matinkyla', 'metro', 'vuosaari'):
        for station in parts[name]['stations']:
            corners = station['platform']
            stations[station['fi']] = Point(sum(p[0] for p in corners) / len(corners),
                                            sum(p[2] for p in corners) / len(corners))
    return m1, m2, stations


def ride(line, track, stops, tolerance=4):
    """One vehicle's way through the trip. Stops carry their distance along the simplified track."""
    track = track.simplify(tolerance)
    return {'line': line, 'path': flat(track.coords),
            'stops': [[name, round(track.project(point)), round(point.x), round(point.y)] for name, point in stops]}


def rides(net, m1, stations):
    def service(key):
        route = net[key]
        return LineString(route['shape']), [(s[1], Point(s[2], s[3])) for s in route['stops']]

    def part(key, first, last, before=0):
        shape, stops = service(key)
        names = [name for name, _ in stops]
        stops = stops[names.index(first):names.index(last) + 1]
        return substring(shape, shape.project(stops[0][1]) - before, shape.project(stops[-1][1])), stops

    calls = [(name, point) for name, point in sorted(stations.items(), key=lambda row: -m1.project(row[1]))
             if m1.project(point) <= m1.project(stations['Hakaniemi'])]
    west = LineString(substring(m1, 0, m1.project(calls[0][1])).coords[::-1])
    # Some track before the first stop, for the tail of a vehicle that is drawn large on a wide map.
    return [ride('12', *part('12-0', 'Gunillankallio', 'Yliskylän keskusta', 4500)),
            ride('12', *service('12-1')),
            ride('4', *part('4-0', 'Aleksanterinkatu', 'Lasipalatsi', 260)),
            ride('I', *service('I-0')),
            ride('M1', west, calls)]


def water(rings):
    out = []
    for ring in rings:
        shape = Polygon(ring)
        if shape.area < 2500:
            continue
        shape = shape.simplify(9 if shape.intersects(CENTRE) else 28)
        if shape.geom_type == 'Polygon' and len(shape.exterior.coords) > 3:
            out.append(flat(shape.exterior.coords))
    return out


def detail(layers, trams):
    """Houses, parks and streets near the trams, delta-coded in squares."""
    near = prep(unary_union([track.buffer(1900) for track in trams]))
    tiles = {}

    def add(kind, points, at):
        row = []
        x = z = 0
        for px, pz in points:
            px, pz = round(px / UNIT), round(pz / UNIT)
            if row and (px, pz) == (x, z):
                continue
            row += [px - x, pz - z] if row else [px, pz]
            x, z = px, pz
        if len(row) >= (6 if kind in 'bg' else 4):
            square = tiles.setdefault((int(at[0] // TILE), int(at[1] // TILE)), {})
            square.setdefault(kind, []).append(row)

    for kind, layer, least, tolerance in (('b', 'buildings', 130, 2.6), ('g', 'green', 900, 5)):
        for item in layers[layer]:
            ring = item[1]
            if len(ring) < 4 or not near.contains(Point(ring[0])):
                continue
            whole = Polygon(ring).buffer(0)
            for shape in getattr(whole, 'geoms', [whole]):
                shape = shape.simplify(tolerance) if shape.area >= least else shape
                if shape.area >= least and shape.geom_type == 'Polygon':
                    add(kind, list(shape.exterior.coords)[:-1], ring[0])
    for kind, layer in (('m', 'main'), ('s', 'street'), ('m', 'bridge')):
        for item in layers[layer]:
            line = item[1]
            if len(line) > 1 and near.contains(Point(line[0])):
                add(kind, LineString(line).simplify(4).coords, line[0])
    return [[x * TILE, z * TILE, tiles[x, z]] for x, z in sorted(tiles)]


def main():
    parser = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    parser.add_argument('city', type=Path, help='a folder with the files of one published city')
    city = parser.parse_args().city
    net, atlas = read(city / 'network.rc')['routes'], read(city / 'kartta.rc')
    m1, m2, stations = metro(city)
    names = [*(str(n) for n in range(1, 14)), '15', 'I', 'P']
    # The L train calls everywhere on the coast line. The others share its track.
    names += [name for name in ('L',) if name + '-0' in net]
    lines = [[name, pairs(net[name + '-0']['shape'], 6)] for name in names]
    lines += [[name, pairs(track.coords, 6)] for name, track in (('M1', m1), ('M2', m2))]
    trip = rides(net, m1, stations)
    trams = [LineString(list(zip(r['path'][::2], r['path'][1::2]))) for r in trip if r['line'] in ('12', '4')]
    OUT.mkdir(exist_ok=True)
    for name, data in (('map.json', {'lines': lines, 'water': water(atlas['sea']), 'rides': trip}),
                       ('detail.json', detail(atlas['layers'], trams))):
        text = json.dumps(data, separators=(',', ':'), ensure_ascii=False) + '\n'
        (OUT / name).write_text(text)
        print(f'{name}: {len(text):,} bytes, {len(gzip.compress(text.encode())):,} compressed')


if __name__ == '__main__':
    main()
