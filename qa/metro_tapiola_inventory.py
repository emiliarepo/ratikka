"""Local-only package checks for a reviewed Tapiola test build.

This does not register a production corridor or update a city pin.
"""
from argparse import ArgumentParser
from contextlib import contextmanager
import gzip
from collections import Counter
from hashlib import sha256
import json
from bisect import bisect_left
import math
from pathlib import Path
import re
import sys
from tempfile import TemporaryDirectory

from metro_corridor import CORRIDOR, ROOT, checked, require, preserve, verify_surface

TAPIOLA = '2000103'
H_DOOR = 'n6901808975'
BASE_MANIFEST = '8e7505b4fc7f6c947dd0cfe675021f831aa3c503f678217f23e0c9689bc880e1'
BASE_EXTRAS = ('traffic', 'walkers', 'marine', 'piers')


def digest(text):
    require(bool(re.fullmatch(r'[0-9a-f]{64}', text)), 'Require an exact reviewed SHA-256')
    return text


def station_set(data, exits):
    ids = [row[0] for row in CORRIDOR]
    require([s['id'] for s in data['stations']] == ids, 'Wrong Tapiola → Kulosaari station order')
    require(data.get('experimental', {}).get('id') == 'tapiola-local-v1' and data['experimental'].get('surveyed') is False, 'Missing private fixture marker')
    station = data['stations'][0]
    labels = [(d['id'], d['label']) for d in station['entrances']]
    require(labels == exits and (H_DOOR, 'H') in labels and len(dict(labels)) == len(labels) and
            len({label for _, label in labels}) == len(labels), 'Wrong signed Tapiola walk-up identities')
    require(data['week'] == '2026-12-14' and [r['id'] for r in data['directions']] == [0, 1],
            'Incomplete or mixed service week')
    access = [
        Counter({('M1', 'through'): 976, ('M2', 'through'): 67, ('M2', 'pick-up only'): 876}),
        Counter({('M1', 'through'): 1043, ('M2', 'drop-off only'): 876})
    ]
    for k, route in enumerate(data['directions']):
        rows = CORRIDOR[::-1] if k else CORRIDOR
        expect = [(row[0], row[1+k], 'right' if row[0] == '1000107' else 'left') for row in rows]
        require([(v['station'], v['code'], v['side']) for v in route['stops']] == expect,
                'Wrong boarding side, stop code or order')
        duties = {(t['date'], t['id']) for t in route['trips']}
        require(len(duties) == len(route['trips']) == 1919 and
                {t['line'] for t in route['trips']} == {'M1', 'M2'}, 'Missing or duplicate duties')
        require(Counter((t['line'], t.get('tapiolaCall')) for t in route['trips']) == access[k],
                'Wrong Tapiola pick-up/drop-off counts')


def verify_shared_tracks(base, candidate):
    old_names = [s['id'] for s in base['stations']]
    require(candidate['stations'][1:] == base['stations'], 'Changed a shared station, entrance or level')
    for origin, next_route in zip(base['directions'], candidate['directions'], strict=True):
        shared = next_route['stops'][1:] if origin['id'] == 0 else next_route['stops'][:-1]
        require([s['station'] for s in shared] == (old_names if origin['id'] == 0 else old_names[::-1]),
                'Changed shared route order')
        offset = shared[0]['s'] - origin['stops'][0]['s']
        require(all(abs(b['s']-a['s']-offset) <= .003
                    for a,b in zip(origin['stops'],shared,strict=True)), 'Changed shared route distances')
        points = next_route['points']
        keys = [p[0] for p in points]
        start, end = origin['stops'][0]['s'], origin['stops'][-1]['s']
        for p in origin['points']:
            if not start <= p[0] <= end:
                continue
            s = p[0] + offset
            i = bisect_left(keys, s)
            require(0 < i < len(points), 'Shared rail does not cover the previous corridor')
            u,v = points[i-1:i+1]
            t = (s-u[0])/(v[0]-u[0])
            sample = [a+(b-a)*t for a,b in zip(u[1:],v[1:],strict=True)]
            require(math.dist(p[1:],sample) <= .003, 'Shared rail moved in world space')


def verify_candidate(file, expected, base, exits):
    raw = file.read_bytes()
    require(sha256(raw).hexdigest() == digest(expected), 'Unexpected Tapiola candidate rail bytes')
    data = json.loads(gzip.decompress(raw))
    station_set(data, exits)
    require(data['experimental'].get('baseSha') ==
            '4856a19f7e1bc2ff22d752d7905166ae32dd11a06e9307e260267fdae31df0b9',
            'Reference city is not the vetted Aalto corridor')
    # Optional metadata about new terminals must not hide changes to the old
    # stops. Compare the original in-use trip schema and its exact slices.
    known = set.intersection(*(set(t) for d in base['directions'] for t in d['trips']))
    comparable = dict(data, directions=[
        dict(d, trips=[{k: t[k] for k in known} for t in d['trips']])
        for d in data['directions']
    ])
    preserve(base, comparable)
    verify_shared_tracks(base, data)
    return data


