"""Record the source snapshots and the content of a completed city, locally."""
from hashlib import file_digest, sha256
import gzip
import json
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
CACHE = ROOT / '.local/sources'
CITY = ROOT / 'web/city'
RECEIPT = ROOT / '.local/city-build.json'


def sha(path):
    with path.open('rb') as data:
        return file_digest(data, 'sha256').hexdigest()


def content(city, manifest):
    # Avoid stale tiles left on disk by a previous build of a larger region.
    files = ['city.json', 'fronts.json', 'horizon.rc', 'kartta.rc', 'map.webp',
             'network.rc', 'paths.rc', 'service.rc', 'timetable.rc', *manifest['extras']]
    files.extend(f'tiles/{key}.rc' for key in manifest['cells'])
    return {name: sha(city / name) for name in sorted(files)}


def snapshot(cache, city):
    meta = json.loads((city / 'city.json').read_bytes())
    inputs = ['hsl/hsl.zip', 'osm/Helsinki.osm.pbf', 'helsinki/manifest.json',
              'ground.json', 'north/helsinki/manifest.json', 'north/osm/features.jsonl',
              'colours/colours.json', 'rails/routes.json', 'rails/walks.json']
    with gzip.open(city / 'timetable.rc') as stream:
        routes = sorted(json.load(stream)['routes'])
    if '13-0' not in routes:
        inputs = [key for key in inputs if not key.startswith('north/')]
    if 'signals.rc' in meta['extras']:
        inputs.append('signals/lights.json')
    if (cache / 'lamps/lamps.json').is_file():
        inputs.append('lamps/lamps.json')
    if (cache / 'kerbside/kerbside.json').is_file():
        inputs += ['kerbside/kerbside.json', 'kerbside/utilities.json']
        if (cache / 'kerbside/parking.json').is_file():
            inputs.append('kerbside/parking.json')
        if (cache / 'kerbside/verges.json').is_file():
            inputs.append('kerbside/verges.json')
    if '2-0' in routes:
        inputs += ['etela/helsinki/manifest.json','etela/osm/manifest.json','etela/osm/features.jsonl']
    if '5-0' in routes:
        inputs += ['kaari/helsinki/manifest.json','kaari/osm/manifest.json','kaari/osm/features.jsonl']
    if '15-0' in routes:
        inputs += ['extent/manifest.json','extent/osm/manifest.json','extent/osm/features.jsonl',
                   'extent/helsinki/manifest.json','extent/coverage.json']
    files = content(city, meta)
    return dict(week=meta['service']['week'], routes=routes, trips=meta['service']['runs'],
                inputs={key: sha(cache / key) for key in inputs if (cache / key).is_file()},
                output=sha256(json.dumps(files, sort_keys=True).encode()).hexdigest(),
                files=files)


def main():
    result = snapshot(CACHE, CITY)
    RECEIPT.parent.mkdir(parents=True, exist_ok=True)
    tmp = RECEIPT.with_suffix('.tmp')
    tmp.write_text(json.dumps(result, indent=2)+'\n', encoding='utf-8')
    tmp.replace(RECEIPT)
    print('Rebuild record', RECEIPT, result['week'], result['output'])


if __name__ == '__main__':
    main()
