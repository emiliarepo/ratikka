"""Line 5 water crossings. See docs/track-evidence.md for sources and grade ties."""
import numpy as np
import shapely as sh
from shapely.affinity import translate

from .crossings import grade, lanes
from .geo import Layer
from .landings import Patch, ease
from .layout import ROAD, PAVE
from .terrain import SEA_LEVEL
from .vallila import frame, span

CRUSELL = 'w205322688'
KANAVA = 'w203854915'
SPANS = (
    (CRUSELL, 'Crusellinsilta', .93, (60823590, 60823588, 28639650, 60823587, 84831510, 84831515)),
    (KANAVA, 'Kanavakatu', .62, (28592528, 28592510, 24336449, 28636765, 28636768)),
)


def _surface(rails, a, u, n, length):
    """Sample both fitted rails in a common station frame, even on the skew ends."""
    rows = []
    for r in rails:
        mask = r.tree.query_ball_point(a+u*length/2, length/2+20)
        s = (r.xy[mask]-a)@u
        i = np.argsort(s)
        rows.append((s[i], ((r.xy[mask]-a)@n)[i], r.h[mask][i]))
    def sample(xy):
        s, t = (xy-a)@u, (xy-a)@n
        (p, h), (q, k) = [(np.interp(s,x,y), np.interp(s,x,z)) for x,y,z in rows]
        return h + (k-h)*np.clip((t-p)/(q-p),0,1) - .035

    # The common analytic axis is used for traffic, auxiliary rails and the
    # land audit. Player contact and walking use the actual triangles.
    t = np.linspace(0,1,160)
    xy = a+u*(length*t[:,None])
    axis = [*a,*u,length,*np.linalg.lstsq(np.stack([1-t,t,4*t*(1-t)],1),sample(xy),rcond=None)[0]]
    for s, lateral, h in rows:
        hit = (s>=0)&(s<=length)
        if hit.sum()<length*.85 or max(abs(grade(axis,a+s[hit,None]*u)+.035-h[hit]))>.115:
            raise ValueError('Recheck line 5 deck fit against the solved grade')
    return axis, sample


def _tower(model, a, u, n, sample, bearing):
    """Box towers lean towards Jätkäsaari. Each shoe sits in a YLRE separator."""
    model.p['towers'] = []
    for side in (-7.15,7.15):
        base = a+bearing*u+side*n
        h = sample(base)
        model.p['supports'].append([base[0],h,base[1],*u,1])
        def tower(y):
            x,z = base-u*np.tan(np.deg2rad(11))*(y-h)
            return [x,y,z]
        ties = []
        for f in np.linspace(.22,1,9):
            y = h+f*(48.3-h)
            for run in (-47,84):
                anchor = base+u*(run*f)
                ties.append([tower(y),[anchor[0],sample(anchor),anchor[1]]])
        model.p['towers'].append(dict(foot=tower(h),top=tower(SEA_LEVEL+49),ties=ties))


def _land(city, model, sample, a, u, n):
    patch = Patch(city.land,model.g.buffer(21).bounds)
    s = (patch.pts-a)@u
    d = patch.distance(model.g).ravel()
    target = sample(patch.pts)-.019
    weight = ease((8-d)/6)
    if model.id == CRUSELL:
        # Keep a continuous low bank along the mapped public path, including
        # both exits. The 1 m lattice rises behind the retaining wall.
        ways = city.ways.by_id
        path = ways['w332398894'].g
        lower = sh.union_all([path]+[ways['w'+str(i)].g for i in
                              (1385615959,1385615960,332398895,332398896)])
        if path.intersection(model.g).length < 23:
            raise ValueError('Recheck Kellosaarenranta underpass')
        dist = patch.distance(lower).ravel()
        apron = ease((6-dist)/3.7)*ease((13-d)/6)
        target += (1.90-target)*apron
        weight = np.maximum(weight,apron)
        # Clear the soffit between the wet edge and the footway.
        points = np.array(path.coords)[[0,-1]]
        edge_s = np.interp((patch.pts-a)@n,(points-a)@n,(points-a)@u)
        under = (s>100)&(s<edge_s+3.45)&(d<1.6)
        target[under] = 1.90
        xy = points+u*2.15
        wall = np.column_stack((xy[:,0],sample(xy)-.04,xy[:,1]))
        model.p['walls'].append([*wall.tolist(),-.4])
        for start, point in zip(wall,xy):
            tip = point+4*u
            model.p['walls'].append([start.tolist(),[tip[0],sample(tip)-.08,tip[1]],-.4])
    patch.blend(target.reshape(patch.h.shape),weight.reshape(patch.h.shape))


