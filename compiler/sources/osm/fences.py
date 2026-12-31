"""Read the fences, garden walls, gates and house entrances of the Helsinki PBF, and the places they stand around.

features.jsonl leaves out `fence_type`, `wall` and most gates. They go into a file of their own, so that a finished
bake does not have to be made again for them:

    python compiler/sources/osm/fences.py [FOLDER]

writes FOLDER/fences.jsonl beside FOLDER/Helsinki.osm.pbf. Each row is an id, its tags and its points in EPSG:3879.
"""
import json
from pathlib import Path
import sys

import osmium
from pyproj import Transformer

NAME = 'fences.jsonl'
LINES = 'fence', 'wall'
GATES = {'gate', 'lift_gate', 'swing_gate', 'wicket_gate', 'sliding_gate', 'kissing_gate', 'hampshire_gate', 'bump_gate', 'entrance', 'door', 'turnstile',
         'full-height_turnstile', 'cycle_barrier', 'stile', 'sally_port'}
# What tells the kind of a fence that has no tags of its own.
PLACES = {'leisure': {'pitch', 'playground', 'dog_park', 'garden', 'track', 'sports_centre', 'stadium', 'horse_riding'},
          'amenity': {'school', 'kindergarten', 'childcare', 'place_of_worship', 'grave_yard', 'parking', 'library', 'community_centre', 'theatre', 'college', 'university',
                      'animal_boarding', 'prison', 'hospital', 'embassy'},
          'landuse': {'industrial', 'railway', 'construction', 'military', 'cemetery', 'farmland', 'farmyard', 'meadow', 'allotments', 'animal_keeping', 'depot', 'religious',
                      'quarry', 'landfill', 'harbour', 'greenhouse_horticulture'},
          'power': {'substation', 'plant'}, 'tourism': {'museum', 'gallery', 'zoo'}, 'historic': {'manor', 'castle', 'fort'}}
TAGS = ('barrier', 'fence_type', 'wall', 'height', 'material', 'layer', 'level', 'location', 'bridge', 'tunnel', 'indoor', 'covered', 'temporary', 'width', 'maxwidth',
        'entrance', 'access', *PLACES)


def kept(tags):
    return {k: tags[k] for k in TAGS if k in tags}


def placed(tags):
    return any(tags.get(k) in names for k, names in PLACES.items())


def extract(folder):
    folder = Path(folder)
    project = Transformer.from_crs(4326, 3879, always_xy=True)
    stream = osmium.FileProcessor(folder/'Helsinki.osm.pbf').with_locations()
    stream = stream.with_filter(osmium.filter.KeyFilter('barrier', 'entrance', *PLACES))
    part, count = folder/(NAME+'.part'), 0
    with part.open('w') as out:
        for item in stream:
            tags = dict(item.tags)
            if item.is_node():
                if tags.get('barrier') not in GATES and 'entrance' not in tags and not placed(tags):
                    continue
                name, places = f'n{item.id}', [item.location]
            elif item.is_way():
                closed = item.is_closed()
                if tags.get('barrier') not in (*LINES, 'gate') and not (closed and placed(tags)):
                    continue
                name, places = f'w{item.id}', [n.location for n in item.nodes if n.location.valid()]
                if len(places) < 2:
                    continue
            else:
                continue
            e, n = project.transform([p.lon for p in places], [p.lat for p in places])
            row = [name, kept(tags), [[round(x, 2), round(y, 2)] for x, y in zip(e, n)]]
            out.write(json.dumps(row, ensure_ascii=False, separators=(',', ':'))+'\n')
            count += 1
    part.replace(folder/NAME)
    return count


def read(folder):
    """The rows, made from the PBF beside them the first time."""
    path = Path(folder)/NAME
    if not path.exists():
        extract(folder)
    with path.open() as rows:
        return [json.loads(row) for row in rows]


if __name__ == '__main__':
    folder = Path(sys.argv[1]) if len(sys.argv) > 1 else Path(__file__).resolve().parents[3]/'.local/sources/osm'
    print(extract(folder), 'fences, gates, entrances and places')