def verify_inventory(packed, approved, rail_sha, base):
    """Check all objects, not just a matching manifest header or sample tile."""
    from scripts.city_release import inventory, EXTRAS
    from scripts.package_site import BUNDLES

    index = json.loads(inventory(packed))
    marker = packed / 'release.json'
    if marker.is_file():
        # This marker is emitted outside the inventory by the packager.
        index.pop('release.json')
    payload = json.dumps(index, sort_keys=True, separators=(',', ':')).encode()
    require(sha256(payload).hexdigest() == digest(approved), 'Wrong compacted Tapiola inventory')
    if marker.is_file():
        require(marker.read_bytes() == payload, 'Incorrect completion marker')
    require(index.get('metro.rc') == digest(rail_sha), 'Compacted fixture uses wrong Metro')
    meta = json.loads((packed / 'city.json').read_text())
    cells = set(meta['cells'])
    want = set(json.loads((base / 'city.json').read_text())['cells'])
    require(len(cells) == len(meta['cells']) and want <= cells and
            meta['tileHeights'] == 'hPlanes' and meta['partial'] is False and
            meta['service']['week'] == '2026-12-14' and set(meta['extras']) == EXTRAS,
            'Invalid compacted surface coverage')
    require(set(index) == set(BUNDLES) | EXTRAS | {f'tiles/{k}.rc' for k in cells},
            'Compacted inventory and manifest differ')


def prove_outdoor(data, city):
    meta_bytes = (city / 'city.json').read_bytes()
    require(sha256(meta_bytes).hexdigest() == BASE_MANIFEST, 'Wrong underlying raw HRI surface')
    cells = set(json.loads(meta_bytes)['cells'])
    require(all((city / (name + '.rc')).is_file() for name in BASE_EXTRAS), 'Missing HRI layer')
    proof = data['experimental'].get('helmakuja', {})
    require(proof.get('citySha') == sha256(meta_bytes).hexdigest(),
            'H deck must be qualified against this exact city manifest')
    for d in data['stations'][0]['entrances']:
        cell = f"{int(d['x']//192)}_{int(d['z']//192)}"
        tile = city / 'tiles' / (cell + '.rc')
        require(cell in cells and tile.is_file(), 'Tapiola outdoor cell absent')
        if d['id'] == H_DOOR:
            require(proof.get('tileSha') == sha256(tile.read_bytes()).hexdigest(),
                    'H tile bytes differ from the approved ground-contact evidence')


@contextmanager
def overlay(base, candidate):
    """Never swap or write the original metro.rc or anyone's installed city."""
    with TemporaryDirectory(prefix='ratikka-tapiola-city-') as name:
        city = Path(name)
        for obj in base.iterdir():
            if obj.name == 'metro.rc':
                continue
            (city / obj.name).symlink_to(obj.resolve(), target_is_directory=obj.is_dir())
        (city / 'metro.rc').symlink_to(candidate.resolve())
        yield city


def main():
    parser = ArgumentParser(description=__doc__)
    parser.add_argument('metro', type=Path)
    parser.add_argument('--metro-sha256', required=True)
    parser.add_argument('--base', required=True, type=Path, help='Known full playable 12-stop raw city')
    parser.add_argument('--packed', nargs=2, metavar=('DIR', 'INVENTORY_SHA256'))
    parser.add_argument('--exits', nargs='+', default=[H_DOOR + ':H'], help='Ordered reviewed node-id:label pairs')
    args = parser.parse_args()
    require(not (ROOT / 'deploy/city.sha256').exists(), 'Do not run a private preview against a pinned release')
    verify_surface('aalto', args.base, None)
    base = checked('aalto', args.base / 'metro.rc')
    exits = [tuple(item.split(':', 1)) for item in args.exits]
    candidate = verify_candidate(args.metro, args.metro_sha256, base, exits)
    with overlay(args.base, args.metro) as city:
        prove_outdoor(candidate, city)
    if args.packed:
        folder, approved = args.packed
        verify_inventory(Path(folder), approved, args.metro_sha256, args.base)
    print(json.dumps({'scope': 'private-pack-check', 'stations': 13, 'exit_ids': args.exits,
                      'metro_sha256': args.metro_sha256, 'compacted': bool(args.packed),
                      'walk_and_rail_operation_verified': False}))


if __name__ == '__main__':
    sys.path.insert(0, str(ROOT))
    main()
