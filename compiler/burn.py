"""Hand polygons to GDAL's rasterizer without walking every coordinate in Python."""
import numpy as np
from rasterio.features import rasterize
import shapely as sh

POLYGON, MULTIPOLYGON = 3, 6
BATCH = 8192


def _window(shape, transform):
    """Bounds of the raster and two cells around it."""
    a, b = transform @ (-2, -2), transform @ (shape[1]+2, shape[0]+2)
    return min(a[0], b[0]), min(a[1], b[1]), max(a[0], b[0]), max(a[1], b[1])


def _rings(geoms, window):
    """Yield each geometry as GeoJSON polygons, cut down to what can reach the window, or None.

    The rasterizer counts how often a row crosses the outline before each cell. A ring that lies apart from
    the window changes no count, and neither does a run of points on one side of it drawn as a straight line.
    So every cell keeps its value, unlike with a clipped polygon, whose cut edges round anew.
    """
    x0, z0, x1, z1 = window
    parts, owner = sh.get_parts(geoms, return_index=True)
    rings, part = sh.get_rings(parts, return_index=True)
    a, b, c, d = sh.bounds(rings).T
    near = (a <= x1) & (c >= x0) & (b <= z1) & (d >= z0)
    outer = np.r_[True, part[1:] != part[:-1]]
    near |= outer & np.bincount(part[near], minlength=len(parts)).astype(bool)[part]
    rings, part, outer = rings[near], part[near], outer[near]
    xy, ring = sh.get_coordinates(rings, return_index=True)
    for side in (lambda p: p[:, 0] < x0, lambda p: p[:, 0] > x1, lambda p: p[:, 1] < z0, lambda p: p[:, 1] > z1):
        away = side(xy)
        run = away[:-2] & away[1:-1] & away[2:] & (ring[:-2] == ring[2:])
        if run.any():
            keep = np.r_[True, ~run, True]
            xy, ring = xy[keep], ring[keep]
    points, ends = xy.tolist(), np.cumsum(np.bincount(ring, minlength=len(rings))).tolist()
    out = [None]*len(geoms)
    start = 0
    for end, first, g in zip(ends, outer.tolist(), owner[part].tolist()):
        if first:
            if out[g] is None:
                out[g] = []
            out[g].append([])
        out[g][-1].append(points[start:end])
        start = end
    return out


def shapes(entries, shape, transform):
    """The (geometry, value) pairs that can touch the raster, in the same order and ready for rasterize."""
    geoms = np.array([g for g, _ in entries], dtype=object)
    plain = np.isin(sh.get_type_id(geoms), (POLYGON, MULTIPOLYGON)) & ~sh.has_z(geoms) & ~sh.is_empty(geoms)
    if not plain.any():
        return entries
    found = iter(_rings(geoms[plain], _window(shape, transform)))
    out = []
    for entry, polygons in zip(entries, plain.tolist()):
        if not polygons:
            out.append(entry)
        elif rings := next(found):
            out.append((dict(type='MultiPolygon', coordinates=rings), entry[1]))
    return out


def burn(entries, grid, transform, **options):
    """Paint (geometry, value) pairs over the grid, later ones on top. Batches bound GDAL's copies."""
    for start in range(0, len(entries), BATCH):
        batch = shapes(entries[start:start+BATCH], grid.shape, transform)
        if batch:
            rasterize(batch, out=grid, transform=transform, **options)
    return grid
