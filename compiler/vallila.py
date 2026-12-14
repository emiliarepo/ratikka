"""Vallilanlaakso layered crossings. See docs/vallila.md for sources and ties."""
import numpy as np
import shapely as sh
from shapely.ops import substring

from .crossings import grade, lanes, triangles
from .geo import Feature, Layer
from .landings import Patch, ease
from .layout import TRAM, PAVE, CURB, GRASS
from .terrain import project_rail

HAME = 'w30262108'
PURO = 'w1184171057'
KUMPU = 'w1189565327'


def frame(poly, direction):
    u = np.asarray(direction)/np.linalg.norm(direction)
    n = u[::-1]*(-1, 1)
    xy = np.array(poly.exterior.coords)
    a = u*(xy@u).min()+n*np.mean([(xy@n).min(), (xy@n).max()])
    return a, u, n, np.ptp(xy@u)


def span(key, name, poly, axis, depth, partitions, members, rail, sample=None):
    points = np.array(poly.exterior.segmentize(1.7).coords)
    height = sample or (lambda p: grade(axis, p))
    edge = np.diff(points, axis=0)
    parallel = np.abs(edge@axis[2:4]) > .72*np.linalg.norm(edge, axis=1)
    rim = np.column_stack((points[:,0], height(points), points[:,1],
                           np.r_[parallel if rail else ~parallel, False]))
    faces = []
    for kind, source, shape in partitions:
        # CURB is an overlay without a soffit in the shared renderer.
        values = triangles(shape, axis, sample)
        if values:
            faces.append([PAVE if kind == CURB else kind, source, values])
    return Feature(key, poly, dict(way=key, name=name, source='outline',
        axis=list(axis), depth=depth, outline=list(poly.exterior.coords)[:-1],
        members=[f.id for f in members], faces=faces, meshLevels=True,
        kinds=sorted({f[0] for f in faces}), rim=rim.round(3).tolist(),
        supports=[], walls=[], ties=True))


def wall(deck, left, right, bottom):
    ends = np.array([left, right])
    y = grade(deck.p['axis'], ends)
    deck.p['walls'].append([*np.column_stack((ends[:,0], y, ends[:,1])).tolist(), bottom])


def hame(city, rails):
    ways = city.ways.by_id
    poly = sh.Polygon(ways[HAME].g)
    members = [ways['w'+str(i)] for i in
               (17101260, 28557303, 27285106, 27285107, 17101263, 30135863)]
    a,u,n,length = frame(poly, [-.307, .952])
    axis = [*a,*u,length,9.94,9.76,1.15]
    # The inventory carries Ajorata across both tracks. Reserve the mapped
    # trackway first, then partition the remaining area into YLRE lanes.
    strips = lanes(poly, Layer([]), members[:2])
    rest = strips.pop()[2]
    deck = span(HAME, 'Hämeentien silta', poly, axis, .88,
                strips+lanes(rest, city.streets, members[2:]), members, True)
    deck.p['tramway'] = {}
    for member in members[:2]:
        pts = np.array(member.g.segmentize(1.5).coords)
        delta = np.gradient(pts,axis=0)
        delta /= np.linalg.norm(delta,axis=1)[:,None]
        deck.p['tramway'][member.id] = np.column_stack((
            pts[:,0],grade(axis,pts)+.035,pts[:,1],delta)).round(5).tolist()
    # Transverse suspension at the parapets, clear of the lower streets.
    deck.p['suspension'] = []
    for station in np.linspace(6,length-6,7):
        centre = a+u*station
        cross = sh.LineString([centre-n*25,centre+n*25])
        ends = sh.get_coordinates(poly.intersection(cross))
        attachments = [sh.get_coordinates(f.g.intersection(cross))[0] for f in members[:2]]
        row = np.vstack((ends,attachments))
        deck.p['suspension'].append(np.column_stack((
            row[:,0],grade(axis,row),row[:,1])).round(3).tolist())
    p = Patch(city.land, (859,-3538,978,-3311))
    s = ((p.pts-a)@u).reshape(p.h.shape)
    # Bottom of the road cut, including Hermannin rantatie, Jyrängöntie
    # and the continuation of the valley paths. Match the upper end planes.
    bed = np.interp(s,[0,16,36,51,65,84,124,141,163,187,length],
                    [9.94,9.8,4.2,3.8,3.67,3.3,2.7,2.25,3.2,9.7,9.76])
    d = p.distance(poly)
    landing = ease((15-np.minimum(s,length-s))/6)
    bed += landing*(grade(axis,p.pts).reshape(s.shape)-.02-bed)
    p.blend(bed, ease((9-d)/7))
    follow(p, rails, 3.1, 7)
    for station in (28,55,82,104,132,156,175):
        c = a+station*u
        section = poly.intersection(sh.LineString([c-n*28,c+n*28]))
        for t in (.18,.5,.82):
            q = np.array(section.interpolate(t, normalized=True).coords[0])
            deck.p['supports'].append([q[0],float(grade(axis,q)),q[1],*u,False])
    for station in (17,length-16):
        c = a+station*u
        wall(deck,c-n*13,c+n*13,5.)
    return deck


def follow(p, rails, inner, outer):
    samples = [project_rail(r,p.pts) for r in rails]
    idx = np.argmin([r[0] for r in samples],axis=0)
    d,_,y = np.array(samples)[idx,:,np.arange(len(idx))].T
    p.blend(y.reshape(p.h.shape)-.035,
            ease((outer-d.reshape(p.h.shape))/(outer-inner)))


