"""Stream the OSM foot graph to the RC surface validator and route builder."""
import argparse
import hashlib
import json
from pathlib import Path
import subprocess
import sys

import osmium
from pyproj import Transformer

ROOT = Path(__file__).resolve().parents[3]
PBF = ROOT / '.local/sources/osm/Helsinki.osm.pbf'


SHOPS = {'restaurant', 'cafe', 'bar', 'pub', 'fast_food', 'ice_cream', 'food_court', 'marketplace',
         'bank', 'pharmacy', 'cinema', 'theatre', 'library', 'post_office'}
# The Metro has no stops in the tram timetable. A street door of it draws as many people as this many shops.
METRO_DOOR = 10
SMALLEST = 300


def closed(t):
    """Whether tags keep people on foot out, or put the place under or above the street."""
    return (t.get('access') in ('no', 'private', 'customers') or t.get('foot') in ('no', 'private')
            or t.get('indoor') == 'yes' or t.get('tunnel', 'no') != 'no'
            or t.get('public_transport') == 'platform' or t.get('railway') == 'platform'
            or t.get('level', '0') != '0' or t.get('construction'))


def draws(place):
    """What a place draws, in shops."""
    def weight(t):
        if t.get('railway') == 'subway_entrance':
            return METRO_DOOR
        return int(t.get('shop', 'vacant') != 'vacant' or t.get('amenity') in SHOPS)
    found = []
    for obj in osmium.FileProcessor(PBF).with_locations().with_filter(
            osmium.filter.KeyFilter('shop', 'amenity', 'railway')):
        amount = weight(obj.tags) if not obj.is_relation() else 0
        if not amount:
            continue
        # The first corner of a building is near enough.
        node = obj if obj.is_node() else next((n for n in obj.nodes if n.location.valid()), None)
        at = node and place(node.location)
        if at:
            found.append([*at, amount])
    return found


def squares(place):
    """Open areas for walking, with the holes in them."""
    found, keys = [], osmium.filter.KeyFilter('highway', 'place')
    for obj in osmium.FileProcessor(PBF).with_areas(keys).with_filter(keys):
        if not obj.is_area():
            continue
        t = obj.tags
        square = t.get('place') == 'square' and t.get('highway') in (None, 'pedestrian', 'footway')
        # A closed way without the tag is a path round something.
        area = t.get('highway') in ('pedestrian', 'footway') and (not obj.from_way() or t.get('area') == 'yes')
        if not (square or area) or closed(t):
            continue
        for ring in obj.outer_rings():
            outer = [place(n.location) for n in ring][:-1]
            if None in outer or len(outer) < 3:
                continue
            twice = sum(a[0]*b[1]-b[0]*a[1] for a, b in zip(outer, outer[1:]+outer[:1]))
            if abs(twice) < 2*SMALLEST:
                continue
            inner = [[place(n.location) for n in hole][:-1] for hole in obj.inner_rings(ring)]
            found.append(dict(id=obj.orig_id(), outer=outer, inner=inner))
    return found


def extract(city):
    meta = json.loads((city / 'city.json').read_bytes())
    east, north = meta['origin']
    left, top, right, bottom = meta['bounds']
    project = Transformer.from_crs(4326, meta['crs'], always_xy=True)
    west, south, ex, ny = Transformer.from_crs(meta['crs'], 4326, always_xy=True).transform_bounds(
        east + left, north - bottom, east + right, north - top)

    def place(at):
        if not at.valid() or not (west < at.lon < ex and south < at.lat < ny):
            return None
        e, y = project.transform(at.lon, at.lat)
        return [round(e-east, 3), round(north-y, 3)]

    nodes, ways = {}, []
    stream = osmium.FileProcessor(PBF).with_locations().with_filter(
        osmium.filter.KeyFilter('highway', 'railway', 'footway'))
    for obj in stream:
        if obj.is_node():
            if obj.tags.get('highway') == 'crossing' or obj.tags.get('railway') in ('crossing','level_crossing'):
                nodes[obj.id] = 1
            continue
        if not obj.is_way():
            continue
        t = obj.tags
        kind = t.get('highway')
        if kind not in ('path', 'footway', 'pedestrian', 'cycleway', 'living_street'):
            continue
        if (kind == 'cycleway' and t.get('foot') not in ('yes','designated','permissive')
                or t.get('area') == 'yes' or closed(t)):
            continue
        chain = []
        for n in obj.nodes:
            at = place(n.location)
            if not at:
                chain = []
                continue
            if len(chain) == 1:
                ways.append([obj.id, 'crossing' in (t.get('footway'),t.get('cycleway')), chain])
            chain.append([n.ref, *at])
    if top <= -1942 and right > 1742:
        sys.path.insert(0,str(ROOT))
        from compiler.sornainen import walking_graph
        walking_graph(ways)
    return dict(crossings=list(nodes), ways=ways, squares=squares(place), draws=draws(place), osm=hashlib.sha256(PBF.read_bytes()).hexdigest())


if __name__ == '__main__':
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('--city', type=Path, default=ROOT/'web/city')
    parser.add_argument('--out', type=Path, default=ROOT/'.local/walkers/walkers.rc')
    args = parser.parse_args()
    args.out.parent.mkdir(parents=True, exist_ok=True)
    subprocess.run(['node', Path(__file__).with_name('routes.mjs'), args.city, args.out],
                   input=json.dumps(extract(args.city)).encode(), check=True)
