"""Vallilanlaakso layered crossings. See docs/track-evidence.md for sources and ties."""
import numpy as np
import shapely as sh
from shapely.ops import substring

from .bridge_stairs import without_rail
from .crossings import grade, lanes, triangles, walkway_width
from .geo import Feature, Layer
from .landings import Patch, ease
from .layout import (TRAM, PAVE, CURB, GRASS, SETT, CYCLE, ASPHALT_CYCLE, ASPHALT_WALK,
                     FLOWERS, municipal)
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


def span(key, name, poly, axis, depth, partitions, members, rail, sample=None, *, overhang=0.):
    points = np.array(poly.exterior.segmentize(1.7).coords)
    height = sample or (lambda p: grade(axis, p))
    edge = np.diff(points, axis=0)
    parallel = np.abs(edge@axis[2:4]) > .72*np.linalg.norm(edge, axis=1)
    rim = np.column_stack((points[:,0], height(points), points[:,1],
                           np.r_[parallel if rail else ~parallel, False]))
    flanks = []
    for hole in poly.interiors:
        xy = sh.get_coordinates(hole.segmentize(1.7))
        side = np.column_stack((xy[:, 0], height(xy), xy[:, 1], np.ones(len(xy)))).round(3).tolist()
        for way in members:
            if way.g.intersects(hole):
                side = without_rail(side, way.g.buffer(walkway_width(way)/2))
        flanks.append(side)
    faces = []
    for kind, source, shape in partitions:
        # CURB is an overlay without a soffit in the shared renderer.
        values = triangles(shape, axis, sample, overhang=overhang)
        if values:
            faces.append([PAVE if kind == CURB else kind, source, values])
    return Feature(key, poly, dict(way=key, name=name, source='outline',
        axis=list(axis), depth=depth, outline=list(poly.exterior.coords)[:-1],
        members=[f.id for f in members], faces=faces, meshLevels=True,
        kinds=sorted({f[0] for f in faces}), rim=rim.round(3).tolist(),
        supports=[], walls=[], ties=True, flanks=flanks))


def wall(deck, left, right, bottom):
    ends = np.array([left, right])
    y = grade(deck.p['axis'], ends)
    deck.p['walls'].append([*np.column_stack((ends[:,0], y, ends[:,1])).tolist(), bottom])


