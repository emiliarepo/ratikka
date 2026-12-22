"""Close short gaps below a single surveyed ground floor, in packed centimetres."""
from base64 import b64decode, b64encode

import numpy as np
import shapely as sh

from .facades import RENDER_EXCLUDED, REPLACED
from .slab_rim import surveyed_rim
from .geo import ROOT, X0, Z0, read

# Independent ground floors and shop/door surveys. Keep these out of the
# generic treatment even when their optional decoration cache is absent.
SPECIAL = REPLACED | {'b881427', 'b874238', 'b794284'}
for group in read(ROOT/'compiler/overrides/arcades.json').values():
    SPECIAL.update(group)
FITTED = {285,286,291,295,305,375,287,288,289,290,360,361,362,377,379,378,
          248,228,231,2104,2106,2101,2128,2112,2127,2123,2122,2418,2409,
          2421,2423,47744,2102,71149,72743,66515}
ORDINARY = {'Asuinrakennus', 'Asuin- ja liikerakennus', 'Liikerakennus',
            'Toimistorakennus', 'Varastorakennus', 'Talousrakennus', 'Tehdas',
            'Opetusrakennus', 'Päiväkoti', 'Muuntamo', 'Pienteollisuusrakennus'}


def floor_edges(tri):
    """Require one simple floor and a matching wall on every boundary edge."""
    bottom = tri[:, :, 1] == tri[:, :, 1].min()
    n = np.cross(tri[:, 1]-tri[:, 0], tri[:, 2]-tri[:, 0])
    floor = bottom.all(axis=1) & (n[:, 1] < 0)
    # Downward soffits, galleries, ramps and split levels. A small inward
    # lean of a surveyed vertical facade is common after cm quantisation.
    if not floor.any() or np.any(~floor & (n[:, 1] < -.04*np.linalg.norm(n, axis=1))):
        return
    walls = (bottom.sum(axis=1) == 2) & (abs(n[:, 1]) <= .04*np.linalg.norm(n, axis=1))
    ids = np.flatnonzero(walls)
    high = np.argmin(bottom[ids], axis=1)
    edges = tri[ids[:, None], (high[:, None]+[2, 1]) % 3][:, :, [0, 2]]
    if len(edges) < 3:
        return
    # Floor winding is CCW in x,z. Cancel only internal diagonals. A
    # missing wall beside an entrance must never be reconstructed.
    rim = set()
    for a,b,c in tri[floor][:, :, [0, 2]].tolist():
        a,b,c = tuple(a),tuple(b),tuple(c)
        for u,v in ((a,b),(b,c),(c,a)):
            if (v,u) in rim:
                rim.remove((v,u))
            else:
                rim.add((u,v))
    if len(rim) != len(edges) or rim != {(tuple(a),tuple(b)) for a,b in edges.tolist()}:
        return
    links = dict(rim)
    point = min(links)
    ring = []
    while point in links:
        ring.append(point)
        point = links.pop(point)
    if len(ring) != len(edges) or ring[0] != point:
        return
    shape = sh.Polygon(ring)
    if not shape.is_valid or shape.area != -n[floor,1].sum()*.5:
        return
    return edges


def trace(edges):
    """All extrema of each edge on the rendered NE–SW triangle grid."""
    a,b = edges.transpose(1,0,2)
    # x, z and x+z crossing integral metres are the three families of edges.
    start = np.column_stack((a,a.sum(axis=1)))
    end = np.column_stack((b,b.sum(axis=1)))
    lo = np.floor(np.minimum(start,end)).astype(int)+1
    count = np.maximum(0,np.ceil(np.maximum(start,end)).astype(int)-lo)
    row = np.repeat(np.arange(count.size),count.ravel())
    i,j = divmod(row,3)
    line = lo[i,j] + np.arange(len(i)) - (count.cumsum()-count.ravel())[row]
    t = (line-start[i,j])/(end[i,j]-start[i,j])
    both = np.tile(np.arange(len(a)),2)
    return np.r_[a,b,a[i]+t[:,None]*(b-a)[i]], np.r_[both,i]


def elevation(h, points):
    """Match elevation in src/town/ground/spatial.ts including tile quantisation."""
    p = points - [X0,Z0]
    i,k = np.floor(p).astype(int).T
    if i.min()<0 or k.min()<0 or i.max()+1>=h.shape[1] or k.max()+1>=h.shape[0]:
        return
    u,v = p.T - [i,k]
    a,b,c,d = np.rint(np.array([h[k,i],h[k,i+1],h[k+1,i],h[k+1,i+1]])*100)
    return triangle_height(a,b,c,d,u,v)


