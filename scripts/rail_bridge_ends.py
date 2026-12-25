"""Make the railway bridges of a stage reach their banks.

A bridge is as long as the way that the map tags as one, and the bank in the survey can start some metres later. The
track then hangs in the air behind the bridge. Its slab goes on until the ground carries the track. A bridge whose bank
lies further away stays, because something else is wrong there. Runs before the steps that read the bridges.

    python scripts/rail_bridge_ends.py STAGE
"""
import hashlib
import json
import os
from pathlib import Path
import sys

import numpy as np
from scipy.spatial import cKDTree
import shapely as sh

ROOT = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(ROOT))

from compiler.crossings import grade  # noqa: E402
from compiler.under_tracks import BED, rails  # noqa: E402
from scripts.city_release_v3 import marker  # noqa: E402
from scripts.retaining_walls import packed, read, write  # noqa: E402
from scripts.under_decks import Ground  # noqa: E402

REACH = 10.   # A bank further away belongs to something else
STEP = .5
NOTCH = .3    # Ground this far below the slab does not carry the track
FIRM = 1.5    # and it carries it once it is up for this many metres
LAP = .5      # The slab goes this far in over the bank
SQUARE = .15  # The corners of an end lie this close to one line across the bridge
PANEL = 2.4   # Metres between the posts of a railing


def carries(deck, tip, tracks, tree):
    """Whether a track runs along the bridge over its end."""
    near = tracks[tree.query_ball_point(tip, 2.)]
    level = np.abs(near[:, 1]-BED-grade(np.asarray(deck['axis'], float), near[:, [0, 2]])) < .5
    return bool((level & (np.abs(near[:, 3:]@deck['axis'][2:4]) > .95)).any())


def short(deck, end, ground, slabs):
    """Metres from an end of the bridge to its bank, or 0 where the slab stays."""
    axis = np.asarray(deck['axis'], float)
    u, length = axis[2:4], axis[4]
    side, corners = np.array([-u[1], u[0]]), np.asarray(deck['outline'], float)-axis[:2]
    corners = corners[np.abs(corners@u-end*length) < SQUARE]@side
    if len(corners) < 2:
        return 0
    out = u if end else -u
    s = np.arange(STEP, REACH+FIRM+.01, STEP)
    across = np.linspace(corners.min(), corners.max(), 3)
    p = axis[:2]+u*end*length+s[:, None, None]*out+across[:, None]*side
    if len(slabs.query(sh.LineString([p[0, 1], p[-1, 1]]), predicate='intersects')):
        return 0
    h = ground.at(p.reshape(-1, 2)).reshape(len(s), -1)
    if not np.isfinite(h).all():
        return 0
    up = (h > axis[5+end]-NOTCH).all(axis=1)
    firm = int(FIRM/STEP)
    bank = next((n for n in range(len(s)-firm) if up[n:n+firm+1].all()), 0)
    return float(s[bank]) if bank else 0


def longer(deck, end, by):
    """The deck with one end moved outwards, at the slope that it has."""
    x, z, *u, length, a, b, rise = deck['axis']
    fall = (b-a)/length*by

    def move(px, y, pz):
        s = (px-x)*u[0]+(pz-z)*u[1]
        if abs(s-end*length) > SQUARE:
            return px, y, pz
        out = by if end else -by
        return round(px+u[0]*out, 3), round(y+(fall if end else -fall), 3), round(pz+u[1]*out, 3)
    axis = [x, z, *u, length+by, a, b+fall, rise] if end else [x-u[0]*by, z-u[1]*by, *u, length+by, a-fall, b, rise]
    faces = [[*f[:2], [round(v, 3) for n in range(0, len(f[2]), 3) for v in move(*f[2][n:n+3])]] for f in deck['faces']]
    rim, old = [], [[*move(*p[:3]), *p[3:]] for p in deck['rim']]
    for p, q in zip(old, old[1:]):
        rim.append(p)
        parts = int(np.ceil(np.hypot(q[0]-p[0], q[2]-p[2])/PANEL-.01))
        rim += [[*(round(float(c), 3) for c in np.array(p[:3])+(np.subtract(q[:3], p[:3]))*n/parts), *p[3:]] for n in range(1, parts)]
    corners = [move(px, 0, pz) for px, pz in deck['outline']]
    return dict(deck, axis=[round(float(v), 7) for v in axis], faces=faces, rim=[*rim, old[-1]],
                outline=[[px, pz] for px, _, pz in corners])


def fitted(paths, ground):
    """New slabs by name, with how far each of their ends moved."""
    tracks = rails(paths)
    tree, shapes = cKDTree(tracks[:, [0, 2]]), {}
    for deck in paths['crossings']:
        if len(deck.get('outline') or ()) > 2:
            shapes[deck['way']] = sh.Polygon(deck['outline']).buffer(0)
    out = {}
    for deck in paths['crossings']:
        # A bridge with a rise lies on its banks by its own curve.
        if deck.get('source') != 'outline' or deck['way'] not in shapes or deck['axis'][7]:
            continue
        slabs = sh.STRtree([shape for name, shape in shapes.items() if name != deck['way']])
        new, moved = deck, [0, 0]
        for end in (0, 1):
            axis = np.asarray(new['axis'], float)
            if carries(new, axis[:2]+axis[2:4]*axis[4]*end, tracks, tree) and (gap := short(new, end, ground, slabs)):
                moved[end] = gap+LAP
                new = longer(new, end, moved[end])
        if new is not deck:
            out[deck['way']] = new, moved
    return out


def apply(stage, keep=()):
    """Write the longer slabs into a stage. Returns the metres at both ends of each."""
    stage = Path(stage)
    paths = read(stage/'city/paths.rc')
    found = fitted(paths, Ground(stage/'city', keep))
    if found:
        paths['crossings'] = [found[d['way']][0] if d['way'] in found else d for d in paths['crossings']]
        data = packed(paths)
        write(stage/'city/paths.rc', data)
        release = json.loads((stage/'release.json').read_bytes())
        release['files']['paths.rc'] = hashlib.sha256(data).hexdigest()
        part = stage/'release.part'
        part.write_bytes(marker(release['files']))
        os.replace(part, stage/'release.json')
    return {name: moved for name, (_, moved) in found.items()}


if __name__ == '__main__':
    for name, moved in apply(sys.argv[1]).items():
        print(name, *moved)
