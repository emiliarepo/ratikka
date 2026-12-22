"""Cache the street lamps in Helsinki's register of public areas (YLRE).

The register covers the streets and parks the City of Helsinki maintains, as
two layers of one service. Espoo, Vantaa and Kauniainen are absent. CC BY 4.0, see
https://hri.fi/data/fi/dataset/helsingin-kaupungin-yleisten-alueiden-rekisteri
"""
from datetime import datetime, timezone
import hashlib
import json
from pathlib import Path
from urllib.parse import urlencode
from urllib.request import urlopen

ROOT = Path(__file__).resolve().parents[3]/'.local/sources/lamps'
SERVICE = 'https://kartta.hel.fi/ws/geoserver/avoindata/wfs'
URLS = {name: SERVICE+'?'+urlencode(dict(
    service='WFS', version='2.0.0', request='GetFeature', typeNames='avoindata:'+layer,
    CQL_FILTER="alatyyppi='Valaisimet'", propertyName='osan_id,materiaali,geom',
    srsName='EPSG:3879', outputFormat='application/json'))
    for name, layer in (('lamps', 'YLRE_Katuosat_piste'), ('parks', 'YLRE_Viherosat_piste'))}
CREDIT = dict(licence='CC BY 4.0', licenceUrl='https://creativecommons.org/licenses/by/4.0/',
              attribution='City of Helsinki, Urban Environment Division, register of public areas (YLRE)')


def normalize(register):
    """Rows of ID, mount and EPSG:3879 position in ID order, so equal registers hash equally."""
    features = register['features']
    if not features or register.get('numberMatched') != len(features):
        raise ValueError('Missing or truncated lamp register')
    rows = sorted([f['properties']['osan_id'], f['properties']['materiaali'],
                   *(round(v, 3) for v in f['geometry']['coordinates'][:2])] for f in features)
    if len({r[0] for r in rows}) != len(rows):
        raise ValueError('Repeated lamp ID')
    return rows


def main():
    layers = {}
    for name, url in URLS.items():
        with urlopen(url, timeout=180) as response:
            layers[name] = normalize(json.load(response))
    data = json.dumps(dict(crs='EPSG:3879', **layers), ensure_ascii=False, separators=(',', ':')).encode()
    manifest = dict(CREDIT, urls=URLS, retrieved=datetime.now(timezone.utc).isoformat(timespec='seconds'),
                    count={name: len(rows) for name, rows in layers.items()}, sha256=hashlib.sha256(data).hexdigest())
    ROOT.mkdir(parents=True, exist_ok=True)
    for name, content in [('lamps.json', data), ('manifest.json', json.dumps(manifest, indent=2).encode())]:
        (ROOT/'part.tmp').write_bytes(content)
        (ROOT/'part.tmp').replace(ROOT/name)
    print(manifest['count'], 'lamps', manifest['sha256'])


if __name__ == '__main__':
    main()
