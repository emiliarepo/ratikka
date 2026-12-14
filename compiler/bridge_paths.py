"""Fit paired on-road cycle lanes only with independent YLRE evidence on both banks."""
from math import hypot
from shapely import LineString, Polygon, union_all
from .geo import Feature, Layer, area_only, parts

KINDS = {'Pyöräilyalue/kaista':'cycle', 'Erotettu pyörätie':'cycle',
         'Erotettu jalkakäytävä':'walk', 'Ajorata':'road'}


def plane(point, along, lateral):
    x,_,z,u,v = point
    n = hypot(u,v)
    return x+(along*u-lateral*v)/n, z+(along*v+lateral*u)/n


def slice_at(streets, point, distance, side, extent, deck):
    """Distances increase away from the track. Ambiguous owners are unusable."""
    a = plane(point,distance,0)
    ray = LineString([a,plane(point,distance,side*(extent+2))])
    found = {}
    for f in streets.near(ray):
        top = f.get('paatyyppi')
        label = f.get('alatyyppi') or ''
        kind = KINDS.get(label.removesuffix(' (Silta)'))
        if not kind or top != ('Silta' if deck else 'Ajorata' if kind=='road' else 'Kevyt liikenne'):
            continue
        if (deck != label.endswith(' (Silta)') or f.get('tunnel') not in (None,'no') or
                str(f.get('level','0'))!='0' or str(f.get('layer','0')) not in (('0','1') if deck else ('0',))):
            continue
        if not deck and f.get('bridge') not in (None,'no'):
            continue
        for line in parts(ray.intersection(f.g)):
            if line.length < .05:
                continue
            lo,hi = sorted(hypot(x-a[0],z-a[1]) for x,z in (line.coords[0],line.coords[-1]))
            if lo>extent:
                continue
            if kind in found:
                return {}
            found[kind] = (lo,hi,f)
    return found


def bank(streets, bridge, end, side):
    point = bridge['points'][end]
    extent = bridge['left' if side<0 else 'right']
    # Clear the skew of the surveyed end beam. Extrapolate both edges independently.
    near,far = [slice_at(streets,point,d if end else -d,side,extent,False) for d in (10,14)]
    result = {}
    for kind in sorted(near.keys() & far.keys()):
        a,b = near[kind],far[kind]
        if a[2].id != b[2].id:
            continue
        result[kind] = ([x+2.5*(x-y) for x,y in zip(a[:2],b[:2])],
                        ((b[0]+b[1])-(a[0]+a[1]))/8,a[2])
    return result


def connected(point, end, side, approach, owner):
    (lo,hi),slope,f = approach
    name = owner.get('alueen_nimi')
    if not name or f.get('alueen_nimi')!=name or owner.g.distance(f.g)>.05:
        return False
    # The upper owner must actually reach the independently mapped bank.
    centre = (lo+hi)/2
    trace = LineString([plane(point,0,side*centre),
                        plane(point,10 if end else -10,side*(centre+10*slope))])
    return trace.difference(f.g.union(owner.g)).length<.05


def paired(bridge, streets):
    if bridge['kind']!='passage' or min(bridge['left'],bridge['right'])<9:
        return None
    ends,owners = [],{}
    for side,extent in [(-1,bridge['left']),(1,bridge['right'])]:
        banks = [bank(streets,bridge,end,side) for end in (0,-1)]
        for approach in banks:
            if not {'road','cycle','walk'} <= approach.keys():
                return None
            (inner,outer),_,_ = approach['cycle']
            (start,finish),_,_ = approach['walk']
            (road,edge),_,_ = approach['road']
            if not (road>=3.65 and edge-road>=3 and abs(inner-edge)<.15 and
                    1.4<=outer-inner<=2.3 and 0<=start-outer<=.35 and
                    finish-start>=1.8 and -.25<=extent-finish<=1.4):
                return None
        # A different level or street can run very close to the rails. Require
        # bridge-owned polygons in the interior, not just plausible end offsets.
        points = bridge['points']
        section = slice_at(streets,points[len(points)//2],0,side,extent,True)
        for kind in ('road','cycle','walk'):
            if kind not in section:
                return None
            f = section[kind][2]
            a,b = (e[kind] for e in banks)
            if any(abs(e[1])>.08 or not connected(points[end],end,side,e,f)
                   for end,e in [(0,a),(-1,b)]):
                return None
            joined = union_all([a[2].g,f.g,b[2].g])
            for i,point in enumerate(points):
                t = i/(len(points)-1)
                lo,hi = [x+(y-x)*t for x,y in zip(a[0],b[0])]
                line = LineString([plane(point,0,side*r) for r in (lo,hi)])
                if line.difference(joined).length>.15:
                    return None
            owners[f.id] = (f,side,a,b)
        ends.append([[*e['cycle'][0],e['walk'][0][1]] for e in banks])
    return (ends,owners) if len(owners)==6 else None


def prepare(city):
    """Recover only the exposed parts of skewed upper strips outside the deck."""
    from .layout import ASPHALT_CYCLE, ASPHALT_WALK, ROAD
    additions = []
    for bridge in city.land.bridges:
        fitted = paired(bridge,city.streets)
        if not fitted:
            continue
        bridge['pairedPaths'],owners = fitted
        footprint = city.bridges.by_id[bridge['way']].g
        for end in (0,-1):
            point = bridge['points'][end]
            for key,(f,side,a,b) in sorted(owners.items()):
                (lo,hi),slope,_ = b if end else a
                # A polygon can fork or double back on land. Clip each owner
                # to its own bank corridor, outside the running reservation.
                extent = bridge['left' if side<0 else 'right']
                def corner(d,r):
                    lateral = max(3.65,min(extent,r+d*slope))
                    return plane(point,d if end else -d,side*lateral)
                cap = Polygon([corner(0,lo-.15),corner(10,lo-.15),
                               corner(10,hi+.15),corner(0,hi+.15)])
                shape = area_only(f.g.intersection(cap).difference(footprint))
                if shape.area<.01:
                    continue
                kind = KINDS[f.get('alatyyppi').removesuffix(' (Silta)')]
                material = {'cycle':ASPHALT_CYCLE,'walk':ASPHALT_WALK,'road':ROAD}[kind]
                additions.append(Feature(f"{bridge['way']}-{key}-{end}",shape,
                    dict(material=material,priority=13,path=kind!='road',road=kind=='road',source=key)))
    if additions:
        city.surfaces = Layer([*city.surfaces,*additions])
