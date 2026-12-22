"""Recover collapsed shells and tapered walls from finer leaves of the municipal tileset.

Run python -m compiler.leikkaus with the Helsinki Draco decoder to prepare
the optional cache. A normal bake needs neither networking nor the decoder.
"""
import json
import sys

import numpy as np
import shapely as sh

from .geo import CACHE, HEL, ORIGIN, ROOT, registry

DETAIL = CACHE/'leikkaus'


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


def wall_projection(mesh):
    """Projected square metres of steep faces spanning at least five storeys."""
    y = mesh[:, :, 1]
    normal = np.cross(mesh[:, 1]-mesh[:, 0], mesh[:, 2]-mesh[:, 0])
    length = np.linalg.norm(normal, axis=1)
    vertical = abs(normal[:, 1])
    tilted = (np.ptp(y, axis=1) >= 15) & (vertical > .04*length) & (vertical < .85*length)
    area = vertical[tilted].sum() / 2
    ground = np.any(tilted & (y.min(axis=1) <= y.min()+.1))
    soffit = np.any((normal[:, 1] < -.95*length) & (y.min(axis=1) > y.min()+.3))
    return area, ground, soffit


def tapered(mesh):
    # Limit leaf downloads to tall shells with a substantial fold reaching
    # the base. An elevated downward slab can mark a real arcade.
    if np.ptp(mesh[:, :, 1]) < 30:
        return False
    area, ground, soffit = wall_projection(mesh)
    return area >= 20 and ground and not soffit


def resolves_taper(coarse, fine):
    a = coarse[:, :, 1]
    b = fine[:, :, 1]
    return (abs(a.min()-b.min()) <= .1 and abs(a.max()-b.max()) <= .1
            and wall_projection(fine)[0] == 0)


def local(enh):
    return (enh - [*ORIGIN, 0.])[:, :, [0, 2, 1]] * [1, 1, -1]


def identity(f):
    return [f.get(k) for k in ('ratu', 'gml_id', 'vtj_prt')]


def compatible(footprint, mesh):
    # Reject both missing geometry and large unregistered overhangs.
    projection = sh.union_all(sh.polygons(mesh[:, :, [0, 2]]))
    return projection.intersection(footprint).area >= .95 * projection.union(footprint).area


def replacement(f):
    path = DETAIL / (f.id + '.npz')
    if not path.exists():
        return None
    with np.load(path) as data:
        if json.loads(str(data['identity'])) != identity(f):
            return None
        mesh = data['mesh']
    if not compatible(f.g, mesh):
        return None
    return mesh


def prepare():
    # The acquisition scripts are normally invoked by filename.
    sys.path.insert(0, str(ROOT/'compiler/sources/helsinki'))
    from tiles import TILES, models, walk
    from fetch import sha
    from pyproj import Transformer
    degrees = Transformer.from_crs(3879, 4326, always_xy=True)
    DETAIL.mkdir(parents=True, exist_ok=True)
    source = HEL/'buildings_lod2.npz'
    with np.load(source) as data:
        tri = local(data['triangles'].astype(float) + data['origin'])
    for f in registry('buildings'):
        n = f.get('mesh_count')
        if not n:
            continue
        i = f.get('mesh_start')
        coarse = tri[i:i+n]
        missing = collapsed(f.g, coarse)
        if not missing and not tapered(coarse):
            continue
        x0, z0, x1, z1 = f.g.bounds
        bounds = np.radians(degrees.transform_bounds(ORIGIN[0]+x0, ORIGIN[1]-z1,
                                                      ORIGIN[0]+x1, ORIGIN[1]-z0))
        matches = []
        for path, matrix in walk(TILES+'tileset.json', detail=bounds):
            try:
                for attrs, enh in models(path, matrix):
                    if (attrs['ratu'] == f.get('ratu') and attrs['gml_id'] == f.get('gml_id')
                            and attrs['vtj_prt'] in (f.get('vtj_prt'), 'NODATA', '', 'null')):
                        matches.append((path, local(enh)))
            except KeyError as error:
                # A leaf without registry numbers cannot match a building.
                if error.args != ('RATU',):
                    raise
                print(path.name, 'missing RATU')
        print(f.id, 'coarse', n, coverage(f.g, coarse), 'matches', len(matches))
        output = DETAIL/(f.id+'.npz')
        if len(matches) != 1:
            output.unlink(missing_ok=True)
            continue
        path, fine = matches[0]
        print(path.name, sha(path), len(fine), coverage(f.g, fine))
        if compatible(f.g, fine) and (missing or resolves_taper(coarse, fine)):
            np.savez_compressed(output, mesh=fine, identity=json.dumps(identity(f)),
                                tile=path.name, sha256=sha(path))
        else:
            output.unlink(missing_ok=True)


if __name__ == '__main__':
    prepare()
