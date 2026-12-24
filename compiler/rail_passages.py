"""Streets and paths that a mapped tunnel carries below the I and P tracks.

The survey shows such a passage as an open trench, because the railway above it is left
out. The bed of the track would fill it with earth. The trench stays open instead, and
the track crosses it on a slab.
"""
import numpy as np
import osmium
from scipy.spatial import cKDTree
import shapely as sh
from shapely.ops import substring

from .geo import xz
from .layout import TRAM, width
from .sources.hsl.convert import PROJECT
from .ring_north import REACH as FORMATION
from .under_tracks import BED, BESIDE, JOIN, tiles
from .underpasses import PATHS, ROADS, kind

REACH = 12.      # The trench stays open this far from the middle of a track
ROOM = 2.3       # A passage lower than this is no passage
SIDE = .7        # From the edge of the way to the foot of the trench
SEAT = 1.9       # The slab lies this far on both banks
DEPTH = .35
AHEAD = 60.      # A street keeps its own ground this far out of a tunnel mouth
LIFT = 1.8       # The roof of a tunnel mouth rises this far to a track at most


def mapped(pbf):
    """Every street and path in a tunnel, with its line and half its width."""
    out = {}
    for w in osmium.FileProcessor(pbf).with_locations().with_filter(osmium.filter.KeyFilter('tunnel')):
        if not w.is_way() or w.tags['tunnel'] in ('no', 'building_passage') or len(w.nodes) < 2 or w.is_closed():
            continue
        tags = dict(w.tags)
        if kind(tags) in (*ROADS, *PATHS) and tags.get('indoor', 'no') == 'no':
            line = sh.LineString(xz([PROJECT.transform(n.lon, n.lat) for n in w.nodes]))
            out[f'w{w.id}'] = line, width(tags, tags['highway'])/2, tags.get('name') or ''
    return out


def onward(line, land, tree, rail):
    """The line carried straight on at both ends, while it lies in the low ground beside a track.

    The map ends a tunnel at its portal, and the bed of the track would leave a ridge right in front of it."""
    ends = []
    for g in (sh.reverse(line), line):
        a, b = np.array(g.coords[-2]), np.array(g.coords[-1])
        p = b+np.arange(1, REACH+1)[:, None]*(b-a)/np.linalg.norm(b-a)
        distance, at = tree.query(p)
        low = [d < REACH and rail[i, 1]-BED-DEPTH-land(*q) >= ROOM for d, i, q in zip(distance, at, p)]
        n = low.index(False) if False in low else len(low)
        ends.append(p[n-1:n])
    return sh.LineString([*ends[0], *line.coords, *ends[1]])


def find(ways, branches, land, taken=()):
    """The open stretch of each passage: way, line, half width, height of the floor and name."""
    rail = np.vstack(branches)[:, :3]
    tree, near = cKDTree(rail[:, ::2]), sh.MultiPoint(rail[:, ::2])
    sh.prepare(near)
    built = sh.STRtree(list(taken))
    for way, (line, half, name) in sorted(ways.items()):
        if line.length < 2 or not sh.dwithin(near, line, 2):
            continue
        line = onward(line, land, tree, rail)
        s = np.linspace(0, line.length, max(2, int(line.length))+1)
        p = sh.get_coordinates(sh.line_interpolate_point(line, s))
        distance, at = tree.query(p)
        over = distance < REACH
        under = distance < BESIDE
        if not under.any():
            continue
        floor = np.array([land(*q) for q in p])
        # Ground at the level of the track means that nothing shows the passage.
        if np.median(rail[at[under], 1]-BED-DEPTH-floor[under]) < ROOM:
            continue
        part = substring(line, s[over][0], s[over][-1])
        if len(built.query(part, predicate='intersects')):
            continue
        yield way, part, half, float(np.median(floor[under])), name


def trench(line, half):
    return line.buffer(half+SIDE, cap_style='flat', join_style='mitre')


def mouths(crossings):
    """The openings that `tunnel_mouths` made, and the street right in front of each.

    A track may run over the roof of an opening, and its bed must not fill the way below."""
    out = []
    for deck in crossings:
        if '-mouth-' in str(deck.get('way')):
            shape = sh.Polygon(deck['outline'])
            x, z, u, v, length = deck['axis'][:5]
            front = sh.LineString([(x-u*REACH, z-v*REACH), (x, z)])
            # One shape, or the points on the line between the two would belong to neither.
            out.append(sh.union_all([shape, front.buffer(shape.area/length/2, cap_style='flat')]).buffer(.05))
    return out


