"""Recover collapsed shells and leaning walls from the finest leaves of the municipal tileset.

The extracts read level 15 of the tileset. The city simplified the houses there: long triangles
cut across corners, so whole facades lean and fold. The leaves hold the surveyed walls.

Run python -m compiler.leikkaus before a full bake. scripts/regional_bake.py does. It needs the
network once and the Draco decoder. The bake itself needs neither.
"""
from functools import lru_cache
import hashlib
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
            and leaning(fine) < .8*leaning(coarse))


def snap(values, weight, reach):
    """Index of the heaviest value within reach that every value takes over."""
    near = cKDTree(values).query_ball_point(values, reach)
    owner = np.full(len(values), -1)
    for v in np.argsort(-weight, kind='stable').tolist():
        if owner[v] < 0:
            others = np.array(near[v])
            owner[others[owner[others] < 0]] = v
    return owner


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


def local(enh):
    return (enh - [*ORIGIN, 0.])[:, :, [0, 2, 1]] * [1, 1, -1]


def identity(f):
    return [f.get(k) for k in ('ratu', 'gml_id', 'vtj_prt')]


def compatible(footprint, mesh):
    # Reject both missing geometry and large unregistered overhangs.
    projection = sh.union_all(sh.polygons(mesh[:, :, [0, 2]]))
    return projection.intersection(footprint).area >= .95 * projection.union(footprint).area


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


def replacement(f):
    rows, triangles = shells(DETAIL/'shells.npz')
    who, start, end = rows.get(f.id, (None, 0, 0))
    if who != identity(f):
        return None
    mesh = triangles[start:end]/1000
    return mesh if compatible(f.g, mesh) else None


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
