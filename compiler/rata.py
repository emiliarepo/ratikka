"""OSM heavy rail through Pasila and surveyed multi-level crossings."""
import numpy as np
import shapely as sh
from shapely.ops import substring
from scipy.spatial import cKDTree

from . import yard, pasilansilta as ps
from .landings import Patch, ease

# Median municipal raster along the running lines, plus rail above aggregate.
# Interpolate across structures instead of following their street/roof returns.
DIST = [590, 825, 900, 1050, 1200, 1300, 1600, 1800, 2000, 2250,
        2450, 2650, 2800, 2950, 3050, 3240, 3450]
HEAD = [3.55, 3.55, 3.68, 4.35, 5.19, 5.99, 9.05, 11.16, 12.85, 14.94,
        16.98, 18.99, 20.60, 22.13, 22.78, 23.33, 24.12]
LIMIT = -3480
# Rail viaduct footprints, lower street centres, street skew and fitted grade.
SPANS = [('w205152112', -519, -1729, -.28, 3.04),
         ('w205152114', -690, -2581, -.28, 9.14),
         ('w581960522', -690, -2581, -.28, 9.14)]


def height(x, z, depot=False):
    h = np.interp(-z, DIST, HEAD)
    v = (x+700)*ps.S+(z+3133)*ps.C
    # Match the tops of the rail meshes, 232 mm above the Pasila datum.
    t = np.clip(np.minimum(115-v,v+153)/55,0,1)
    h += (23.032-.003*v-h)*t
    if depot:
        d = np.interp(-z, [2380,2420,2545,2630,2820,3000],
                      [16.28,16.47,15.92,15.50,15.64,15.75])
        h = np.where(z < -2380, d, h)
    return h


def regions():
    # Cut on the two oblique station sections, not constant world z.
    south = sh.Polygon([yard.frame(u,v) for u,v in
                        [(-950,-500),(150,-500),(150,-3500),(-950,-3500)]])
    edge = sh.Polygon(ps.world([[-1000,60],[1000,60],[1000,3400],[-1000,3400]]))
    north = sh.Polygon(ps.world([[-300,-98],[300,-98],[300,-500],[-300,-500]]))
    return south.intersection(edge.union(north)).intersection(sh.box(-880,LIMIT,-160,-500))


def trace(ways):
    area = regions()
    for f in ways.near(area):
        if f.get('railway') != 'rail':
            continue
        depot = f.get('service')=='yard'
        for part in sh.get_parts(f.g.intersection(area)):
            if part.length < .01:
                continue
            pts = np.array(sh.segmentize(part, 24).coords)
            if pts[0,1] < pts[-1,1]:
                pts = pts[::-1]
            x,z = pts.T
            h = height(x,z,depot)
            yield dict(id=f.id, depot=depot, points=np.column_stack((x,h,z)).round(3).tolist())


def grade(land, lines):
    # Work in short slabs to keep the nearest-track query local. Leave dry
    # approaches outside the cess intact, including the two station patches.
    def samples_xzy(line):
        track = sh.LineString(np.array(line['points'])[:,[0,2,1]])
        return np.array(track.segmentize(.75).coords)
    samples = np.concatenate([samples_xzy(f) for f in lines])[:,[0,2,1]]
    tree = cKDTree(samples[:,::2])
    for start in range(LIMIT,-590,120):
        p = samples[(samples[:,2]>=start-8)&(samples[:,2]<start+128)]
        if not len(p):
            continue
        patch = Patch(land,(p[:,0].min()-8,start,p[:,0].max()+8,start+120))
        x,z = patch.x,patch.z
        d,i = tree.query(patch.pts,distance_upper_bound=7)
        target = samples[np.minimum(i,len(samples)-1),1].reshape(x.shape)-.385
        v = (x+700)*ps.S+(z+3133)*ps.C
        keep = (v>=60)|(v<=-98)
        keep &= (x+200)*yard.S+(z+100)*yard.C <= yard.NORTH
        patch.blend(target,keep*ease((6.5-d.reshape(x.shape))/3.5))


def bridges(city):
    for key,cx,cz,slope,road in SPANS:
        rim = np.array(city.ways.by_id[key].g.coords)
        x,z = rim.T
        h = height(x,z,key=='w581960522')-.36
        thickness = .65 if key=='w581960522' else 1.04
        piers = []
        shape = sh.Polygon(rim).buffer(-1.3)
        for offset in (-13.6,14.4):
            for u in np.arange(x.min()+2,x.max(),8.5):
                v = cz+slope*(u-cx)+offset
                if shape.contains(sh.Point(u,v)) and all(w.g.distance(sh.Point(u,v))>2.65
                        for w in city.ways.near(sh.Point(u,v),2.65)
                        if w.get('highway') or w.get('railway')=='tram'):
                    piers.append([u,road,v,height(u,v,key=='w581960522')-.32-thickness])
        yield dict(id=key,points=np.column_stack((x,h,z)).round(3).tolist(),road=road,
                   thickness=thickness,piers=np.round(piers,3).tolist())
    # Clear the two lower streets across both the heavy rail and its banks.
    for _,cx,cz,slope,road in SPANS[:2]:
        patch = Patch(city.land,(cx-69,cz-56,cx+69,cz+56))
        dx = patch.x-cx
        cross = patch.z-cz-slope*dx
        width = 32 if road<5 else 56
        along = ease((width+11-abs(dx))/10)
        patch.blend(road,along*ease((30-abs(cross))/6))


