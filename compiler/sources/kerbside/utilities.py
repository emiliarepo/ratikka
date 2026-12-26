"""Street drains and electrical cabinets in the City of Helsinki YLRE register (CC BY 4.0)."""
from datetime import datetime, timezone
from hashlib import sha256
import json
from urllib.request import urlopen

from .fetch import CREDIT, ROOT, url

ADDRESS = url('YLRE_Katuosat_piste', 'osan_id,alatyyppi,materiaali,geom',
              CQL_FILTER="alatyyppi IN ('Kaivot','Jakokaappi')")


def rows(register):
    features = register['features']
    if not features or register.get('numberMatched') != len(features):
        raise ValueError('Missing or truncated street register')
    result = []
    for feature in features:
        props = feature['properties']
        if not feature['geometry']:
            continue
        if props['alatyyppi'] == 'Jakokaappi':
            kind = 'cabinet'
        elif props['materiaali'] == 'Kitakaivo':
            kind = 'gully'
        elif props['materiaali'] in ('Siilikaivo', 'Siilikaivo - imeytys', 'Muu kaivo', 'Teräs', 'Salaojakaivo'):
            kind = 'cover'
        else:
            continue
        result.append([props['osan_id'], kind, *(round(x, 3) for x in feature['geometry']['coordinates'][:2])])
    result.sort()
    if len(set(r[0] for r in result)) != len(result):
        raise ValueError('Repeated utility ID')
    return result


def fetch(root=ROOT):
    with urlopen(ADDRESS, timeout=180) as reply:
        found = rows(json.load(reply))
    data = json.dumps(found, separators=(',', ':')).encode()
    manifest = dict(CREDIT, url=ADDRESS, retrieved=datetime.now(timezone.utc).isoformat(timespec='seconds'),
                    crs='EPSG:3879', count=len(found), sha256=sha256(data).hexdigest())
    root.mkdir(exist_ok=True, parents=True)
    for name, content in [('utilities.json', data), ('utilities.manifest.json', json.dumps(manifest, indent=2).encode())]:
        (root/'utilities.tmp').write_bytes(content)
        (root/'utilities.tmp').replace(root/name)
    print(len(found), manifest['sha256'])


if __name__ == '__main__':
    fetch()
