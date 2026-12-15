"""Fetch Väylävirasto maritime navigation marks (buoys, beacons, leading marks) in EPSG:3879."""
from datetime import datetime, timezone
from hashlib import sha256
import json
from pathlib import Path

import requests

VAYLA_WFS = 'https://avoinapi.vaylapilvi.fi/vaylatiedot/wfs'
MARITIME_LAYERS = (
    'vesivaylatiedot:turvalaitteet_uusi',
    'vesivaylatiedot:loistot_uusi',
)
ROOT = Path(__file__).resolve().parents[2] / '.local/sources/hri/maritime'

METADATA = {
    'source': 'Väylävirasto / Fintraffic maritime safety devices and lights',
    'endpoint': VAYLA_WFS,
    'licence': 'CC BY 4.0',
    'crs': 'EPSG:3879',
}

# Map Finnish maritime mark type names to compact renderer categories.
MARK_KIND = {
    'vasen': 'port',
    'oikea': 'starboard',
    'pohjois': 'cardinal_n',
    'etelä': 'cardinal_s',
    'itä': 'cardinal_e',
    'länsi': 'cardinal_w',
    'karimerkki': 'danger',
    'linjamerkki': 'leading',
    'kummeli': 'cairn',
    'reunamerkki': 'edge',
    'loisto': 'beacon',
}


def classify_mark(props):
    """Classify a Väylävirasto safety device into a compact navigation mark kind."""
    text = str(props.get('turvalaitetyyppifi') or props.get('laatu') or '').lower()
    for token, kind in MARK_KIND.items():
        if token in text:
            return kind
    return 'buoy'


def _point_coords(geometry):
    if not geometry:
        return None
    gtype = geometry.get('type')
    coords = geometry.get('coordinates')
    if gtype == 'Point' and coords and len(coords) >= 2:
        return [float(coords[0]), float(coords[1])]
    if gtype == 'MultiPoint' and coords and coords[0] and len(coords[0]) >= 2:
        return [float(coords[0][0]), float(coords[0][1])]
    return None


def normalize_maritime_collection(collection, layer):
    """Normalize a Väylävirasto WFS feature collection into deterministic EPSG:3879 Point GeoJSON."""
    short = layer.split(':')[-1]
    unique = {}
    for index, raw in enumerate(collection.get('features', ())):
        xy = _point_coords(raw.get('geometry'))
        if xy is None:
            continue
        props = dict(raw.get('properties') or {})
        key = props.get('turvalaitenumero') or props.get('id') or raw.get('id') or index
        uid = f'{short}/{key}'
        row = {
            'type': 'Feature',
            'id': uid,
            'properties': {
                'source_id': str(key),
                'layer': short,
                'kind': classify_mark(props),
                'lit': str(props.get('valaistu') or '').upper() == 'K' or short == 'loistot_uusi',
                'name_fi': props.get('nimifi') or '',
                'name_sv': props.get('nimisv') or '',
                'height_m': float(props['korkeusvedesta']) if props.get('korkeusvedesta') is not None else None,
            },
            'geometry': {'type': 'Point', 'coordinates': [round(xy[0], 3), round(xy[1], 3)]},
        }
        unique[uid] = row
    features = [unique[k] for k in sorted(unique)]
    return {
        'type': 'FeatureCollection',
        'crs': {'type': 'name', 'properties': {'name': 'EPSG:3879'}},
        'metadata': {**METADATA, 'layer': short},
        'features': features,
    }


def fetch_maritime_bundle(bounds, out_dir=ROOT, layers=MARITIME_LAYERS, max_features=5000):
    """Fetch Väylävirasto maritime aids for an EPSG:3879 bbox and write deterministic GeoJSON + manifest."""
    out_dir = Path(out_dir)
    out_dir.mkdir(parents=True, exist_ok=True)
    records = []
    for layer in layers:
        short = layer.split(':')[-1]
        params = {
            'service': 'WFS',
            'version': '2.0.0',
            'request': 'GetFeature',
            'typeName': layer,
            'bbox': ','.join(map(str, bounds)) + ',EPSG:3879',
            'srsName': 'EPSG:3879',
            'outputFormat': 'application/json',
            'count': max_features,
        }
        resp = requests.get(VAYLA_WFS, params=params, timeout=60)
        resp.raise_for_status()
        payload = normalize_maritime_collection(resp.json(), layer)
        payload['metadata']['downloaded'] = datetime.now(timezone.utc).isoformat()
        target = out_dir / f'{short}.geojson'
        raw = json.dumps(payload, ensure_ascii=False, separators=(',', ':')).encode()
        target.write_bytes(raw)
        records.append({
            'path': target.name,
            'count': len(payload['features']),
            'sha256': sha256(raw).hexdigest(),
        })
    manifest = {
        'metadata': dict(METADATA),
        'bounds': list(bounds),
        'generated': datetime.now(timezone.utc).isoformat(),
        'files': records,
    }
    (out_dir / 'manifest.json').write_text(json.dumps(manifest, ensure_ascii=False, indent=2) + '\n')
    return manifest


if __name__ == '__main__':
    import argparse

    parser = argparse.ArgumentParser(description='Fetch Väylävirasto maritime marks in EPSG:3879.')
    parser.add_argument('--bbox', nargs=4, type=float, metavar=('MIN_E', 'MIN_N', 'MAX_E', 'MAX_N'),
                        default=(25492392.0, 6670504.0, 25504104.0, 6678568.0))
    parser.add_argument('--out', type=Path, default=ROOT)
    args = parser.parse_args()
    bundle = fetch_maritime_bundle(tuple(args.bbox), out_dir=args.out)
    total = sum(f['count'] for f in bundle['files'])
    print(f"Fetched {total} maritime marks across {len(bundle['files'])} layers into {args.out}")
