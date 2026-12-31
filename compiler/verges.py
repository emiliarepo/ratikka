"""Public street areas that meet at a raised kerb, indexed by surface."""

from base64 import b64decode
from functools import lru_cache
import math

import numpy as np
import shapely as sh
from shapely.ops import substring

from .edges import _unpack, _runs, encode
from .geo import CACHE, T, area_only, pack, read, xz
from .kerbside import footprint, MIRRORS
from .layout import ASPHALT_CYCLE, ASPHALT_WALK, CURB, CYCLE, GRASS, PAVE, ROAD
from .streetlamps import read_tile

REACH = 1.95  # Width of the strip that can be repainted on either side of the surveyed edge.
ABUTMENT = 0.5  # The edge of a deck in the register and in the city differ by this much.
SOURCE = CACHE / 'kerbside/verges.json'


def load(source):
    layers = {}
    for kind, features in read(source).items():
        polygons = [sh.geometry.shape(geometry) for _, geometry in features]
        shapes = sh.transform(np.asarray(polygons), xz)
        invalid = ~sh.is_valid(shapes)
        shapes[invalid] = sh.buffer(shapes[invalid], 0)
        layers[kind] = sh.STRtree(shapes)
    return layers


def ribbons(source, road, gaps, box, paint=False):
    if source.is_empty:
        return []
    paths = sh.line_merge(sh.union_all([part for part in sh.get_parts(source) if part.length > 0.01]))
    records = []
    for part in sh.get_parts(paths):
        if part.length < 1.5:
            continue
        # The left normal points away from the carriageway, even on an island.
        a, b = [part.interpolate(t, normalized=True) for t in (0.49, 0.51)]
        u, v = b.x - a.x, b.y - a.y
        d = math.hypot(u, v)
        if not d:
            continue
        mid = part.interpolate(0.5, normalized=True)
        if road.contains(sh.Point(mid.x - 0.15 * v / d, mid.y + 0.15 * u / d)):
            part = sh.reverse(part)

        def lip(t):
            return min(11, max(1, round(10 * part.interpolate(t).distance(gaps)))) if not gaps.is_empty else 11

        if paint:
            pieces = [substring(part, start, min(start + 1, part.length)) for start in np.arange(0, part.length, 3.0)]
        else:
            pieces = [part]
        for piece in pieces:
            for clipped in sh.get_parts(piece.intersection(box)):
                if clipped.length < 0.05:
                    continue
                centre = clipped.interpolate(0.5, normalized=True)
                if centre.x >= box.bounds[2] or centre.y >= box.bounds[3]:
                    continue
                trace = sh.segmentize(clipped.simplify(0.025), 1.75)
                pts = []
                for x, z in trace.coords:
                    cx, cz = round(100 * (x - box.bounds[0])), round(100 * (z - box.bounds[1]))
                    if pts and pts[-1][:2] == [cx, cz]:
                        continue
                    pts.append([cx, cz, 0 if paint else lip(part.project(sh.Point(x, z)))])
                if len(pts) > 1:
                    records.append(np.diff(np.array(pts), axis=0, prepend=np.zeros((1, 3), int)).ravel().tolist())
    return records


def upper(paths):
    """Where a deck carries the street. The register knows no levels, and the ground of the tile is the way underneath."""
    outlines = [sh.Polygon(deck['outline']) for deck in paths['crossings'] if len(deck.get('outline') or ()) > 2]
    return sh.STRtree(sh.make_valid(np.asarray(outlines, object)) if outlines else [])


