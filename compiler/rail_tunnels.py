"""Short tunnels that carry the I and P trains under other tracks and paths."""
import numpy as np
from scipy.spatial import cKDTree
import shapely as sh
from shapely.ops import substring

from .regional_rail import bores

EARTH = 8  # Ground above the railhead over a tunnel. A sloping track must stay clear of the mouth's cut
FACE = 1.5  # The raised ground starts this far behind the mouth


def covered(tracks, paths, land):
    """Every mapped tunnel on the passenger lines that has earth on it, as an axis with its rail heights.

    `land` returns the ground before the railway corridor is cut."""
    rail = np.vstack([np.array(r['points'])[:, :3] for r in paths['routes'].values() if r.get('vehicle') == 'sm5'])
    tree = cKDTree(rail[:, ::2])
    for track in tracks.values():
        rows = track['segments']
        pieces = [sh.LineString(track['points'][a['start']:b['start']+1]) for a, b in zip(rows, rows[1:])
                  if a.get('tunnel') not in (None, 'no') and b['start'] > a['start']]
        for axis in sh.get_parts(sh.line_merge(sh.MultiLineString(pieces))):
            xz = sh.get_coordinates(axis.segmentize(4))
            y = rail[tree.query(xz)[1], 1]
            # A station hall over the tracks is mapped as a tunnel too, without earth on it.
            if np.nanmedian([land(*p) for p in xz]-y) > 5:
                yield axis, np.column_stack((xz[:, 0], y, xz[:, 1]))


def tunnels(earth, paths):
    """The covered tunnels that no station model draws."""
    rata = paths['rata']
    built = [sh.LineString(np.array(row)[:, ::2]) for row in
             [*filter(None, [rata.get('rockStation')]), *rata.get('kivisto', ()),
              *(rata.get('airportTunnel') or {}).get('tubes', ())]]
    return list(bores([dict(points=points, tunnel=True) for axis, points in earth
                       if axis.length > 10 and not any(axis.dwithin(b, 20) for b in built)]))


def keep_cover(rows, x, z, h, weight):
    """Leave the ground beside these tunnels out of the corridor cut as well, and close dips over them."""
    for row in rows:
        points = np.array(row['points'])
        line = sh.LineString(points[:, ::2])
        line = substring(line, FACE, line.length-FACE)
        if not line.dwithin(sh.box(x.min(), z.min(), x.max(), z.max()), 20):
            continue
        weight[sh.contains_xy(line.buffer(row['width']+5, cap_style='flat'), x, z)] = 0
        roof = sh.contains_xy(line.buffer(row['width']+1, cap_style='flat'), x, z)
        if roof.any():
            _, nearest = cKDTree(points[:, ::2]).query(np.column_stack((x[roof], z[roof])))
            h[roof] = np.maximum(h[roof], points[nearest, 1]+EARTH)