def paths(area, streets, members, ids, grass=False):
    """Continue the YLRE pavements on the slab, preserving their source IDs."""
    result = []
    for key in ids:
        f = streets.by_id.get('s'+str(key))
        if f is None:
            continue
        overlap = area.intersection(f.g)
        if overlap.area > .01:
            result.append((municipal(f), f.id, overlap))
            area = area.difference(f.g)
    for kind, key, shape in lanes(area, streets, members):
        if kind == CYCLE and len(streets):
            kind = ASPHALT_CYCLE
        elif grass and key == 'infill':
            kind = GRASS
        result.append((kind, key, shape))
    return result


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
                strips+paths(rest, city.streets, members[2:],
                             (61256,61257,61258,61259,61517,61518,61519,61520)), members, True)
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
    strip = sh.Polygon([a-6.8*n,a+6.8*n,a+length*u+6.8*n,a+length*u-6.8*n])
    members = [ways['w'+str(i)] for i in (1100919440,1133823517,1133823518,1416333515,1416333516,1416333517,1100919439)]
    patches = paths(strip,city.streets,members,(645440,645441,645445,645672),True)
    axis = [*a,*u,length,15.46,15.38,0.]
    deck = span(KUMPU,'Kumpulantaipaleen ylikäytävä',strip,axis,.43,patches,members,False)
    p = Patch(city.land,(85,-3471,276,-3360))
    s = ((p.pts-a)@u).reshape(p.h.shape)
    t = abs((p.pts-a)@n).reshape(p.h.shape)
    inside = np.minimum(s,length-s)
    upper = grade(axis,p.pts).reshape(p.h.shape)
    p.blend(upper-.025, ease((21-t)/13)*ease((inside+9)/8))
    # The 2021 DTM predates the new approaches. Carry the crossing grade
    # onto each branch before falling back to the park. The two parallel
    # pavements share a cross-section, including the intervening kerb.
    main = sh.union_all([ways[k].g for k in ('w1100919439','w1100919440','w1416333515')])
    branch = sh.union_all([ways[k].g for k in ('w1100919448','w1133823517','w1133823518')])
    verge = np.minimum(p.distance(main),p.distance(branch))
    profile = np.interp(p.x,[105,116,124,134,144,167,184,190,228,243,259],
                        [18.8,17.65,16.75,15.92,15.46,15.42,15.38,15.05,11.67,10.48,9.43])
    profile += ease((p.z+3410)/30)*(15.22-profile)*ease((p.x-135)/22)
    tie = ease((p.x-106)/14)*ease((263-p.x)/19)*ease((-3374-p.z)/12)
    p.blend(profile-.025,tie*ease((16-verge)/12))
    follow(p,rails,2.65,3.8)
    # The longest metre-grid diagonal projects 1.383 m onto n. Keep a
    # full diagonal either side of the terrain step behind the lining:
    # 3.94 + 1.383 < 5.33 and 5.37 + 1.383 < 6.80.
    floor = project_rail(rails[0],p.pts)[2].reshape(p.h.shape)-.035
    p.blend(floor,ease((5.37-t)/.04)*ease((inside+6)/5))
    # Flare the mouth along the cut. The path side holds the higher bank
    # longer. Keep a full grid diagonal of bed behind each sloping return.
    beyond = np.maximum(0,-inside)
    wing = 3.94+.155*beyond
    p.blend(floor,ease((wing+1.43-t)/.09)*ease(-inside/1.5)*ease((16-beyond)/5))
    deck.p['wings'] = []
    for side in (-1,1):
        left,right = a+n*side*3.94,a+u*length+n*side*3.94
        wall(deck,left,right,9.)
        # Short returns close the shoulder void at each mouth.
        for end,sign in ((left,-1),(right,1)):
            wall(deck,end,end+side*n*2.86,9.)
            reach = 13. if side != sign else 7.5
            toe = end+reach*(sign*u+.155*side*n)
            top = float(grade(axis,end))-.18
            low = float(project_rail(rails[0],toe[None,:])[2][0])+.38
            deck.p['wings'].append([[end[0],top,end[1]],[toe[0],low,toe[1]],side*sign])
            city.vallila_blocks.append(sh.LineString([end,toe]).buffer(.52))
    return deck


def stream_landings(streets, deck):
    """Keep the surveyed paths beyond the Kumpulanpuro bridge bearings."""
    # The road inventory labels these entire polygons as bridge surfaces.
    # Their west ends continue over dry land for another two metres. Feed
    # that strip into the same raster as the approaches, with one guarded
    # texel below the deck so a diagonal seam never exposes the grass base.
    inside = deck.g.buffer(-.4)
    for code, material in ((644858, CYCLE), (644866, ASPHALT_WALK),
                           (644898, SETT), (644693, SETT)):
        source = streets.by_id.get('s'+str(code))
        if source is None or not source.g.intersects(deck.g):
            continue
        shape = source.g.difference(inside)
        if not shape.is_empty:
            yield Feature(source.id+'-landing',shape,
                          dict(material=material,priority=17,path=True))


