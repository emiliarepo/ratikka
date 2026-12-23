"""Probe packed city views for visible depth ties.

Run python -m qa.city_flicker CITY --sample 0 --shard 0 64 for the first of
64 full-bake shards. Redirect stdout to JSON Lines. Replay an individual view
with --tile=6_-6 --kind bridge. Use a separate --out directory for each bake.

Each row records the eye, target and vertical field of view. Magenta pixels
change with strict depth testing and return to normal on the third draw.
Orange pixels differ between the two normal draws. These are candidates for
inspection, not proof of flicker in motion. onRoute describes the owner tile.
"""
import argparse
import base64
import gzip
from io import BytesIO
import json
from pathlib import Path
import sys
from tempfile import TemporaryDirectory

import numpy as np
from PIL import Image

from qa.packed_lanes import City, tile_key


def select(keys, count, shard):
    """Spread samples west to east, then assign each selected tile to one shard."""
    keys = sorted(keys, key=lambda key: tuple(map(int, key.split('_'))))
    if 0 < count < len(keys):
        keys = [keys[(2*i+1)*len(keys)//(2*count)] for i in range(count)]
    index, total = shard
    return keys[index::total]


def paved_view(city, x, z, ground, factor):
    # Outside the transport network many streets only exist in the material grid.
    dim = city.size*factor+2
    grid = np.frombuffer(ground, np.uint8).reshape(dim, dim)[1:-1, 1:-1]
    ids = [i for i, name in enumerate(city.names) if name in ('asphalt', 'roadsetts', 'concrete roadway')]
    road = np.isin(grid, ids)
    best = 0
    camera = None
    for vertical, mask in enumerate((road, road.T)):
        edges = np.diff(np.pad(mask, ((0, 0), (1, 1))), axis=1)
        lines, columns = np.nonzero(edges)
        lengths = columns[1::2]-columns[::2]
        if not len(lengths):
            continue
        i = int(lengths.argmax())
        length = int(lengths[i])/factor
        if length < 12 or length <= best:
            continue
        u, v = (int(columns[2*i])+.5)/factor, (int(lines[2*i])+.5)/factor
        start = u+2
        end = start+min(26, length-4)
        if vertical:
            eye, target = (x+v, z+start), (x+v, z+end)
        else:
            eye, target = (x+start, z+v), (x+end, z+v)
        _, y, blocked = city.at(*eye)
        if not blocked:
            best = length
            camera = [[eye[0], y+1.7, eye[1]], [target[0], city.at(*target)[1]+1, target[1]], 66]
    return camera


def cameras(city, key):
    raw, (h, ground, _, factor) = city.load(key)
    size = city.size
    x, z = raw['i']*size, raw['k']*size
    mid = size//2
    for name, dx, dz in [('terrain', mid, mid), ('east', size, mid), ('south', mid, size)]:
        if tile_key(x+dx, z+dz, size) not in city.keys:
            continue
        y = h[dz*(size+1)+dx]*.01
        yield name, None, [[x+dx-38, y+64, z+dz-34], [x+dx, y, z+dz], 64]

    streets = [(way, points) for layer in ('roads', 'paths') for way, points in raw[layer]
               if len(points) > 1 and tile_key(points[0][0], points[0][2], size) == key]
    if streets:
        way, points = max(streets, key=lambda item: len(item[1]))
        a, b, c = points[0]
        u, v, w = points[min(9, len(points)-1)]
        yield 'street', way, [[a, b+1.7, c], [u, v+1, w], 66]
    elif camera := paved_view(city, x, z, ground, factor):
        yield 'street', None, camera

    if raw['buildings']:
        building = max(raw['buildings'], key=lambda row: row['top']-row['base'])
        ring = building['rings'][0][0]
        a, c = np.mean(ring, axis=0).tolist()
        top = building['top']
        yield 'building', building['id'], [[a-45, top+15, c+42], [a, (top+building['base'])/2, c], 60]


def views(city, count, shard, tiles):
    paths = json.loads(gzip.decompress(city.read('paths.rc')))
    routes = {tile_key(x, z, city.size) for route in paths['routes'].values() if 'of' not in route
              for x, _, z in route['points']}
    keys = set(select(tiles or city.keys, count, (0, 1)))
    bridges = {}
    for i, bridge in enumerate(paths['bridges']):
        points = bridge['points']
        x, y, z, tx, tz = points[len(points)//2]
        key = tile_key(x, z, city.size)
        if key in city.keys and (not tiles or key in tiles):
            keys.add(key)
            bridges.setdefault(key, []).append((f'bridge-{i}', bridge['name'],
                [[x-25*tx, y+6, z-25*tz], [x, y, z], 62]))
    for key in select(keys, 0, shard):
        for kind, feature, camera in [*bridges.get(key, []), *cameras(city, key)]:
            yield dict(name=f'{key}-{kind}', tile=key, onRoute=key in routes, kind=kind,
                       feature=feature, camera=camera)


def compare(images):
    normal, strict, repeat = [np.asarray(Image.open(BytesIO(base64.b64decode(data)))
                              .convert('RGB'), dtype=np.int16) for data in images]
    unstable = np.any(normal != repeat, axis=2)
    mask = (np.max(np.abs(normal-strict), axis=2) >= 4) & ~unstable
    normal[unstable] = (255, 180, 0)
    normal[mask] = (255, 0, 170)
    return mask, int(unstable.sum()), Image.fromarray(normal.astype(np.uint8))


def scan(city, rows, out):
    # The browser scripts use sibling imports and load Playwright only for live runs.
    sys.path.insert(0, str(Path(__file__).resolve().parent))
    from browser import ROOT, chromium, serve, hardware
    from depth_ties import PROBE
    from stage import INIT, PAGE

    out.mkdir(parents=True, exist_ok=True)
    with TemporaryDirectory() as folder, chromium() as browser:
        root = Path(folder)
        for entry in (ROOT/'web').iterdir():
            if entry.name != 'city':
                (root/entry.name).symlink_to(entry)
        (root/'city').symlink_to(city)
        with serve(root) as url:
            page = browser.new_page(viewport={'width': 880, 'height': 510})
            errors = []
            page.on('pageerror', lambda error: errors.append(str(error)))
            page.route(url+'/kit', lambda route: route.fulfill(body=PAGE, content_type='text/html'))
            for i, row in enumerate(rows):
                # Start cold so the preceding camera cannot change LOD selection.
                page.goto(url+'/kit')
                page.evaluate(INIT.replace('antialias:true', 'antialias:true,logarithmicDepthBuffer:true'))
                if not page.evaluate('r.display.capabilities.logarithmicDepthBuffer'):
                    raise RuntimeError('Expected logarithmic depth')
                if i == 0:
                    print(hardware(page), file=sys.stderr)
                    control, unstable, _ = compare(page.evaluate(PROBE, ['control', None, None]))
                    if unstable or control[:, :440].sum() <= 1000 or control[:, 440:].any():
                        raise RuntimeError('Depth control failed')
                images = page.evaluate(PROBE, [row['name'], row['camera'], None])
                if errors:
                    raise RuntimeError(errors)
                mask, row['unstable'], highlight = compare(images)
                row['pixels'] = int(mask.sum())
                if row['pixels'] or row['unstable']:
                    (out/(row['name']+'-normal.png')).write_bytes(base64.b64decode(images[0]))
                    highlight.save(out/(row['name']+'.png'))
                yield row


if __name__ == '__main__':
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('city', type=Path)
    parser.add_argument('--sample', type=int, default=8, help='Tile count plus bridge tiles. Zero scans all.')
    parser.add_argument('--shard', type=int, nargs=2, default=(0, 1), metavar=('INDEX', 'TOTAL'))
    parser.add_argument('--tile', action='append', help='Restrict to named tiles. Use --tile=-1_0 for negatives.')
    parser.add_argument('--kind', action='append', choices=('street', 'building', 'terrain', 'east', 'south', 'bridge'))
    parser.add_argument('--fail-above', type=int, help='Fail if any frame exceeds this many tied or unstable pixels.')
    parser.add_argument('--list', action='store_true', help='Print cameras without rendering.')
    parser.add_argument('--out', type=Path, default=Path('.local/captures/city-flicker'))
    args = parser.parse_args()
    city = City(lambda path: (args.city/path).read_bytes())
    if not 0 <= args.shard[0] < args.shard[1] or args.sample < 0:
        parser.error('Require 0 <= INDEX < TOTAL and a nonnegative sample size')
    if args.tile and not set(args.tile) <= city.keys:
        parser.error('Unknown tile')
    rows = views(city, 0 if args.tile else args.sample, args.shard, args.tile)
    if args.kind:
        rows = (row for row in rows if row['kind'].split('-')[0] in args.kind)
    if not args.list:
        rows = scan(args.city.resolve(), rows, args.out)
    failed = False
    for row in rows:
        print(json.dumps(row), flush=True)
        if not args.list and args.fail_above is not None:
            failed |= row['pixels'] + row['unstable'] > args.fail_above
    raise SystemExit(int(failed))
