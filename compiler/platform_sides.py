"""Where a platform and its track meet. The platform draws its own face there, so no retaining wall belongs.

Tracks and platforms come from the finished paths.rc and from the map, because each knows some that the other
lacks: the terminal tracks at Helsinki Central, the Metro in the open and the depots.
"""
import json

import numpy as np
import shapely as sh

from . import yard

TRAIN = 4.4  # From the middle of a track over the edge of its platform. A side platform can have a wall behind it
TRAM = 3.3
NEXT = 2.5   # A platform this close to a zone around a track belongs to it
INSIDE = .8  # Nor does a wall stand on the platform itself, this far from the edge


def mapped(source):
    """Railways, tramways and platforms of the map that lie in the open."""
    rails, trams, platforms = [], [], []
    with source.open() as rows:
        for row in rows:
            if row[2] != 'w' or '"railway"' not in row:
                continue
            _, tags, points = json.loads(row)
            kind = tags.get('railway')
            if len(points) < 2 or any(tags.get(k, 'no') != 'no' for k in ('tunnel', 'bridge')) or tags.get('layer', '0').startswith('-'):
                continue
            points = (np.asarray(points)-(25497000, 6673000))*(1, -1)
            if kind in ('rail', 'subway'):
                rails.append(sh.LineString(points))
            elif kind in ('tram', 'light_rail'):
                trams.append(sh.LineString(points))
            elif kind == 'platform':
                closed = len(points) > 3 and (points[0] == points[-1]).all()
                platforms.append(sh.Polygon(points).buffer(0) if closed else sh.LineString(points).buffer(1.2, cap_style='flat'))
    return rails, trams, platforms


def terminal(paths):
    """Tracks at Helsinki Central, which are stored in the frame of the station."""
    tracks = [*paths.get('yard', {}).get('tracks', []), *paths.get('yard', {}).get('branches', [])]
    return [sh.LineString([yard.frame(*p) for p in t['points']]) for t in tracks]


def zones(paths, rails=(), trams=(), platforms=()):
    """Areas along platforms that a wall must leave free: from the track over the edge, and the platform itself."""
    rails = [*rails, *terminal(paths), *(sh.LineString(np.asarray(q['points'])[:, [0, 2]])
                                         for q in paths.get('rata', {}).get('lines', []) if len(q['points']) > 1)]
    decks = [*platforms, *(sh.Polygon(np.asarray(q['points'])[:, [0, 2]]).buffer(0)
                           for q in paths.get('rata', {}).get('islands', []))]
    out = []
    near = [(sh.STRtree(lines), lines, reach) for lines, reach in ((rails, TRAIN), (list(trams), TRAM)) if lines]
    for deck in decks:
        for tree, lines, reach in near:
            found = tree.query(deck, predicate='dwithin', distance=reach)
            if len(found):
                side = sh.union_all([lines[n].buffer(reach, cap_style='flat') for n in found])
                out += [side.intersection(deck.buffer(NEXT)), deck.buffer(-INSIDE)]
    for stop in paths.get('platforms', []):
        at = np.asarray(stop['points'], float)
        right = np.column_stack((-at[:, 4], at[:, 3]))*stop['side']
        edge = at[:, [0, 2]]+right*min(TRAM, 1.2+stop['width'])
        out.append(sh.Polygon(np.vstack((at[:, [0, 2]], edge[::-1]))).buffer(0))
    return [q for part in out for q in sh.get_parts(part) if q.geom_type == 'Polygon' and q.area > .5]