def triangle_height(a,b,c,d,u,v):
    """Height along the client's NE–SW diagonal; input and output share units."""
    return np.where(u+v<=1,a+(b-a)*u+(c-a)*v,d+(c-d)*(1-u)+(b-d)*(1-v))


def adjacent_paving(way, shape, footprint):
    """A surveyed plaza boundary can touch the wall without crossing the floor."""
    if (footprint is None or way.get('area') != 'yes' or way.get('highway') != 'pedestrian'
            or way.get('covered') not in (None, 'no') or not way.g.is_ring):
        return False
    paving = sh.Polygon(way.g)
    if not paving.is_valid or paving.is_empty:
        return False
    # Compare local interiors. Other entrances can be recessed into another
    # part of a building while the assessed side remains continuously solid.
    inside = footprint.buffer(-.05)
    if shape.geom_type == 'LineString':
        inside = inside.intersection(shape.buffer(.35))
    return not inside.is_empty and paving.disjoint(inside)


def exterior_approach(way, shape):
    """Allow only an at-grade footway ending at an exterior wall."""
    if (way.get('highway')!='footway' or way.get('area')=='yes'
            or way.get('covered') not in (None,'no') or way.get('layer') not in (None,'0')
            or way.get('level') not in (None,'0') or way.g.geom_type!='LineString'
            or way.g.is_closed):
        return False
    # A short overlap accounts for survey rounding at a mapped door.
    # Require the other end outside and veto paths running through a floor.
    ends = sh.get_point(way.g,[0,-1])
    distances = sh.distance(ends,shape)
    return (distances.min()<=.65 and distances.max()>.65
            and way.g.intersection(shape).length<=.35)


def recessed_approach(path, slab, registry):
    """The measured wall can span a recess in the registered outline."""
    overlap = path.intersection(slab)
    crossing = path.intersection(slab.boundary)
    if (crossing.geom_type!='Point' or crossing.is_empty or overlap.geom_type!='LineString'
            or overlap.length>3 or not sh.contains(slab,sh.get_point(path,[0,-1])).any()):
        return False
    # Require both ends of the spanning wall to agree with the registry.
    # An offset footprint or a path continuing beyond the wall is ambiguous.
    ring = sh.get_coordinates(slab.exterior)
    sides = sh.linestrings(np.stack((ring[:-1],ring[1:]),axis=1))
    touched = sides[sh.distance(sides,crossing)<1e-6]
    return (len(touched)==1 and registry.distance(crossing)>.35
            and (sh.distance(sh.get_point(touched[0],[0,-1]),registry.boundary)<=.35).all())


def protected(city, shape, footprint=None, *, separate_doors=False, approaches=None, registry=None):
    if city.bridges.touches(shape,2) or city.crossings.touches(shape,2):
        return True
    if any(n.get('barrier')=='gate' or (n.get('entrance') and not separate_doors)
           for n in city.nodes.near(shape,.65)):
        return True
    for way in city.ways.near(shape,.65):
        if (way.get('bridge') not in (None,'no') or way.get('tunnel') not in (None,'no')
                or way.get('cutting') not in (None,'no') or way.get('railway')
                or way.get('indoor') or way.get('entrance')):
            return True
        if way.get('highway') and not adjacent_paving(way, shape, footprint):
            if (registry is not None and approaches and way.id in approaches
                    and recessed_approach(way.g,shape,registry)):
                continue
            if approaches is None or not exterior_approach(way,shape):
                return True
            approaches[way.id] = way.g
    return False


def protected_edges(city, lines, clearance=.65):
    """Keep approaches out of parking interiors and clear of independent edges."""
    x0,z0,x1,z1 = sh.total_bounds(lines)
    window = sh.box(x0-clearance,z0-clearance,x1+clearance,z1+clearance)
    blocked = np.zeros(len(lines),dtype=bool)
    for layer in (city.nodes,city.ways):
        # A closed parking way can contain the entire slab. Query
        # bounding boxes before evaluating its area, not just its rim.
        for i in layer.index.query(window):
            feature = layer.features[i]
            parking = feature.get('parking') or feature.get('amenity') in (
                'parking','parking_entrance','parking_space')
            if not parking and feature.get('barrier')!='retaining_wall':
                continue
            geometry = feature.g
            if parking and feature.get('area')!='no' and geometry.is_ring:
                area = sh.Polygon(geometry)
                if area.is_valid:
                    geometry = area
            blocked |= sh.dwithin(lines,geometry,clearance)
    return blocked


