"""Walk every mapped footway and cycle path of a finished city and count what stops a player.

    PYTHONPATH=. python -m qa.path_walk STAGE/city --json .local/paths.json

It reads the packed tiles and the mapped ways of the source cache, and lists three faults: a step over
0.5 m within one metre, a house on the path, and a path tunnel filled with ground.
Every number is a lead, not a verdict: look at the place before changing anything.
"""
import argparse
import gzip
import json
from pathlib import Path
import tempfile

import numpy as np
import shapely as sh

from qa.ground_scan import OSM, Lattice, deck_shapes, stations, ways

PATHS = ('footway', 'path', 'cycleway', 'pedestrian')
STEP, FILLED, INSIDE = .5, 1.5, 1.


def walkable(tags):
    """Paths in the open on the ground. Mapped stairs may rise as they like."""
    return tags.get('highway') in PATHS and tags.get('area') != 'yes' and all(
        tags.get(k) in (None, 'no') for k in ('bridge', 'tunnel', 'covered', 'indoor')) \
        and tags.get('layer', '0') == '0' and tags.get('level', '0') in ('0', '0.0')


def tunnel(tags):
    return tags.get('highway') in PATHS and tags.get('tunnel') not in (None, 'no', 'building_passage') \
        and tags.get('indoor') in (None, 'no')


def groups(size, limit, owner, at):
    """The worst sample of every run over the limit, along one path and less than 3 m apart."""
    n = np.flatnonzero(size > limit)
    if not len(n):
        return []
    parts = np.split(n, np.flatnonzero((np.diff(at[n]) > 3) | (np.diff(owner[n]) != 0))+1)
    return [int(g[np.argmax(size[g])]) for g in parts]


def rises(y, clear, owner):
    """Change of height over one metre, zero beside a gap and at the ends of a path."""
    out = np.zeros(len(y))
    whole = clear[2:] & clear[1:-1] & clear[:-2] & (owner[2:] == owner[:-2])
    out[1:-1] = np.where(whole, np.abs(np.nan_to_num(y[2:])-np.nan_to_num(y[:-2])), 0)
    return out


def samples(source):
    """Every path as points half a metre apart, with the number of its owner."""
    points, along, owner, owners = [], [], [], []
    for ident, tags, p in source:
        if (tunnel(tags) or walkable(tags)) and (found := stations(p, .5)) is not None:
            points.append(found[0])
            along.append(found[2])
            owner.append(np.full(len(found[2]), len(owners)))
            owners.append((ident, tags.get('name', ''), tunnel(tags)))
    return np.concatenate(points), np.concatenate(along), np.concatenate(owner), owners


def filled(y, at, near):
    """The sample of a tunnel that is furthest above the line between its mouths, if no deck covers it."""
    over = y-np.interp(at, at[[0, -1]], y[[0, -1]])
    n = int(np.argmax(over))
    return n if over[n] > FILLED and not near[n] else None, float(over[n])


def scan(city, osm, workers=3, cache=None):
    paths = json.loads(gzip.decompress((city/'paths.rc').read_bytes()))
    decks = sh.STRtree(deck_shapes(paths))
    xy, at, owner, owners = samples(ways(osm))
    below = np.array([o[2] for o in owners])
    with tempfile.TemporaryDirectory(dir=cache) as folder:
        lat = Lattice(city, Path(folder), workers)
        y, seams = lat.at(*xy.T), lat.seams
        here = np.isfinite(y)
        points = sh.points(xy)
        close = np.zeros(len(y), bool)
        close[decks.query(points, predicate='dwithin', distance=6)[0]] = True
        clear = here & (y > .3) & ~close & ~below[owner]
        inside = np.zeros(len(y))
        n = np.flatnonzero(clear)
        houses = sh.STRtree(sh.buffer(lat.houses.geometries, -INSIDE))
        inside[n[houses.query(points[n], predicate='intersects')[0]]] = 1
    rise = rises(y, clear, owner)

    def row(n, size):
        return (*(round(float(v), 2) for v in (*xy[n], size)), *owners[owner[n]][:2])
    out = dict(step=[row(n, rise[n]) for n in groups(rise, STEP, owner, at)],
               blocked=[row(n, 0) for n in groups(inside, 0, owner, at)], filled=[])
    starts = np.r_[np.flatnonzero(np.r_[True, np.diff(owner) != 0]), len(owner)]
    tunnels = 0
    for w in np.flatnonzero(below):
        part = slice(starts[w], starts[w+1])
        if here[part].all():
            tunnels += 1
            n, over = filled(y[part], at[part], close[part])
            if n is not None:
                out['filled'].append(row(starts[w]+n, over))
    places = {k: sorted(v, key=lambda r: -r[2]) for k, v in out.items()}
    return dict(km=round(.5*int((here & ~below[owner]).sum())/1000), tunnels=tunnels, seams=seams,
                counts={k: len(v) for k, v in places.items()}, places=places)


def main():
    parser = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    parser.add_argument('city', type=Path)
    parser.add_argument('--osm', type=Path, default=OSM)
    parser.add_argument('--workers', type=int, default=3)
    parser.add_argument('--cache', type=Path, help='folder for a temporary lattice of up to 2 GB')
    parser.add_argument('--json', type=Path)
    args = parser.parse_args()
    report = scan(args.city, args.osm, args.workers, args.cache)
    if args.json:
        args.json.write_text(json.dumps(report))
    print({k: v for k, v in report.items() if k != 'places'})
    for kind, rows in report['places'].items():
        for row in rows[:12]:
            print(kind, *row)


if __name__ == '__main__':
    main()
