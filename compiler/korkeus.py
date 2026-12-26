"""Fit the four directed 2/3 legs together in local metres and N2000."""
from collections.abc import Mapping

import numpy as np
from scipy import sparse
from scipy.ndimage import median_filter
from scipy.sparse.linalg import spsolve

from .geo import ROOT, read
from .kierros import ORDER
from .terrain import project_rail

EASY = .049      # The steepest climb of the city lines, except on Helsinginkatu
STEEPEST = .07   # Helsinginkatu climbs 6.3% beside the Linnanmäki hill, in both surveys
FOOT = -487., -1737.            # There the climb begins, where the railway bridge ends
CLIMB = -487, -1850, -200, -1720  # and it is over before the last x
ROUND = 160.     # Metres of radius in the hollow at the foot


def on_hill(x, z):
    a, b, c, d = CLIMB
    return (x > a) & (x < c) & (z > b) & (z < d)


def checked_grades(xy, slopes, ordinary):
    """Allow the solver's 0.15 percentage point tolerance and rounding on the climb."""
    return np.all(abs(slopes) < np.where(on_hill(*xy.T), STEEPEST + .002, ordinary))


def limits(r):
    """The steepest climb allowed on each piece of a route."""
    x, z = (r.xy[1:]+r.xy[:-1]).T/2
    return np.where(on_hill(x, z), np.minimum(STEEPEST, .01+np.hypot(x-FOOT[0], z-FOOT[1])/ROUND), EASY)


def _surface(r, height, controls):
    y = np.asarray(height(r.xy), dtype=float).copy()
    if y.shape != r.station.shape or not np.isfinite(y).all() or np.any((y < -1) | (y > 60)):
        raise ValueError(f'Check elevation coverage for {r.key}')
    # Land.height clamps at its edges. A north-only raster can therefore
    # produce perfectly finite but unrelated samples in Eira and Kuusitie.
    if r.key == '3-0':
        for station, level in ((618, 12.68), (8570, 20.28)):
            if abs(np.interp(station, r.station, y)-level) > 1:
                raise ValueError(f'Check southern and western terrain coverage at {station} m')
    for station, x, z, radius, level, slope, way in controls:
        if np.linalg.norm(r.xy[np.argmin(abs(r.station-station))]-[x,z]) > 1.5:
            raise ValueError(f'Reproject {way} on {r.key}')
        delta = r.station-station
        mask = abs(delta) <= radius
        y[mask] = level + slope*delta[mask]
    return median_filter(y, size=11, mode='nearest')


def _ties(r, other, start, offset, size):
    """Match a vertex to an interpolated point on its neighbour, in either direction."""
    d, s, _ = project_rail(other, r.xy)
    i = np.flatnonzero(d < 5)
    j = np.clip(np.searchsorted(other.station, s[i]), 1, len(other.station)-1)
    t = (s[i]-other.station[j-1]) / (other.station[j]-other.station[j-1])
    # Coincident rails and diamonds are strong ties. Allow limited crossfall
    # between parallel tracks, releasing them where they diverge.
    parallel = abs(np.sum(r.tangent[i]*other.tangent[j], axis=1))
    w = 3*np.clip((5-d[i])/2, 0, 1)*parallel**6
    w += 300*np.clip((.65-d[i])/.5, 0, 1)
    cols = np.column_stack((start+i, offset+j-1, offset+j))
    values = np.column_stack((w, w*(t-1), -w*t))
    return sparse.csr_matrix((values.ravel(), cols.ravel(), np.arange(len(i)+1)*3),
                             shape=(len(i), size))


def _difference(r):
    n = len(r.station)
    v = 1/np.diff(r.station)
    return sparse.diags([-v, v], [0, 1], shape=(n-1,n), format='csr')


