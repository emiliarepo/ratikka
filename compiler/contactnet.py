"""Physical wire ownership and support scheduling for the additional corridors."""
import numpy as np
from scipy.spatial import cKDTree
import shapely as sh
from shapely.ops import substring

from .geo import ROOT, read


class Track:
    def __init__(self, route):
        self.p = np.asarray(route['points'])
        self.xy = self.p[:, [0, 2]]
        self.length = route['length']
        self.step = self.length/(len(self.p)-1)
        self.delta = np.diff(self.xy, axis=0)
        self.unit = self.delta/np.maximum(np.linalg.norm(self.delta, axis=1)[:, None], 1e-8)
        self.mid = (self.xy[1:]+self.xy[:-1])/2
        self.tree = cKDTree(self.mid)
        self.axis = sh.LineString(self.xy)
        self.shared = []
        self.sites = []

    def at(self, s):
        t = np.clip(s/self.step, 0, len(self.delta))
        i = min(int(t), len(self.delta)-1)
        return self.p[i]+(self.p[i+1]-self.p[i])*(t-i), self.unit[i]

    def owns(self, s):
        return not any(a <= s <= b for a,b,*_ in self.shared)


def partition(tracks):
    """Match metre segments to an earlier physical owner, in either direction."""
    prior = {}
    for key, track in tracks.items():
        free = np.ones(len(track.mid), dtype=bool)
        for name, owner in prior.items():
            _, i = owner.tree.query(track.mid)
            tangent = owner.unit[i]
            offset = track.mid-owner.xy[i]
            along = (offset*tangent).sum(axis=1)
            u = np.clip(along/np.maximum(np.linalg.norm(owner.delta[i], axis=1), 1e-8), 0, 1)
            error = np.linalg.norm(offset-owner.delta[i]*u[:, None], axis=1)
            y = owner.p[i,1]*(1-u)+owner.p[i+1,1]*u
            dy = abs(y-(track.p[1:,1]+track.p[:-1,1])/2)
            dot = (track.unit*tangent).sum(axis=1)
            match = free & (error < .12) & (dy < .35) & (abs(dot) > .997)
            pos = (i+u)*owner.step
            for a,b,*_ in owner.shared:
                match &= (pos<a) | (pos>b)
            indices = np.flatnonzero(match)
            if not len(indices):
                continue
            cuts = np.flatnonzero((np.diff(indices)>1) | (abs(np.diff(pos[indices]))>1.5))+1
            for group in np.split(indices,cuts):
                lo,hi = group[0],group[-1]
                start = pos[lo]-np.sign(dot[lo])*track.step/2
                end = pos[hi]+np.sign(dot[hi])*track.step/2
                track.shared.append([float(lo*track.step), float((hi+1)*track.step), name,
                                     float(np.clip(start,0,owner.length)), float(np.clip(end,0,owner.length))])
            free[match] = False
        track.shared.sort()
        connect_turns(track.shared,prior)
        prior[key] = track


def connect_turns(runs,prior):
    # A third service may cross a handoff between two copies of a loop.
    # Their fractional station samples put the switch at slightly different
    # chainages. Anchor both sides to the earlier physical wire joint.
    for left,right in zip(runs,runs[1:]):
        if left[1]!=right[0]:continue
        for before,j,after,k in ((left,4,right,3),(right,3,left,4)):
            for a,b,name,c,d in prior[after[2]].shared:
                if name!=before[2]:continue
                for joint,other in ((a,c),(b,d)):
                    if abs(after[k]-joint)<.1 and abs(before[j]-other)<.1:
                        after[k],before[j]=joint,other


def exclusions(routes):
    """Use matched x/z controls, independent of terminal extensions and direction."""
    areas = []
    axes = {k:sh.LineString(np.asarray(r['points'])[:, [0,2]]) for k,r in routes.items()}
    for source in ('13', '11-south'):
        for feature in read(ROOT/f'compiler/overrides/{source}.json')['features']:
            for key, points in feature['routes'].items():
                if key not in routes:
                    continue
                xy = [(x,z) for _,x,z in points]
                axis = axes[key]
                start,end = sh.Point(xy[0]),sh.Point(xy[-1])
                shape = start if len(xy)==1 else substring(axis,axis.project(start),axis.project(end))
                areas.append((feature['name'], shape.buffer(12)))
    return areas