def stream_lanes(area, streets, members):
    """Continue the measured east approach across the first half metre of deck."""
    # The named bridge polygons begin slightly inside the outline. OSM's
    # centreline fallback there would narrow the four-metre cycle lane and
    # insert grey triangles across both edges. Each point has one top face.
    for code, material in ((644851, CYCLE), (644896, SETT), (644864, PAVE)):
        source = streets.by_id.get('s'+str(code))
        if source is None:
            continue
        overlap = area.intersection(source.g)
        if overlap.area > .01:
            yield material, source.id, overlap
            area = area.difference(source.g)
    yield from lanes(area, streets, members)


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
                stream_lanes(poly,city.streets,members),members,True,lambda xy:grade(axis,xy))
    # Follow the bend through both banks. This inland stream is well above
    # the sea plane and must not be rasterised into the coastal water mask.
    line = sh.line_merge(sh.union_all([ways[k].g for k in ('w31114161','w31114163')]))
    centre = line.project(poly.centroid)
    channel = substring(line,centre-34,centre+34)
    p = Patch(city.land,(288,-3460,383,-3371))
    dist = p.distance(poly)
    p.blend(height(p.pts).reshape(p.h.shape)-.02,ease((9-dist)/8))
    gap = p.distance(channel)
    reach = np.abs(sh.line_locate_point(line,sh.points(p.pts))-centre).reshape(gap.shape)
    # Round off both lips, keeping a narrow shelf beside the water.
    # The cross section steepens within the two abutments. Only taper
    # into the DTM beyond the bends, so no exposed flat water ends.
    width = 1.48+.21*np.sin(p.x*.62+p.z*.21)+.16*np.cos(p.z*.73)
    ramp = ease((gap-width)/(5.35+6.6*ease(dist/10)))
    bed = 3.27+.24*ease(gap/1.7)
    p.blend(bed,(1-ramp)*ease((34-reach)/10))
    water = channel.buffer(2.42,cap_style='flat')
    city.vallila_blocks.append(water)
    banks = []
    for side in (-1,1):
        bank = channel.offset_curve(side*2.35)
        for point in sh.get_parts(sh.line_interpolate_point(bank,np.arange(7,bank.length-7,.85))):
            if poly.distance(point) > .9:
                banks.append([point.x,city.land.at(point.x,point.y),point.y])
    deck.p['banks'] = np.round(banks,3).tolist()
    # Helsinki's three patches of screened fieldstone at the south outlet.
    stone = []
    for key in ('s645921','s645922','s645923'):
        f = city.streets.by_id.get(key)
        if f is None:
            continue
        x,z,X,Z = f.g.bounds
        for j,b in enumerate(np.arange(z,Z,.46)):
            for east in np.arange(x+.24*(j%2),X,.54):
                if sh.contains_xy(f.g,east,b):
                    stone.append([east,city.land.at(east,b),b])
    deck.p['stone'] = np.round(stone,3).tolist()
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


def terrain_line(land, line, step):
    points = sh.get_coordinates(line.segmentize(step))
    return np.column_stack((points[:,0],land.height(points),points[:,1])).round(3).tolist()


def gardens(city, surfaces, deck):
    # The city's small Vapaa-ajan rakennus footprints have no LoD2 shell.
    # Fit the roof to the extrusion and keep its existing collision footprint.
    site = sh.Polygon(city.ways.by_id['w5094823'].g)
    field = site.intersection(sh.box(470,-3500,850,-3410))
    surfaces.append(Feature('w5094823-lawns',field,dict(material=GRASS,priority=3)))
    hedges = []
    for hedge in city.ways.near(field):
        if hedge.get('barrier') != 'hedge':
            continue
        line = hedge.g.intersection(field)
        paths = [f.g.buffer(1.55) for f in city.ways.near(line,1.55) if f.get('highway')]
        trim = city.buildings.union(line,.55).buffer(.55)
        for g in sh.get_parts(line.difference(sh.union_all(paths+[trim]))):
            if g.length > 1:
                hedges.append([hedge.id,terrain_line(city.land,g,2.4)])
                city.vallila_blocks.append(g.buffer(.55))
    deck.p['hedges'] = hedges
    # Keep cultivation within YLRE allotment parcels. Rows and orientation
    # are illustrative. Leave the huts, mapped lanes and hedges clear.
    parcels = sh.union_all([f.g for f in city.streets.near(field)
                            if f.get('alueen_kayttotarkoitus') == 'Siirtolapuutarha'
                            and f.get('alatyyppi') == 'Muu alue'])
    free = field.intersection(parcels).buffer(-.8)
    free = free.difference(city.buildings.union(field,1).buffer(.8))
    limits = [f.g.buffer(1 if f.get('barrier') else 1.6) for f in city.ways.near(field,2)
              if f.get('barrier') or f.get('highway')]
    free = free.difference(sh.union_all(limits))
    plots = []
    for hut in city.buildings.near(field):
        shed = hut.get('tyyppi') in ('Vaja','Varastorakennus')
        if hut.get('mesh_count') or not (shed or hut.get('tyyppi') == 'Vapaa-ajan rakennus'):
            continue
        rect = sh.get_coordinates(hut.g.minimum_rotated_rectangle)[:4]
        edge = np.diff(rect,axis=0)
        long = edge[np.argmax(np.linalg.norm(edge,axis=1))]
        axis = long/np.linalg.norm(long)
        if axis[1] < 0:
            axis = -axis
        width = np.ptp(rect@(axis[::-1]*(-1,1)))
        length = np.linalg.norm(long)
        if not (1.1 < width < 6 and length < 10):
            continue
        base = np.percentile(city.land.height(sh.get_coordinates(hut.g)),25)
        hut.p['high'] = 2.18 if shed else 2.67
        if not shed:
            side = axis[::-1]*(-1,1)
            rows = []
            for shift in (-2.4,-.92,1.85):
                origin = rect.mean(axis=0)+side*shift-axis*(length/2+1.35)
                row = sh.LineString([origin,origin-axis*(3+int(hut.id[1:])%4)])
                bed = row.buffer(.46,cap_style='flat').intersection(free)
                if bed.area > 1.5:
                    rows.append(bed)
            if rows:
                surfaces.append(Feature(hut.id+'-beds',sh.union_all(rows),
                                        dict(material=FLOWERS,priority=4)))
        plots.append([hut.id,*np.round([*rect.mean(axis=0),base,*axis,width,length],4).tolist(),shed])
    return plots


