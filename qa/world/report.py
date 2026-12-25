"""Rank findings by how likely players are to see them, and compare two cities."""
from collections import Counter, defaultdict
import gzip
import json
from pathlib import Path

import numpy as np
from scipy.spatial import cKDTree

GROUPS = ('get through', 'vehicle clearance', 'height', 'structure', 'looks')
SEVERITIES = ('severe', 'medium', 'minor')
MODES = ('tram', 'train', 'metro')
SEEN = .4     # From here on a normal game comes past
SAME = 12.    # Two cities have the same fault when it lies this close


def read(path):
    data = Path(path).read_bytes()
    return json.loads(gzip.decompress(data) if data[:2] == b'\x1f\x8b' else data)


class Players:
    """How much of a normal game is spent near a place: stops and entrances first, then lines, then streets with walkers."""
    def __init__(self, points):
        self.points = points
        tree = lambda rows: cKDTree(np.asarray(rows, float).reshape(-1, 2)) if len(rows) else None
        self.rides = {k: tree(points[k]) for k in MODES}
        self.line, self.stop, self.walk = tree([p for k in MODES for p in points[k]]), tree(points['stop']), tree(points['walk'])

    @classmethod
    def of(cls, city):
        city, paths = Path(city), read(Path(city)/'paths.rc')
        out = defaultdict(list)
        for r in paths['routes'].values():
            if 'points' in r:
                out['train' if r.get('vehicle') == 'sm5' else 'tram'] += np.asarray(r['points'], float)[::4, [0, 2]].tolist()
            out['stop'] += [(s['x'], s['z']) for s in r.get('stops', []) if s.get('code')]
        for name in ('trunk/metro.rc', 'kivenlahti.json', 'matinkyla.json', 'mellunmaki.json', 'vuosaari.json'):
            if (city/name).exists():
                metro = read(city/name)
                out['stop'] += [(e['x'], e['z']) for s in metro.get('stations', []) for e in s.get('entrances', [])]
                for way in metro.get('directions', []):
                    p = np.asarray(way['points'], float)
                    for c in way.get('corridorSections', []):
                        if c['kind'] in ('open', 'bridge'):
                            out['metro'] += p[(p[:, 0] >= c['fromS']) & (p[:, 0] <= c['toS'])][::4, [1, 3]].tolist()
        if (city/'walkers.rc').exists():
            for loop in read(city/'walkers.rc')['loops']:
                out['walk'] += np.asarray(loop['points'], float)[:, :2].tolist()
        # Whole metres, once each, so that a kept report stays small.
        return cls({k: sorted({(round(x), round(z)) for x, z in out[k]}) for k in (*MODES, 'stop', 'walk')})

    def knows(self, rows):
        """Which findings a game in this city could meet: its own line runs there, or for a street some players come past."""
        out = self.weigh(rows) >= SEEN
        for n, r in enumerate(rows):
            mode = next((m for m in MODES if f' {m}' in r['kind']), None)
            if mode:
                out[n] = self.rides[mode] is not None and self.rides[mode].query((r['x'], r['z']))[0] < 30
        return out

    def weigh(self, rows):
        if not rows:
            return np.zeros(0)
        p = np.array([(r['x'], r['z']) for r in rows])
        a, b, c = (t.query(p)[0] if t else np.full(len(p), 999.) for t in (self.line, self.stop, self.walk))
        return np.maximum.reduce([np.full(len(p), .05), np.interp(a, [0, 40, 90, 200], [1, 1, .4, .05]),
                                  np.interp(b, [0, 60, 120, 250], [1.6, 1.6, .5, .05]), np.interp(c, [0, 20, 60], [.3, .3, .05])])


def rank(rows, players=None):
    """Sort by severity, size and place. Rows of a kept report know how often players come past."""
    scale = dict(severe=1, medium=.3, minor=.05)
    for r, w in zip(rows, players.weigh(rows) if players else [r['seen'] for r in rows]):
        r['seen'] = round(float(w), 2)
        r['rank'] = round(float(w)*scale[r['severity']]*(1+min(r['size'], 5)/5), 3)
    return sorted(rows, key=lambda r: -r['rank'])


def unmatched(rows, others):
    """Findings without one of the same kind in the other city at the same place."""
    trees = defaultdict(list)
    for r in others:
        trees[r['kind']].append((r['x'], r['z']))
    trees = {k: cKDTree(v) for k, v in trees.items()}
    return [r for r in rows if r['kind'] not in trees or trees[r['kind']].query((r['x'], r['z']))[0] > SAME]