def portals(lines):
    # Keep supports outside the loading gauge, including diverging branches.
    rows = [z for z in range(-636,-3050,-48)
            if all(abs(z-centre)>width for centre,width in
                   [(-1319,17),(-1729,43),(-1975,39),(-2581,48)])]
    for z in sorted([*rows,-1295,-1682,-2017,-2530,-2634],reverse=True):
        if z in (-2028,-2508,-2652):
            continue
        tracks = []
        for f in lines:
            p = f['points']
            if p[0][2]>=z>p[-1][2] and not (f['depot'] and z < -2420):
                tracks.append(yard.on([(a,c) for a,b,c in p],z))
        if not tracks:
            continue
        tracks.sort()
        posts = [tracks[0]-3.4]
        for a,b in zip(tracks,tracks[1:]):
            if b-a>5.25 and b-posts[-1]>14:
                posts.append((a+b)/2)
        posts.append(tracks[-1]+3.4)
        yield dict(z=z,y=round(float(height(tracks[0],z)),3),
                   posts=np.round(posts,3).tolist(),tracks=np.round(tracks,3).tolist())


def tivoli(city):
    # The road and flanking cycle tunnels have separate portal positions.
    axes = [city.ways.by_id[k].g for k in ('w16109649','w26096480','w35869454')]
    road = 7.57
    outline = sh.union_all([a.buffer(3,cap_style='square') for a in axes]).convex_hull
    patch = Patch(city.land,(-620,-2024,-530,-1925))
    d = np.minimum.reduce([patch.distance(a) for a in axes])
    patch.blend(road,ease((6-d)/2))
    rim = np.array(outline.exterior.coords)
    h = height(*rim.T)-.36
    return dict(id='w16109649',points=np.column_stack((rim[:,0],h,rim[:,1])).round(3).tolist(),
                road=road,thickness=.58,axes=[np.round(a.coords,3).tolist() for a in axes])


def switches(lines):
    # A branch may terminate halfway through an unsplit through way. Count
    # incident half-edges rather than relying on OSM way endpoints alone.
    links = {}
    for f in lines:
        for a,b in zip(f['points'],f['points'][1:]):
            for p,q in ((a,b),(b,a)):
                links.setdefault(tuple(p),[]).append(q)
    for p,edges in links.items():
        if len(edges)!=3:
            continue
        vectors = np.array(edges)-p
        lengths = np.linalg.norm(vectors[:,::2],axis=1)
        if min(lengths)<.01:
            continue
        unit = vectors/lengths[:,None]
        toe = np.argmin(np.sum(unit[:,::2]@unit[:,::2].T,axis=1))
        yield [*p,*np.round(-unit[toe],5)]


def platforms(city):
    # The southern pieces end at the same Pasila section as the tracks.
    for i,group in enumerate(ps.ISLANDS):
        ids = [*group[:2],483067573-2*i,483067574-2*i]
        if 0<i<4:
            ids.extend([483390435+2*i,483390436+2*i])
        keys = ['w'+str(k) for k in ids]
        areas = [sh.Polygon(city.ways.by_id[k].g) for k in keys]
        for poly in sh.get_parts(sh.union_all(areas).intersection(regions())):
            if poly.area < .5:
                continue
            x,z = np.array(poly.exterior.coords).T
            h = height(x,z)+.528
            yield dict(ids=keys,points=np.column_stack((x,h,z)).round(3).tolist())


