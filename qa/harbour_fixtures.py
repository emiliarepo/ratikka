"""Extract the harbour regression inputs from the playable city and southern OSM cache."""
import gzip
import json
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
CITY = ROOT / 'web/city'
OUT = ROOT / '.local/captures'


def packed(name):
    with gzip.open(CITY / f'{name}.rc') as stream:
        return json.load(stream)


def olympia(routes, crossings):
    ids = {'w28588837', 'w86573683', 'w327321397', 'w1408527173'}
    walks = {}
    with (ROOT / '.local/sources/etela/osm/features.jsonl').open() as stream:
        for line in stream:
            if not line.startswith('["w'):
                continue
            key, tags, coords = json.loads(line)
            if key in ids:
                assert tags['highway'] == 'footway'
                walks[key] = [[e - 25497000, 6673000 - n] for e, n in coords]
    assert walks.keys() == ids
    return dict(walks=walks, routes=routes, crossings=crossings)


if __name__ == '__main__':
    paths = packed('paths')
    routes = {key: paths['routes'][key] for key in ('2-0', '2-1', '3-0', '3-1')}
    deck, = (item for item in paths['crossings'] if item['way'] == 's481180')
    hall = OUT / 'vanhahalli'
    hall.mkdir(parents=True, exist_ok=True)
    (hall / 'site.json').write_text(json.dumps(dict(deck=deck, props=paths['vanhahalli'],
                                                   routes={k: routes[k] for k in ('2-0', '2-1')})))
    sample = olympia(routes, [c for c in paths['crossings'] if c['name'] == 'Olympiaranta'])
    (OUT / 'olympia').mkdir(parents=True, exist_ok=True)
    (OUT / 'olympia/sample.json').write_text(json.dumps(sample))
