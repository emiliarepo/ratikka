"""Intersections of compiled top faces with the metre DEM triangulation."""
from math import ceil, floor, hypot, isfinite


def witnesses(a, b, c):
    """Vertices of the common subdivision. Terrain minus face is affine inside each piece."""
    x,y,z = a
    u,h,v = (q-p for p,q in zip(a,b))
    r,k,s = (q-p for p,q in zip(a,c))
    det = u*s-v*r
    if abs(det)<1e-8:
        return
    for p,q in ((a,b),(b,c),(c,a)):
        yield p
        # The three grid edge families include the NE–SW diagonal.
        for lo,hi in ((p[0],q[0]),(p[2],q[2]),(p[0]+p[2],q[0]+q[2])):
            for i in range(floor(min(lo,hi))+1,ceil(max(lo,hi))):
                t = (i-lo)/(hi-lo)
                yield tuple(m+(n-m)*t for m,n in zip(p,q))
    for i in range(ceil(min(x,b[0],c[0])),floor(max(x,b[0],c[0]))+1):
        for j in range(ceil(min(z,b[2],c[2])),floor(max(z,b[2],c[2]))+1):
            t = ((i-x)*s-(j-z)*r)/det
            w = ((j-z)*u-(i-x)*v)/det
            if t>0 and w>0 and t+w<1:
                yield i,y+t*h+w*k,j


def crossing_faces(deck):
    for material,source,coords in deck['faces']:
        if len(coords)%9 or not all(map(isfinite,coords)):
            raise ValueError(f'Invalid face in {deck["way"]}')
        for i in range(0,len(coords),9):
            yield material,source,tuple(tuple(coords[j:j+3]) for j in range(i,i+9,3))


def bridge_faces(deck):
    """Swept non-rail bands, using the same frame and quad diagonal as town/bridges/deck.ts."""
    axis = deck['points']
    previous = None
    for row in deck['surface']['rows']:
        f = min(1,max(0,row[0]/(deck['b']-deck['a'])))*(len(axis)-1)
        j = min(len(axis)-2,floor(f))
        x,y,z,u,v = (a+(b-a)*(f-j) for a,b in zip(axis[j],axis[j+1]))
        n = hypot(u,v)
        current = {}
        for i,(kind,_,_) in enumerate(deck['surface']['bands']):
            if kind in ('track','divider'):
                continue
            l,r,h,k = row[1+i*4:5+i*4]
            b = x-v*l/n,y+h,z+u*l/n
            c = x-v*r/n,y+k,z+u*r/n
            current[i] = b,c
            if previous is not None:
                a,d = previous[i]
                yield kind,deck['way'],(a,b,c)
                yield kind,deck['way'],(a,c,d)
        previous = current