def parts(new, old, cells):
    """Split the findings of a larger city: places that players of the other city know too, and what its new lines bring."""
    known = old.knows(new)
    here = [(int(r['x']//192), int(r['z']//192)) in cells and (k or r['seen'] < SEEN) for r, k in zip(new, known)]
    return [r for r, h in zip(new, here) if h], [r for r, h in zip(new, here) if not h]


def blocking(rows):
    """What touches a vehicle, or closes a door or a way out. Nobody can go round these."""
    return [r for r in rows if r['severity'] != 'minor' and
            (r['group'] == 'vehicle clearance' and not r['kind'].endswith('lorry') or 'door of' in r['kind'] or r['kind'].startswith('no way'))]


def covered(rows):
    """Ground, houses, bridges and fences of the map that a tram or a train drives into. No other city excuses them.

    Station models belong to the client, so a new city can neither cause nor cure what they do."""
    return [r for r in rows if r['group'] == 'vehicle clearance' and r['severity'] == 'severe' and
            r['kind'].split()[-1] in MODES and not r['kind'].startswith('station ')]


def shut(new, old, cells):
    """Ends of bridges that are open in the other city and closed in this one. One that opens does not make up for one that closes."""
    known = {r['what'] for r in old if 'joint' in r}
    return [r for r in new if 'joint' in r and r['what'] not in known and (int(r['joint'][0]//192), int(r['joint'][1]//192)) in cells]


def table(new, old=None):
    """Rows of the final table: group, severity, everywhere, where players are, and the change against the other city."""
    def count(rows):
        out = Counter()
        for r in rows:
            out[r['group'], r['severity'], 'all'] += 1
            out[r['group'], r['severity'], 'seen'] += r['seen'] >= SEEN
        return out
    a = count(new)
    if old is None:
        return [(g, s, a[g, s, 'all'], a[g, s, 'seen']) for g in GROUPS for s in SEVERITIES if a[g, s, 'all']]
    b, came, went = count(old), count(unmatched(new, old)), count(unmatched(old, new))
    return [(g, s, b[g, s, 'all'], a[g, s, 'all'], b[g, s, 'seen'], a[g, s, 'seen'], came[g, s, 'seen'], went[g, s, 'seen'])
            for g in GROUPS for s in SEVERITIES if a[g, s, 'all'] or b[g, s, 'all']]


def kinds(rows):
    out = defaultdict(lambda: [0, 0])
    for r in rows:
        out[r['group'], r['severity'], r['kind']][0] += 1
        out[r['group'], r['severity'], r['kind']][1] += r['seen'] >= SEEN
    return out


def worst(rows, top, each=4):
    """The first rows, with only a few of one kind so that a single station does not fill the list."""
    out, count = [], Counter()
    for r in rows:
        count[r['kind']] += 1
        if count[r['kind']] <= each and len(out) < top:
            out.append(r)
    return out


def printed(rows, head):
    wide = [max(len(str(r[n])) for r in [head, *rows]) for n in range(len(head))]
    line = lambda r: '  '.join(str(v).ljust(w) if n < 2 else str(v).rjust(w) for n, (v, w) in enumerate(zip(r, wide)))
    return '\n'.join([line(head), line(['-'*w for w in wide]), *map(line, rows)])


def described(r):
    size = f" {r['size']} {r['unit']}".rstrip() if r['unit'] else ''
    return f"  {r['rank']:5.2f}  {r['kind']}{size} at {r['x']}, {r['z']}: {r['what']}"


def worse(new, old):
    """Severe kinds with more findings where players are than the other city has."""
    a, b = kinds(new), kinds(old)
    return {k[2]: (b[k][1], n[1]) for k, n in list(a.items()) if k[1] == 'severe' and n[1] > b[k][1]}


def show(new, old=None, names=('this city', 'other'), top=12, say=print):
    if old is None:
        say(printed(table(new), ('group', 'severity', 'all', 'seen')))
        for r in worst(new, top):
            say(described(r))
        return
    say(printed(table(new, old), ('group', 'severity', f'{names[1]} all', f'{names[0]} all', f'{names[1]} seen', f'{names[0]} seen', 'new', 'gone')))
    say('"seen" counts places near stops, entrances and lines. "new" and "gone" are those among them that only one city has.\n')
    a, b = kinds(new), kinds(old)
    rows = sorted((g, s, k, b[g, s, k][1], a[g, s, k][1]) for g, s, k in {*a, *b})
    for title, pick in (('WORSE', lambda o, n: n > o), ('BETTER', lambda o, n: n < o)):
        found = sorted((r for r in rows if pick(r[3], r[4])), key=lambda r: (GROUPS.index(r[0]), SEVERITIES.index(r[1]), -abs(r[4]-r[3])))
        say(f'{title} where players are: {names[1]} to {names[0]}')
        for g, s, k, o, n in found:
            say(f'  {s:7} {k}: {o} to {n}')
    say(f'\nWorst places that only {names[0]} has')
    for r in worst(unmatched(new, old), top):
        say(described(r))
