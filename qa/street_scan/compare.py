"""What changed for somebody on foot between two or more built cities. See docs/street-scan.md."""
from collections import Counter, defaultdict
import gzip
import json

import numpy as np
from scipy.spatial import cKDTree

from qa.world.report import unmatched
from qa.world.ways import T

HIGH, WORSE, SAME = 1., .4, 15.


def rails(city):
    """Points of the lines, and the stops with their names."""
    routes = json.loads(gzip.decompress((city/'paths.rc').read_bytes()))['routes'].values()
    stops = {(s['x'], s['z']): s['name'] for r in routes for s in r.get('stops') or ()}
    return dict(line=np.array([(p[0], p[2]) for r in routes for p in r.get('points') or ()]), stops=np.array(list(stops)), names=list(stops.values()))


def watch(x, y, z, along):
    """An eye about 10 m along the way, or beside a way that has no other place. `along` has rows of x, height and z."""
    a, h, b = min(along, key=lambda p: abs(np.hypot(p[0]-x, p[2]-z)-10), default=(x, y, z))
    if np.hypot(a-x, b-z) < 1:
        a, h, b = x+8, y, z
    return [round(float(v), 2) for v in (a, h+1.6, b)]


def blocked(cities):
    """Ways without a high step in the first city that have one in the last, nearest to the lines first, and those of the cities between that are free again.

    Each city has `ways`, `kinds`, `places`, `line`, `stops` and `names`. `steps` holds the largest step of the same way within 15 m in each city."""
    walked = []
    for city in cities:
        ways, places, own = city['ways'], city['places'], defaultdict(list)
        for x, z, y, w, *step in places.tolist():
            own[str(ways[int(w)])].append((x, y, z, *step))
        walked.append({w: np.array(p) for w, p in own.items()})
    last = cities[-1]
    kinds = dict(zip(map(str, last['ways']), map(str, last['kinds'])))
    line, stop = cKDTree(last['line']), cKDTree(last['stops'])

    def step(rows, way, x, z):
        p = rows.get(way)
        near = p[np.minimum(np.hypot(p[:, 0]-x, p[:, 2]-z), np.hypot(p[:, 4]-x, p[:, 5]-z)) <= SAME] if p is not None else ()
        return float(near[:, 3].max()) if len(near) else None

    def shut(now):
        out = []
        for way, p in now.items():
            taken = []
            for _, h, _, size, x, z in p[np.argsort(-p[:, 3])]:
                if size <= HIGH:
                    break
                if any(np.hypot(x-a, z-b) < SAME for a, b in taken):
                    continue
                taken.append((x, z))
                before = step(walked[0], way, x, z)
                if before is None or before > HIGH or size-before < WORSE:
                    continue
                h = 0. if np.isnan(h) else h
                eye = watch(x, h, z, p[~np.isnan(p[:, 1]), :3])
                to, at = stop.query((x, z))
                out.append(dict(kind='way blocked', x=round(x, 2), y=round(h+1, 2), z=round(z, 2), size=round(size, 2), pixels=0, distance=round(float(np.hypot(eye[0]-x, eye[2]-z)), 1),
                                eye=eye, what=way, views=1, road=kinds.get(way, ''), line=round(float(line.query((x, z))[0])),
                                stop=[str(last['names'][at]), round(float(to))], steps=[step(c, way, x, z) for c in walked]))
        return sorted(out, key=lambda f: f['line'])

    now, opened = shut(walked[-1]), []
    for rows in walked[1:-1]:
        opened += [f for f in shut(rows) if f['steps'][-1] is not None and f['steps'][-1] <= HIGH and
                   not any(o['what'] == f['what'] and np.hypot(o['x']-f['x'], o['z']-f['z']) < SAME for o in opened)]
    return now, sorted(opened, key=lambda f: f['line'])


def listed(found):
    show = lambda v: '-' if v is None else f'{v:.1f}'
    return '\n'.join(f"  {' > '.join(map(show, f['steps']))} m, {f['road']} {f['what']} at {f['x']}, {f['z']}, {f['line']} m from a line, {f['stop'][1]} m from {f['stop'][0]}" for f in found)


def moved(new, old, source=None, least=1., reach=20.):
    """Ways that lie higher or lower than in the older city, once for every 20 m. Each city has `ways` and `places` as `look` gives them.
    That is a change and no fault. The step says whether the way got better, and the source why it may have moved."""
    def keyed(city):
        ways = city['ways']
        return {(str(ways[int(w)]), round(float(x), 1), round(float(z), 1)): (float(y), float(step)) for x, z, y, w, step in city['places'][:, :5] if y == y}
    now, then = keyed(new), keyed(old)
    changes = [(k, y-then[k][0]) for k, (y, _) in now.items() if k in then and abs(y-then[k][0]) > least]
    along, out, taken = defaultdict(list), [], defaultdict(list)
    for (way, x, z), (y, _) in now.items():
        along[way].append((x, y, z))
    for (way, x, z), change in sorted(changes, key=lambda r: -abs(r[1])):
        kind = 'way raised' if change > 0 else 'way lowered'
        if any(np.hypot(x-a, z-b) < reach for a, b in taken[kind]):
            continue
        taken[kind].append((x, z))
        (y, step), (_, before) = now[way, x, z], then[way, x, z]
        eye = watch(x, y, z, along[way])
        out.append(dict(kind=kind, x=x, y=round(y, 2), z=z, size=round(change, 2), pixels=0, distance=round(float(np.hypot(eye[0]-x, eye[2]-z)), 1), eye=eye, what=way, views=1,
                        note=f"step {before:.1f} before, {step:.1f} now, {source.note(way, x, z) if source else ''}"))
    return out


def compared(new, old, changes=()):
    """A table of both reports, and the new findings with the ways that moved. One that only moved a little is known."""
    both = {tuple(c) for c in new['cells']} & {tuple(c) for c in old['cells']}
    here = [[f for f in r['findings'] if (int(f['x']//T), int(f['z']//T)) in both] for r in (new, old)]

    def difference(now, before):
        # The same deck may already be low a few metres further along.
        known = {(f['what'], f['x'], f['z']) for f in before if f['kind'] == 'low headroom'}
        low = [f for f in now if f['kind'] == 'low headroom' and (f['what'], f['x'], f['z']) not in known]
        return unmatched([f for f in now if f['kind'] != 'low headroom'], before)+low

    fresh, gone = difference(here[0], here[1]), difference(here[1], here[0])
    count = [Counter(f['kind'] for f in rows) for rows in (here[1], here[0], gone, fresh)]
    lines = ['| Finding | Before | After | Gone | New |', '| --- | ---: | ---: | ---: | ---: |']
    for kind in sorted(count[0]+count[1], key=lambda k: -(count[0]+count[1])[k]):
        lines.append(' | '.join([f'| {kind}', *(str(c[kind]) for c in count)])+' |')
    if changes:
        lines += ['', 'Changed, which is no fault by itself: '+', '.join(f'{n} places with a {kind} over 1 m' for kind, n in sorted(Counter(f['kind'] for f in changes).items()))+'.']
    return '\n'.join(lines), [*fresh, *changes]
