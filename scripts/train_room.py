"""Give trains room below the bridges of a stage.

The survey gives the top of a bridge and the compiler guesses how thick it is, so a deck can hang into the
trains below it. This pass makes such a deck thinner, and lifts its middle when that is not enough. A bridge that
goes on as another, mapped with its outline, first gets the height of that one: the survey sees only the ground there.

    python scripts/train_room.py STAGE
"""
import hashlib
import json
import os
from pathlib import Path
import sys

import numpy as np
import shapely as sh

ROOT = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(ROOT))

from compiler.crossings import grade  # noqa: E402
from scripts import metro_room  # noqa: E402
from scripts.city_release_v3 import marker  # noqa: E402
from scripts.retaining_walls import packed, read, write  # noqa: E402

T = 192
ROOM = 4.45   # Metres from the rails to the underside of a bridge
WIRES = .5    # and this much less above the Metro
THIN = .15    # A deck is at least this thick
LIFT = 1.15   # and moves up at most this much
SIDE = 1.5    # Half the width of a train
JUMP = 1.     # Metres between two bridges that go on in one another
BELOW = 1.5   # Tracks this far below the deck pass under it


def tracks(paths, metro=()):
    """Points of every line with trains, as (x, y, z). The Metro has no wires, so its points lie lower by what they take."""
    return np.concatenate([np.zeros((0, 3)), np.reshape(metro, (-1, 3))-(0, WIRES, 0),
                           *(np.asarray(q['points'], float)[:, :3] for q in paths['routes'].values()
                             if 'of' not in q and q.get('vehicle') == 'sm5')])


def raised(deck, a, b):
    """The deck with its first end `a` and its last end `b` metres higher."""
    axis = np.asarray(deck['axis'], float)

    def up(x, z):
        return a+(b-a)*float(np.clip(((x-axis[0])*axis[2]+(z-axis[1])*axis[3])/axis[4], 0, 1))
    out = dict(deck, axis=[*deck['axis'][:5], round(float(axis[5]+a), 3), round(float(axis[6]+b), 3), *deck['axis'][7:]])
    out['rim'] = [[p[0], round(p[1]+up(p[0], p[2]), 2), *p[2:]] for p in deck['rim']]
    out['supports'] = [[p[0], round(p[1]+up(p[0], p[2]), 3), *p[2:]] for p in deck['supports']]
    out['faces'] = [[*f[:2], [v if n % 3 != 1 else round(v+up(f[2][n-1], f[2][n+1]), 2) for n, v in enumerate(f[2])]]
                    for f in deck['faces']]
    return out


def place(name):
    """Where a slab lies along its street bridge, and which half of a wide road it is there, as in w1/3+1."""
    along, _, half = name.partition('/')[2].partition('+')
    return int(along or 0), int(half or 0)


def fit(chain, points, tree, halves):
    """The slabs of one street bridge with room for trains, and how far each joint moved."""
    below = []
    for deck in chain:
        plan = sh.union_all([sh.Polygon(d['outline']) for d in (deck, *halves[place(deck['way'])[0]])])
        found = tree.query(plan.buffer(SIDE), predicate='contains')
        axis = np.asarray(deck['axis'], float)
        p = points[found]
        space = grade(axis, p[:, [0, 2]])-p[:, 1] if len(p) else np.zeros(0)
        s = np.clip(((p[:, [0, 2]]-axis[:2])@axis[2:4])/axis[4], 0, 1) if len(p) else space
        below.append((space[space > BELOW], s[space > BELOW]))
    lift = np.zeros(len(chain)+1)
    for _ in range(20):
        short = [max((ROOM+THIN-g-(lift[n]*(1-s)+lift[n+1]*s)).max(initial=0), 0) for n, (g, s) in enumerate(below)]
        if max(short) < .01 or len(chain) < 2:
            break
        # The ends of the bridge stay on its streets.
        lift[1:-1] = np.minimum(lift[1:-1]+max(short), LIFT)
    out = []
    for n, (deck, (g, s)) in enumerate(zip(chain, below)):
        deck = raised(deck, lift[n], lift[n+1]) if lift[n] or lift[n+1] else deck
        if len(g):
            free = (g+lift[n]*(1-s)+lift[n+1]*s).min()-ROOM
            deck = dict(deck, depth=round(float(np.clip(free, THIN, deck['depth'])), 2))
        out.append(deck)
    return out, lift


def ends(chain):
    """First and last point of a street bridge."""
    a, b = chain[0]['axis'], chain[-1]['axis']
    return (a[0], a[1]), (b[0]+b[2]*b[4], b[1]+b[3]*b[4])


def joined(chain, others, tree):
    """How far each joint of a street bridge moves so that it meets the bridge it goes on in. None if it does already."""
    joints = np.array([chain[0]['axis'][5], *(d['axis'][6] for d in chain)], float)
    along = np.r_[0, np.cumsum([d['axis'][4] for d in chain])]
    new = joints[[0, -1]].copy()
    for n, (end, deck) in enumerate(zip(ends(chain), (chain[0], chain[-1]))):
        plan = sh.Polygon(deck['outline']).buffer(0)
        for m in tree.query(sh.Point(end), predicate='dwithin', distance=1):
            if plan.intersection(tree.geometries[m]).area > .3*plan.area:
                continue  # It lies below the other one and does not go on in it.
            axis = np.asarray(others[m]['axis'], float)
            y = grade(axis, np.array([end]))[0]
            if abs(np.dot(axis[2:4], deck['axis'][2:4])) > .9 and y-new[n] > JUMP:
                new[n] = y
    line = np.interp(along, along[[0, -1]], new)
    # Where the bridge would get steeper, the other one is a storey above it.
    if (new == joints[[0, -1]]).all() or abs(new[1]-new[0]) > abs(joints[-1]-joints[0]):
        return None
    return line-joints


