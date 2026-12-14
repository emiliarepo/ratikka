"""Continuous horizontal and vertical alignment shared by all city layers."""
import numpy as np
import shapely as sh
from scipy.interpolate import PchipInterpolator
from scipy.ndimage import gaussian_filter1d, median_filter
from scipy.spatial import cKDTree
from shapely import LineString, Point
from shapely.ops import substring

from .laiturit import correct
from .geo import SOUTH, FULL
from .speeds import audit, capped
from .geo import CACHE, ROOT, Layer, Feature, along, points_at, read, xz

SETTING = read(ROOT/'compiler/overrides/12.json')


def bounded(heights, limits):
    """Project onto forward and backward grade bounds without moving a whole hill."""
    h = heights.copy()
    for _ in range(2):
        for j in range(len(h)-1):
            delta = h[j+1]-h[j]
            error = (delta - max(-limits[j],min(delta,limits[j]))) * 0.5
            h[j] += error
            h[j+1] -= error
        for j in reversed(range(len(h)-1)):
            h[j] = max(h[j+1]-limits[j],min(h[j+1]+limits[j],h[j]))
        h = gaussian_filter1d(h,4,mode='nearest')
    return h


def control_points(data, chain, surface, levels):
    h = gaussian_filter1d(median_filter(surface, size=17),11,mode='nearest')
    for section in levels:
        ctrl = np.array(section['points'],dtype=float)
        a,b = ctrl[[0,-1],0]
        s = np.clip(chain,a,b)
        target = PchipInterpolator(*ctrl.T)(s)
        w = np.clip(1.-abs(s-chain)/32,0,1)
        w = w*w*(3.-2*w)
        h = h*(1-w)+target*w
    grade = np.where((chain>=3460)&(chain<=4671),0.0388,0.0495)
    return bounded(h,grade[:-1]*np.diff(data))


class Alignment:
    def __init__(self, key, props, coords, lead):
        self.key = key
        self.props = props
        self.line = sh.remove_repeated_points(LineString(coords),tolerance=.01)
        self.station = np.linspace(0,self.line.length,int(np.ceil(self.line.length))+1)
        self.xy = points_at(self.line,self.station)
        # Keep line and station as the survey datum for calls and turnbacks.
        # Grade, spatial index and vehicle poses use the faired samples.
        if key.split('-')[0] in ('7', '8', '9'):
            from .track_joints import repair
            boundaries = [lead, lead + props['length'], *(lead + t['s'] for t in props['stops'])]
            self.xy = repair(self.station, self.xy, boundaries)
        self.tree = cKDTree(self.xy)
        self.lead = lead
        self.chain = self.station - self.lead
        self.stops = []
        for source in props['stops']:
            x,z = xz([source['x'],source['y']])
            # Use a clipped projection to avoid the other branch at crossings.
            estimate = source['s'] + self.lead
            lo,hi = max(0,estimate-65),min(self.line.length,estimate+65)
            s = substring(self.line,lo,hi).project(Point(x,z))+lo
            off = self.line.interpolate(s).distance(Point(x,z))
            code=source['code']
            side,station=correct(key,code,SETTING['platforms'].get(code,{}).get('side',1),s,lead)
            if SOUTH:
                from . import kolmonen
                side,station=kolmonen.correct(key,code,side,station,lead)
                side,station=kolmonen.shared_12(key,code,side,station,lead)
            if FULL:
                from .central import correct as central_correct
                side,station=central_correct(key,code,side,station,lead)
            # H0853's HSL coordinate lies beyond the platform. Keep its actual
            # lateral error in the audit and use the registered boarding axis.
            if off > (11 if code=='H0853' else 10):
                raise ValueError(f"Unmatched stop {source['code']} ({off:.2f} m)")
            self.stops.append({**source,'x':round(x,3),'z':round(z,3),'s':round(station,3),
                               'offset':round(off,2),'side':side})
            del self.stops[-1]['y']

    def pose(self, s):
        one = np.isscalar(s)
        a = np.atleast_1d(s)
        x,z = [np.interp(a,self.station,u) for u in self.xy.T]
        tx,tz = [np.interp(a,self.station,u) for u in self.tangent.T]
        y = np.interp(a,self.station,self.h)
        r = np.column_stack((x,y,z,tx,tz))
        return r[0] if one else r

    def finish(self):
        delta = np.gradient(self.xy,axis=0)
        self.tangent = delta/np.linalg.norm(delta,axis=1)[:,None]
        self.xyz = np.column_stack((self.xy[:,0],self.h,self.xy[:,1]))
        levels = np.array(SETTING['speed'])
        self.limit = levels[np.maximum(0,np.searchsorted(levels[:,0],self.chain,side='right')-1),1]
        if self.key=='12-1':
            self.limit[self.station > self.line.length-235] = 20

    def export(self):
        return dict(line=self.props['line'], destination=self.props['headsign'],
                    destinationSV=self.props['headsign_sv'], length=round(self.line.length,4),
                    first=self.stops[0]['s'], last=self.stops[-1]['s'], lead=round(self.lead,4),
                    stops=self.stops, points=self.xyz.round(4).tolist(), speed=self.limit.tolist())