def _fit(legs, weights, target):
    """Penalise changes in grade, then constrain the steepest runs."""
    limit = np.concatenate([limits(r) for r in legs])
    starts = np.cumsum([0]+[len(r.station) for r in legs])
    differences = [_difference(r) for r in legs]
    grade = sparse.block_diag(differences, format='csr')
    curvature = sparse.block_diag([d[1:]-d[:-1] for d in differences])
    ties = sparse.vstack([_ties(r, b, starts[i], starts[j], starts[-1])
                          for i,r in enumerate(legs) for j,b in enumerate(legs) if i != j])
    system = sparse.diags(weights) + 160**2*(curvature.T@curvature) + ties.T@ties
    rhs = weights*target
    y = spsolve(system.tocsc(), rhs)
    for _ in range(12):
        slope = grade@y
        if np.max(abs(slope)-limit) < .0015:
            return np.split(y, starts[1:-1])
        hit = abs(slope) > limit
        penalty = grade[hit]*1500
        y = spsolve((system + penalty.T@penalty).tocsc(),
                    rhs + penalty.T@(1500*limit[hit]*np.sign(slope[hit])))
    i=np.argmax(abs(slope)-limit)
    leg=np.searchsorted(np.cumsum([len(r.station)-1 for r in legs]),i,side='right')
    raise ValueError(f'Check {legs[leg].key} grade at {i-starts[leg]+leg}, {slope[i]:.5f}')


def profiles(routes, existing, height):
    """Finish kierros.routes in place. Supply finished rails and a vectorized ground sampler."""
    legs = [routes[k] for k in ORDER]
    base = {r.key:r for r in (existing.values() if isinstance(existing, Mapping) else existing)}
    if not {'12-0','12-1','13-0','13-1'} <= base.keys():
        raise ValueError('Both directions of 12 and 13 are required for the bridge decks')
    controls = read(ROOT/'compiler/overrides/23.json')['controls']
    weights, targets = [], []
    for r in legs:
        y = _surface(r, height, controls[r.key])
        best = np.full_like(y, np.inf)
        for key in sorted(base):
            d, _, h = project_rail(base[key], r.xy)
            use = (d < best) & (d < .65)
            y[use] = h[use]
            best[use] = d[use]
        # A partial match is unsafe on Pitkäsilta and the rail yard.
        ref, a, b = {'2-0': ('13-1', 5658, 5965), '2-1': ('13-0', 576, 864),
                     '3-0': ('12-0', 3840, 3914), '3-1': ('12-1', 4694, 4768)}[r.key]
        deck = r.xy[(r.station >= a) & (r.station <= b)]
        if not len(deck) or project_rail(base[ref], deck)[0].max() > .35:
            raise ValueError(f'Recheck shared deck on {r.key} against {ref}')
        weights.append(np.where(best < .65, 1e5, 1.))
        targets.append(y)
        r.h = y
        limits = getattr(r, 'limit', None)
        r.finish()
        if limits is not None:
            r.limit = limits
    for r,y in zip(legs, _fit(legs, np.concatenate(weights), np.concatenate(targets))):
        r.h = y
        r.xyz[:,1] = y
    return routes


def register(bridges, routes, existing):
    """Add the full engineered Pitkäsilta spans to north.bridge_mask's ranges."""
    base = {r.key:r for r in (existing.values() if isinstance(existing, Mapping) else existing)}
    bridge = next((b for b in bridges if b.get("way") == 'w34140075'), None)
    if bridge is None:
        raise ValueError('Missing Pitkäsilta')
    for direction, prefix in enumerate(('s', 'r')):
        ref = base[f'12-{direction}']
        end = [bridge[prefix+str(i)] for i in range(2)]
        route = routes[f'3-{direction}']
        d, station, _ = project_rail(route, ref.pose(end)[:,[0,2]])
        if d.max() > .1 or abs(np.diff(end)[0]-np.diff(station)[0]) > .1:
            raise ValueError(f'Recheck Pitkäsilta endpoints on {route.key}')
        bridge.setdefault('ranges', {})[route.key] = station.round(4).tolist()
