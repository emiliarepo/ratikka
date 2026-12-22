"""Set tunnel roofs and railway bridges below the rails that cross them.

The first bake builds these slabs before it knows the railway heights. Run this
when the tracks are final:

    python -m compiler.under_tracks CITY/paths.rc
"""
import gzip
import json
from pathlib import Path
import sys

import numpy as np
from scipy.spatial import cKDTree
import shapely as sh

from .crossings import grade
from .geo import pack, parts
from .layout import ROAD, TRAM

BED = .385   # From the railhead down to the ballast
ROOM = 4.6   # Above a slab that carries nothing for the trains
BESIDE = 3.2
THIN = .15   # The passage below needs all the room there is
JOIN = 9.    # Tracks and platforms this close lie in one cutting


def rails(paths):
    """Every metre of track: x, y, z and its direction."""
    lines = [np.asarray(line['points'], float)[:, :3] for line in paths['rata']['lines']]
    out = []
    for p in lines:
        s = np.r_[0, np.cumsum(np.hypot(*np.diff(p[:, ::2], axis=0).T))]
        t = np.arange(0, s[-1], 1.)
        p = np.column_stack([np.interp(t, s, p[:, i]) for i in range(3)])
        if len(p) > 1:
            d = np.gradient(p[:, ::2], axis=0)
            out.append(np.column_stack((p, d/np.linalg.norm(d, axis=1)[:, None])))
    return np.vstack(out)


def conflicts(deck, tracks):
    """Track points inside the slab's outline that the slab stands in the way of."""
    shape = sh.Polygon(deck['outline']).buffer(0)
    x0, z0, x1, z1 = shape.bounds
    near = tracks[(tracks[:, 0] > x0) & (tracks[:, 0] < x1) & (tracks[:, 2] > z0) & (tracks[:, 2] < z1)]
    near = near[sh.contains_xy(shape, near[:, 0], near[:, 2])]
    above = grade(np.asarray(deck['axis'], float), near[:, [0, 2]])-near[:, 1]
    hit = (above > -BED+.02) & (above < ROOM)
    return shape, near[hit], above[hit]


def lower(deck, by):
    """The whole slab, moved down."""
    deck['axis'][5] -= by
    deck['axis'][6] -= by
    for face in deck['faces']:
        face[2][1::3] = [round(y-by, 3) for y in face[2][1::3]]
    for rim in (deck['rim'], *deck.get('flanks', ())):
        for p in rim:
            p[1] = round(p[1]-by, 3)
    for p in deck.get('supports', ()):
        p[1] -= by


def turn(a, b, c):
    return (b[0]-a[0])*(c[1]-a[1])-(b[1]-a[1])*(c[0]-a[0])


def flat(shape, y):
    """Triangles over a shape. y gives the height at a point."""
    out = []
    for part in parts(shape):
        if part.geom_type != 'Polygon':
            continue
        for t in sh.get_parts(sh.constrained_delaunay_triangles(part)):
            a, b, c = np.asarray(t.exterior.coords)[:3]
            if turn(a, b, c) > 0:
                b, c = c, b
            for x, z in (a, b, c):
                out += [round(x, 3), y(x, z), round(z, 3)]
    return out


def tiles(shape, y):
    """A mesh fine enough to follow tracks at different heights."""
    x0, z0, x1, z1 = shape.bounds
    out = []
    for x in np.arange(x0, x1, 3.):
        for z in np.arange(z0, z1, 3.):
            out += flat(shape.intersection(sh.box(x, z, x+3, z+3)), y)
    return out


def clip(face, shape):
    """The part of a face's triangles inside a shape, on their own planes."""
    out = []
    for t in np.asarray(face[2], float).reshape(-1, 3, 3):
        whole = sh.Polygon(t[:, ::2])
        cut = whole.intersection(shape)
        if cut.area < .001:
            continue
        plane = np.linalg.lstsq(np.column_stack((t[:, ::2]-t[0, ::2], np.ones(3))), t[:, 1], rcond=None)[0]
        points = np.array(flat(cut, lambda x, z: 0.)).reshape(-1, 3)
        points[:, 1] = np.column_stack((points[:, ::2]-t[0, ::2], np.ones(len(points))))@plane
        out += points.round(3).reshape(-1).tolist()
    return [face[0], face[1], out]


def edge(shape, rim, level=None):
    """Rim points around a piece, at the old rim's height or at one level."""
    q = np.asarray(sh.Polygon(shape.exterior).segmentize(1.8).exterior.coords)
    old = np.asarray(rim, float)
    y = [old[np.hypot(old[:, 0]-x, old[:, 2]-z).argmin(), 1] if level is None else level(x, z) for x, z in q]
    return [[round(x, 3), round(float(h), 3), round(z, 3), 0] for (x, z), h in zip(q, y)]


