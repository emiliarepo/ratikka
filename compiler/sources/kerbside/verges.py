"""Street surfaces on both sides of Helsinki's registered verge and cycle kerbs."""

from datetime import datetime, timezone
from hashlib import sha256
import json
from urllib.request import urlopen

from .fetch import CREDIT, ROOT, url

GROUPS = {
    'cycle': ['Pyöräilyalue/kaista'],
    'road': ['Ajorata'],
    'drive': ['Tonttiliittymä', 'Ajorata, muu'],
    'grass': ['Nurmikko'],
    'walk': ['Jalankulkualue', 'Erotettu jalkakäytävä', 'Yhdistetty jk ja pp'],
}


def rows(data):
    features = data['features']
    if not features or data.get('numberMatched') != len(features):
        raise ValueError('Missing or truncated street surfaces')
    return sorted([[f['properties']['osan_id'], f['geometry']] for f in features if f['geometry']])


def fetch(root=ROOT, read=None):
    records, queries = {}, {}
    for kind, names in GROUPS.items():
        address = url(
            'YLRE_Katu_ja_viherosat_kaikki_alue',
            'osan_id,alatyyppi,geom',
            CQL_FILTER='alatyyppi IN (' + ','.join(map(repr, names)) + ')',
        )
        if read is None:
            with urlopen(address, timeout=180) as reply:
                data = json.load(reply)
        else:
            data = read(kind, address)
        records[kind] = rows(data)
        queries[kind] = address
    content = json.dumps(records, separators=(',', ':'), sort_keys=True).encode()
    manifest = dict(
        CREDIT,
        queries=queries,
        retrieved=datetime.now(timezone.utc).isoformat(timespec='seconds'),
        crs='EPSG:3879',
        count=sum(map(len, records.values())),
        sha256=sha256(content).hexdigest(),
    )
    root.mkdir(exist_ok=True, parents=True)
    for name, data in [('verges.json', content), ('verges.manifest.json', json.dumps(manifest, indent=2).encode())]:
        (root / 'verges.tmp').write_bytes(data)
        (root / 'verges.tmp').replace(root / name)
    print(manifest['count'], manifest['sha256'])


if __name__ == '__main__':
    fetch()
