"""Measure terrain above packed wall datums, fitted doors and street anchors citywide."""
import argparse
from collections import Counter
import gzip
import json
from pathlib import Path

import numpy as np

if __package__:
    from .perustus import OUT, PackedCity, SPECIAL, bottom, trace
else:
    from perustus import OUT, PackedCity, SPECIAL, bottom, trace


def surface(city, material):
    return 'water' if material == 255 else city.materials[material]


def profile(city, points, base):
    h, material = city.sample(points)
    if not np.isfinite(h).all():
        return None
    peak = h.argmax()
    x, z = points[peak]
    return dict(x=round(float(x), 2), z=round(float(z), 2),
                material=surface(city, material[peak]), base=base,
                low_cm=round(float(h.min()) - 100*base, 1),
                high_cm=round(float(h.max()) - 100*base, 1))


def classify(row, top):
    if row['low_cm'] >= round(100*(top-row['base'])):
        return 'perimeter above roof'
    if row['high_cm'] < 120:
        return 'below screen'
    if row['low_cm'] < 40:
        return 'partial'
    if row['high_cm'] - row['low_cm'] > 105:
        return 'varying grade'
    return 'uniform'


def context_kind(tags):
    if tags.get('roof:material') in ('grass', 'vegetation', 'green_roof', 'plants', 'green'):
        return 'planted roof'
    if tags.get('barrier') == 'retaining_wall':
        return 'retaining wall'
    if tags.get('bridge') not in (None, 'no') or tags.get('man_made') == 'bridge':
        return 'bridge'
    if tags.get('tunnel') == 'building_passage':
        return 'building passage'
    if tags.get('tunnel') not in (None, 'no') and (tags.get('highway') or tags.get('railway')):
        return 'tunnel'
    if tags.get('parking') == 'underground' or (tags.get('location') == 'underground'
            and (tags.get('building') or tags.get('building:part') or tags.get('amenity') == 'parking')):
        return 'underground'
    if tags.get('entrance') not in (None, 'no') or tags.get('amenity') == 'parking_entrance':
        return 'entrance'


def context(rows, pbf):
    """Report source neighbours of peaks, never infer a doorway height from a tag."""
    import osmium
    from pyproj import Transformer
    import shapely as sh
    from compiler.geo import ORIGIN

    project = Transformer.from_crs(4326, 3879, always_xy=True)
    index = sh.STRtree(sh.points([(r['x'], r['z']) for r in rows]))
    keys = ('roof:material', 'barrier', 'bridge', 'man_made', 'tunnel', 'location',
            'parking', 'entrance', 'amenity')
    stream = osmium.FileProcessor(pbf, osmium.osm.NODE | osmium.osm.WAY)
    for obj in stream.with_locations().with_filter(osmium.filter.KeyFilter(*keys)):
        kind = context_kind(obj.tags)
        if not kind:
            continue
        if obj.is_node():
            xy = [project.transform(obj.location.lon, obj.location.lat)]
        else:
            if len(obj.nodes) < 2 or not all(n.location.valid() for n in obj.nodes):
                continue
            xy = np.array(project.transform(*zip(*[(n.lon, n.lat) for n in obj.nodes]))).T
        local = (np.asarray(xy)-ORIGIN)*[1, -1]
        shape = sh.Point(local[0]) if obj.is_node() else sh.LineString(local)
        if kind in ('tunnel', 'building passage') and not obj.is_node():
            shape = sh.MultiPoint(local[[0, -1]])
            kind += ' end'
        if kind in ('underground', 'planted roof') and shape.is_ring:
            shape = sh.Polygon(shape)
        for ix in index.query(shape, predicate='dwithin', distance=3):
            rows[ix].setdefault('near', {}).setdefault(kind, []).append(obj.type_str()+str(obj.id))


def scan(city, replay=False):
    from compiler.anchors import FURNITURE, seat_anchors

    counts = Counter()
    rows = []
    worst = {}
    for key, b, origin in city.buildings(city.keys):
        if b.get('landmark') or b['id'] in SPECIAL:
            counts['custom'] += 1
            continue
        edges, _ = bottom(b, origin, rendered=True)
        edges = edges[np.linalg.norm(edges[:, 1]-edges[:, 0], axis=1) > .1]
        row = profile(city, trace(edges)[0], b['base']) if len(edges) else None
        if row is None:
            counts['incomplete wall'] += 1
            continue
        kind = classify(row, b['top'])
        counts[kind] += 1
        if kind != 'below screen':
            rows.append(dict(row, kind=kind, id=b['id'], tile=key, top=b['top'],
                             address=b.get('address'), mesh=b.get('mesh', False)))
    for building, fronts in json.loads((city.path/'fronts.json').read_text()).items():
        for front in fronts:
            a, b = np.asarray(front['wall']).reshape(2, 2)
            along = (b-a)/np.linalg.norm(b-a)
            for door in front['doors']:
                # Match the stone threshold in src/town/buildings/shopfronts/index.ts.
                centre = a + along*door['x'] + .234*along[::-1]*[-1, 1]
                row = profile(city, trace(np.array([[centre-.74*along, centre+.74*along]]))[0], door['y'])
                if row is None:
                    counts['incomplete door'] += 1
                    continue
                counts['door'] += 1
                rows.append(dict(row, kind='door', id=door['id'], building=building))
    for key in city.keys:
        with gzip.open(city.path/'tiles'/(key+'.rc')) as src:
            tile = json.load(src)
        if replay:
            seat_anchors(tile['i'], tile['k'], city.tile(key)[1].astype(float)/100,
                         tile['plants'], tile['props'])
        anchors = [(kind, x, y, z, id_) for kind, x, y, z, _, _, id_ in tile['props']
                   if kind in FURNITURE]
        anchors.extend(('plant', x, y, z, ids[0] if ids else None)
                       for x, y, z, _, _, _, *ids in tile['plants'])
        if not anchors:
            continue
        points = np.array([[x, z] for _, x, _, z, _ in anchors])
        h, materials = city.sample(points)
        for (kind, x, y, z, id_), grade, material in zip(anchors, h, materials):
            if not np.isfinite(grade):
                counts['incomplete '+kind] += 1
                continue
            counts[kind] += 1
            delta = round(float(grade)-100*y, 1)
            worst[kind] = max(worst.get(kind, 0), abs(delta))
            if abs(delta) >= 5:
                rows.append(dict(kind=kind, x=x, z=z, base=y, id=id_, tile=key,
                                 high_cm=delta, material=surface(city, material)))
    rows.sort(key=lambda r: (r['kind'], -r['high_cm'], str(r['id']), r['x'], r['z']))
    return dict(tiles=len(city.keys), counts=counts, max_abs_cm=worst, rows=rows)


if __name__ == '__main__':
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('city', nargs='?', default=OUT, type=Path)
    parser.add_argument('--pbf', type=Path, help='Annotate peaks with nearby OSM features')
    parser.add_argument('--replay', action='store_true', help='Re-seat anchors in memory')
    args = parser.parse_args()
    report = scan(PackedCity(args.city), args.replay)
    if args.pbf and report['rows']:
        context(report['rows'], args.pbf)
    print(json.dumps(report, sort_keys=True))