def tunnel(city, rails):
    ways = city.ways.by_id
    roof = sh.Polygon(ways[KUMPU].g)
    a,u,n,length = frame(roof,[.839,.544])
    # Shoulders cover the transition from vertical box walls to metre DEM.
    # Their ends are flush with the portals, leaving the cut open.
    strip = sh.Polygon([a-6.7*n,a+6.7*n,a+length*u+6.7*n,a+length*u-6.7*n])
    members = [ways['w'+str(i)] for i in (1100919440,1133823517,1133823518,1416333515,1416333516)]
    patches = lanes(strip,Layer([]),members)
    patches[-1] = (GRASS,KUMPU,patches[-1][2])
    axis = [*a,*u,length,15.46,15.38,0.]
    deck = span(KUMPU,'Kumpulantaipaleen ylikäytävä',strip,axis,.43,patches,members,False)
    p = Patch(city.land,(117,-3471,219,-3376))
    s = ((p.pts-a)@u).reshape(p.h.shape)
    t = abs((p.pts-a)@n).reshape(p.h.shape)
    inside = np.minimum(s,length-s)
    upper = grade(axis,p.pts).reshape(p.h.shape)
    p.blend(upper-.025, ease((21-t)/13)*ease((inside+9)/8))
    follow(p,rails,2.65,3.8)
    # End the bank against the back of the lining. Keep the floor level
    # right up to the visible side, including the metre mesh diagonals.
    floor = project_rail(rails[0],p.pts)[2].reshape(p.h.shape)-.035
    p.blend(floor,ease((5.4-t)/.9)*ease((inside+4)/3))
    for side in (-1,1):
        left,right = a+n*side*3.94,a+u*length+n*side*3.94
        wall(deck,left,right,9.)
        # Short returns close the shoulder void at each mouth.
        for end in (left,right):
            wall(deck,end,end+side*n*2.7,9.)
    return deck


def stream(city, rails):
    ways = city.ways.by_id
    poly = sh.Polygon(ways[PURO].g)
    a,u,n,length = frame(poly,[-.894,.447])
    members = [ways['w'+str(i)] for i in (1228630184,1228630186,1228630188,1416333521)]
    def height(xy):
        return project_rail(rails[0],xy)[2]-.035
    axis = [*a,*u,length,*height(np.array([a,a+u*length])),0.]
    axis[-1] = float(height(np.array([a+.5*length*u]))[0]-np.mean(axis[5:7]))
    deck = span(PURO,'Kumpulanpuro',poly,axis,.61,
                lanes(poly,Layer([]),members),members,True,lambda xy:grade(axis,xy))
    # Follow the bend through both banks. This inland stream is well above
    # the sea plane and must not be rasterised into the coastal water mask.
    line = sh.line_merge(sh.union_all([ways[k].g for k in ('w31114161','w31114163')]))
    centre = line.project(poly.centroid)
    channel = substring(line,centre-21,centre+21)
    p = Patch(city.land,(301,-3445,362,-3380))
    dist = p.distance(poly)
    p.blend(height(p.pts).reshape(p.h.shape)-.02,ease((9-dist)/8))
    gap = p.distance(channel)
    reach = np.abs(sh.line_locate_point(line,sh.points(p.pts))-centre).reshape(gap.shape)
    bed = 2.92+np.maximum(0,gap-1.42)*.48
    p.blend(np.minimum(p.h,bed),ease((6.2-gap)/1.8)*ease((21-reach)/7))
    water = channel.buffer(1.38,cap_style='flat')
    city.vallila_blocks.append(water)
    deck.p['brook'] = triangles(water,[*(a-35*u),*u,80,3.55,3.55,0])
    for station in (2.,length-2.):
        c = a+u*station
        ends = sh.get_coordinates(poly.intersection(sh.LineString([c-n*20,c+n*20])))
        wall(deck,ends[0],ends[-1],3.)
    return deck


def deck_heights(land, r, ground):
    """Sample the physical rail deck only where it spans the open channel."""
    deck = getattr(land,'kumpulanpuro',None)
    if deck is None:
        return ground
    hit = sh.intersects_xy(deck.g,*r.xy.T)
    out = ground.copy()
    out[hit] = grade(deck.p['axis'],r.xy[hit])
    return out


def prepare(city):
    rails = [r for r in city.routes if r.key in ('13-0','13-1','11-0','11-1')]
    if not rails:
        return
    rails.sort(key=lambda r:r.key[-1])
    city.vallila_blocks = []
    models = [hame(city,rails),tunnel(city,rails),stream(city,rails)]
    for model in models:
        for a,b,_ in model.get('walls'):
            city.vallila_blocks.append(sh.LineString([a[::2],b[::2]]).buffer(.65))
        for x,_,z,*_ in model.get('supports'):
            city.vallila_blocks.append(sh.Point(x,z).buffer(.9))
    # Upper paths have their own surface. The box floor below is a tram bed.
    floor = sh.Polygon(city.ways.by_id['w1256145389'].g)
    surface = Feature('w1256145389',floor,dict(material=TRAM,priority=20))
    city.surfaces = Layer([f for f in city.surfaces if f.id != surface.id]+[surface])
    city.land.kumpulanpuro = models[-1]
    ids = {m.id for m in models}
    city.crossings = Layer([d for d in city.crossings if d.id not in ids]+models)
    # Limit height inheritance to member ways. Putting upper spans in
    # shore.layer would also lift unrelated lower rails via its 3 m fallback.
    for model in models:
        city.shore.by_way.update(dict.fromkeys(model.get('members'),model))
