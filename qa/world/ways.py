"""The mapped ways that a player walks or drives along, the same list for every city that is measured."""
from collections import Counter
from pathlib import Path
import os
import pickle
import tempfile

import numpy as np

from qa.ground_scan import GROUP, OSM, ways, width

T = 192
NO = (None, 'no')


def under(tags):
    """How a way runs below something: through a house, under a street, or in a cellar that nobody can see."""
    layer = tags.get('layer', '0').split(';')[0]
    if tags.get('tunnel') == 'building_passage' or tags.get('covered') not in NO:
        return 'passage'
    if tags.get('tunnel') not in NO:
        return 'cellar' if tags.get('service') == 'parking_aisle' or tags.get('parking') else 'underpass'
    if tags.get('location') == 'underground' or layer.startswith('-') or tags.get('service') == 'parking_aisle' and layer != '0':
        return 'cellar'
    return None


def network(source=OSM):
    """Rows of (id, kind, below, bridge, half width, name, points) for every open way."""
    out = []
    for ident, tags, p in mapped(source):
        kind = tags.get('highway', '').removesuffix('_link')
        kind = 'steps' if kind == 'steps' else GROUP.get(kind)
        level = tags.get('level', '0').split(';')[0].split('-')[0]
        if kind is None or tags.get('area') == 'yes' or tags.get('indoor') not in NO or level not in ('0', '0.0', ''):
            continue
        if tags.get('conveying') not in NO or (below := under(tags)) == 'cellar':
            continue
        half = 1. if kind == 'steps' else width(tags, tags['highway'].removesuffix('_link'))/2
        out.append([ident, kind, below, int(tags.get('bridge') not in NO), half, tags.get('name', ''),
                    [round(float(v), 2) for v in p.ravel()]])
    return out


def kept(name, source, make):
    """Something made from the source, kept for the next run with the same source and code."""
    source, stat = Path(source), Path(source).stat()
    folder = Path(tempfile.gettempdir())/f'ratikka-world-{os.getuid()}'
    folder.mkdir(mode=0o700, exist_ok=True)
    store = folder/f'{name}-{stat.st_size}-{int(stat.st_mtime)}-{int(Path(__file__).stat().st_mtime)}.pickle'
    if not store.exists():
        part = store.with_suffix(f'.{os.getpid()}')
        part.write_bytes(pickle.dumps(make(source)))
        os.replace(part, store)
    return pickle.loads(store.read_bytes())


def mapped(source=OSM):
    """Every street, path and track as (id, tags, points in local metres)."""
    return kept('mapped', source, lambda s: list(ways(s)))


def load(source=OSM):
    return kept('network', source, network)


def first(p, reach):
    """The first metres of a line."""
    along = np.r_[0, np.cumsum(np.hypot(*np.diff(p, axis=0).T))]
    n = np.searchsorted(along, reach)
    if n >= len(p):
        return p
    return np.vstack((p[:n], p[n-1]+(p[n]-p[n-1])*(reach-along[n-1])/(along[n]-along[n-1])))


def mouths(rows, cells, before=8, inside=6):
    """Where an open way goes into an underpass: rows as from `pieces`, with the metres before the mouth at the end.

    The line comes from the way that leads in most directly and goes on a little below the ground."""
    ends, out = {}, []
    for w in rows:
        if w[2] is None and not w[3]:
            p = np.reshape(w[6], (-1, 2))
            for q in (p, p[::-1]):
                ends.setdefault(tuple(q[0].tolist()), []).append((w, q))
    for ident, kind, below, _, half, name, flat in rows:
        if below != 'underpass':
            continue
        p = np.reshape(flat, (-1, 2))
        for q in (p, p[::-1]):
            at = tuple(q[0].tolist())
            if at not in ends or (int(at[0]//T), int(at[1]//T)) not in cells:
                continue
            u = q[1]-q[0]
            straight = lambda e: -float(u @ (e[1][1]-e[1][0]))/max(np.hypot(*(e[1][1]-e[1][0])), 1e-6)
            way, back = max(ends[at], key=straight)
            if straight((way, back)) <= 0:
                continue
            back = first(back, before)
            line = np.vstack((back[::-1], first(q, inside)[1:]))
            out.append([ident, kind, 0, min(half, way[4]), line.ravel().tolist(), 0, float(np.hypot(*np.diff(back, axis=0).T).sum())])
    return out


def joints(rows, cells, bridge=5, beyond=8):
    """Where a bridge meets another way: (name, line, whether that is a bridge too), from the bridge to the way.

    The ends of long ways hide the short ones between them, so each joint is a walk of its own."""
    at, out = {}, {}
    for w in rows:
        if w[2] is None:
            p = np.reshape(w[6], (-1, 2))
            for n, q in enumerate(map(tuple, p.tolist())):
                at.setdefault(q, []).extend((w, line) for line in (p[n:], p[n::-1]) if len(line) > 1)
    for place, arms in at.items():
        if (int(place[0]//T), int(place[1]//T)) not in cells:
            continue
        for n, one in enumerate(arms):
            for two in arms[n+1:]:
                (a, over), (b, on) = (one, two) if one[0][3] else (two, one)
                if a[3] and a[0] != b[0]:
                    # Ways that go on past the joint meet there more than once.
                    name = f'{a[0]} to {b[0]} at {place[0]:.1f}, {place[1]:.1f}'
                    name += next(t for t in ('', *(f', {m}' for m in range(2, 99))) if name+t not in out)
                    line = np.vstack((first(over, bridge)[::-1], first(on, beyond)[1:]))
                    out[name] = [name, line.ravel().tolist(), b[3]]
    return sorted(out.values(), key=lambda j: snake(j[1]))


def snake(line):
    """Order by bands of four tiles, so that the reader keeps what it has just unpacked."""
    x, z = line[:2]
    return z//(4*T), x//T*(1 if z//(4*T) % 2 else -1), z//T


def pieces(rows, cells):
    """Ways cut to at most 400 m and sorted by place, without those away from the cells (i, k)."""
    out = []
    shared = Counter(p for w in rows for p in set(zip(w[6][::2], w[6][1::2])))
    for ident, kind, below, bridge, half, name, flat in rows:
        p = np.reshape(flat, (-1, 2))
        free = [shared[tuple(p[n].tolist())] == 1 for n in (0, -1)]
        keys = set(map(tuple, (p//T).astype(int).tolist()))
        if keys.isdisjoint(cells):
            continue
        along = np.r_[0, np.cumsum(np.hypot(*np.diff(p, axis=0).T))]
        cut = np.unique(np.r_[0, np.searchsorted(along, np.arange(400, along[-1], 400)), len(p)-1])
        for a, b in zip(cut, cut[1:]):
            if set(map(tuple, (p[a:b+1]//T).astype(int).tolist())) & cells:
                out.append([ident, kind, bridge, half, p[a:b+1].ravel().tolist(),
                            int(free[0] and a == 0)+2*int(free[1] and b == len(p)-1), below])
    out.sort(key=lambda w: snake(w[4]))
    return out
