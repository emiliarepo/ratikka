"""Directed overlap of finished rail alignments in local metres."""
from itertools import combinations

import numpy as np
import shapely as sh
from scipy.spatial import cKDTree


class _Path:
    def __init__(self, route):
        self.key = route.key
        stops = getattr(route, 'stops', [])
        self.limits = (stops[0]['s'],stops[-1]['s']) if stops else (0.,route.station[-1])
        self.s = np.asarray(route.station, dtype=float)
        self.xy = np.asarray(route.xy, dtype=float)
        self.h = np.asarray(route.h, dtype=float)
        if (len(self.s) < 2 or self.xy.shape != (len(self.s), 2)
                or self.h.shape != self.s.shape or self.s[0] != 0
                or not np.isfinite(self.s).all() or not np.isfinite(self.xy).all()
                or not np.isfinite(self.h).all() or np.any(np.diff(self.s) <= 0)):
            raise ValueError(f'Invalid rail samples for {self.key}')
        # A regular search grid also works with sparse fixture vertices.
        self.grid = np.linspace(0, self.s[-1], int(np.ceil(self.s[-1]))+1)
        self.tree = cKDTree(self.at(self.grid))

    def at(self, s):
        return np.column_stack([np.interp(s, self.s, x) for x in self.xy.T])

    def heading(self, s):
        d = self.at(s+1) - self.at(s-1)
        return d / np.maximum(np.linalg.norm(d, axis=1, keepdims=True), 1e-9)

    def project(self, points, reach=np.inf):
        # Points out of reach get the end of the path, and a true distance to it.
        _, idx = self.tree.query(points, distance_upper_bound=reach)
        idx = np.minimum(idx, len(self.grid)-1)
        # Resolve sub-metre station by projecting onto the two adjacent chords.
        k = np.searchsorted(self.s, self.grid[idx])
        best = np.full(len(points), np.inf)
        station = np.zeros(len(points))
        for shift in (-2, -1, 0):
            j = np.clip(k+shift, 0, len(self.s)-2)
            v = self.xy[j+1]-self.xy[j]
            w = points-self.xy[j]
            t = np.clip((v*w).sum(1)/np.maximum((v*v).sum(1), 1e-12), 0, 1)
            d = np.linalg.norm(w-v*t[:, None], axis=1)
            station = np.where(d < best, self.s[j]+t*(self.s[j+1]-self.s[j]), station)
            best = np.minimum(best, d)
        return station, best


def _knots(s, t, tolerance=.002):
    """Keep enough knots to bound interpolation error at every probe."""
    keep = {0, len(s)-1}
    pending = [(0, len(s)-1)]
    while pending:
        i, j = pending.pop()
        error = abs(t[i:j+1]-np.interp(s[i:j+1], s[[i,j]], t[[i,j]]))
        k = int(error.argmax())+i
        if error[k-i] > tolerance:
            keep.add(k)
            pending.extend([(i,k), (k,j)])
    return np.column_stack((s,t))[sorted(keep)].round(4).tolist()


def _ranges(a, b, tolerance=.002):
    # Include the target's projected ends so short terminal handoffs reach
    # their exact limits even when the two sampling grids have different phase.
    ends, _ = a.project(b.xy[[0,-1]])
    s = np.unique(np.r_[np.arange(0, a.s[-1], .25), a.s[-1], ends])
    t, distance = b.project(a.at(s), 5)
    heading = np.linalg.norm(a.heading(s)-b.heading(t), axis=1)
    level = abs(np.interp(s, a.s, a.h)-np.interp(t, b.s, b.h))
    # Independent smoothing and resampling can differ inside tight curves.
    # Require closer agreement at switches than inside an established run.
    match = (distance <= .08) & (heading <= .09) & (level <= .1)
    contact = match & (distance <= .004) & (heading <= .004)
    advance = np.diff(t)
    step = np.diff(s)
    links = match[:-1] & match[1:] & (advance > .9*step) & (advance < 1.1*step)
    runs = np.flatnonzero(np.diff(np.r_[False, links, False])).reshape(-1, 2)
    for i, j in runs:
        hits = np.flatnonzero(contact[i:j+1])+i
        if len(hits) < 2:
            continue
        lo, hi = hits[0], hits[-1]
        if s[hi]-s[lo] < 4:
            continue
        # A shallow crossing can pass both tolerances momentarily. Require
        # sustained coincidence or a short, very close terminal continuation.
        core = hits[distance[hits] <= .002]
        if len(core) < 2 or s[core[-1]]-s[core[0]] < min(12, .8*(s[hi]-s[lo])):
            continue
        yield _knots(s[lo:hi+1], t[lo:hi+1], tolerance)


def _crossings(a,b):
    # Crossing diamonds require mutual exclusion even when neither service
    # runs on the other route's rails. Crossings at different heights and
    # shallow coincident surfaces belong to other systems.
    aa=sh.linestrings(np.stack((a.xy[:-1],a.xy[1:]),axis=1))
    bb=sh.linestrings(np.stack((b.xy[:-1],b.xy[1:]),axis=1))
    i,j=sh.STRtree(bb).query(aa,predicate='intersects')
    if not len(i):
        return
    av,bv=a.xy[i+1]-a.xy[i],b.xy[j+1]-b.xy[j]
    det=av[:,0]*bv[:,1]-av[:,1]*bv[:,0]
    use=abs(det)>.15*np.linalg.norm(av,axis=1)*np.linalg.norm(bv,axis=1)
    if not np.any(use):
        return
    p=sh.get_coordinates(sh.intersection(aa[i[use]],bb[j[use]]))
    sa,_=a.project(p)
    sb,_=b.project(p)
    ha,hb=np.interp(sa,a.s,a.h),np.interp(sb,b.s,b.h)
    seen=set()
    for s,t in sorted(zip(sa[abs(ha-hb)<1.5],sb[abs(ha-hb)<1.5])):
        if not (a.limits[0]<s<a.limits[1] and b.limits[0]<t<b.limits[1]):
            continue
        key=round(float(s),3),round(float(t),3)
        if key not in seen:
            seen.add(key)
            yield [a.key,b.key,*key]


def compile_spans(routes, meet=lambda a, b: True, tolerance=.002):
    """Return one reversible table per shared span, first route owns the rail. meet can rule out a pair of keys."""
    paths = [_Path(r) for r in routes]
    if len({r.key for r in paths}) != len(paths):
        raise ValueError('Duplicate route key')
    return paths, [
        dict(owner=a.key, other=b.key, knots=knots)
        for a,b in combinations(paths, 2) if meet(a.key, b.key) for knots in _ranges(a,b,tolerance)
    ]


def compile_routes(routes):
    paths, spans = compile_spans(routes)
    payload=dict(version=1, spans=spans)
    conflicts=[row for a,b in combinations(paths,2) for row in _crossings(a,b)]
    if conflicts:
        payload['crossings']=conflicts
    return payload
