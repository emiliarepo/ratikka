"""Parking areas in Helsinki's public area register, YLRE (CC BY 4.0)."""
from datetime import datetime, timezone
from hashlib import sha256
import json
from urllib.request import urlopen

from .fetch import CREDIT, ROOT, url

ADDRESS = url('YLRE_Katu_ja_viherosat_kaikki_alue', 'osan_id,alatyyppi,materiaali,geom',
              CQL_FILTER="alatyyppi='Pysäköintialue'")


def rows(register):
    features = register['features']
    if not features or register.get('numberMatched') != len(features):
        raise ValueError('Missing or truncated parking areas')
    result = []
    for feature in features:
        geometry = feature['geometry']
        if not geometry or geometry['type'] != 'Polygon' or len(geometry['coordinates']) != 1:
            continue
        ring = [[round(x, 3), round(y, 3)] for x, y, *_ in geometry['coordinates'][0]]
        result.append([feature['properties']['osan_id'], feature['properties'].get('materiaali'), ring])
    result.sort()
    if len({key for key, *_ in result}) != len(result):
        raise ValueError('Repeated parking area ID')
    return result


def fetch(root=ROOT):
    with urlopen(ADDRESS, timeout=180) as reply:
        found = rows(json.load(reply))
    data = json.dumps(found, separators=(',', ':')).encode()
    manifest = dict(CREDIT, url=ADDRESS, retrieved=datetime.now(timezone.utc).isoformat(timespec='seconds'),
                    crs='EPSG:3879', count=len(found), sha256=sha256(data).hexdigest())
    root.mkdir(exist_ok=True, parents=True)
    for name, content in [('parking.json', data), ('parking.manifest.json', json.dumps(manifest, indent=2).encode())]:
        (root/'parking.tmp').write_bytes(content)
        (root/'parking.tmp').replace(root/name)
    print(len(found), manifest['sha256'])


if __name__ == '__main__':
    fetch()
