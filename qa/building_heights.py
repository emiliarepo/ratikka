"""Compare measured heights by 768 m holdout block and count packed changes."""
import argparse
from base64 import b64decode
from collections import Counter, defaultdict
import gzip
from hashlib import sha256
import json
from pathlib import Path
import sys

import numpy as np
from scipy.spatial import cKDTree

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))
from compiler.building_heights import estimates, fallback, mapped_heights, record, supported
from compiler.geo import BOUND, HEL, OUT, X0, X1, Z0, Z1, compact, read, registry
from compiler.rail import SETTING
from compiler import register, roofs
from compiler.space import tile_key


def sample(city):
    removed = {e['id'] for e in read(city/'audit.json')['edits']
               if e['action'] in ('suppressed', 'trimmed')}
    return {f.id: f for f in registry('buildings')
            if f.id not in removed and f.id not in SETTING['exclude']
            and f.g.intersects(BOUND) and f.g.area >= 3}


def check_top(building, estimate):
    """Compare the proposal to both the packed datum and the triangles a player sees."""
    ident = building['id']
    if building['mesh'] or building.get('landmark'):
        raise ValueError(f'{ident} is no longer an inferred prism')
    expected = building['base'] + estimate
    top = building['top']
    # Base and top were rounded independently to centimetres. A house on a slope may be taller.
    if expected - top > .010001:
        raise ValueError(f'{ident} has packed top {top}, expected {expected:.3f}')
    coords = np.frombuffer(b64decode(building['tri'], validate=True), '<i4' if building.get('wide') else '<i2')
    mesh_top = int(coords.reshape(-1,3,3)[:,:,1].max())
    if mesh_top != round(top*100):
        raise ValueError(f'{ident} has triangle top {mesh_top/100:.2f}, expected {top}')


def check(city, *, packed_tops=False):
    buildings = sample(city)
    predictions = estimates(buildings.values(), holdout=True)
    with gzip.open(city/'paths.rc') as source:
        routes = json.load(source)['routes']
    tracks = cKDTree(np.vstack([r['points'] for r in routes.values() if 'of' not in r])[:, [0, 2]])
    with np.load(HEL/'buildings_lod2.npz') as data:
        elevations = data['triangles'][:, :, 2].astype(float)
    errors = defaultdict(list)
    for ident, f in buildings.items():
        n = f.get('mesh_count')
        if not n or not f.get('floors'):
            continue
        start = f.get('mesh_start')
        span = np.ptp(elevations[start:start+n])
        kind = f.get('tyyppi')
        old = abs(fallback(f)-span)
        new = abs(predictions[ident]-span) if ident in predictions else old
        enabled = supported(kind, f.get('floors'))
        errors['all'].append((old, new if enabled else old))
        if ident in predictions:
            errors[kind].append((old, new))
            if enabled and tracks.query(f.g.centroid.coords[0])[0] > 250:
                errors[kind+' off route'].append((old, new))
    scores = {kind: [len(rows), *np.percentile(rows, [50, 90], axis=0).round(3).ravel().tolist()]
              for kind, rows in errors.items()}

    cells = set(read(city/'city.json')['cells'])
    changes = defaultdict(dict)
    if packed_tops:
        record(buildings.values(), register.shared(), mapped_heights(), roofs.shared())
    inferred = estimates(buildings.values())
    for ident, height in inferred.items():
        f = buildings[ident]
        x, z = f.g.centroid.coords[0]
        i, k = tile_key(np.clip(x, X0, X1-1), np.clip(z, Z0, Z1-1))
        key = f'{i}_{k}'
        if key in cells and round(height, 2) != round(fallback(f), 2):
            changes[key][ident] = height
    packed = {}
    for key, group in sorted(changes.items()):
        with gzip.open(city/f'tiles/{key}.rc') as source:
            models = {b['id']: b for b in json.load(source)['buildings']}
        for ident, height in group.items():
            b = models[ident]
            assert not b['mesh'] and not b.get('landmark'), ident
            if packed_tops:
                check_top(b,height)
            packed[ident] = height
    unmeasured = sum(not f.get('mesh_count') and f.get('height_m') is None for f in buildings.values())
    return dict(scores=scores, unmeasured=unmeasured, inferred=len(inferred),
                changed=Counter(buildings[i].get('tyyppi') for i in packed),
                sha256=sha256(compact(sorted(packed.items()))).hexdigest())


if __name__ == '__main__':
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('--city', type=Path, default=OUT)
    parser.add_argument('--verify-kaari', action='store_true')
    parser.add_argument('--packed-tops', action='store_true', help='require rebuilt tile heights and geometry')
    args = parser.parse_args()
    result = check(args.city, packed_tops=args.packed_tops)
    print(json.dumps(result, ensure_ascii=False, sort_keys=True))
    if args.verify_kaari and result != read(Path(__file__).with_name('building_heights.json')):
        raise SystemExit('Kaari height comparison differs from the checked sample')
