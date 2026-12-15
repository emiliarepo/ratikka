"""HRI acquisition and normalization for HSY land cover and Helsinki TPR accessibility routes."""
from datetime import datetime, timezone
from hashlib import sha256
import json
from pathlib import Path

import requests
from shapely import box, force_2d, make_valid
from shapely.geometry import mapping, shape

ROOT = Path('.local/sources/hri')
HSY_WFS = 'https://kartta.hsy.fi/geoserver/wfs'
TPR_UNITS_URL = 'https://www.hel.fi/palvelukarttaws/rest/v4/unit/'

HSY_LANDCOVER_LAYERS = (
    'asuminen_ja_maankaytto:maanpeite_puusto_yli20m_2024',
    'asuminen_ja_maankaytto:maanpeite_puusto_15_20m_2024',
    'asuminen_ja_maankaytto:maanpeite_puusto_10_15m_2024',
    'asuminen_ja_maankaytto:maanpeite_puusto_2_10m_2024',
    'asuminen_ja_maankaytto:maanpeite_matala_kasvillisuus_2024',
    'asuminen_ja_maankaytto:maanpeite_muu_avoin_matala_kasvillisuus_2024',
    'asuminen_ja_maankaytto:maanpeite_avokallio_2024',
    'asuminen_ja_maankaytto:maanpeite_paljas_maa_2024',
    'asuminen_ja_maankaytto:maanpeite_paallystetty_tie_2024',
    'asuminen_ja_maankaytto:maanpeite_muu_paallystetty_pinta_2024',
)

METADATA = {
    'hsy_landcover': {
        'publisher': 'Helsinki Region Environmental Services HSY via HRI',
        'dataset': 'https://hri.fi/data/fi/dataset/paakaupunkiseudun-maanpeiteaineisto',
        'licence': 'CC BY 4.0',
        'licence_url': 'https://creativecommons.org/licenses/by/4.0/',
        'crs': 'EPSG:3879',
        'vertical_datum': 'N2000 (EPSG:3900)',
        'year': 2024,
    },
    'tpr_accessibility': {
        'publisher': 'City of Helsinki Service Map (TPR) via HRI',
        'dataset': 'https://kaupunkialustana.hel.fi/ohjeet-2/tpr-rajapinnat/',
        'licence': 'CC BY 4.0',
        'licence_url': 'https://creativecommons.org/licenses/by/4.0/',
        'crs': 'EPSG:3879',
        'vertical_datum': 'N2000 (EPSG:3900)',
    },
}


def normalize_hsy_collection(collection, layer, bounds=None):
    """Validate, repair and deduplicate an HSY land-cover GeoJSON collection in EPSG:3879."""
    window = box(*bounds) if bounds is not None else None
    short_layer = layer.split(':')[-1]
    unique = {}
    for feature in collection.get('features', ()):
        raw_geom = feature.get('geometry')
        if not raw_geom:
            continue
        geom = force_2d(shape(raw_geom))
        if not geom.is_valid:
            geom = make_valid(geom)
        if geom.is_empty or (window is not None and not geom.intersects(window)):
            continue
        props = dict(feature.get('properties') or {})
        key = props.get('oid') or props.get('kohde_id') or feature.get('id')
        if key is None:
            key = sha256(json.dumps(mapping(geom), sort_keys=True).encode()).hexdigest()[:16]
        uid = f'{short_layer}/{key}'
        props.update(layer=short_layer, source_id=str(key))
        row = dict(type='Feature', id=uid, properties=props, geometry=mapping(geom))
        if uid in unique and unique[uid] != row:
            raise ValueError(f'Conflicting HSY feature ID: {uid}')
        unique[uid] = row
    features = [unique[k] for k in sorted(unique)]
    return dict(
        type='FeatureCollection',
        crs=dict(type='name', properties=dict(name='EPSG:3879')),
        metadata=dict(METADATA['hsy_landcover'], layer=layer),
        features=features,
    )


def normalize_tpr_routes(collection, bounds=None):
    """Validate and normalize TPR outdoor accessibility route features in EPSG:3879."""
    window = box(*bounds) if bounds is not None else None
    unique = {}
    for feature in collection.get('features', ()):
        raw_geom = feature.get('geometry')
        if not raw_geom:
            continue
        geom = force_2d(shape(raw_geom))
        if not geom.is_valid:
            geom = make_valid(geom)
        if geom.is_empty or (window is not None and not geom.intersects(window)):
            continue
        props = dict(feature.get('properties') or {})
        key = props.get('route_id') or props.get('id') or feature.get('id')
        if key is None:
            key = sha256(json.dumps(mapping(geom), sort_keys=True).encode()).hexdigest()[:16]
        uid = f'tpr/{key}'
        props.update(
            source_id=str(key),
            step_free=bool(props.get('step_free', False)),
            level_supported=bool(props.get('level_supported', False)),
        )
        row = dict(type='Feature', id=uid, properties=props, geometry=mapping(geom))
        if uid in unique and unique[uid] != row:
            raise ValueError(f'Conflicting TPR route ID: {uid}')
        unique[uid] = row
    features = [unique[k] for k in sorted(unique)]
    return dict(
        type='FeatureCollection',
        crs=dict(type='name', properties=dict(name='EPSG:3879')),
        metadata=dict(METADATA['tpr_accessibility']),
        features=features,
    )


def write_normalized(target, payload):
    """Write a deterministic GeoJSON payload and return its SHA-256 manifest record."""
    target = Path(target)
    target.parent.mkdir(parents=True, exist_ok=True)
    raw = json.dumps(payload, ensure_ascii=False, allow_nan=False, separators=(',', ':')).encode()
    target.write_bytes(raw)
    return dict(
        path=target.name,
        count=len(payload.get('features', ())),
        sha256=sha256(raw).hexdigest(),
        crs=payload.get('crs', {}).get('properties', {}).get('name', 'EPSG:3879'),
        metadata=payload.get('metadata', {}),
    )


def fetch_hsy_layer(layer, bounds, out_dir=ROOT / 'landcover', max_features=5000):
    """Fetch a single HSY land-cover WFS layer in EPSG:3879 and save normalized GeoJSON."""
    short_layer = layer.split(':')[-1]
    params = dict(
        service='WFS',
        version='1.0.0',
        request='GetFeature',
        typeName=layer,
        bbox=','.join(map(str, bounds)) + ',EPSG:3879',
        srsName='EPSG:3879',
        outputFormat='application/json',
        maxFeatures=max_features,
    )
    url = requests.Request('GET', HSY_WFS, params=params).prepare().url
    with requests.get(url, stream=True, timeout=120) as response:
        response.raise_for_status()
        raw = response.content
    collection = json.loads(raw)
    normalized = normalize_hsy_collection(collection, layer, bounds=bounds)
    normalized['metadata']['url'] = url
    normalized['metadata']['downloaded'] = datetime.now(timezone.utc).isoformat()
    normalized['metadata']['raw_sha256'] = sha256(raw).hexdigest()
    return write_normalized(Path(out_dir) / f'{short_layer}.geojson', normalized)
