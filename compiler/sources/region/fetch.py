"""Small public WFS samples. Run from repository root."""
from concurrent.futures import ThreadPoolExecutor
from datetime import datetime, timezone
from hashlib import sha256
import json
from pathlib import Path
import xml.etree.ElementTree as ET

import requests

ROOT = Path('.local/sources/region')
ESPOO = 'https://kartat.espoo.fi/teklaogcweb/wfs.ashx'
HSY = 'https://kartta.hsy.fi/geoserver/wfs'
VAYLA = 'https://avoinapi.vaylapilvi.fi/vaylatiedot/ows'
AREAS = {
    'aalto': (25490100, 6674450, 25490700, 6675050),
    'maari': (25489400, 6675100, 25490300, 6675850),
    'laajalahti': (25489000, 6675100, 25489400, 6676100),
    'approach': (25488800, 6674500, 25490099, 6675100),
    'sello': (25489100, 6678100, 25489900, 6678800),
    'pasila': (25495600, 6675600, 25496900, 6677100),
    'central': (25496000, 6673000, 25497400, 6675600),
}


def queries():
    for area, bounds in AREAS.items():
        for layer in ['taitorakenteet:silta', 'taitorakenteet:tunneli',
                      'ratatiedot:locationtracks', 'ratatiedot:passenger_platform']:
            yield area, bounds, VAYLA, layer
        if area in ('central', 'pasila'):
            continue
        for layer in ['bldg:building_lod2', 'veg:solitaryvegetationobject_lod2', 'tran:road_lod2']:
            yield area, bounds, ESPOO, layer
        for layer in ['pks_rakennukset_paivittyva', 'maanpeite_paallystetty_tie_2024',
                      'maanpeite_puusto_yli20m_2024']:
            yield area, bounds, HSY, 'asuminen_ja_maankaytto:' + layer


def fetch(query):
    area, bounds, service, layer = query
    name = area + '_' + layer.split(':')[1]
    params = dict(service='WFS', version='1.0.0', request='GetFeature', typeName=layer,
                  bbox=','.join(map(str, bounds)), srsName='EPSG:3879', maxFeatures=5000)
    if service != ESPOO:
        params.update(outputFormat='application/json', bbox=params['bbox'] + ',EPSG:3879')
    url = requests.Request('GET', service, params=params).prepare().url
    path = ROOT / 'raw' / (name + ('.xml' if service == ESPOO else '.json'))
    meta = path.with_suffix('.meta.json')
    if meta.exists():
        entry = json.loads(meta.read_text())
        if entry['url'] != url or entry['sha256'] != sha256(path.read_bytes()).hexdigest():
            raise ValueError(f'Cache mismatch {path}')
        return entry
    with requests.get(url, stream=True, timeout=120) as response:
        response.raise_for_status()
        data = bytearray()
        for block in response.iter_content(65536):
            data.extend(block)
            if len(data) > 100_000_000:
                raise ValueError(f'Oversized sample {name}')
    if service == ESPOO:
        root = ET.fromstring(data)
        if not root.tag.endswith('}FeatureCollection'):
            raise ValueError(data[:250])
        count = len(root.findall('{*}featureMember'))
    else:
        count = len(json.loads(data)['features'])
    entry = dict(area=area, bounds=bounds, layer=layer, path=str(path), url=url,
                 downloaded=datetime.now(timezone.utc).isoformat(), count=count,
                 bytes=len(data), sha256=sha256(data).hexdigest())
    path.write_bytes(data)
    meta.write_text(json.dumps(entry, indent=2))
    print(name, count, len(data), flush=True)
    return entry


if __name__ == '__main__':
    (ROOT / 'raw').mkdir(parents=True, exist_ok=True)
    with ThreadPoolExecutor(4) as pool:
        entries = list(pool.map(fetch, queries()))
    (ROOT / 'manifest.json').write_text(json.dumps(entries, indent=2))
