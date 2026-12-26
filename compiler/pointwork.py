"""Compile the complement of the matched walks, including the switch toes."""
from collections import defaultdict
from itertools import groupby
from typing import NamedTuple

import numpy as np
from scipy.interpolate import CubicHermiteSpline
import shapely as sh
from shapely.ops import substring

from .geo import BOUND, CACHE, LINES, T, X0, Z0, parts, read, xz
from .height_owners import TRACK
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
        land.put((z[mask]-Z0,x[mask]-X0),grade[mask]-.035)


def clear_chords(land, xy, y, corridor=None):
    """Lower protruding terrain at the extrema of each rail/triangle gap.

    The gap is affine between crossings of x, z and x+z grid lines.
    Both terrain LODs have integer edges, so a single partition suffices.
    """
    starts, ends = xy[:-1], xy[1:]
    probes = [np.column_stack((xy,y))]
    for a,b in zip((*starts.T,starts.sum(1)), (*ends.T,ends.sum(1))):
        lo,hi = np.minimum(a,b),np.maximum(a,b)
        for offset in range(1,int(np.ceil((hi-lo).max()))+1):
            edge = np.floor(lo)+offset
            take = edge<hi
            t = (edge[take]-a[take])/(b[take]-a[take])
            probes.append(np.column_stack((starts[take]+t[:,None]*(ends-starts)[take],
                                           y[:-1][take]+t*np.diff(y)[take])))
    x,z,h = np.concatenate(probes).T
    if corridor is not None:
        # A long branch can run far beyond the playable junction.
        near = corridor.query(np.column_stack((x,z)),distance_upper_bound=13)[0]<13
        x,z,h = x[near],z[near],h[near]
    for step in (1,2):
        u,v = (x-X0)/step,(z-Z0)/step
        i,j = u.astype(int),v.astype(int)
        a,b = u-i,v-j
        corners = [(0,0,np.maximum(0,1-a-b)),(1,1,np.maximum(0,a+b-1)),
                   (1,0,np.minimum(a,1-b)),(0,1,np.minimum(1-a,b))]
        ground = sum(w*land.h[(j+dz)*step,(i+dx)*step] for dx,dz,w in corners)
        # Allow for centimetre packing and the rounded render coordinates.
        hit = ground>h-.015
        if not hit.any():
            continue
        # Minimum squared displacement on the affected triangle. Take
        # the deepest requested cut at vertices shared by several probes.
        cut = (ground[hit]-h[hit]+.025)/sum(w[hit]**2 for _,_,w in corners)
        edits = []
        for dx,dz,w in corners:
            index = ((j[hit]+dz)*step,(i[hit]+dx)*step)
            edits.append((index,land.h[index]-w[hit]*cut))
        for index,value in edits:
            # Several probes can cut one vertex. The deepest cut counts.
            order = np.argsort(-value,kind='stable')
            rows,cols = (q[order] for q in index)
            land.put((rows,cols),np.minimum(land.h[rows,cols],value[order]))


def occupation(routes, network, walks):
    """Intervals in original way metres, including the terminal overruns."""
    ways = {w['id']: w for w in network['ways']}
    used = defaultdict(list)
    for route in routes:
        walk = walks[route.key]
        # The incoming edge owns each walk record. The first point belongs
        # to both groups at a change of way. See compiler/sources/rails/match.py.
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
    if '13-1' in {r.key for r in routes}:
        from .nihti import _tracks, ENTRY, LOOP, EXIT
        tracks=_tracks()
        end=next(r for r in routes if r.key=='13-1')
        # Only the connector is extra. Account for the continuing stock rail
        # on each side so we never paint a second set of rails underneath.
        for ref in (ENTRY, LOOP):
            used['w'+str(ref)].append((0.,tracks[ref].length))
        way=sh.LineString(xz(tracks[EXIT].coords))
        used['w'+str(EXIT)].append((0.,way.project(sh.Point(end.xy[-1]))))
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
    return np.linalg.norm(q[k]-p), q[k], unit((1-t)*tangents[0]+t*tangents[1]), j+t


def sample(city, coords, left, right, secondary=None, ties=None):
    delta = np.diff(coords, axis=0)
    s = np.r_[0.,np.linalg.norm(delta,axis=1).cumsum()]
    v = unit(delta)
    tangents = np.vstack((v[0],unit(v[1:]+v[:-1]),v[-1]))
    blades = []
    for i, joint, direction in [(0,left,1),(-1,right,-1)]:
        arms = joint.arms
        t = shared_tangent(direction*tangents[i],arms)*direction
        if joint.running:
            candidates = []
            for r in city.routes:
                distance,p,axis,index = contact(r,coords[i])
                if secondary and any(lo <= index*r.station[1] <= hi for lo,hi in secondary[r.key]):
                    continue
                candidates.append((distance,p,axis,r,index))
            distance,p,axis,owner,index = min(candidates,key=lambda c:c[0])
            if distance > .35:
                raise ValueError(f'Unmatched rail contact {coords[i]} ({distance:.3f} m)')
            coords[i] = p
            # At diamonds only the point is shared, not the bearing.
            if len(arms) < 4 and abs(axis @ t) > .85:
                t = axis if axis @ t > 0 else -axis
                if ties is not None:
                    # Each head interpolates the same two stock rail heights.
                    # A second service can be closer but draw no steel here.
                    j = min(int(index),len(owner.h)-2)
                    ties[i] = owner.h[j]+(index-j)*(owner.h[j+1]-owner.h[j])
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


