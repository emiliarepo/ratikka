"""Recover retail use lost when the city packs shops and offices together.

Run with the same OpenStreetMap extract and city as the client. A wall is
eligible only if the strip outside it clears tracks, platforms and fences.
The client checks the pavement and grade of individual bays.
"""
import argparse
import gzip
import json
from pathlib import Path

import osmium as osm
from pyproj import Transformer
from shapely import LineString, Point, Polygon, STRtree


def uses(source):
    project = Transformer.from_crs(4326, 3879, always_xy=True)
    buildings, shops, stops = {}, [], []
    for obj in osm.FileProcessor(source).with_filter(osm.filter.KeyFilter(
            'building', 'shop', 'public_transport', 'highway')):
        tags = obj.tags
        if obj.is_node():
            shop = tags.get('shop')
            stop = tags.get('highway') == 'bus_stop' or tags.get('public_transport') == 'platform'
            if not stop and (not shop or shop in ('no', 'vacant', 'closed')):
                continue
            x, y = project.transform(obj.location.lon, obj.location.lat)
            (stops if stop else shops).append(Point(x-25497000, 6673000-y))
        elif tags.get('building') == 'retail' and not any(
                k in tags for k in ('industrial', 'amenity', 'railway', 'public_transport', 'office')):
            buildings['b'+obj.type_str()+str(obj.id)] = tags.get('shop')
    return buildings, STRtree(shops), stops


def exclusions(city, stops):
    paths = json.loads(gzip.decompress((city/'paths.rc').read_bytes()))
    zones = [p.buffer(4) for p in stops]
    for route in paths['routes'].values():
        if 'points' not in route:
            continue
        zones.append(LineString([(x, z) for x, _, z, *_ in route['points']]).buffer(3))
    for platform in paths['platforms']:
        zones.append(LineString([(x, z) for x, _, z, *_ in platform['points']]).buffer(platform['width']+2))
    return STRtree(zones)


def fences(tile):
    for _, _, steps, *_ in tile.get('barriers', []):
        x, z = tile['i']*192, tile['k']*192
        line = []
        for u, v in zip(steps[::2], steps[1::2]):
            x, z = x+u/100, z+v/100
            line.append((x, z))
        yield LineString(line).buffer(.4)


def faces(ring, zones, walls):
    for i, a in enumerate(ring):
        b = ring[(i+1) % len(ring)]
        line = LineString([a, b])
        if line.length < 24:
            continue
        strip = line.buffer(3.2)
        if not len(zones.query(strip, predicate='intersects')) and not any(strip.intersects(w) for w in walls):
            yield i


def inventory(city, source):
    retail, shops, stops = uses(source)
    zones = exclusions(city, stops)
    for path in sorted((city/'tiles').glob('*.rc')):
        raw = gzip.decompress(path.read_bytes())
        if b'"office"' not in raw:
            continue
        tile = json.loads(raw)
        for b in tile['buildings']:
            key = b['id']
            # The AINOA podium has its own rendered shop interiors.
            if key in ('bw542372266', 'bw45768233', 'bw713901958'):
                continue
            if (key not in retail or b['kind'] != 'office' or b['mesh'] or
                    b.get('floors') not in (1, 2) or b['top']-b['base'] < 7 or len(b['rings']) != 1):
                continue
            outer, *holes = b['rings'][0]
            edges = list(faces(outer, zones, list(fences(tile))))
            if not edges:
                continue
            count = len(shops.query(Polygon(outer, holes), predicate='contains'))
            use = retail[key]
            if use in ('supermarket', 'convenience'):
                trade = 'food'
            elif count > 1 and use in (None, 'mall'):
                trade = 'row'
            else:
                trade = 'single'
            yield key, trade, edges


if __name__ == '__main__':
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('source', type=Path)
    parser.add_argument('city', type=Path)
    args = parser.parse_args()
    print('// Generated from OpenStreetMap by scripts/retail.py. Each list indexes the outer ring.')
    print("export const retail:ReadonlyMap<string,readonly ['food'|'single'|'row',readonly number[]]>=new Map([")
    for key, trade, edges in sorted(inventory(args.city, args.source)):
        print(f"  ['{key}',['{trade}',{edges}]],")
    print('])')