def open_roof(deck, band, hit):
    """Divide a tunnel roof. The band under the tracks becomes a thin lower slab of its own."""
    tree = cKDTree(hit[:, [0, 2]])

    def level(x, z):
        return round(float(hit[tree.query((x, z))[1], 1])-BED-.02, 3)
    shape = sh.Polygon(deck['outline']).buffer(0)
    inside = max(parts(shape.intersection(band)), key=lambda g: g.area)
    pieces = [g for g in parts(shape.difference(inside)) if g.geom_type == 'Polygon' and g.area > 5]
    rim, faces = deck['rim'], deck['faces']

    def record(way, piece, faces, y=None):
        axis = list(deck['axis'])
        if y is not None:
            axis[5:8] = [float(np.median(hit[:, 1]))-BED-.02]*2+[0.]
        faces = [f for f in faces if f[2]]
        return dict(way=way, name=deck['name'], source=deck['source'], axis=axis, depth=deck['depth'] if y is None else THIN,
                    outline=np.asarray(piece.exterior.coords)[:-1].round(3).tolist(), rim=edge(piece, rim, y),
                    members=deck['members'], faces=faces, kinds=sorted({f[0] for f in faces}), supports=[],
                    walls=[], meshLevels=True, ties=deck.get('ties', True))
    pieces.sort(key=lambda g: -g.area)
    out = [record(deck['way']+('' if n == 0 else f'/{n}'), g, [clip(f, g) for f in faces]) for n, g in enumerate(pieces)]
    out.append(record(deck['way']+'/tracks', inside, [[TRAM, deck['way'], tiles(inside, level)]], level))
    walls = []
    for a, b, base in deck['walls']:
        # Whole panels go under the tracks, so none reaches above the band.
        if band.intersects(sh.LineString([a[::2], b[::2]])):
            a, b = ([p[0], min(p[1], level(p[0], p[2])), p[2]] for p in (a, b))
            if base >= min(a[1], b[1]):
                continue
        walls.append([a, b, base])
    # Close the step at both sides of the band.
    old = np.asarray(rim, float)
    border = sh.intersection(inside.exterior, shape.buffer(-.05))
    for line in parts(border):
        q = np.asarray(line.segmentize(2.5).coords)
        top = [float(old[np.hypot(old[:, 0]-x, old[:, 2]-z).argmin(), 1]) for x, z in q]
        for i in range(len(q)-1):
            walls.append([[float(q[i][0]), top[i], float(q[i][1])], [float(q[i+1][0]), top[i+1], float(q[i+1][1])],
                          round(level(*line.interpolate(.5, normalized=True).coords[0])-THIN, 3)])
    first = out[0]
    for key in ('stairLights', 'openings'):
        if key in deck:
            first[key] = deck[key]
    first['walls'] = walls
    first['lining'] = [[[x, min(y, level(x, z)-THIN) if band.buffer(3).contains(sh.Point(x, z)) else y, z]
                        for x, y, z in side] for side in deck['lining']]
    return out


def fit(paths):
    """Returns the ways that changed."""
    tracks = rails(paths)
    islands = [sh.Polygon(np.asarray(i['points'])[:, ::2]).buffer(0) for i in paths['rata']['islands']]
    rows, changed = [], []
    for deck in paths['crossings']:
        roof = bool(deck.get('lining'))
        kinds = {f[0] for f in deck['faces'] if f[2]}
        if not roof and not (deck.get('source') == 'outline' and TRAM in kinds and kinds <= {TRAM, ROAD}):
            rows.append(deck)
            continue
        shape, hit, above = conflicts(deck, tracks)
        # A street over the railway stays. Only the railway's own bridge moves.
        if len(hit) < 5 or not roof and np.abs(hit[:, 3:]@deck['axis'][2:4]).mean() < .9:
            rows.append(deck)
            continue
        changed.append(deck['way'])
        if roof:
            band = sh.MultiPoint(hit[:, [0, 2]]).buffer(BESIDE)
            band = sh.union_all([band, *(g.buffer(.3) for g in islands if g.distance(band) < JOIN)])
            band = band.buffer(JOIN).buffer(-JOIN)
            rows += open_roof(deck, band, hit)
        else:
            lower(deck, round(float(above.max())+BED+.02, 3))
            rows.append(deck)
    paths['crossings'] = rows
    return changed


def main(path):
    with gzip.open(path) as src:
        paths = json.load(src)
    print('Below the tracks:', *fit(paths))
    pack(path, paths)


if __name__ == '__main__':
    main(Path(sys.argv[1]))
