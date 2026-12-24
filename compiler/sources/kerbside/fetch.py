"""Cache Helsinki's parking bays, and the litter bins and bollards in its register of public areas (YLRE).

All three cover the streets the City of Helsinki maintains. Espoo, Vantaa and
Kauniainen are absent. CC BY 4.0, see
https://hri.fi/data/fi/dataset/helsingin-pysakointipaikat and
https://hri.fi/data/fi/dataset/helsingin-kaupungin-yleisten-alueiden-rekisteri
"""
from datetime import datetime, timezone
import hashlib
import json
from pathlib import Path
from urllib.parse import urlencode
from urllib.request import urlopen

ROOT = Path(__file__).resolve().parents[3]/'.local/sources/kerbside'
SERVICE = 'https://kartta.hel.fi/ws/geoserver/avoindata/wfs'


def url(layer, properties, **options):
    return SERVICE+'?'+urlencode(dict(service='WFS', version='2.0.0', request='GetFeature', typeNames='avoindata:'+layer,
                                      propertyName=properties, srsName='EPSG:3879', outputFormat='application/json',
                                      **options))


URLS = dict(bays=url('Pysakointipaikat_alue', 'id,tyyppi,paikan_asento,geom'),
            points=url('YLRE_Katuosat_piste', 'osan_id,alatyyppi,materiaali,geom',
                       CQL_FILTER="alatyyppi IN ('Jäteastiat','Kulkuesteet (pollarit, puomit)')"))
CREDIT = dict(licence='CC BY 4.0', licenceUrl='https://creativecommons.org/licenses/by/4.0/',
              attribution='City of Helsinki, Urban Environment Division')


def rows(register, name):
    """Rows in ID order, so equal registers hash equally."""
    features = register['features']
    if not features or register.get('numberMatched') != len(features):
        raise ValueError('Missing or truncated register')
    if name == 'points':
        found = [[f['properties']['osan_id'], f['properties']['materiaali'] or '',
                  *(round(v, 3) for v in f['geometry']['coordinates'][:2])] for f in features if f['geometry']]
    else:
        # Every polygon of a bay by itself. No bay needs its holes.
        found = [[f['properties']['id'], (f['properties']['tyyppi'] or '').strip(),
                  (f['properties']['paikan_asento'] or '').strip().lower(),
                  [[[round(v, 3) for v in p[:2]] for p in polygon[0]]
                   for polygon in (f['geometry']['coordinates'] if f['geometry']['type'] == 'MultiPolygon'
                                   else [f['geometry']['coordinates']])]] for f in features if f['geometry']]
    found.sort(key=lambda r: r[0])
    if len({r[0] for r in found}) != len(found):
        raise ValueError('Repeated ID')
    return found


def main():
    layers = {}
    for name, address in URLS.items():
        with urlopen(address, timeout=180) as response:
            layers[name] = rows(json.load(response), name)
    data = json.dumps(dict(crs='EPSG:3879', **layers), ensure_ascii=False, separators=(',', ':')).encode()
    manifest = dict(CREDIT, urls=URLS, retrieved=datetime.now(timezone.utc).isoformat(timespec='seconds'),
                    count={name: len(found) for name, found in layers.items()}, sha256=hashlib.sha256(data).hexdigest())
    ROOT.mkdir(parents=True, exist_ok=True)
    for name, content in [('kerbside.json', data), ('manifest.json', json.dumps(manifest, indent=2).encode())]:
        (ROOT/'part.tmp').write_bytes(content)
        (ROOT/'part.tmp').replace(ROOT/name)
    print(manifest['count'], manifest['sha256'])


if __name__ == '__main__':
    main()
