"""Recover collapsed shells and leaning walls from the finest leaves of the municipal tileset.

The extracts read level 15 of the tileset. The city simplified the houses there: long triangles
cut across corners, so whole facades lean and fold. The leaves hold the surveyed walls.

Run python -m compiler.leikkaus before a full bake. scripts/regional_bake.py does. It needs the
network once and the Draco decoder. The bake itself needs neither.
"""
from base64 import b64decode
from functools import lru_cache
import hashlib
from itertools import permutations
import json
import re
import sys

import numpy as np
from scipy.spatial import cKDTree
import shapely as sh

from .geo import CACHE, HEL, ORIGIN, ROOT, registry

DETAIL = CACHE/'leikkaus'
# Square metres of leaning wall that make a house worth replacing.
CROOKED = 10
# Metres within which corners of a distant house fall together. Takes the first that keeps the walls upright.
FAR = 1.35, 1, .7, .3
# A round wall: the most it turns at a corner in degrees, the narrowest and the usual piece that holds
# a window, and how far a piece may leave the curve, in metres.
BEND, WINDOW, PIECE, SAG = 30, 1.4, 2.6, .25
FIN = 1.5  # Height of a roof face on edge that would show.


def coverage(footprint, mesh):
    """Fraction of the cadastral footprint under the projected triangles."""
    projection = sh.union_all(sh.polygons(mesh[:, :, [0, 2]]))
    return projection.intersection(footprint).area / footprint.area


def collapsed(footprint, mesh):
    # A missing wing alone could indicate a change of survey date. Require
    # a large diagonal running most of the building height as well.
    y = mesh[:, :, 1]
    height = np.ptp(y)
    if height < 6 or footprint.area < 100:
        return False
    tall = mesh[np.ptp(y, axis=1) > .55 * height]
    a, b = tall[:, 1] - tall[:, 0], tall[:, 2] - tall[:, 0]
    projected = abs(a[:, 0]*b[:, 2] - a[:, 2]*b[:, 0]) / 2
    area = projected.sum()
    # Severe folds can leave almost 90% of the footprint projected: the
    # bad sloping wall itself covers part of the gap (Hämeentie 52). Keep
    # the wider threshold for large diagonal projections only.
    return area > 50 and coverage(footprint, mesh) < (.90 if area > 100 else .85)


def leaning(mesh):
    """Square metres of walls taller than a storey that almost stand. Steep roofs lean more."""
    normal = np.cross(mesh[:, 1]-mesh[:, 0], mesh[:, 2]-mesh[:, 0])
    length = np.linalg.norm(normal, axis=1)
    slope = abs(normal[:, 1])/np.maximum(length, 1e-9)
    lean = (slope > np.sin(np.radians(.7))) & (slope < np.sin(np.radians(20)))
    large = (np.ptp(mesh[:, :, 1], axis=1) > 3) & (length > 6)
    return length[lean & large].sum()/2


def straighter(coarse, fine):
    """The registry numbers already match. Simplifying cut towers off, so only the foot must agree."""
    return (abs(coarse[:, :, 1].min()-fine[:, :, 1].min()) <= 2.5
            and leaning(coarse) > CROOKED and leaning(fine) < .8*leaning(coarse))


def snap(values, weight, reach):
    """Index of the heaviest value within reach that every value takes over."""
    near = cKDTree(values).query_ball_point(values, reach)
    owner = np.full(len(values), -1)
    for v in np.argsort(-weight, kind='stable').tolist():
        if owner[v] < 0:
            others = np.array(near[v])
            owner[others[owner[others] < 0]] = v
    return owner


def bends(columns, beside, v):
    """Whether a corner belongs to a round wall, rather than to the house."""
    if len(beside[v]) != 2:
        return False
    a, b = (columns[u]-columns[v] for u in beside[v])
    size = np.hypot(*a), np.hypot(*b)
    return min(size) < WINDOW and a @ b < -np.cos(np.radians(BEND))*size[0]*size[1]


def pieces(line):
    """Which points of a round wall stay, so that each piece holds a window and none leaves the curve."""
    kept = [0]
    for n in range(1, len(line)-1):
        a, c = line[kept[-1]], line[n+1]
        along = (c-a)/max(np.hypot(*(c-a)), 1e-9)
        off = abs((line[kept[-1]+1:n+1]-a) @ [-along[1], along[0]]).max()
        if np.hypot(*(line[n]-a)) >= PIECE or off > SAG:
            kept.append(n)
    # A short rest joins the piece before it.
    if len(kept) > 1 and np.hypot(*(line[-1]-line[kept[-1]])) < WINDOW:
        kept.pop()
    return np.array([*kept, len(line)-1])


