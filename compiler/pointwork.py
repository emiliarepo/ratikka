"""Compile the complement of the matched walks, including the switch toes."""
from collections import defaultdict
from itertools import groupby
from typing import NamedTuple

import numpy as np
from scipy.interpolate import CubicHermiteSpline
import shapely as sh
from shapely.ops import substring

from .geo import BOUND, CACHE, T, X0, Z0, parts, read, xz
from .space import tile_key
from .terrain import project_rail, smooth


def unit(v):
    return v / np.linalg.norm(v, axis=-1, keepdims=True)


def protect_railheads(land):
    """Cap terrain protrusions after grading, before surface and tile baking.

    Never fill a depression or change the alignment. The 2.1 m corridor
    covers both gauge offsets and their neighbouring 1 m triangle vertices.
    """
    offsets = np.stack(np.meshgrid(np.arange(-3,4),np.arange(-3,4)),axis=-1).reshape(-1,2)
    for route in land.routes:
        centres = np.rint(route.xy).astype(int)
        xy = np.unique((centres[:,None,:]+offsets).reshape(-1,2),axis=0)
        d,_,grade = project_rail(route,xy)
        x,z = xy.T
        mask = (d<2.1) & (land.h[z-Z0,x-X0] > grade-.024)
        land.h[z[mask]-Z0,x[mask]-X0] = grade[mask]-.035


def occupation(routes, network, walks):
    """Intervals in original way metres, including the terminal overruns."""
    ways = {w['id']: w for w in network['ways']}
    used = defaultdict(list)
    for route in routes:
        walk = walks[route.key]
        # The incoming edge owns each walk record. The first point belongs
        # to both groups at a change of way. See sources/rails/match.py.
        for key, group in groupby(range(1, len(walk)), lambda i: walk[i][1]):
            indices = list(group)
            w = ways[key]
            lengths = np.linalg.norm(np.diff(w['xy'], axis=0), axis=1)
            s = np.r_[0., lengths.cumsum()]

            def station(i):
                node = walk[i][0]
                if isinstance(node, int):
                    return s[w['nodes'].index(node)]
                way, j, k = node
                if way != key:
                    raise ValueError(f'Unexpected virtual node {node} on {key}')
                return s[j] + lengths[j]*k/np.ceil(lengths[j]/5)

            lo, hi = sorted((station(indices[0]-1), station(indices[-1])))
            # The compiler extends the matched service on the terminal way.
            # Do not extend through the downtown loop onto a *different* way.
            if indices[0] == 1 or indices[-1] == len(walk)-1:
                line = sh.LineString(xz(w['xy']))
                for point in sh.points(route.xy[[0, -1]]):
                    if point.distance(line) < .01:
                        d = line.project(point)
                        lo, hi = min(lo, d), max(hi, d)
            used['w'+str(key)].append((lo, hi))
    return used


def free_intervals(length, occupied):
    start = 0.
    for a, b in sorted(occupied):
        if a-start > .001:
            yield start, a
        start = max(start, b)
    if length-start > .001:
        yield start, length


class Joint(NamedTuple):
    arms: list
    running: bool


def branches(city, used, network):
    """Split at shared source IDs, never at proximity or a crossing buffer."""
    tracks = [w for w in city.tracks if not w.get('operating')]
    nodes = {'w'+str(w['id']): w['nodes'] for w in network['ways']}
    arms = defaultdict(list)
    running = set()
    for way in tracks:
        coords = np.asarray(way.g.coords)
        ids = nodes[way.id]
        delta = np.diff(coords,axis=0)
        s = np.r_[0.,np.linalg.norm(delta,axis=1).cumsum()]
        for lo,hi in used.get(way.id,()):
            running.update(ids[i] for i in np.flatnonzero((s>=lo-.001)&(s<=hi+.001)))
        for a,b,v in zip(ids,ids[1:],delta):
            if np.any(v):
                arms[a].append(unit(v))
                arms[b].append(-unit(v))
    for way in tracks:
        # Keep lookup local to this way. Two surveyed tracks can occupy
        # the same plan position without sharing a graph node.
        by_point = dict(zip(way.g.coords,nodes[way.id]))
        for a,b in free_intervals(way.g.length, used.get(way.id, ())):
            for g in parts(substring(way.g,a,b).intersection(BOUND)):
                if g.geom_type != 'LineString' or g.length < .001:
                    continue
                coords = list(sh.remove_repeated_points(g).coords)
                joints = []
                for p in coords:
                    node = by_point.get(p)
                    # A terminal overrun can end between graph vertices.
                    terminal = node is None and way.id in used and BOUND.contains(sh.Point(p))
                    joints.append(Joint(arms.get(node,[]), node in running or terminal))
                start = 0
                for i in range(1,len(coords)):
                    if i == len(coords)-1 or len(joints[i].arms) > 2:
                        yield way, np.array(coords[start:i+1]), joints[start], joints[i]
                        start = i


