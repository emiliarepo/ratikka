"""Offline checks for a completed sample run."""
from hashlib import sha256
import json
from math import dist
from pathlib import Path

from pyproj import Transformer
from shapely.geometry import shape, box

from fetch import ROOT, queries

raw = json.loads((ROOT / 'manifest.json').read_text())
outputs = json.loads((ROOT / 'normalized/index.json').read_text())
assert len(raw) == len(outputs) == len(list(queries()))
tm35 = Transformer.from_crs(3067, 3879, always_xy=True)
errors = []
seen = {}
for src, dst in zip(raw, outputs):
    assert src['sha256'] == dst['raw_sha256']
    for entry in (src, dst):
        assert sha256(Path(entry['path']).read_bytes()).hexdigest() == entry['sha256']
    assert dst['count'] <= src['count'] < 5000
    data = json.loads(Path(dst['path']).read_bytes())
    rows = data.get('objects', data.get('features'))
    assert len(rows) == dst['count'] == len(set(r['id'] for r in rows))
    for row in rows:
        key = row['id']
        assert seen.setdefault(key, row) == row, key
        if 'parts' in row:
            assert data['vertical'] == 'EPSG:3900'
            for part in row['parts']:
                for ring in part['rings']:
                    assert ring[0] == ring[-1]
                    for x, y, z in ring:
                        assert 25470000 < x < 25510000 and 6660000 < y < 6696000 and -100 < z < 300
        else:
            g = shape(row['geometry'])
            assert g.is_valid and not g.has_z and g.intersects(box(*src['bounds']))
            p = row['properties']
            if p.get('keskipistesijainti_epsg3067x'):
                xy = [float(p['keskipistesijainti_epsg3067' + axis]) for axis in 'xy']
                errors.append(dist(tm35.transform(*xy), g.coords[0]))
print(len(seen), 'distinct IDs,', len(errors), 'structure checks, max residual', max(errors), 'm')
assert max(errors) < 2
