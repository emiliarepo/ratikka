"""Fetch the open HSY register of capital region buildings.

Run .venv/bin/python compiler/sources/buildings/fetch.py. Pages go to
.local/sources/buildings with a manifest of their hashes. Existing pages stay.
"""
import json
from concurrent.futures import ThreadPoolExecutor
from hashlib import sha256
from pathlib import Path
from urllib.parse import urlencode
from urllib.request import urlopen

ROOT = Path(__file__).resolve().parents[3]
OUT = ROOT/'.local/sources/buildings'
PAGE = 8000
SERVICE = 'https://kartta.hsy.fi/geoserver/wfs?'
QUERY = dict(service='WFS', version='2.0.0', request='GetFeature', sortBy='vtj_prt', srsName='EPSG:3879',
             typeName='asuminen_ja_maankaytto:pks_rakennukset_paivittyva', outputFormat='application/json')


def page(start):
    path = OUT/f'{start:06}.json'
    if not path.exists():
        with urlopen(SERVICE+urlencode(QUERY | dict(count=PAGE, startIndex=start)), timeout=200) as reply:
            data = reply.read()
        json.loads(data)
        path.write_bytes(data)
    data = path.read_bytes()
    found = json.loads(data)
    return dict(path=path.name, count=len(found['features']), sha256=sha256(data).hexdigest()), found['totalFeatures']


def main():
    OUT.mkdir(parents=True, exist_ok=True)
    first, total = page(0)
    with ThreadPoolExecutor(3) as pool:
        rows = [first] + [row for row, _ in pool.map(page, range(PAGE, total, PAGE))]
    count = sum(row['count'] for row in rows)
    if count != total:
        raise ValueError(f'Expected {total} buildings, read {count}')
    (OUT/'manifest.json').write_text(json.dumps(dict(service=SERVICE, query=QUERY, count=count, pages=rows), indent=1))
    print(count, 'buildings')


if __name__ == '__main__':
    main()