def cuts(deck, ways, streets, height, protected):
    """Propose cuts only where the complete terrain vertex fan is under a mapped span.

    height(x,z) returns dry terrain metres or None. protected(fan) includes nearby
    structures, rails, stops and other levels. No changes are made during discovery.
    """
    import shapely as sh
    from .layout import ROAD_WIDTH, width

    inferred = deck.get('source')=='estimated-width'
    if (deck.get('source') not in ('outline','estimated-width') or
            deck.get('meshLevels') or not deck.get('members')):
        return {}
    outline = ways.by_id.get(deck['way'])
    if not outline or len(deck['outline'])<3:
        return {}
    members = set(deck['members'])
    for ident in members | {deck['way']}:
        f = ways.by_id.get(ident)
        if ident in members and f:
            kind = f.get('highway','').removesuffix('_link')
            if kind not in ROAD_WIDTH and kind not in ('footway','pedestrian','cycleway'):
                return {}
        if (not f or f.get('layer')!='1' or f.get('level','0')!='0' or
                f.get('tunnel','no')!='no' or f.get('covered','no')!='no' or
                f.get('incline') or f.get('indoor') or f.get('railway') or
                (ident in members and (f.get('bridge')!='yes' or not f.get('highway')))):
            return {}
    poly = sh.Polygon(deck['outline'])
    if inferred:
        # A buffered centreline alone does not establish a bridge edge. Require
        # a surveyed road face with the original municipal ID as well.
        lanes = str(outline.get('lanes',''))
        if (members!={outline.id} or outline.get('highway') not in ROAD_WIDTH or
                not lanes.isdecimal() or len(lanes)>2 or int(lanes)<1 or outline.g.is_ring):
            return {}
        surveyed = outline.g.buffer(width(outline,outline.get('highway'))/2,cap_style='flat')
    else:
        if outline.get('man_made')!='bridge' or not outline.g.is_ring:
            return {}
        surveyed = sh.Polygon(outline.g)
    if not poly.is_valid or not surveyed.is_valid:
        return {}
    # Use actual triangle heights. The analytic grade can sit above its chords.
    levels = {}
    sources = {}
    triangles = []
    for _,source,tri in crossing_faces(deck):
        face = sh.Polygon([(x,z) for x,_,z in tri])
        if face.area>1e-8:
            triangles.append(face)
        if inferred:
            owner = streets.by_id.get(source)
            if not owner or owner.get('alatyyppi')!='Ajorata (Silta)':
                continue
        elif source not in members:
            continue
        for x,y,z in witnesses(*tri):
            if x!=floor(x) or z!=floor(z):
                continue
            key = int(x),int(z)
            if key in levels and abs(levels[key]-y)>.002:
                return {}
            levels[key] = y
            sources[key] = source
    result = {}
    coverage = None
    for (x,z),y in levels.items():
        ground = height(x,z)
        if ground is None or ground-y<.03:
            continue
        # Review large level conflicts separately. Never excavate a hillside.
        if not isfinite(ground) or ground-y>.35:
            return {}
        fan = sh.Polygon([(x-1,z),(x,z-1),(x+1,z-1),(x+1,z),(x,z+1),(x-1,z+1)])
        if not surveyed.covers(fan) or not poly.covers(fan) or protected(fan):
            continue
        if any(f.get('paatyyppi') != 'Silta' and
               (not f.g.is_valid or not f.g.touches(fan))
               for f in streets.near(fan)):
            continue
        if inferred and not streets.by_id[sources[x,z]].g.covers(fan):
            continue
        if coverage is None:
            # Adjacent materials are independently rounded to millimetres.
            coverage = sh.union_all(triangles).buffer(.001)
        if not coverage.covers(fan):
            continue
        if any(f.id not in members and f.id!=deck['way'] and
               (f.get('railway') or f.get('tunnel') or
                (f.get('bridge') and not f.get('highway')) or
                (f.get('highway') and f.get('area')!='yes' and
                 f.g.distance(fan)<=width(f,f.get('highway'))/2))
               for f in ways.near(fan,11)):
            continue
        result[x,z] = floor((y-.02)*100)/100
    return result


def repair(city):
    """Run after all crossing models are final, before safety and tile packing."""
    import shapely as sh
    from .geo import X0, Z0
    from .terrain import SEA_LEVEL

    land = city.land
    areas = sh.STRtree([sh.Polygon(f.g) for f in city.ways if f.g.is_ring and
                        (f.get('area')=='yes' or f.get('landuse') or
                         f.get('natural') or f.get('building'))])

    parks = sh.STRtree([sh.Polygon(f.g) for f in city.ways if f.g.is_ring and f.get('leisure')])

    def height(x,z):
        i,k = x-X0,z-Z0
        if not (0<i<land.h.shape[1]-1 and 0<k<land.h.shape[0]-1):
            return None
        if land.water[k,i] or land.h[k,i]<SEA_LEVEL+.5:
            return None
        return float(land.h[k,i])

    result = {}
    for model in city.crossings:
        def protected(fan):
            # Require a second independent surveyed footprint covering all
            # six triangles. A park may enclose the entire canal and bridge.
            owners = [f for f in city.streets.near(fan) if f.get('paatyyppi')=='Silta']
            if (len(owners)!=1 or not owners[0].g.is_valid or not owners[0].g.covers(fan)
                    or owners[0].get('tunnel','no')!='no' or
                    str(owners[0].get('layer','1')) not in ('0','1') or
                    str(owners[0].get('level','0'))!='0'):
                return True
            if any(not parks.geometries[i].covers(model.g)
                   for i in parks.query(fan,predicate='intersects')):
                return True
            return (areas.query(fan,predicate='intersects').size or
                    city.tracks.touches(fan,5) or city.bridges.touches(fan,5) or
                    city.platforms.touches(fan,5) or city.buildings.touches(fan,1) or
                    any(other.id!=model.id for other in city.crossings.near(fan,1)))

        changes = cuts(model.p,city.ways,city.streets,height,protected)
        if changes:
            result[model.id] = changes
    for changes in result.values():
        for (x,z),target in changes.items():
            land.put((z-Z0,x-X0),target)
    return result
