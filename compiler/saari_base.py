"""Retained base under block C at Kultaveneenkatu 2, permit 45-2288-21-A."""
from base64 import b64encode

import numpy as np
import shapely as sh

from .perustus import elevation, floor_edges, panels, protected, trace


def support(city, f, b, packed, origin):
    if f.id != 'b877864' or b['ratu'] != 71003 or b['base'] != 9.44:
        return 0
    tri = packed.astype(np.int64)
    if tri[:, :, 1].min() != 944:
        return 0
    edges = floor_edges(tri)
    if edges is None:
        return 0
    world = edges*.01 + origin[[0, 2]]
    shape = sh.polygonize(sh.linestrings(world)).geoms[0]
    if (not np.allclose(shape.bounds, [3842.78, 11.29, 3873.12, 39.31], rtol=0)
            or abs(shape.area-403.77575) > .001 or shape.hausdorff_distance(f.g) > 2):
        return 0

    if protected(city, shape, shape):
        return 0

    points, _ = trace(world)
    grade = elevation(city.land.h, points)
    if (grade is None or not np.isfinite(grade).all() or not 465 <= grade.min() <= 515
            or not 895 <= grade.max() <= 945 or city.land.in_water(points).any()):
        return 0
    # Section A-A shows retained ground under C. The buried underside
    # gives walls.footprint the solid perimeter even on the low west side.
    sides = panels(edges, 944, np.full(len(edges), 944-grade.min()))
    bottom = tri[(tri[:, :, 1] == 944).all(axis=1)].copy()
    bottom[:, :, 1] = sides[:, :, 1].min()
    b['tri'] = b64encode(np.concatenate((tri, sides, bottom)).astype(packed.dtype)).decode('ascii')
    city.counts['supportedPlinths'] += 1
    return len(sides) + len(bottom)