def _coping(land, model, sample, a, u, n):
    """Cover the metre lattice transition at the surveyed water boundary."""
    window = model.g.buffer(13)
    # A query can pick up linear shoreline fragments alongside polygons.
    # A mixed collection has no Shapely boundary. Only wet areas own coping.
    wet = land.sea.union(window)
    sea = sh.union_all([part for part in sh.get_parts(wet)
                        if part.geom_type in ('Polygon','MultiPolygon')])
    model.p['coping'] = []
    if sea.is_empty:
        return
    for line in sh.get_parts(sea.boundary.intersection(window)):
        if line.length<4:
            continue
        xy = sh.get_coordinates(line.segmentize(2.2))
        side = 1 if (xy.mean(axis=0)-a)@u<model.get('axis')[4]/2 else -1
        # The local wall runs across the bridge, with a small plan skew.
        # Avoid following the inland returns of the Kellosaarenranta inlet.
        use = abs((xy-a)@n)<21
        xy = xy[use]
        if len(xy)<2:
            continue
        inland = xy-side*u*1.58
        levels = np.maximum(.55,np.median([land.height(xy-side*u*d) for d in (1.6,2.4,3.2)],axis=0))
        if model.id==CRUSELL and side<0:
            levels[:] = 1.90
        top = np.minimum(levels+.025,sample(xy)-.09)
        outer = xy+side*u*.73
        outer[[0,-1]] = inland[[0,-1]]
        row = np.column_stack((outer[:,0],top,outer[:,1],inland))
        model.p['coping'].append(row.round(3).tolist())


def _lanes(city, key, poly, members, a, u, n, length):
    if key==CRUSELL:
        return lanes(poly,city.streets,members)
    # YLRE s48393 ends halfway across the canal. Continue its carriageway
    # to s481782 and keep the two footways open through the landing joints.
    road = city.streets.by_id['s48393']
    v = (sh.get_coordinates(road.g)-a)@n
    if not 11<np.ptp(v)<12:
        raise ValueError('Recheck Kanavakatu carriageway')
    lo,hi = v.min(),v.max()
    b = a+u*(length+1)
    strip = sh.Polygon([a-u+n*lo,b+n*lo,b+n*hi,a-u+n*hi])
    return [(ROAD,road.id,poly.intersection(strip)),
            (PAVE,key,poly.difference(strip))]


def _build(city, rails, key, name, depth, ids):
    ways = city.ways.by_id
    members = [ways['w'+str(i)] for i in ids]
    poly = sh.Polygon(ways[key].g)
    if not poly.is_valid or any(m.get('bridge')!='yes' or
            m.g.intersection(poly.buffer(.5)).length < .9*m.g.length for m in members):
        raise ValueError(f'Recheck mapped bridge members at {key}')
    direction = np.subtract(*np.array(members[0].g.coords)[[-1,0]])
    a,u,n,length = frame(poly,direction)
    # Reach dry grid vertices, allowing for the diagonal water boundary
    # and a two-metre terrain LOD at the end of the upper road.
    before,after = (0,4.0) if key==CRUSELL else (4.8,4.8)
    poly = sh.union_all([poly,translate(poly,*(-before*u)),translate(poly,*(after*u))])
    a,u,n,length = frame(poly,u)
    axis,sample = _surface(rails,a,u,n,length)
    patches = _lanes(city,key,poly,members,a,u,n,length)
    model = span(key,name,poly,axis,depth,patches,members,True,sample)
    if key==CRUSELL:
        bearing = (np.array(members[0].g.coords[-1])-a)@u-92
        _tower(model,a,u,n,sample,bearing)
        if min(sample(a+u*t)-depth-SEA_LEVEL for t in (bearing+41,bearing+51))<5.25:
            raise ValueError('Recheck Crusellinsilta vessel clearance')
    _land(city,model,sample,a,u,n)
    _coping(city.land,model,sample,a,u,n)
    return model


def prepare(city):
    routes = {r.key:r for r in city.routes}
    if '5-0' not in routes:
        return
    models = [_build(city,(routes['5-0'],routes['5-1']),*row) for row in SPANS]
    owned = {k for m in models for k in [m.id,*m.get('members')]}
    def retain(d):
        return d.id not in owned and owned.isdisjoint(d.get('members',()))
    city.crossings = Layer([d for d in city.crossings if retain(d)]+models)
    city.shore.layer = Layer([d for d in city.shore.layer if retain(d)]+models)
    city.shore.by_way.update({k:m for m in models for k in m.get('members')})
    city.land.canals = [d for d in city.land.canals if retain(d)]+models