def extrusion_foot(city, f, shape, base, origin):
    """Extend simple residential prisms without moving the facade or roof."""
    low = base-1.6
    if (f.get('building') not in {'apartments','house','residential','terrace','detached',
                                   'duplex','semidetached_house'}
            or f.get('layer') not in (None,'0') or f.get('location') not in (None,'surface')
            or f.get('parking') or f.get('trimmed') or f.get('soffit')
            or any(f.get(tag) not in (None,'0','no') for tag in
                   ('min_height','building:min_level','building:part','bridge','tunnel'))
            or f.id in RENDER_EXCLUDED or f.id in SPECIAL or f.get('ratu') in FITTED
            or shape.geom_type!='Polygon' or shape.interiors or not shape.is_valid):
        return low
    # Trace the packed rim, including lows between vertices on long walls.
    ring = np.asarray(shape.exterior.coords)[:,:2]
    packed = np.rint((ring-origin)*100)*.01+origin
    edges = np.stack((packed[:-1],packed[1:]),axis=1)
    points,owner = trace(edges)
    grade = elevation(city.land.h,points)
    if grade is None or not np.isfinite(grade).all():
        return low
    bottom = grade.min()
    # Limit the extra skirt to one more foundation depth. Larger drops
    # need evidence of a basement rather than another storey of solid wall.
    if (bottom<35 or not 2<=round(low*100)-bottom<=160
            or city.land.in_water(points).any() or protected(city,shape,separate_doors=True)):
        return low
    lines = sh.linestrings(edges)
    if protected_edges(city,lines).any():
        return low
    # Lowering the whole prism must stay underground along every wall
    # near a mapped door, including both sides of a corner.
    for node in city.nodes.near(shape,.65):
        if not node.get('entrance'):
            continue
        distance = sh.distance(lines,node.g)
        if (node.get('entrance') not in ('main','yes') or distance.min()>.35
                or np.any(grade[distance[owner]<=1.9] < round(low*100)+8)):
            return low
    city.counts['supportedExtrusions'] += 1
    return (np.floor(bottom)-8)*.01


def panels(edges, base, depth):
    # The upper two vertices coincide with the surveyed wall. Eight cm
    # below the lowest rendered crossing leaves a buried construction joint.
    a,c = edges.transpose(1,0,2)
    y = base-np.ceil(depth).astype(int)-8
    top = np.full(len(a),base)

    def vertex(xz,h):
        return np.column_stack((xz[:,0],h,xz[:,1]))

    corners = np.stack((vertex(a,top),vertex(c,top),vertex(c,y),vertex(a,y)),axis=1)
    return corners[:,[[0,1,2],[0,2,3]]].reshape(-1,3,3)


# Permit 45-2288-21-A, drawing 1903_005_002: Koirasaarentie 43's
# closed west stair-side base and adjoining street-facing foundation.
# Match the exact surveyed base edges in world centimetres and refuse to
# extend courtyard faces, thresholds or retaining stairs.
_KULTAVENE_EDGES = np.array([[[389051,6584],[384434,6434]],
                            [[384434,6434],[384373,5082]]])


