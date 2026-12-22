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


def extract(city):
    meta = json.loads((city / 'city.json').read_bytes())
    east, north = meta['origin']
    left, top, right, bottom = meta['bounds']
    project = Transformer.from_crs(4326, meta['crs'], always_xy=True)
    west, south, ex, ny = Transformer.from_crs(meta['crs'], 4326, always_xy=True).transform_bounds(
        east + left, north - bottom, east + right, north - top)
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
                or t.get('access') in ('no','private','customers')
                or t.get('foot') in ('no','private') or t.get('area') == 'yes'
                or t.get('indoor') == 'yes' or t.get('tunnel','no') != 'no'
                or t.get('public_transport') == 'platform' or t.get('railway') == 'platform'
                or t.get('level','0') != '0' or t.get('construction')):
            continue
        chain = []
        for n in obj.nodes:
            if not n.location.valid() or not (west < n.lon < ex and south < n.lat < ny):
                chain = []
                continue
            if len(chain) == 1:
                ways.append([obj.id, 'crossing' in (t.get('footway'),t.get('cycleway')), chain])
            e, y = project.transform(n.lon, n.lat)
            chain.append([n.ref, round(e-east,3), round(north-y,3)])
    if top <= -1942 and right > 1742:
        sys.path.insert(0,str(ROOT))
        from compiler.sornainen import walking_graph
        walking_graph(ways)
    return dict(crossings=list(nodes), ways=ways, osm=hashlib.sha256(PBF.read_bytes()).hexdigest())


if __name__ == '__main__':
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('--city', type=Path, default=ROOT/'web/city')
    parser.add_argument('--out', type=Path, default=ROOT/'.local/walkers/walkers.rc')
    args = parser.parse_args()
    args.out.parent.mkdir(parents=True, exist_ok=True)
    subprocess.run(['node', Path(__file__).with_name('routes.mjs'), args.city, args.out],
                   input=json.dumps(extract(args.city)).encode(), check=True)