def shared_tangent(v, arms):
    if len(arms) < 2:
        return v
    # The single stem sets the common tangent at a three-arm switch.
    if len(arms) == 3:
        t = min(arms, key=lambda a: a @ np.sum(arms, axis=0))
        return t if t @ v > 0 else -t
    # Pair opposite arms through a crossing, independently of way direction.
    other = min(arms, key=lambda a: a @ v)
    return unit(v-other)


def contact(route, p):
    """Project onto the actual one-metre render chords, including Route bearings."""
    _, i = route.tree.query(p)
    j = np.clip(np.array([i-1,i]),0,len(route.xy)-2)
    a = route.xy[j]
    v = route.xy[j+1]-a
    t = np.clip(np.sum((p-a)*v,axis=1)/np.sum(v*v,axis=1),0,1)
    q = a+t[:,None]*v
    k = np.argmin(np.linalg.norm(q-p,axis=1))
    j, t = j[k], t[k]
    ends = np.array([j,j+1])
    tangents = unit(route.xy[np.minimum(ends+2,len(route.xy)-1)]-route.xy[np.maximum(ends-2,0)])
    return np.linalg.norm(q[k]-p), q[k], unit((1-t)*tangents[0]+t*tangents[1])


def sample(city, coords, left, right):
    delta = np.diff(coords, axis=0)
    s = np.r_[0.,np.linalg.norm(delta,axis=1).cumsum()]
    v = unit(delta)
    tangents = np.vstack((v[0],unit(v[1:]+v[:-1]),v[-1]))
    blades = []
    for i, joint, direction in [(0,left,1),(-1,right,-1)]:
        arms = joint.arms
        t = shared_tangent(direction*tangents[i],arms)*direction
        if joint.running:
            distance, p, axis = min((contact(r,coords[i]) for r in city.routes),key=lambda c:c[0])
            if distance > .35:
                raise ValueError(f'Unmatched rail contact {coords[i]} ({distance:.3f} m)')
            coords[i] = p
            # At diamonds only the point is shared, not the bearing.
            if len(arms) < 4 and abs(axis @ t) > .85:
                t = axis if axis @ t > 0 else -axis
        tangents[i] = t
        if len(arms)==3 and sum((a @ t)*direction > 0 for a in arms)==2:
            blades.append(i)
    curve = CubicHermiteSpline(s,coords,tangents)
    # Retain short spans and their original knots. Limit the reach of a
    # junction tangent on a very long, straight survey chord.
    step = .35 if city.mainline.distance(sh.LineString(coords)) < 12 else .95
    u = np.r_[0.,np.concatenate([np.linspace(a,b,int(np.ceil((b-a)/step))+1)[1:]
                                 for a,b in zip(s,s[1:])])]
    point = curve(u)
    straight = np.column_stack([np.interp(u,s,c) for c in coords.T])
    shift = point-straight
    point = straight+shift/np.maximum(1,np.linalg.norm(shift,axis=1)/.22)[:,None]
    tangent = unit(np.gradient(point,axis=0))
    tangent[[0,-1]] = tangents[[0,-1]]
    blade = np.ones(len(u))
    for i in blades:
        blade = np.minimum(blade, np.clip(abs(u-u[i])/1.65,0,1))
    return point,tangent,blade