def _kultavene(city, f, packed, origin):
    expected = _KULTAVENE_EDGES-np.rint(origin[[0,2]]*100).astype(np.int64)
    tri = packed.astype(np.int64)
    if tri[:,:,1].min()!=641:
        return
    same_floor = tri[:,:,1]==641
    ids = np.flatnonzero(same_floor.sum(axis=1)==2)
    high = np.argmin(same_floor[ids],axis=1)
    edges = tri[ids[:,None],(high[:,None]+[2,1])%3][:,:,[0,2]]
    match = (edges[:,None]==expected).all(axis=(2,3))
    if not (match.sum(axis=0)==1).all():
        return
    face = tri[ids[match.argmax(axis=0)]]
    n = np.cross(face[:,1]-face[:,0],face[:,2]-face[:,0])
    length = np.linalg.norm(n,axis=1)
    if (length==0).any() or (abs(n[:,1])>.04*length).any():
        return
    world = _KULTAVENE_EDGES*.01
    lines = sh.linestrings(world)
    if (not sh.covers(f.g.boundary.buffer(.35),lines).all()
            or any(protected(city,line,f.g) for line in lines)):
        return
    points,owner = trace(world)
    delta = world[:,1]-world[:,0]
    normal = delta[:,[1,0]]*[1,-1]/np.linalg.norm(delta,axis=1)[:,None]
    grade = elevation(city.land.h,points)
    sides = [elevation(city.land.h,points+sign*normal[owner]) for sign in (-1,1)]
    if any(v is None or not np.isfinite(v).all() for v in (grade,*sides)):
        return
    # Ground changed enough to need a fresh site check. Do not repair
    # a steep cut on either wall side or a foundation in water.
    gap = 641-grade
    if (gap.min()<35 or gap.max()>200 or
            any((abs(side-grade)>65).any() for side in sides) or city.land.in_water(points).any()):
        return
    # Both repairs meet at the same buried corner, only below the
    # existing wall line. No path, floor or terrain elevation changes.
    return panels(expected,641,np.full(len(expected),gap.max()))


def isolated_hillside(city, f, tri, slab):
    """Only trust a deep uphill cut on a detached, single residential shell."""
    if f.get('tyyppi')!='Asuinrakennus' or not hasattr(city,'buildings'):
        return False
    # Require reciprocal survey agreement. A measured outline following
    # only part of the registry can be one wing above a shared basement.
    if not slab.boundary.buffer(.35).covers(f.g.boundary):
        return False
    site = slab.union(f.g)
    if (any(other.id!=f.id for other in city.buildings.near(site,.35))
            or city.ways.touches(site,1.9) or city.nodes.touches(site,1.9)):
        return False
    # Every directed edge needs one opposite mate. Traverse those mates
    # to exclude open shells and disconnected or nested building parts.
    mates = {}
    for i,face in enumerate(tri.tolist()):
        a,b,c = map(tuple,face)
        for edge in ((a,b),(b,c),(c,a)):
            if edge in mates or edge[0]==edge[1]:
                return False
            mates[edge] = i
    neighbours = [[] for _ in tri]
    for (a,b),i in mates.items():
        if (b,a) not in mates:
            return False
        neighbours[i].append(mates[b,a])
    seen = set()
    todo = [0]
    while todo:
        i = todo.pop()
        if i not in seen:
            seen.add(i)
            todo.extend(neighbours[i])
    return len(seen)==len(tri)