def straightened(columns, beside, curve):
    """For each column of corners, the one that takes it over."""
    target, seen = np.arange(len(columns)), set()
    # Start at the corners of the house. Full circles have none.
    for start in [*sorted(set(beside)-curve), *sorted(curve)]:
        for step in sorted(beside[start]):
            if start in seen or step in seen or step not in curve:
                continue
            chain = [start, step]
            while chain[-1] in curve and chain[-1] != start:
                seen.add(chain[-1])
                a, b = beside[chain[-1]]
                chain.append(b if a == chain[-2] else a)
            line = columns[chain]
            kept = pieces(line)
            for n in range(1, len(chain)-1):
                target[chain[n]] = chain[kept[np.argmin(np.hypot(*(line[kept]-line[n]).T))]]
    return target


def chords(mesh):
    """Round walls in pieces wide enough for a window.

    The finest model bends a round wall every metre or less. The client puts no window on a
    piece that narrow, so whole columns of corners move along the curve to their neighbour.
    """
    normal = np.cross(mesh[:, 1]-mesh[:, 0], mesh[:, 2]-mesh[:, 0])
    length = np.linalg.norm(normal, axis=1)
    walls = mesh[abs(normal[:, 1]) < .05*length][:, :, [0, 2]]
    if not len(walls):
        return mesh
    # Corners of one column differ by a few millimetres.
    columns, first = np.unique(walls.reshape(-1, 2).round(3), axis=0, return_inverse=True)
    owner = snap(columns, np.bincount(first.ravel()), .03)
    beside = {}
    for face in owner[first.ravel()].reshape(-1, 3).tolist():
        for a, b in permutations(set(face), 2):
            beside.setdefault(a, set()).add(b)
    curve = {v for v in beside if bends(columns, beside, v)}
    distance, near = cKDTree(columns).query(mesh[:, :, [0, 2]].reshape(-1, 2), distance_upper_bound=.002)
    found = np.flatnonzero(np.isfinite(distance))
    ends = owner[near[found]]
    while curve:
        target = straightened(columns, beside, curve)
        moved = target[ends] != ends
        out = mesh.copy()
        out.reshape(-1, 3)[np.ix_(found[moved], [0, 2])] = columns[target[ends[moved]]]
        across = np.cross(out[:, 1]-out[:, 0], out[:, 2]-out[:, 0])
        size = np.linalg.norm(across, axis=1)
        fins = ((abs(normal[:, 1]) > .3*length) & (abs(across[:, 1]) < .3*size)
                & (size > .02) & (np.ptp(out[:, :, 1], axis=1) > FIN))
        # A roof must not stand up as a fin, so its corners stay and the pieces meet there.
        fixed = set(ends[moved & fins[found//3]].tolist())
        if not fixed:
            return out[size > .002]
        curve -= fixed
    return mesh


def merged(mesh, reach):
    """Corners meet in plan and heights meet on their own, so a column stays a column."""
    points = mesh.reshape(-1, 3).round(2)
    size = np.linalg.norm(np.cross(mesh[:, 1]-mesh[:, 0], mesh[:, 2]-mesh[:, 0]), axis=1)
    for axes in ([0, 2], [1]):
        values, index = np.unique(points[:, axes], axis=0, return_inverse=True)
        index = index.ravel()
        points[:, axes] = values[snap(values, np.bincount(index, np.repeat(size, 3)), reach)][index]
    faces = points.reshape(-1, 3, 3)
    faces = faces[np.linalg.norm(np.cross(faces[:, 1]-faces[:, 0], faces[:, 2]-faces[:, 0]), axis=1) > .02]
    corners = np.sort(np.rint(faces*100).astype('i8') @ [1, 1 << 22, 1 << 44], axis=1)
    return faces[np.sort(np.unique(corners, axis=0, return_index=True)[1])]


def distant(mesh):
    """The house without its small parts, for the skyline. At most a fiftieth of its walls may lean."""
    normal = np.cross(mesh[:, 1]-mesh[:, 0], mesh[:, 2]-mesh[:, 0])
    size = np.linalg.norm(normal, axis=1)/2
    limit = leaning(mesh)+max(CROOKED, .02*size[abs(normal[:, 1]) < .6*size].sum())
    for reach in FAR:
        simple = merged(mesh, reach)
        if leaning(simple) <= limit:
            return simple
    return mesh


@lru_cache(maxsize=1)
def named():
    """Houses that the client knows by ID. Stations and landmarks check their faces before they cut a door."""
    return frozenset(name for path in (ROOT/'src').rglob('*.ts')
                     for name in re.findall(r"\bb[a-z]*\d{5,}\b", path.read_text('utf-8')))


@lru_cache(maxsize=1)
def pins():
    """Digests in the client. A station names every shell that it can cut its doorway into."""
    return frozenset(digest for path in (ROOT/'src').rglob('*.ts')
                     for digest in re.findall(r'\b[0-9a-f]{64}\b', path.read_text('utf-8')))


def admitted(name, tri):
    """Whether the client can draw this packed shell. It takes any for most houses, and a pinned one for those it knows."""
    return name not in named() or hashlib.sha256(b64decode(tri)).hexdigest() in pins()


# Houses with a station door that the client cuts into a shell of any height (planSha256).
RESIZED = {'bw8034765'}


@lru_cache(maxsize=1)
def stations():
    """Houses that a station of the client or of the rail steps replaces, hides or cuts.

    The client also writes a house by the number of its outline on the map, and adds the first letters later."""
    from .ring_buildings import DIXI, MYYRMAKI
    refs = {str(ref) for ref, *_ in [*DIXI.values(), *MYYRMAKI.values()]}
    for path in (ROOT/'src').rglob('*.ts'):
        refs.update(re.findall(r"(?<![\w.])[wr]?(\d{6,10})(?![\w.])", path.read_text('utf-8')))
    return (named() | {kind+ref for ref in refs for kind in ('b', 'bw', 'br')})-RESIZED


def local(enh):
    return (enh - [*ORIGIN, 0.])[:, :, [0, 2, 1]] * [1, 1, -1]


def identity(f):
    return [f.get(k) for k in ('ratu', 'gml_id', 'vtj_prt')]


def agreement(footprint, mesh):
    """Falls with both missing geometry and unregistered overhangs."""
    projection = sh.union_all(sh.polygons(mesh[:, :, [0, 2]]))
    return projection.intersection(footprint).area / projection.union(footprint).area


def compatible(footprint, mesh, coarse=None):
    """The registry can lag behind both surveys. Then the finest one only has to fit it as well as the coarse one."""
    match = agreement(footprint, mesh)
    return match >= .95 or coarse is not None and match >= agreement(footprint, coarse)-.02


@lru_cache(maxsize=1)
def shells(path):
    if not path.exists():
        return {}, np.zeros((0, 3, 3))
    with np.load(path) as data:
        rows = {i: (json.loads(who), a, b) for i, who, a, b in
                zip(data['id'].tolist(), data['identity'].tolist(), data['start'].tolist(), data['end'].tolist())}
        return rows, data['millimetres']


def save(path, rows):
    """Write (house ID, identity, mesh) rows as one file."""
    ends = np.cumsum([len(mesh) for _, _, mesh in rows])
    np.savez_compressed(path, id=[i for i, _, _ in rows], identity=[json.dumps(who) for _, who, _ in rows],
                        start=np.r_[0, ends[:-1]], end=ends,
                        millimetres=np.rint(np.concatenate([m for _, _, m in rows])*1000).astype('i4'))


def replacement(f, coarse=None):
    rows, triangles = shells(DETAIL/'shells.npz')
    who, start, end = rows.get(f.id, (None, 0, 0))
    if who != identity(f):
        return None
    mesh = triangles[start:end]/1000
    return chords(mesh) if compatible(f.g, mesh, coarse) else None


def prepare():
    # The acquisition scripts are normally invoked by filename.
    sys.path[:0] = [str(ROOT/'compiler/sources/helsinki'), str(CACHE/'helsinki/draco')]
    from fetch import sha
    from tiles import TILES, leaves, models
    from pyproj import Transformer
    degrees = Transformer.from_crs(3879, 4326, always_xy=True)
    DETAIL.mkdir(parents=True, exist_ok=True)
    with np.load(HEL/'buildings_lod2.npz') as data:
        tri = local(data['triangles'].astype(float) + data['origin'])
    wanted = {}
    for f in registry('buildings'):
        n = f.get('mesh_count')
        if n and f.get('gml_id'):
            coarse = tri[f.get('mesh_start'):f.get('mesh_start')+n]
            if collapsed(f.g, coarse) or leaning(coarse) > CROOKED:
                wanted[f.get('gml_id')] = f
    x0, z0, x1, z1 = sh.total_bounds([f.g for f in wanted.values()])
    area = np.radians(degrees.transform_bounds(ORIGIN[0]+x0, ORIGIN[1]-z1, ORIGIN[0]+x1, ORIGIN[1]-z0))
    found, unnumbered = {}, 0
    count, size, digest = 0, 0, hashlib.sha256()
    for path, matrix in leaves(area):
        count, size = count+1, size+path.stat().st_size
        digest.update(f'{path.name} {sha(path)}\n'.encode())
        try:
            for attrs, enh in models(path, matrix):
                f = wanted.get(attrs['gml_id'])
                if (f and attrs['ratu'] == f.get('ratu')
                        and attrs['vtj_prt'] in (f.get('vtj_prt'), 'NODATA', '', 'null')):
                    found.setdefault(f.id, []).append((f, local(enh)))
        except KeyError as error:
            # A leaf without registry numbers cannot match a building.
            if error.args != ('RATU',):
                raise
            unnumbered += 1
    rows = [(i, identity(f), mesh) for i, ((f, mesh), *more) in sorted(found.items()) if not more]
    save(DETAIL/'shells.npz', rows)
    record = dict(url=TILES+'tileset.json', leaves=count, bytes=size, leavesSha256=digest.hexdigest(),
                  shellsSha256=sha(DETAIL/'shells.npz'))
    (DETAIL/'manifest.json').write_text(json.dumps(record, indent=1)+'\n')
    print(json.dumps(record))
    print(len(wanted), 'houses to replace,', len(rows), 'found in the finest leaves,', unnumbered, 'leaves without numbers')


if __name__ == '__main__':
    prepare()
