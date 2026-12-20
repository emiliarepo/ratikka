"""Measure packed ground along and across mapped features, including unwalkable edges.

For the view north from H0622 use
python -m qa.terrain_sections CITY GEODATA/osm/features.jsonl \
    w1023640834 w575140948 w34294276 w21513665 w38325505 w1069057028 w25361757

Heights describe the ground mesh only. An independent deck may carry the way.
"""
import argparse
import gzip
import json
from pathlib import Path

import numpy as np
from shapely import LineString

from compiler.geo import points_at, xz
from qa.perustus import PackedCity


def sections(line, sample, radius=5):
    """Sample metre cross sections at intervals of at most one metre."""
    stations = np.linspace(0, line.length, int(np.ceil(line.length))+1)
    centres = points_at(line, stations)
    tangent = points_at(line, stations+.5) - points_at(line, stations-.5)
    normal = tangent[:, ::-1]*[-1, 1]
    length = np.linalg.norm(normal, axis=1)
    if np.any(length == 0):
        raise ValueError('Undefined cross section at a reversing or empty way')
    offsets = np.arange(-radius, radius+1)
    unit = normal/length[:, None]
    points = centres[:, None, :] + offsets[None, :, None]*unit[:, None, :]
    heights = sample(points.reshape(-1, 2)).reshape(points.shape[:2])
    if not np.isfinite(heights).all():
        raise ValueError('Missing terrain in section')
    centre = heights[:, radius]
    across = abs(np.diff(heights, axis=1))
    row, col = np.unravel_index(across.argmax(), across.shape)
    return dict(centre_range_m=[round(float(v)/100, 2) for v in (centre.min(), centre.max())],
                max_along_step_m=round(float(abs(np.diff(centre)).max())/100, 2),
                max_across_step_m=round(float(across[row, col])/100, 2),
                across_xz=points[row, col:col+2].round(2).tolist(),
                sections=len(stations), sections_over_1m=int((across.max(axis=1)>100).sum()))


def audit(city_path, source, ids):
    city = PackedCity(city_path)
    with gzip.open(city_path/'paths.rc') as stream:
        crossings = json.load(stream)['crossings']
    owners = {key: deck['way'] for deck in crossings
              for key in [deck['way'], *deck.get('members', [])]}
    fields = ('name', 'highway', 'railway', 'barrier', 'man_made', 'bridge', 'layer')
    selected = set(ids)
    records = {}
    with source.open() as stream:
        for record in stream:
            # Skip unrelated JSONL geometry without decoding the entire city.
            if record.partition('"')[2].partition('"')[0] not in selected:
                continue
            key, tags, coords = json.loads(record)
            line = LineString(xz(coords))
            records[key] = dict(tags={k: tags[k] for k in fields if k in tags},
                                crossing=owners.get(key),
                                **sections(line, lambda points: city.sample(points)[0]))
    if missing := selected-records.keys():
        raise ValueError(f'Missing source ways: {sorted(missing)}')
    return {key: records[key] for key in ids}


if __name__ == '__main__':
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('city', type=Path)
    parser.add_argument('source', type=Path)
    parser.add_argument('ways', nargs='+')
    args = parser.parse_args()
    print(json.dumps(audit(args.city, args.source, args.ways), indent=2))