def fit(city, f, b, origin):
    """Only add vertical faces. Keep the existing floor for walking queries."""
    if (not b['mesh'] or b.get('landmark') or f.id in SPECIAL or b['ratu'] in FITTED
            or f.get('tyyppi') not in ORDINARY or f.get('trimmed')
            or f.g.geom_type!='Polygon' or not f.g.is_valid or f.g.interiors or f.g.area<25):
        return 0
    kind = '<i4' if b.get('wide') else '<i2'
    packed = np.frombuffer(b64decode(b['tri']),kind).reshape(-1,3,3)
    if f.id == 'b877864':
        from .saari_base import support
        return support(city, f, b, packed, origin)
    if f.id=='b877865' and b['ratu']==71004 and b['base']==6.41:
        faces = _kultavene(city,f,packed,origin)
        if faces is None:
            return 0
        b['tri'] = b64encode(np.concatenate((packed,faces.astype(kind))).tobytes()).decode('ascii')
        city.counts['supportedPlinths'] += 1
        return len(faces)
    tri = packed.astype(np.int64)
    edges = floor_edges(tri)
    evidence = None
    if edges is None:
        rim = surveyed_rim(tri)
        if rim is None:
            return 0
        edges,evidence = rim
    world = edges*.01+origin[[0,2]]
    points,owner = trace(world)
    grade = elevation(city.land.h,points)
    if grade is None or not np.isfinite(grade).all():
        return 0
    base = tri[:,:,1].min()
    gap = base-grade
    hillside = gap.min() < -360
    if (grade.min()<35 or gap.max()>165
            or (hillside and (evidence is not None or grade.max()>=tri[:,:,1].max()
                              or not 2<=gap.max()<=105))
            or -40 < gap.max() < 2):
        return 0
    approaches = {} if gap.max()>=2 else None
    if city.land.in_water(points).any() or protected(
            city,f.g,f.g,separate_doors=approaches is not None,approaches=approaches):
        return 0
    lines = sh.linestrings(world)
    matched = sh.covers(f.g.boundary.buffer(.35),lines)
    if evidence is not None:
        matched &= evidence
    partial = hillside or bool(approaches) or evidence is not None or not matched.all()
    footprint = f.g
    if partial:
        # A registry recess or annex can disagree with one side of the
        # measured solid. Guard both footprints, including the part omitted
        # by the registry. Never infer a new window datum from a partial fit.
        if gap.max()<2 or not matched.any():
            return 0
        footprint, = sh.get_parts(sh.polygonize(lines))
        if hillside and (not matched.all() or not isolated_hillside(city,f,tri,footprint)):
            return 0
        if protected(city,footprint,footprint,separate_doors=True,
                     approaches=approaches or None,registry=f.g):
            return 0
        for layer in ('tracks','platforms'):
            if hasattr(city,layer) and getattr(city,layer).touches(footprint,1.9):
                return 0
    # Sample the exterior too. A cut immediately outside a facade is
    # grounds for review even if the floor appears to be uniformly buried.
    delta = world[:,1]-world[:,0]
    normal = delta[:,[1,0]]*[1,-1]/np.linalg.norm(delta,axis=1)[:,None]
    outside = elevation(city.land.h, points+normal[owner])
    if outside is None or not np.all(np.isfinite(outside)) or np.any(grade-outside>65):
        return 0
    # The renderer uses base to place the plinth and the storey grid. Keep
    # every physical vertex in place. Re-anchor only uniformly buried walls.
    if gap.max()<=-40:
        if (gap.min()>=-220 and np.ptp(gap)<=105 and np.all(outside-grade<=65) and b['top']-b['base']>=10
                and b['kind'] not in ('small','works','civic','timber')):
            b['base'] = round((base+min(125,grade.min()-base-6))*.01,2)
            city.counts['buriedPlinths'] += 1
        return 0
    # The collision compiler accepts floors up to 1.85 m above local
    # ground. Do not introduce a solid side beside a walkable undercroft.
    floors = tri[(tri[:,:,1]==base).all(axis=1)]
    centres = floors[:,:,[0,2]].mean(axis=1)*.01+origin[[0,2]]
    if not np.all(city.land.height(centres)>=base*.01-1.85):
        return 0
    depth = np.zeros(len(edges))
    np.maximum.at(depth,owner,gap)
    take = (depth>=2) & matched
    if hillside:
        # A panel can change the client's wall coverage for a synthetic
        # doorway. Never extend a wall running into the bank.
        low = np.full(len(edges),np.inf)
        np.minimum.at(low,owner,gap)
        take &= low>=0
        inside_grade = elevation(city.land.h,points-normal[owner])
        if (inside_grade is None or not np.isfinite(inside_grade).all()
                or np.any(abs(inside_grade-grade)>65) or np.any(outside-grade>65)):
            return 0
    if partial:
        # Require the solid side of each retained wall to agree too.
        # The registry boundary could otherwise belong to an adjacent wing.
        # Stop the parallel probe short of adjoining walls at corners.
        inset = np.minimum(.25,.5/np.linalg.norm(delta,axis=1))
        trim = (delta*inset[:,None])[:,None,:]*np.array([[1],[-1]])
        inside = sh.linestrings(world+trim-.4*normal[:,None,:])
        take &= sh.covers(f.g,inside)
    # Omit whole edges near doors. The verified continuous lowest slab
    # still blocks the other sides, even if an entrance is set back.
    doors = [node.g for node in city.nodes.near(footprint,1.) if node.get('entrance')]
    if doors:
        take &= sh.distance(lines,sh.union_all(doors)) > .65
    if approaches:
        # Keep the entire edge clear, including both faces at a corner.
        take &= sh.distance(lines,sh.union_all(list(approaches.values()))) > 1.9
        # A door path only explains its own recess. The downhill side
        # may bound a parking level or follow an independent bank.
        take &= ~protected_edges(city,lines)
    if not take.any():
        return 0
    faces = panels(edges[take],base,depth[take])
    b['tri'] = b64encode(np.concatenate((packed,faces.astype(kind))).tobytes()).decode('ascii')
    city.counts['supportedPlinths'] += 1
    return len(faces)