def approaches(ways, crossings):
    """The streets that lead on from the openings of `tunnel_mouths`. They can turn and run down beside a track."""
    ends = []
    for deck in crossings:
        if '-mouth-' in str(deck.get('way')):
            x, z, u, v, length = deck['axis'][:5]
            ends += [(x, z), (x+u*length, z+v*length)]
    if not ends:
        return []
    tree, out = cKDTree(ends), []
    for line, half in ways:
        for g in (line, sh.reverse(line)):
            if tree.query(g.coords[0])[0] < 1.5:
                out.append(trench(substring(g, 0, AHEAD), half))
    return out


def opened(pbf):
    """Every street and path in the open, with half its width."""
    for w in osmium.FileProcessor(pbf).with_locations().with_filter(osmium.filter.KeyFilter('highway')):
        if not w.is_way() or len(w.nodes) < 2 or w.is_closed():
            continue
        tags = dict(w.tags)
        if kind(tags) in (*ROADS, *PATHS) and all(tags.get(k, 'no') in ('no', '0') for k in ('tunnel', 'bridge', 'indoor', 'layer')):
            yield sh.LineString(xz([PROJECT.transform(n.lon, n.lat) for n in w.nodes])), width(tags, tags['highway'])/2


def lift(crossings, branches):
    """Raise the roof of an opening to the bed of a track that runs over it, as the bed raises the ground beside it."""
    rail = np.vstack(branches)[:, :3]
    tree = cKDTree(rail[:, ::2])

    def raised(points):
        q = np.asarray(points, float).reshape(-1, 3)
        distance, at = tree.query(q[:, ::2])
        up = rail[at, 1]-BED-q[:, 1]
        # A track much higher has a bridge of its own.
        q[:, 1] += np.where((up > 0) & (up < LIFT), up, 0)*np.clip((FORMATION-distance)/4, 0, 1)
        return q.round(3)
    for deck in crossings:
        if '-mouth-' in str(deck.get('way')):
            for face in deck['faces']:
                face[2] = raised(face[2]).reshape(-1).tolist()
            deck['rim'] = [[*p.tolist(), old[3]] for p, old in zip(raised([q[:3] for q in deck['rim']]), deck['rim'])]
            deck['walls'] = [[*raised(w[:2]).tolist(), w[2]] for w in deck['walls']]


def slabs(rows, branches):
    """The slabs of all passages. Where two overlap, the second one stops at the edge of the first."""
    laid = []
    for row in rows:
        yield from slab(row, branches, laid)


def slab(row, branches, laid):
    """The slab under the tracks as crossing records, one for each group of tracks, with walls down to the passage.

    It leaves out what is in `laid` and adds itself to it."""
    way, line, half, floor, name = row
    rail = np.vstack(branches)[:, :3]
    rail = rail[sh.dwithin(line, sh.points(rail[:, ::2]), half+SEAT+8)]
    tree = cKDTree(rail[:, ::2])

    def level(x, z):
        return round(float(rail[tree.query((x, z))[1], 1])-BED-.02, 3)
    # Points stand up to a few metres apart along a track.
    band = sh.MultiPoint(rail[:, ::2]).buffer(BESIDE).buffer(JOIN/2).buffer(-JOIN/2)
    shape = line.buffer(half+SEAT, cap_style='flat', join_style='mitre').intersection(band)
    shape = shape.difference(sh.union_all(laid))
    laid.append(shape)
    edges = [line.offset_curve(side*(half+.3)) for side in (1, -1)]
    for n, piece in enumerate(q for q in sh.get_parts(shape) if q.geom_type == 'Polygon' and q.area > 4):
        ring = np.asarray(piece.exterior.segmentize(1.8).coords)
        walls = []
        for edge in edges:
            for part in sh.get_parts(edge.intersection(piece)):
                q = np.asarray(part.segmentize(2.5).coords)
                walls += [[[round(float(a[0]), 3), level(*a), round(float(a[1]), 3)],
                           [round(float(b[0]), 3), level(*b), round(float(b[1]), 3)], round(floor-.3, 3)]
                          for a, b in zip(q, q[1:])]
        a, b = np.array(line.coords[0]), np.array(line.coords[-1])
        u = (b-a)/np.linalg.norm(b-a)
        yield dict(way=way if n == 0 else f'{way}/{n}', name=name, source='outline',
                   axis=[*a.round(3).tolist(), *u.round(6).tolist(), round(float(line.length), 3), level(*a), level(*b), 0.],
                   depth=DEPTH, outline=np.asarray(piece.exterior.coords)[:-1].round(3).tolist(),
                   rim=[[round(float(x), 3), level(x, z), round(float(z), 3), 0] for x, z in ring],
                   members=[], faces=[[TRAM, way, tiles(piece, level)]], kinds=[TRAM], supports=[], walls=walls,
                   meshLevels=True, ties=True)