def survey(tile, layers, gates, decks=None):
    x, z = tile['i'] * T, tile['k'] * T
    box = sh.box(x, z, x + T, z + T)
    outer = box.buffer(4, join_style='mitre')

    def layer(kind):
        tree = layers[kind]
        near = tree.geometries.take(tree.query(outer, predicate='intersects'))
        return area_only(sh.union_all(sh.intersection(near, outer), grid_size=0.005))

    green, bike = layer('grass'), layer('cycle')
    if green.is_empty and bike.is_empty:
        return
    cars = layer('road')
    road = area_only(sh.union(cars, bike, grid_size=0.005))
    if cars.is_empty or road.is_empty:
        return
    walk = layer('walk')
    over = decks.geometries.take(decks.query(outer, predicate='intersects')) if decks is not None else []
    over = sh.union_all(over).buffer(ABUTMENT) if len(over) else sh.Polygon()
    gaps = sh.union_all([layer('drive').buffer(0.35), *gates])
    abut = green.buffer(0.04).union(walk.buffer(0.04).intersection(bike.buffer(0.06)))
    line = road.boundary.intersection(box.buffer(2.5)).intersection(abut).difference(gaps).difference(over)
    line = sh.union_all([l for l in sh.get_parts(line) if l.length >= 1.5])
    if line.is_empty:
        return
    a = tile['factor']
    n = a * T + 2
    g = np.frombuffer(b64decode(tile['ground']), 'u1').reshape(n, n).copy()

    # A register can show a future road running through grass. Require
    # asphalt on the road side within reach of the new surface all along it.
    def joins(part):
        points = sh.get_coordinates(sh.segmentize(part, 1.0))
        mid = (points[1:] + points[:-1]) / 2
        delta = np.diff(points, axis=0)
        normal = delta[:, ::-1] * [-1, 1] / np.linalg.norm(delta, axis=1)[:, None]
        side = sh.contains_xy(road, *(mid + 0.1 * normal).T)
        probe = mid + normal * np.where(side, REACH, -REACH)[:, None]
        u, w = np.floor((probe - [x, z]) * a).astype(int).T + 1
        inside = (u >= 0) & (w >= 0) & (u < n) & (w < n)
        return inside.any() and np.isin(g[w[inside], u[inside]], [ROAD, CYCLE, ASPHALT_CYCLE]).all()

    line = sh.union_all([part for part in sh.get_parts(sh.line_merge(line)) if joins(part)])
    runs = ribbons(line, road, gaps, box)
    if not runs or 'edges' not in tile:
        return
    paintline = (
        cars.boundary.intersection(bike.buffer(0.025))
        .intersection(line.buffer(6))
        .intersection(box.buffer(2.5))
        .difference(gaps)
        .difference(over)
    )
    dashes = ribbons(paintline, cars, gaps, box, True)
    tile.setdefault('kerbRuns', []).extend(runs)
    if dashes:
        tile['cycleDashes'] = dashes
    patch = line.buffer(REACH, cap_style='flat').difference(over)
    # The raised stone already has its own mesh. A second narrow strip
    # in the material grid fans out into visible points at a diagonal.
    for geom in [patch, road, green, walk, bike]:
        sh.prepare(geom)
    h, v, ao, bevel = _unpack(g, np.frombuffer(b64decode(tile['edges']), 'u1'))
    bevel = bevel.copy()
    zz, xx = np.indices(g.shape)
    X = x + (xx - 0.5) / a
    Z = z + (zz - 0.5) / a
    edit = sh.contains_xy(patch, X, Z) & np.isin(g, [GRASS, PAVE, ROAD, CYCLE, CURB, ASPHALT_WALK, ASPHALT_CYCLE])

    def paint(u, w, prev):
        return np.select(
            [sh.contains_xy(geom, u, w) for geom in (bike, road, green, walk)],
            [ASPHALT_CYCLE, ROAD, GRASS, ASPHALT_WALK],
            default=prev.astype(int),
        )

    g[edit] = paint(X[edit], Z[edit], g[edit])
    bevel[edit] = 0
    for cuts, axis in [(h, 1), (v, 0)]:
        nxt = np.roll(g, -1, axis)
        mask = (edit | np.roll(edit, -1, axis)) & (g != nxt)
        if axis:
            mask[:, -1] = False
        else:
            mask[-1] = False
        u, w = X[mask, None], Z[mask, None]
        d = np.arange(34)[None, :] / (33 * a)
        start = g[mask, None]
        end = nxt[mask, None]
        samples = paint(u + axis * d, w + (1 - axis) * d, np.where(d * a < 0.5, start, end))
        samples[:, 0] = start[:, 0]
        samples[:, -1] = end[:, 0]
        lo = np.argmax(samples != start, axis=1)
        hi = 33 - np.argmax(samples[:, ::-1] != end, axis=1)
        code = np.clip((lo + hi + 1) // 2, 1, 33)
        cuts[mask] = code
    tile['ground'] = encode(g)
    tile['edges'] = encode(
        np.concatenate([h[:, :-1][g[:, :-1] != g[:, 1:]], v[:-1][g[:-1] != g[1:]], _runs(ao), _runs(bevel)])
    )
    return len(runs), len(dashes)


def install(root, cells, paths, source=SOURCE, *, kept=None):
    """Use a shared strip around crossings and parked cars on both sides of tile seams.

    During regional assembly repaint only the fitted tiles in memory. Their
    doors and heights stay in place, and the fresh neighbours supply openings.
    """
    layers, decks = load(source), upper(paths)
    keys = set(cells)

    @lru_cache(maxsize=64)
    def openings(i, k):
        key = f'{i}_{k}'
        gaps = []
        if key in keys:
            for kind, x, _, z, yaw, size, *_ in read_tile(root, key).get('props', []):
                if kind == 'zebra':
                    gaps.append(sh.Point(x, z).buffer(size * 0.5 + 3))
                elif kind == 'parked_car':
                    gaps.append(footprint((x, z), yaw, width=MIRRORS).buffer(2.2))
        return gaps

    changed = stones = paint = 0
    targets = kept if kept is not None else (tuple(map(int, key.split('_'))) for key in cells)
    for i, k in sorted(targets):
        area = sh.box(i * T - 4, k * T - 4, i * T + T + 4, k * T + T + 4)
        if not layers['road'].query(area).size and not layers['cycle'].query(area).size:
            continue
        key = f'{i}_{k}'
        tile = kept[i, k] if kept is not None else read_tile(root, key)
        gaps = [
            g for a in range(i - 1, i + 2) for b in range(k - 1, k + 2) for g in openings(a, b) if g.intersects(area)
        ]
        counts = survey(tile, layers, gaps, decks)
        if counts:
            if kept is None:
                pack(root / 'tiles' / f'{key}.rc', tile)
            changed += 1
            stones += counts[0]
            paint += counts[1]
    return dict(tiles=changed, kerbs=stones, dashes=paint)
