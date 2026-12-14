"""Local fairing of isolated defects on matched, metre-sampled running rails."""
from collections import Counter
from functools import lru_cache

import numpy as np
from scipy.optimize import LinearConstraint, minimize
from scipy.spatial import cKDTree
from shapely import LineString

from .geo import CACHE, read, xz


@lru_cache(maxsize=1)
def _switches():
    # A diamond crossing has four edges. A branch has three, including
    # where a siding ends on an interior vertex of a through way.
    degree = Counter()
    for feature in read(CACHE/'rails/tracks.geojson')['features']:
        if feature['properties'].get('railway') != 'tram' or feature['geometry']['type'] != 'LineString':
            continue
        coords = xz(feature['geometry']['coordinates'])
        degree.update(map(tuple, coords[:-1]))
        degree.update(map(tuple, coords[1:]))
    return cKDTree(np.array([p for p, n in degree.items() if n == 3]).reshape(-1, 2))


def _angles(chords):
    return np.unwrap(np.arctan2(*chords.T))


def _measure(xy, step):
    turn = np.abs(np.diff(_angles(np.diff(xy, axis=0))))
    # Same four-metre bearings and six-metre difference as the vehicle.
    bearing = _angles(xy[4:] - xy[:-4])
    curvature = np.abs(bearing[6:] - bearing[:-6]) / (6 * step)
    return turn, curvature


def _defects(xy, step):
    turn, curvature = _measure(xy, step)
    hits = np.union1d(np.flatnonzero(turn > .1) + 1,
                      np.flatnonzero(curvature > 1/14) + 5)
    for group in np.split(hits, np.flatnonzero(np.diff(hits) > 10) + 1):
        if not len(group) or group[-1] - group[0] > 6:
            continue
        centre = round(group.mean())
        if centre < 10 or centre + 10 >= len(xy):
            continue
        # A sustained tight arc needs room to ease both ends of a car.
        sustained = curvature[centre-5] > .075
        radius = 17 if curvature[centre-5] > 1/14 else 10
        lo, hi = centre - radius, centre + radius
        if lo < 0 or hi >= len(xy) or np.any(turn[lo:hi] > .16):
            continue
        if np.any((hits < group[0]) & (hits >= lo-2)) or np.any((hits > group[-1]) & (hits <= hi+2)):
            continue
        yield lo, hi, .063 if sustained else .069


def _fair(a, cap, step):
    """Minimise lateral travel and curvature variation with fixed end chords."""
    n = len(a)
    tangent = np.gradient(a, axis=0)
    normal = tangent[:, ::-1] * [1, -1] / np.linalg.norm(tangent, axis=1)[:, None]
    # At metre spacing the normal component of the second difference
    # approximates signed curvature. Only the interior offsets are free.
    second = np.diff(np.eye(n), 2, axis=0)
    base = np.sum((second @ a) * normal[1:-1], axis=1)
    change = (second * (normal[1:-1] @ normal.T))[:, 2:-2]
    variation = np.diff(change, axis=0)
    hessian = np.eye(n-4) + 15 * variation.T @ variation
    gradient = 15 * variation.T @ np.diff(base)

    def cost(offset):
        product = hessian @ offset
        return (.5 * product + gradient) @ offset, product + gradient

    bounds = LinearConstraint(change, -cap-base, cap-base)
    fit = minimize(cost, np.zeros(n-4), jac=True, constraints=bounds, method='SLSQP', tol=1e-10)
    if not fit.success:
        return None
    curve = a + normal * np.pad(fit.x, 2)[:, None]
    # Spread the small arc loss inside the patch only. Keep both chords
    # fixed so adjacent bearings and the rest of the survey stay intact.
    inner = curve[1:-1]
    distance = np.r_[0, np.cumsum(np.linalg.norm(np.diff(inner, axis=0), axis=1))]
    stations = np.linspace(0, distance[-1], len(inner))
    curve[1:-1] = np.column_stack([np.interp(stations, distance, u) for u in inner.T])
    if (np.max(np.linalg.norm(curve-a, axis=1)) > .22
            or np.max(abs(np.linalg.norm(np.diff(curve, axis=0), axis=1)-step)) > .005
            or not LineString(curve).is_simple):
        return None
    turn, curvature = _measure(curve, step)
    if turn.max() >= .1 or curvature.max() >= 1/14:
        return None
    return curve


def repair(station, xy, boundaries):
    """Fair only isolated joints. Preserve chainage and all other samples."""
    step = station[1] - station[0]
    if not .995 <= step <= 1 or not np.isfinite(xy).all():
        return xy
    result = xy.copy()
    last = -1
    for lo, hi, cap in _defects(xy, step):
        if lo <= last or any(station[lo] <= s <= station[hi] for s in boundaries):
            continue
        original = xy[lo:hi+1]
        lengths = np.linalg.norm(np.diff(original, axis=0), axis=1)
        if np.max(abs(lengths-step)) > .005 or _switches().query(original)[0].min() < 1:
            continue
        curve = _fair(original, cap * step**2, step)
        if curve is None:
            continue
        result[lo:hi+1] = curve
        last = hi
    return result