def fitted(paths, metro=()):
    """New slabs by name, and those of them that moved."""
    points = tracks(paths, metro)
    tree, chains = sh.STRtree(sh.points(points[:, [0, 2]])), {}
    others = [d for d in paths['crossings'] if d.get('source') == 'outline']
    around = sh.STRtree([sh.Polygon(d['outline']).buffer(0) for d in others])
    for deck in paths['crossings']:
        # Ramps and paved approaches join the bank. They are outside the numbered span.
        if deck.get('source') == 'road' and not deck['ties'] and '/ramp' not in deck['way'] and '/bank-' not in deck['way']:
            chains.setdefault(deck['way'].split('/')[0], []).append(deck)
    fresh, moved = {}, {}
    for chain in chains.values():
        halves = {}
        for deck in sorted(chain, key=lambda d: place(d['way'])):
            halves.setdefault(place(deck['way'])[0], []).append(deck)
        chain = [row.pop(0) for row in halves.values()]
        first = joined(chain, others, around)
        if first is None:
            first = np.zeros(len(chain)+1)
        decks, lift = fit([raised(d, a, b) if a or b else d for d, a, b in zip(chain, first, first[1:])], points, tree, halves)
        lift = first+lift
        for old, new, a, b in zip(chain, decks, lift, lift[1:]):
            if new != old:
                fresh[old['way']] = new
            if a or b:
                moved[old['way']] = old, a, b
            for half in halves[place(old['way'])[0]]:
                other = dict(raised(half, a, b) if a or b else half, depth=min(half['depth'], new['depth']))
                if other != half:
                    fresh[half['way']] = other
                if a or b:
                    moved[half['way']] = half, a, b
    return fresh, moved


def lift(x, z, y, moved):
    """How far a point at height y rises with the slab it lies on. A joint belongs to two slabs, which agree."""
    for deck, a, b in moved.values():
        axis = np.asarray(deck['axis'], float)
        if abs(x-axis[0]) < 200 and abs(z-axis[1]) < 200 and sh.Polygon(deck['outline']).dwithin(sh.Point(x, z), .5) and \
                abs(grade(axis, np.array([[x, z]]))[0]-y) < 1:
            s = np.clip(((x-axis[0])*axis[2]+(z-axis[1])*axis[3])/axis[4], 0, 1)
            return float(a+(b-a)*s)
    return 0.


def carry(traffic, moved):
    """Lift the lanes on the slabs that moved. Returns how many points did."""
    count = 0
    for p in (p for rows in traffic['modes'].values() for row in rows for p in row['p']):
        if up := lift(p[0], p[2], p[1], moved):
            p[1] = round(p[1]+up, 2)
            count += 1
    return count


def mark(tile, moved):
    """Lift the lane lines of a tile on the slabs that moved. Returns how many points did."""
    count = 0
    for row in tile.get('streets') or ():
        if len(row) < 11 or not row[10]:
            continue
        points = np.cumsum(np.reshape(row[6], (-1, 4))[:, :2], axis=0)/100+(tile['i']*T, tile['k']*T)
        for n, (x, z) in enumerate(points):
            if up := lift(x, z, row[10][n]/100, moved):
                row[10][n] = round(row[10][n]+100*up)
                count += 1
    return count


def apply(stage):
    """Write the slabs that change into a stage and return them."""
    stage = Path(stage)
    release = json.loads((stage/'release.json').read_bytes())
    paths = read(stage/'city/paths.rc')
    fresh, moved = fitted(paths, metro_room.tracks(stage/'city'))

    def put(name, data):
        write(stage/f'city/{name}', data)
        release['files'][name] = hashlib.sha256(data).hexdigest()
    if fresh:
        paths['crossings'] = [fresh.get(d.get('way'), d) for d in paths['crossings']]
        put('paths.rc', packed(paths))
    if moved:
        traffic = read(stage/'city/traffic.rc')
        if carry(traffic, moved):
            put('traffic.rc', packed(traffic))
        areas = [sh.Polygon(deck['outline']).bounds for deck, _, _ in moved.values()]
        for i, k in {(i, k) for x0, z0, x1, z1 in areas for i in range(int(x0//T), int(x1//T)+1) for k in range(int(z0//T), int(z1//T)+1)}:
            name = f'tiles/{i}_{k}.rc'
            if (stage/f'city/{name}').exists():
                tile = read(stage/f'city/{name}')
                if mark(tile, moved):
                    put(name, packed(tile))
    part = stage/'release.part'
    part.write_bytes(marker(release['files']))
    os.replace(part, stage/'release.json')
    return fresh, {name: (a, b) for name, (_, a, b) in moved.items()}


if __name__ == '__main__':
    for name, deck in apply(sys.argv[1])[0].items():
        print(name, deck['depth'], deck['axis'][5:7])