def intermediate(ways, land, pair):
    """Fit a common railway bed from both banks under a pair of road beams."""
    from .crossings import grade as deck_grade, traversable, vector
    from .layout import main_surface

    area = pair[0].poly.union(pair[1].poly)
    # Include split spans whose end falls just outside the upper outline.
    nearby = ways.near(area, 20)
    rails = [w for w in nearby if w.get('railway') == 'rail']
    bridges = [w for w in rails if w.get('layer') == '1' and traversable(w)]
    runs = list(sh.get_parts(sh.line_merge(sh.MultiLineString([w.g for w in bridges]))))
    if len(runs) < 2 or not all(g.intersects(area) for g in runs):
        return
    u = vector(runs[0])
    v = np.array([-u[1], u[0]])
    roads = sh.union_all([w.g for w in nearby
                          if w.get('highway') in ('secondary', 'tertiary')
                          and w.get('layer', '0') == '0' and main_surface(w)])
    tracks, banks, lower = [], [], []
    for run in runs:
        crossing = run.intersection(roads)
        if crossing.geom_type != 'Point' or crossing.is_empty or abs(vector(run)@u) < .99:
            return
        lower.append(land.at(crossing.x, crossing.y))
        # MML follows the street through the gap and rounds off the banks.
        # Sample 12–14 m back along connected track, past that transition.
        approaches = []
        for tip in run.boundary.geoms:
            links = [w.g for w in rails if main_surface(w) and w.g.boundary.intersects(tip)]
            if len(links) != 1 or links[0].length < 14:
                return
            line = links[0] if links[0].coords[0] == tip.coords[0] else sh.reverse(links[0])
            approaches.append(substring(line, 0, 14))
        path = sh.line_merge(sh.MultiLineString([*approaches, run]))
        if path.geom_type != 'LineString':
            return
        if (np.array(path.coords[-1])-path.coords[0])@u < 0:
            path = sh.reverse(path)
        coords = sh.get_coordinates(path)
        if np.ptp(coords@v) > 1 or np.any(np.diff(coords@u) <= 0):
            return
        samples = sh.get_coordinates(sh.line_interpolate_point(path, [0,1,2,-1,-2,path.length]))
        banks.append(np.median(land.height(samples).reshape(2,3), axis=1))
        tracks.append((next(w.id for w in bridges if run.covers(w.g)), path))

    xy = sh.get_coordinates([path for _,path in tracks])
    a,b = (xy@u).min(), (xy@u).max()
    left,right = (xy@v).min()-3, (xy@v).max()+3
    h0,h1 = np.median(banks,axis=0)
    if (not np.isfinite(banks).all() or not np.isfinite(lower).all()
            or right-left > 40 or np.max(abs(np.array(banks)-[h0,h1])) > .8
            or abs(h1-h0) > .02*(b-a) or min(h0,h1)-max(lower) < 5.5
            or min(deck_grade(p.axis,xy).min() for p in pair)-max(h0,h1) < 7):
        return

    def points(coords, offset):
        y = h0+(coords@u-a)*(h1-h0)/(b-a)+offset
        return np.column_stack((coords[:,0],y,coords[:,1])).round(3).tolist()

    # Match the existing mainline ballast and slab offsets. Keep the terrain
    # and pedestrian blockers at street level entirely independent of this span.
    rim = np.array([[a,left],[b,left],[b,right],[a,right],[a,left]]) @ np.array([u,v])
    span = dict(id=tracks[0][0], points=points(rim,.385-.36), direction=u.tolist(),
                road=min(lower), thickness=1.04)
    lines = [dict(id=key,points=points(sh.get_coordinates(path),.385)) for key,path in tracks]
    return span, lines


def prepare(city):
    city.rata,city.rata_blocks,city.rata_outline = None,[],None
    if not getattr(city,'pasila',None):
        return
    lines = list(trace(city.ways))
    grade(city.land,lines)
    spans = [*bridges(city),tivoli(city)]
    footprint = sh.union_all([sh.LineString(np.array(f['points'])[:,::2]).buffer(
        2.15,quad_segs=2) for f in lines])
    # Ground blocking must never close a lower road or a tunnel.
    holes = [sh.Polygon(np.array(s['points'])[:,::2]).buffer(4) for s in spans]
    for key in ('w16109649','w26096480','w35869454','w426790102','w426790106','w28857338'):
        holes.append(city.ways.by_id[key].g.buffer(6))
    city.rata_outline = footprint.difference(sh.union_all(holes))
    city.rata_blocks = list(sh.get_parts(city.rata_outline))
    islands = list(platforms(city))
    patch = Patch(city.land,(-809,-3480,-631,-3210))
    v = (patch.x+700)*ps.S+(patch.z+3133)*ps.C
    for island in islands:
        shape = sh.Polygon(np.array(island['points'])[:,::2])
        distance = patch.distance(shape)
        patch.blend(height(patch.x,patch.z)-.385,(v<=-98)*ease((4-distance)/2))
    city.rata_blocks.extend(sh.Point(x,z).buffer(.64) for span in spans
                            for x,_,z,_ in span.get('piers',[]))
    foot = np.array(city.ways.by_id['w122872053'].g.coords)
    deck = np.column_stack((foot[:,0],np.interp(foot[:,0],[-457.097,-385.456],
                                               [14.86,15.57]),foot[:,1]))
    beams = getattr(city.land, 'dry_bridges', [])
    for pair in zip(beams[::2], beams[1::2]):
        model = intermediate(city.ways, city.land, pair)
        if model:
            span, tracks = model
            spans.append(span)
            lines.extend(tracks)
    city.rata = dict(lines=lines,spans=spans,portals=list(portals(lines)),
                     points=list(switches(lines)),islands=islands,
                     footbridge=deck.round(3).tolist())
    return city.rata
