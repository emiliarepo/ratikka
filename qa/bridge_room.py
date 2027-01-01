"""Room for trains and trams under the bridges of a new city, compared with an older one.

    python qa/bridge_room.py NEW OLD

Both are folders with paths.rc, so this runs before the tiles are finished. Fails where a bridge leaves less room over
a track than a vehicle needs, and less than in the old city.
"""
import argparse
import gzip
import json
from pathlib import Path
import sys

import numpy as np
import shapely as sh

ROOT = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(ROOT))

from compiler.crossings import grade  # noqa: E402

TRAIN, TRAM = 4.9, 4.4  # Metres from the rail to the underside, with a hand's breadth over the pantograph
ABOVE = 2.              # A deck nearer to the rail than this carries the track or lies below it
LESS = .1               # A smaller loss is rounding
STEP = 2.


def tracks(paths):
    """Points along every track as (x, height, z), and the room each needs."""
    rows = [(q['points'], TRAM) for q in paths['routes'].values() if 'points' in q]
    rows += [(q['points'], TRAIN) for q in paths.get('rata', {}).get('lines', ()) if 'points' in q]
    points, need = [], []
    for track, room in rows:
        p = np.asarray(track, float)[:, :3]
        s = np.r_[0, np.cumsum(np.hypot(*np.diff(p[:, [0, 2]], axis=0).T))]
        at = np.arange(0, s[-1], STEP)
        points.append(np.column_stack([np.interp(at, s, c) for c in p.T]))
        need.append(np.full(len(at), room))
    return np.concatenate(points), np.concatenate(need)


def rooms(decks, points):
    """The least room below a bridge over each point, and the bridge. Infinite where there is none."""
    decks = [d for d in decks if d.get('axis') and len(d.get('outline') or ()) > 2]
    room, by = np.full(len(points), np.inf), np.full(len(points), '', object)
    if decks:
        shapes = sh.STRtree([sh.Polygon(d['outline']).buffer(0) for d in decks])
        for n, d in zip(*shapes.query(sh.points(points[:, [0, 2]]), predicate='intersects')):
            deck = decks[d]
            free = float(grade(np.asarray(deck['axis'], float), points[n:n+1, [0, 2]])[0])-float(deck.get('depth') or 0)-points[n, 1]
            if ABOVE < free < room[n]:
                room[n], by[n] = free, deck['way']
    return room, by


def tight(new, old, cells=None):
    """Bridges with too little room, as {bridge: (room, room in the old city, x, z)} at the worst place."""
    points, need = tracks(new)
    if cells is not None:
        from compiler.geo import T
        selected = [tuple(q) in cells for q in (points[:, [0, 2]]//T).astype(int)]
        points, need = points[selected], need[selected]
    now, by = rooms(new['crossings'], points)
    was, _ = rooms(old['crossings'], points)
    out = {}
    for n in np.flatnonzero((now < need) & (now < was-LESS)):
        if by[n] not in out or now[n] < out[by[n]][0]:
            out[by[n]] = float(now[n]), float(was[n]), float(points[n, 0]), float(points[n, 2])
    return out


def main():
    parser = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    parser.add_argument('new', type=Path)
    parser.add_argument('old', type=Path)
    args = parser.parse_args()
    found = tight(*(json.loads(gzip.decompress((city/'paths.rc').read_bytes())) for city in (args.new, args.old)))
    for name, (room, before, x, z) in sorted(found.items(), key=lambda q: q[1]):
        print(f'{name}: {room:.1f} m over the track at ({x:.0f}, {z:.0f}), {before:.1f} m in the old city')
    print(len(found), 'bridges leave a track too little room')
    return int(bool(found))


if __name__ == '__main__':
    sys.exit(main())
