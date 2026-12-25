"""Bring the houses of a finished stage down to the ground. See compiler/feet.py.

It runs last, on the heights that every other pass has left behind.

    python scripts/house_feet.py STAGE TILE...      # or --all
"""
from base64 import b64decode, b64encode
from concurrent.futures import ProcessPoolExecutor
from functools import lru_cache
import gzip
import hashlib
import json
from multiprocessing import get_context
import os
from pathlib import Path
import re
import sys

import numpy as np
import shapely as sh

ROOT = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(ROOT))
os.environ.setdefault('RATIKKA_LINES', '12,13,11,2,3,5,7,9,1,1T,5T,4,10,6,8,15')

from compiler.facades import RENDER_EXCLUDED  # noqa: E402
from compiler.feet import ROOM, build  # noqa: E402
from compiler.geo import GEODATA  # noqa: E402
from compiler.house_tunnels import joined  # noqa: E402
from compiler.layout import ROAD_WIDTH, width  # noqa: E402
from compiler.perustus import SPECIAL  # noqa: E402
from scripts.city_release_v3 import marker  # noqa: E402
from scripts.compact_tiles import unpack_heights  # noqa: E402
from scripts.remember import Near, code, default, keys, reuse  # noqa: E402

T = 192
TRACK = 1.9  # Half the room of a train: no base stands in it
KERB = .5    # Metres that a wall keeps from the side of a street
WAYS, ROOMS = None, None


def room(tags):
    """Metres that stay open on each side of the middle of a way."""
    kind = tags.get('highway', '').removesuffix('_link')
    return max(ROOM, width(tags, kind)/2+KERB) if kind in ROAD_WIDTH else ROOM


def paths_below(source):
    """Everything people or trains use at or near the ground, with the passages and short tunnels through houses
    but without the corridors inside them.

    Returns a tree of the shapes, and the metres that stay open on each side of each of them."""
    out, rooms, ways = [], [], []
    with source.open() as rows:
        for row in rows:
            if row[2] != 'w' or '"highway"' not in row and '"railway"' not in row:
                continue
            _, tags, points = json.loads(row)
            tunnel = tags.get('tunnel', 'no')
            if len(points) < 2:
                continue
            line = sh.LineString((np.asarray(points)-(25497000, 6673000))*(1, -1))
            if 'highway' in tags:
                ways.append((tags, line))
            if tunnel in ('no', 'building_passage') and tags.get('area') != 'yes' and \
                    tags.get('indoor', 'no') == 'no' and \
                    tags.get('railway') not in ('platform', 'station', 'abandoned', 'razed', 'proposed'):
                out.append(line.buffer(TRACK) if tags.get('railway') in ('rail', 'subway', 'light_rail') else line)
                rooms.append(room(tags))
    for tags, line in joined(ways):
        out.append(line)
        rooms.append(room(tags))
    return sh.STRtree(out), np.array(rooms)


@lru_cache(maxsize=1)
def named():
    """Houses the client knows by id. Stations check every face of theirs before they cut a doorway."""
    return {name for path in (ROOT/'src').rglob('*.ts')
            for name in re.findall(r'\bb[a-z]*\d{5,}\b', path.read_text('utf-8'))}


def read(path):
    return json.loads(gzip.decompress(path.read_bytes()))


def convert(job):
    """For each tile its new bytes and the number of houses, or none if it stays."""
    city, names = Path(job[0]), job[1]

    @lru_cache(maxsize=40)
    def ground(i, k):
        path = city/f'tiles/{i}_{k}.rc'
        return unpack_heights(read(path)['hPlanes']) if path.exists() else None
    out = []
    for name in names:
        i, k = map(int, name.split('_'))
        tile = read(city/f'tiles/{name}.rc')
        h = np.full((3*T+1, 3*T+1), -160, '<i2')
        for b in (-1, 0, 1):
            for a in (-1, 0, 1):
                if (near := ground(i+a, k+b)) is not None:
                    h[(b+1)*T:(b+2)*T+1, (a+1)*T:(a+2)*T+1] = near
        middle, count = np.array([i*T+T/2, k*T+T/2]), 0
        for house in tile['buildings']:
            if house['id'] in SPECIAL or house['id'] in RENDER_EXCLUDED or house['id'] in named() or \
                    house.get('landmark') or not house.get('rings'):
                continue
            kind = '<i4' if house.get('wide') else '<i2'
            tri = np.frombuffer(b64decode(house['tri']), kind).reshape(-1, 3, 3)
            plan = sh.union_all([sh.Polygon(r[0]).buffer(0) for r in house['rings'] if r and len(r[0]) > 2])
            near = np.sort(WAYS.query(plan, predicate='dwithin', distance=1))
            faces = build(tri.astype(np.int64), h, np.full(2, -1.5*T), sh.affinity.translate(plan, *-middle),
                          [sh.affinity.translate(w, *-middle) for w in WAYS.geometries[near]], round(house['base']*100), ROOMS[near])
            if faces is None or np.abs(faces).max() > np.iinfo(kind).max:
                continue
            house['tri'] = b64encode(np.concatenate((tri, faces.astype(kind))).tobytes()).decode()
            count += 1
        out.append((gzip.compress(json.dumps(tile, ensure_ascii=False, separators=(',', ':'), allow_nan=False)
                                  .encode(), compresslevel=7, mtime=0), count) if count else None)
    return out


RULES = code(__file__, 'convert')  # Read with the modules, see scripts/remember.py


def apply(stage, names, jobs=2, keep=(), source=GEODATA/'osm/features.jsonl'):
    """Write the bases into a stage. Returns the number of houses and bytes added."""
    global WAYS, ROOMS
    WAYS, ROOMS = paths_below(source)
    names = sorted((n for n in names if tuple(map(int, n.split('_'))) not in keep),
                   key=lambda n: tuple(int(v)//8 for v in n.split('_')))
    known = keys(stage/'city', [[tuple(map(int, n.split('_')))] for n in names], Near([(WAYS.geometries, ROOMS)], 2),
                 RULES, sorted(named()))

    def compute(order):
        blocks = [(str(stage/'city'), [names[n] for n in order[a:a+64]]) for a in range(0, len(order), 64)]
        with ProcessPoolExecutor(min(jobs, len(blocks) or 1), mp_context=get_context('fork')) as pool:
            for out in pool.map(convert, blocks):
                yield from out
    results = {name: row for name, row in zip(names, reuse(default(), 'House feet', known, compute)) if row}
    release = json.loads((stage/'release.json').read_bytes())
    size = 0
    for name, (data, _) in results.items():
        path = stage/f'city/tiles/{name}.rc'
        size += len(data)-path.stat().st_size
        # A trial shares its files with the stage, so never write into one.
        part = path.with_suffix('.part')
        part.write_bytes(data)
        os.replace(part, path)
        release['files'][f'tiles/{name}.rc'] = hashlib.sha256(data).hexdigest()
    part = stage/'release.part'
    part.write_bytes(marker(release['files']))
    os.replace(part, stage/'release.json')
    return sum(count for _, count in results.values()), size


def main():
    stage, names = Path(sys.argv[1]), sys.argv[2:]
    if names == ['--all']:
        names = json.loads((stage/'city/city.json').read_bytes())['cells']
    houses, size = apply(stage, names)
    print(f'{len(names)} tiles, {houses} houses, {size/1024:.1f} kB more')


if __name__ == '__main__':
    main()