def alignments(height,ways):
    service = read(CACHE/'rails/routes.json')['routes']
    a,b = service['12-0'],service['12-1']
    if a['fallback'] or b['fallback']:
        raise ValueError('Line 12 requires both matched rail paths')
    out,back = [LineString(xz(r['points'])) for r in (a,b)]
    for s,x,z in SETTING['anchors']:
        error=out.interpolate(s).distance(Point(x,z))
        if error>6:
            raise ValueError(f'Update manual alignment at {s} m before compiling ({error:.2f} m shift)')

    def tail(ident,point,before):
        road = ways.by_id[ident].g
        s = road.project(Point(point))
        piece = substring(road,max(0,s-48),s) if before else substring(road,s,min(road.length,s+37))
        return list(piece.coords)
    lead = substring(back,back.length-65,back.length)
    end_a = tail('w1115650137',out.coords[-1],False)
    in_b = tail('w1115650138',back.coords[0],True)
    f = Alignment('12-0',a,list(lead.coords)[:-1]+list(out.coords)+end_a[1:],lead.length)
    r = Alignment('12-1',b,in_b[:-1]+list(back.coords),LineString(in_b).length)
    f.h = control_points(f.station,f.chain,height(f.xy),SETTING['levels'])
    # Sample the opposing track by normal projection. Use its own surface on the
    # detached downtown loop and blend back to the shared grade at the throat.
    offset,idx = f.tree.query(r.xy)
    chain = f.chain[idx]
    r.chain = gaussian_filter1d(chain,1.)
    h = gaussian_filter1d(median_filter(height(r.xy),size=17),11,mode='nearest')
    mix = np.clip((17.-offset)/8.,0.,1.)
    # Smooth the transition at the return curve to avoid a point discontinuity.
    transition = gaussian_filter1d(mix,6,mode='nearest')
    shared = gaussian_filter1d(f.h[idx],1.,mode='nearest')
    r.h = bounded(shared*transition+h*(1-transition),.0495*np.diff(r.station))
    evidence = audit((f.key, r.key))
    for path in (f,r):
        path.finish()
        # The return alignment's chain follows the outbound elevation profile.
        path.limit = capped(path.station - path.lead, path.limit, evidence[path.key])
    from .north import extend
    existing=(f, r, *extend(service, (f,r)))
    if not SOUTH:return existing
    from . import kierros,korkeus
    from .north import road_speeds
    circuit=kierros.routes(service)
    korkeus.profiles(circuit, existing, height)
    for r in circuit.values():
        road_speeds(r, existing)
    prior=(*existing,*circuit.values())
    if not FULL:return prior
    from .central import extend
    return (*prior,*extend(service, prior, height))


def bridge_sections(f,r):
    result = []
    for bridge in SETTING['bridges']:
        a,b = bridge['a'],bridge['b']
        s = np.linspace(a,b,int(np.ceil((b-a)/2))+1)+f.lead
        p = f.pose(s)
        d,idx = r.tree.query(p[:,[0,2]])
        if np.max(d)>11:
            raise ValueError(f'Unpaired tracks on {bridge["name"]}')
        normals = np.column_stack((-p[:,4],p[:,3]))
        across = np.sum((r.xy[idx]-p[:,[0,2]])*normals,axis=1)
        width = gaussian_filter1d(across,2.5,mode='nearest')
        c = p[:,[0,2]] + normals*width[:,None]*0.5
        points = np.column_stack((c[:,0],p[:,1],c[:,1],p[:,3:5]))
        result.append(dict(**bridge, points=points.round(4).tolist(),
                           s0=round(s[0],3),s1=round(s[-1],3),
                           r0=round(r.station[idx[-1]],3),r1=round(r.station[idx[0]],3)))
    return result
