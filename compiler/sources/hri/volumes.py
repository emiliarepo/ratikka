"""HRI road traffic volume and cyclist count calibration for ambient street demand.

Datasets (Helsinki Region Infoshare / avoindata.suomi.fi, CC BY 4.0, EPSG:3879):
- Road traffic volumes: https://avoindata.suomi.fi/data/dataset/liikennemaarat-helsingissa/resource/d0fc6072-0090-4c45-aa11-07e2385cf6f0
- Cyclist counts: https://avoindata.suomi.fi/data/fi/dataset/helsingin-pyorailijamaarat

Counts calibrate relative ambient demand on existing directed OSM edges. They are not
live traffic, signal timings, or turn-by-turn flows.
"""
from hashlib import sha256
import json
from math import hypot
from pathlib import Path

from pyproj import Transformer

METADATA = {
    'road_volumes': {
        'publisher': 'City of Helsinki Urban Environment Division via HRI',
        'dataset': 'https://avoindata.suomi.fi/data/dataset/liikennemaarat-helsingissa/resource/d0fc6072-0090-4c45-aa11-07e2385cf6f0',
        'licence': 'CC BY 4.0',
        'licence_url': 'https://creativecommons.org/licenses/by/4.0/',
        'crs': 'EPSG:3879',
    },
    'cyclist_counts': {
        'publisher': 'City of Helsinki Urban Environment Division via HRI',
        'dataset': 'https://avoindata.suomi.fi/data/fi/dataset/helsingin-pyorailijamaarat',
        'licence': 'CC BY 4.0',
        'licence_url': 'https://creativecommons.org/licenses/by/4.0/',
        'crs': 'EPSG:3879',
    },
}

# Baseline relative demand by OSM highway class when no count station is nearby.
MOTOR_CLASS_WEIGHT = {
    'primary': 1.45,
    'primary_link': 1.25,
    'secondary': 1.15,
    'secondary_link': 1.0,
    'tertiary': 0.85,
    'tertiary_link': 0.75,
    'unclassified': 0.55,
    'residential': 0.38,
    'living_street': 0.25,
    'busway': 1.0,
}

CYCLE_CLASS_WEIGHT = {
    'cycleway': 1.25,
    'primary': 0.9,
    'secondary': 0.85,
    'tertiary': 0.75,
    'path': 0.7,
    'footway': 0.6,
    'unclassified': 0.5,
    'residential': 0.4,
    'living_street': 0.35,
}

# Typical Helsinki reference daily volumes used to normalize count stations to ~1.0.
REFERENCE_DAILY = {
    'car': 12000.0,
    'bus': 12000.0,
    'cycle': 2500.0,
}

DEMAND_BOUNDS = (0.2, 2.2)


def _clamp(value, lo=DEMAND_BOUNDS[0], hi=DEMAND_BOUNDS[1]):
    return max(lo, min(hi, value))


def _to_local(point, origin, crs='EPSG:3879'):
    east, north = origin
    x, y = float(point[0]), float(point[1])
    if crs != 'EPSG:3879':
        transformer = Transformer.from_crs(crs, 'EPSG:3879', always_xy=True)
        x, y = transformer.transform(x, y)
    return round(x - east, 3), round(north - y, 3)


def normalize_count_stations(records, kind, origin, crs='EPSG:3879'):
    """Normalize road or cyclist count stations into deterministic local-coordinate rows.

    Each input record supplies coordinates (easting/northing or lon/lat), a daily volume
    (`adt`, `daily_volume`, or `count`), and an optional station `id`/`name`.
    """
    if kind not in ('motor', 'cycle'):
        raise ValueError(f'Unsupported count station kind: {kind}')
    unique = {}
    for row in records:
        volume = row.get('adt', row.get('daily_volume', row.get('count')))
        if volume is None:
            continue
        volume = float(volume)
        if volume < 0:
            continue
        coords = row.get('coordinates')
        if coords is None and 'x' in row and 'y' in row:
            coords = (row['x'], row['y'])
        elif coords is None and 'easting' in row and 'northing' in row:
            coords = (row['easting'], row['northing'])
        elif coords is None and 'lon' in row and 'lat' in row:
            coords = (row['lon'], row['lat'])
            crs = 'EPSG:4326'
        if coords is None:
            continue
        lx, lz = _to_local(coords, origin, crs=crs)
        sid = row.get('id') or row.get('station_id') or sha256(
            f'{kind}:{lx}:{lz}'.encode()
        ).hexdigest()[:12]
        uid = f'{kind}:{sid}'
        normalized = dict(
            id=uid,
            name=str(row.get('name') or sid),
            kind=kind,
            x=lx,
            z=lz,
            daily=round(volume, 2),
        )
        if uid in unique and unique[uid] != normalized:
            raise ValueError(f'Conflicting HRI count station ID: {uid}')
        unique[uid] = normalized
    stations = [unique[k] for k in sorted(unique)]
    meta_key = 'road_volumes' if kind == 'motor' else 'cyclist_counts'
    return dict(metadata=dict(METADATA[meta_key]), origin=list(origin), stations=stations)


def _station_factor(daily, mode):
    ref = REFERENCE_DAILY[mode]
    # Sublinear power scaling keeps busy arterials distinct from quiet side streets
    # without compressing low volumes or gridlocking junctions.
    ratio = max(0.0, daily) / ref
    return _clamp(0.2 + 0.9 * (ratio ** 0.45))


def edge_midpoint(points):
    if not points:
        return 0.0, 0.0
    mid = points[len(points) // 2]
    if len(mid) == 3:
        return float(mid[0]), float(mid[2])
    return float(mid[0]), float(mid[1])


def calibrate_edge_demand(edges, mode, stations=(), highway_by_way=None, radius=320.0):
    """Compute a deterministic relative demand multiplier `d` for each directed edge.

    Combines OSM highway class baselines with inverse-distance-weighted HRI count
    stations within `radius` metres. Busy corridors and quiet side streets remain
    recognizably distinct while staying within safe ambient bounds.
    """
    table = CYCLE_CLASS_WEIGHT if mode == 'cycle' else MOTOR_CLASS_WEIGHT
    station_kind = 'cycle' if mode == 'cycle' else 'motor'
    matching = [s for s in stations if s.get('kind') == station_kind]
    highway_by_way = highway_by_way or {}
    multipliers = []
    for edge in edges:
        highway = edge.get('highway') or highway_by_way.get(edge.get('w'), 'unclassified')
        base = table.get(highway, 0.65)
        mx, mz = edge_midpoint(edge.get('p') or ())
        weighted = 0.0
        total_w = 0.0
        for st in matching:
            dist = hypot(st['x'] - mx, st['z'] - mz)
            if dist <= radius:
                w = 1.0 / (dist + 35.0)
                weighted += w * _station_factor(st['daily'], mode)
                total_w += w
        if total_w > 0:
            measured = weighted / total_w
            # Quiet residential/living streets stay calmer even near a busy arterial count.
            blend = 0.35 if highway in ('residential', 'living_street') else 0.65
            value = base * (1.0 - blend) + measured * blend
        else:
            value = base
        multipliers.append(round(_clamp(value), 3))
    return multipliers


def write_stations(target, payload):
    """Write normalized HRI count stations deterministically and return SHA-256."""
    target = Path(target)
    target.parent.mkdir(parents=True, exist_ok=True)
    raw = json.dumps(payload, ensure_ascii=False, allow_nan=False, separators=(',', ':')).encode()
    target.write_bytes(raw)
    return dict(path=target.name, count=len(payload.get('stations', ())), sha256=sha256(raw).hexdigest())