def network(paths, clearance, legacy):
    routes = paths['routes']
    tracks = {k:Track(routes[k]) for k in ('12-0','12-1','13-0','13-1','11-0','11-1','2-0','2-1','3-0','3-1') if k in routes}
    partition(tracks)
    rows = []
    bases = [p for r in legacy for p in r['bases']]
    for key,field in [('12-0','s'),('12-1','reverse')]:
        tracks[key].sites = [r[field] for r in legacy if r[field] is not None]

    def paired(key, s):
        track = tracks[key]
        (x,y,z), (tx,tz) = track.at(s)
        n = np.array([-tz,tx])
        origin = np.array([x,z])
        contacts = [[key,s]]
        dx = 0
        if key.endswith('-0'):
            other = key[:-1]+'1'
            back = tracks[other]
            cross = sh.LineString([origin-n*11,origin+n*11])
            hits = [p for p in sh.get_parts(cross.intersection(back.axis)) if p.geom_type=='Point']
            for p in sorted(hits,key=lambda p:p.distance(sh.Point(origin))):
                t = back.axis.project(p)/back.axis.length*back.length
                q,d = back.at(t)
                if (back.owns(t) and abs(y-q[1])<.6 and d@[tx,tz]<-.92
                        and p.distance(sh.Point(origin))>1 and all(abs(t-u)>12 for u in back.sites)):
                    dx = float((np.array(p.coords[0])-origin)@n)
                    contacts.append([other,t])
                    break
        return origin,n,y,contacts,dx

    def place(key, s, nominal):
        origin,n,y,contacts,dx = paired(key,s)
        row = dict(id=f'{key}@{nominal:.3f}', contacts=contacts, bases=[])
        if clearance.structures.query(sh.Point(origin),predicate='intersects').size:
            return dict(row, suspended=True)

        def base(offset):
            x,z = np.round(origin+n*offset,4)
            conflict,h = clearance.check(s,x,z,y,key)
            if not conflict and all((x-a)**2+(z-b)**2>9 for a,_,b in bases):
                return [float(x),round(h,4),float(z)]

        if 3.12<abs(dx)<7.4:
            pole = base(dx/2)
            if pole:
                return dict(row,bases=[pole],median=True)
        sides = []
        for sign in (-1,1):
            for d in np.arange(2.25,22,.25):
                pole = base(sign*(max(0,sign*dx)+d))
                if pole:
                    sides.append((d+abs(dx),pole))
                    break
        if sides:
            reach,closest = min(sides)
            if len(sides)==2 and reach>7:
                row['bases'] = [p for _,p in sides]
            elif reach<=9:
                row['bases'] = [closest]
        return row

    for key, track in tracks.items():
        if key.startswith('12-'):
            continue
        for a,b,name,c,d in track.shared:
            for t in tracks[name].sites:
                if min(c,d)<=t<=max(c,d) and c!=d:
                    track.sites.append(a+(b-a)*(t-c)/(d-c))
        fixed = sorted([0,*track.sites,track.length])
        for a,b in zip(fixed,fixed[1:]):
            if b-a<=51:
                continue
            count = int(np.ceil((b-a)/35))
            for nominal in np.linspace(a,b,count+1)[1:-1]:
                options = [nominal+delta for delta in (0,-2,2,-4,4,-6,6,-8,8)
                           if track.owns(nominal+delta)]
                # An inherited site can be almost a full span before the
                # divergence. Start the new arm just outside the shared run.
                if not options:
                    boundaries = [edge for lo,hi,*_ in track.shared for edge in (lo-.25,hi+.25)
                                  if a<edge<b and track.owns(edge)
                                  and all(abs(edge-t)>8 for t in track.sites)]
                    if not boundaries:
                        continue
                    options = [min(boundaries,key=lambda edge:abs(edge-nominal))]
                fallback = None
                for s in options:
                    row = place(key,float(s),nominal)
                    if row['bases'] or row.get('suspended'):
                        break
                    fallback = fallback or row
                else:
                    row = fallback
                rows.append(row)
                bases.extend(row['bases'])
                for name,t in row['contacts']:
                    tracks[name].sites.append(t)
        gap = max(np.diff(sorted([0,*track.sites,track.length])))
        if gap>52:
            raise ValueError(f'Unsupported contact on {key}: {gap:.2f} m')
    return dict(shared={k:t.shared for k,t in tracks.items()},rows=rows)
