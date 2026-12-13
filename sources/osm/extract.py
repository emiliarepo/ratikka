"""Read the Helsinki PBF once, projecting tagged urban features into ETRS-GK25."""
import json
from pathlib import Path
from collections import Counter

import osmium
from pyproj import Transformer

ROOT = Path(__file__).resolve().parents[2] / '.local/sources/osm'
BBOX = (25495700, 6671800, 25504400, 6676000)
TO_GK = Transformer.from_crs(4326, 3879, always_xy=True)
WEST, SOUTH, EAST, NORTH = Transformer.from_crs(3879, 4326, always_xy=True).transform_bounds(*BBOX)
KEYS = ('highway', 'railway', 'waterway', 'natural', 'landuse', 'leisure', 'amenity', 'bridge',
        'man_made', 'barrier', 'public_transport', 'aeroway', 'power', 'seamark:type')
KEEP = set(KEYS) | set('name name:fi name:sv width surface lanes building:levels maxspeed tunnel '
                       'area junction oneway direction motor_vehicle bicycle foot service ref '
                       'tram bus layer height level shelter bench operator lit crossing '
                       'sidewalk kerb tactile_paving tree_row genus species leaf_type material '
                       'incline cutting embankment construction crossing:markings railway:signal:main '
                       'footway cycleway access indoor traffic_signals crossing:signals colour bridge:structure'.split())
NODE = {'highway': {'street_lamp','traffic_signals','crossing','bus_stop','stop','give_way'},
        'railway': {'tram_stop','switch','level_crossing','crossing','signal','buffer_stop'},
        'natural': {'tree','rock','stone'}, 'man_made': {'flagpole','pier','mast','tower'},
        'amenity': {'bench','waste_basket','bicycle_parking','drinking_water','post_box','fountain'},
        'barrier': {'bollard','gate'}, 'public_transport':{'platform','stop_position'}}


def extract():
    counts = Counter()
    stream = osmium.FileProcessor(ROOT/'Helsinki.osm.pbf').with_locations()
    stream = stream.with_filter(osmium.filter.KeyFilter(*KEYS))
    tmp = ROOT/'features.part'
    with tmp.open('w') as out:
        for obj in stream:
            if obj.is_node():
                loc = obj.location
                if not (WEST < loc.lon < EAST and SOUTH < loc.lat < NORTH):
                    continue
                props = dict(obj.tags)
                if not any(props.get(k) in valid for k, valid in NODE.items()):
                    continue
                e, n = TO_GK.transform(loc.lon, loc.lat)
                points = [round(e,3), round(n,3)]
                kind = 'n'
            elif obj.is_way() and len(obj.nodes) > 1:
                if not any(l.location.valid() and WEST < l.lon < EAST and SOUTH < l.lat < NORTH
                           for l in obj.nodes):
                    continue
                lon_lat = [(l.lon,l.lat) for l in obj.nodes if l.location.valid()]
                if len(lon_lat) < 2:
                    continue
                e,n = TO_GK.transform(*zip(*lon_lat))
                points = [[round(x,3),round(y,3)] for x,y in zip(e,n)]
                props = dict(obj.tags)
                kind = 'w'
            else:
                continue
            tags = {k:v for k,v in props.items() if k in KEEP}
            record = [kind+str(obj.id), tags, points]
            out.write(json.dumps(record, ensure_ascii=False, separators=(',',':'))+'\n')
            counts[kind] += 1
    tmp.replace(ROOT/'features.jsonl')
    print(dict(counts))


if __name__ == '__main__':
    extract()