def frontages(city, surfaces):
    ways = city.ways.by_id
    # Link the two private parking courts to their service ways. Taper
    # driveway mouths up to (but never through) the city sidewalk polygons.
    for key in ('w951995897','w167596320','w353929495','w1381472280','w44080216'):
        line = ways[key].g
        mouth = line.buffer(2.35)
        for end in (0,-1):
            q = sh.Point(line.coords[end])
            if any(f.get('road') for f in city.streets.near(q)):
                mouth = mouth.union(q.buffer(6.6))
        mouth = mouth.difference(city.buildings.union(mouth,.2).buffer(.2))
        surfaces.append(Feature(key+'-apron',mouth,dict(material=SETT,priority=6)))
    stripes = []
    for lot,drive in [('w61230295','w61230294'),('w47234378','w249694540')]:
        area = sh.Polygon(ways[lot].g).buffer(-.38)
        line = ways[drive].g
        # Reserve the connecting aisle and the door apron.
        clear = sh.union_all([ways[k].g.buffer(3.6) for k in ('w951995897','w44080216')])
        area = area.difference(clear)
        for s in np.arange(4,line.length-2,2.65):
            point = np.array(line.interpolate(s).coords[0])
            tangent = np.array(line.interpolate(s+1).coords[0])-point
            for sign in (-1,1):
                n = sign*tangent[::-1]*(-1,1)
                mark = sh.LineString([point+2.9*n,point+7.6*n]).intersection(area)
                if mark.geom_type == 'LineString' and mark.length > 3.35:
                    stripes.append(terrain_line(city.land,mark,.72))
    return stripes


def boundaries(city, keys):
    result = []
    for key in keys:
        line = city.ways.by_id[key].g
        # Leave gaps at the mapped gates and pedestrian access cuts.
        cuts = [f.g.buffer(1.7) for f in city.ways.near(line,.7) if f.get('highway')]
        for g in sh.get_parts(line.difference(sh.union_all(cuts))):
            if g.length > 1:
                result.append([key,terrain_line(city.land,g,2.35)])
                city.vallila_blocks.append(g.buffer(.61))
    return result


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
    additions = [surface, *stream_landings(city.streets,models[-1])]
    if hasattr(city,'buildings'):
        models[0].p.update(parking=frontages(city,additions),
                           retaining=boundaries(city,['w1180709175']))
        models[1].p['enclosures'] = boundaries(city,['w35150379','w35177273','w49429574'])
        models[2].p['cottages'] = gardens(city,additions,models[2])
        models[2].p['enclosures'] = boundaries(city,['w1228631677'])
    city.surfaces = Layer([f for f in city.surfaces if f.id != surface.id]+additions)
    city.land.kumpulanpuro = models[-1]
    ids = {m.id for m in models}
    city.crossings = Layer([d for d in city.crossings if d.id not in ids]+models)
    # Limit height inheritance to member ways. Putting upper spans in
    # shore.layer would also lift unrelated lower rails via its 3 m fallback.
    for model in models:
        city.shore.by_way.update(dict.fromkeys(model.get('members'),model))
