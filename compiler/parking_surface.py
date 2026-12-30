"""Join a surveyed parking place to its carriageway without changing heights."""
from base64 import b64decode
from math import cos, floor, sin

import numpy as np
import shapely as sh

from .edges import repaint
from .geo import T
from .layout import ROAD, ROADSETTS

SURFACES = {'Asfalttibetoni': ROAD, 'Betonikivi': ROADSETTS, 'Nupukivi': ROADSETTS, 'Noppakivi': ROADSETTS}
OUTSIDE = 1.22  # Half the 2.25 m mirror span, plus space for the bevel and rounding.


def join(street, p, heading, length, roads, paving):
    """Find contiguous paving to the road at both bumpers and the middle."""
    along = np.array([cos(heading), sin(heading)])
    across = np.array([-along[1], along[0]])

    def sample(r, t):
        q = p+r*along+t*across
        block = street.block(q)
        if block is None:
            return None
        y, slope, material, blocked = block.at(*q)
        if not blocked and slope <= .13:
            return y, material
        return None

    for distance in np.arange(1., 2.51, .25):
        for sign in (-1, 1):
            if not all((a := sample(r, sign*distance)) and a[1] in roads for r in (-2, 0, 2)):
                continue
            # A different level, cycle track or unpaved gap breaks the connection.
            for r in np.linspace(-length/2, length/2, 13):
                row = [sample(r, sign*t) for t in np.arange(-1., distance+.01, .25)]
                if not all(a and a[1] in paving for a in row):
                    break
                if any(abs(a[0]-b[0]) > .05 for a, b in zip(row, row[1:])):
                    break
            else:
                out = -sign*across
                ends = [-sign*along*r for r in (-length/2, length/2)]
                lip = sh.LineString([p+end+OUTSIDE*out for end in ends])
                return sh.Polygon([*lip.coords, *(p+end-distance*out for end in reversed(ends))]), lip
    return None


def distribute(tiles, shape, lip, material):
    """Include the one-sample texture border, even across a tile without cars."""
    x, z, right, bottom = shape.bounds
    for i in range(floor((x-1)/T), floor((right+1)/T)+1):
        for k in range(floor((z-1)/T), floor((bottom+1)/T)+1):
            tiles.setdefault(f'{i}_{k}', []).append((shape, lip, material))


def surface(tile, strips, paving):
    factor = tile['factor']
    n = T*factor+2
    ground = np.frombuffer(b64decode(tile['ground']), 'u1').reshape(n, n).copy()
    x, z = tile['i']*T, tile['k']*T
    box = sh.box(x, z, x+T, z+T)
    runs = []
    for shape, lip, material in strips:
        a, b, c, d = np.rint((np.array(shape.bounds)-[x, z, x, z])*factor).astype(int)
        j, i = np.mgrid[max(0,b-1):min(n,d+3), max(0,a-1):min(n,c+3)]
        mask = sh.contains_xy(shape, x+(i-.5)/factor, z+(j-.5)/factor) & np.isin(ground[j, i], paving)
        ground[j[mask], i[mask]] = material
        line = lip.intersection(box)
        if line.length < .05 or line.bounds[0] >= x+T or line.bounds[1] >= z+T:
            continue
        coords = np.rint((sh.get_coordinates(line.segmentize(1.75))-[x, z])*100).astype(int)
        points = np.column_stack((coords, np.full(len(coords), 11)))
        runs.append(np.diff(points, axis=0, prepend=np.zeros((1, 3), int)).ravel().tolist())
    if runs:
        tile['parkingKerbs'] = runs
    repaint(tile, ground)