def levels(city, way, xy):
    """Each rail follows its own road crossfall. Bind to running grade on decks."""
    h = city.land.height(xy)+.035
    if way.get('bridge'):
        distance = np.r_[0.,np.linalg.norm(np.diff(xy,axis=0),axis=1).cumsum()]
        h = np.interp(distance,[0,distance[-1]],[h[0],h[-1]])
    h = city.shore.heights(way,xy,h)
    if way.g.distance(city.mainline) > 5:
        return h
    d,_,y = project_rail(city.routes[0],xy)
    e,_,z = project_rail(city.routes[1],xy)
    target = np.where(d<=e,y,z)
    return h + (target-h)*smooth((1.6-np.minimum(d,e))/.85)


def crossings(routes, spans):
    """Mark the wing and check rails at physical head intersections.

    A pair of intersecting track axes has four such points. A turnout
    normally has one. Shared toes and grade-separated lines have none.
    """
    heads = []
    for r in routes:
        ix = np.arange(len(r.xy))
        t = unit(r.xy[np.minimum(ix+2,len(ix)-1)]-r.xy[np.maximum(ix-2,0)])
        for sign in (-1,1):
            xy = r.xy+t[:,::-1]*[-sign*.534,sign*.534]
            heads.append((sh.LineString(xy), r.h))
    for _, rows in spans:
        for i, sign in enumerate((-1,1)):
            xy = rows[:,[0,2]]+rows[:,[4,3]]*[-sign*.534,sign*.534]
            heads.append((sh.LineString(xy), rows[:,5+i]))
    tree = sh.STRtree([g for g,_ in heads])
    stations = [np.r_[0,np.cumsum(np.linalg.norm(np.diff(g.coords,axis=0),axis=1))]
                for g,_ in heads]
    first = len(routes)*2
    for i in range(first,len(heads)):
        g,y = heads[i]
        for j in tree.query(g):
            if j >= i:
                continue
            h,z = heads[j]
            for p in parts(g.intersection(h)):
                if p.geom_type != 'Point':
                    continue
                a,b = g.project(p),h.project(p)
                if min(a,g.length-a,b,h.length-b)<.002:
                    continue
                # Numerical overlaps at shallow shared toes are not frogs.
                def direction(line, d):
                    return unit(np.diff(sh.get_coordinates(sh.line_interpolate_point(
                        line,[max(0,d-.25),d+.25])),axis=0)[0])
                if abs(direction(g,a) @ direction(h,b)) > .998:
                    continue
                if abs(np.interp(a,stations[i],y)-np.interp(b,stations[j],z)) > .08:
                    continue
                for index,d in ((i,a),(j,b)):
                    if index < first:
                        continue
                    rows = spans[(index-first)//2][1]
                    k = 8+index%2
                    rows[:,k] = np.maximum(rows[:,k],smooth((1.24-abs(stations[index]-d))/.48))


def local_lines(city):
    network = read(CACHE/'rails/network.json')
    diagnostics = read(CACHE/'rails/diagnostics.json')
    if diagnostics['osm_sha256'] != network['sha256']:
        raise ValueError('Run sources/rails/match.py after refreshing the rail network')
    used = occupation(city.routes,network,read(CACHE/'rails/walks.json'))
    spans = []
    lines = defaultdict(list)
    for way,coords,left,right in branches(city,used,network):
        xy,t,blade = sample(city,coords,left,right)
        normal = np.column_stack((-t[:,1],t[:,0]))*.534
        h = levels(city,way,xy)
        low,high = [levels(city,way,xy+sign*normal) for sign in (-1,1)]
        rows = np.column_stack((xy[:,0],h,xy[:,1],t,low,high,blade)).round(5)
        spans.append((way, np.pad(rows,((0,0),(0,2)))))
    crossings(city.routes, spans)
    for way,rows in spans:
        xy = rows[:,[0,2]]
        cells = np.floor((xy[1:]+xy[:-1])/(2*T))
        start = 0
        for stop in np.r_[np.flatnonzero(np.any(np.diff(cells,axis=0),axis=1))+1,len(cells)]:
            lines[tile_key(*((xy[start]+xy[start+1])*.5))].append([way.id,rows[start:stop+1].round(5).tolist()])
            start = stop
    return lines