def levels(city, way, xy, secondary):
    """Each rail follows its own road crossfall. Bind to running grade on decks."""
    from .crossings import grade
    from .vallila import HAME
    deck = city.shore.by_way.get(way.id)
    if deck and deck.id == HAME:
        # Never project the upper tracks onto the valley floor.
        return grade(deck.p['axis'],xy)+.035
    h = city.land.height(xy)+.035
    if way.get('bridge') or way.id == 'w729373321':
        distance = np.r_[0.,np.linalg.norm(np.diff(xy,axis=0),axis=1).cumsum()]
        h = np.interp(distance,[0,distance[-1]],[h[0],h[-1]])
    h = city.shore.heights(way,xy,h)
    if way.id == 'w729373321' and hasattr(city.land,'pasila_rows'):
        # The eastern turnout is on the slab, above the bicycle underpass.
        # Follow the road crown into the switch and tie to the street end.
        from .pasilansilta import local
        rows = city.land.pasila_rows
        u = local(xy)[:,0]
        slab = np.interp(u,rows[:,0],rows[:,19])+.035
        h = slab+(h[0]-slab[0])*smooth(1-distance/3)
    if way.id in ('w17101264','w327279465','w327275891','w28557302'):
        deck = city.crossings.by_id.get(HAME)
        if deck:
            # The abutment terrain has a 20 mm recess below deck level.
            end = min((xy[0],xy[-1]),key=lambda p: deck.g.distance(sh.Point(p)))
            d = np.linalg.norm(xy-end,axis=1)
            h += (grade(deck.p['axis'],xy)+.035-h)*smooth(1-d/3)
    if way.g.distance(city.mainline) > 5:
        return h
    d=np.full(len(h),np.inf)
    target=h.copy()
    for r in city.routes:
        if way.g.distance(r.line)>5: continue
        e,s,z=project_rail(r,xy)
        hit=e<d
        for lo,hi in secondary[r.key]:
            hit &= (s<lo)|(s>hi)
        target[hit]=z[hit]
        d[hit]=e[hit]
    h += (target-h)*smooth((1.6-d)/.85)
    if way.id in ('w1242064148','w986960991') and '13' in LINES:
        # The Sompasaari curves cross an abrupt raster step between graded
        # streets. Extend each high sample along the rail at 5% maximum
        # fall until it meets the existing bed, preserving both junctions.
        fall = .05*np.r_[0.,np.linalg.norm(np.diff(xy,axis=0),axis=1).cumsum()]
        h = np.maximum.accumulate(h+fall)-fall
        h = np.maximum.accumulate((h-fall)[::-1])[::-1]+fall
    return h


def crossings(routes, spans, city=None):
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
    if city is not None:
        from scipy.spatial import cKDTree
        corridor = cKDTree(np.concatenate([r.xy for r in routes]))
        with city.land.writing('rail_crossings',TRACK):
            for index,(g,y) in enumerate(heads):
                if index < 2*len(routes):
                    clear_chords(city.land,np.asarray(g.coords),y)
                elif sh.dwithin(g,city.mainline,14):
                    clear_chords(city.land,np.asarray(g.coords),y,corridor)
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


def local_lines(city, shared=None):
    network = read(CACHE/'rails/network.json')
    diagnostics = read(CACHE/'rails/diagnostics.json')
    if diagnostics['osm_sha256'] != network['sha256']:
        raise ValueError('Run compiler/sources/rails/match.py after refreshing the rail network')
    used = occupation(city.routes,network,read(CACHE/'rails/walks.json'))
    from .sharing import compile_routes
    secondary = defaultdict(list)
    for span in (shared if shared is not None else compile_routes(city.routes))['spans']:
        knots = span['knots']
        secondary[span['other']].append((knots[0][1],knots[-1][1]))
    spans = []
    lines = defaultdict(list)
    for way,coords,left,right in branches(city,used,network):
        ties = {}
        xy,t,blade = sample(city,coords,left,right,secondary,ties)
        normal = np.column_stack((-t[:,1],t[:,0]))*.534
        h,low,high = [levels(city,way,xy+sign*normal,secondary) for sign in (0,-1,1)]
        for i,height in ties.items():
            h[i] = low[i] = high[i] = height
        rows = np.column_stack((xy[:,0],h,xy[:,1],t,low,high,blade)).round(5)
        spans.append((way, np.pad(rows,((0,0),(0,2)))))
    crossings(city.routes, spans, city)
    for way,rows in spans:
        xy = rows[:,[0,2]]
        cells = np.floor((xy[1:]+xy[:-1])/(2*T))
        start = 0
        for stop in np.r_[np.flatnonzero(np.any(np.diff(cells,axis=0),axis=1))+1,len(cells)]:
            lines[tile_key(*((xy[start]+xy[start+1])*.5))].append([way.id,rows[start:stop+1].round(5).tolist()])
            start = stop
    return lines
