"""Street level between Tukkutorinkuja and Kyläsaari on line 13."""
from collections import defaultdict

import numpy as np
import shapely as sh
from shapely import LineString, Polygon
from shapely.ops import substring

from .geo import Feature, Layer, T, area_only, digest, parts, points_at
from .landings import Patch, ease
from .layout import ASPHALT_WALK, CONCRETE, GRASS, GRAVEL, PAVE, SETT, SHRUB, STONE

# North wall from the cadastral corner towards the customer entrance.
CORNER = np.array([1773.10, -2172.48])
WEST = np.array([-1., -.208])
WEST /= np.linalg.norm(WEST)
SOUTH = np.array([WEST[1], -WEST[0]])


def arcade(u, v):
    return CORNER + WEST*u + SOUTH*v


def rectangle(a, b, c, d):
    return Polygon([arcade(a,b), arcade(c,b), arcade(c,d), arcade(a,d)])


def openings(city):
    # The projecting roof is not the ground-floor line. The glazed wall is
    # behind the columns on 003-010. Keep the delivery court on the south.
    wing = rectangle(-2, -1, 58., 3.95)
    piers = [rectangle(u, .04, u+w, 1.15) for u,w in
             [(0,3.05),(15.5,2.1),(21.3,.86),(25.6,.86),(29.9,.86),
              (34.2,.86),(38.5,.86),(41.2,.86),(45.5,.86),(49.8,.86),(54.1,.86)]]
    cuts = {'b872853': (wing.difference(sh.union_all(piers)), 9.05)}
    for key, way, half, ceiling in [('b741261','w352249390',2.24,6.95),
                                    ('b753010','w352385872',2.09,6.33)]:
        path = city.ways.by_id[way].g
        if not 17 < city.buildings.by_id[key].g.intersection(path).length < 22:
            raise ValueError(f'Recheck {way} before cutting {key}')
        cuts[key] = (path.buffer(half), ceiling)
    features = []
    for f in city.buildings:
        if f.id in cuts:
            cut, y = cuts[f.id]
            g = area_only(f.g.difference(cut))
            if not f.get('mesh_count') or not .6 < g.area/f.g.area < .99:
                raise ValueError('Check passage against current municipal shell '+f.id)
            f = Feature(f.id,g,{**f.p,'soffit':y})
            city.issue(f,'coveredAccess','Retained upper shell over ground access')
        features.append(f)
    city.buildings = Layer(features)


def shell(f, mesh):
    """Raise the flat LoD2 bottom, reusing its downward faces as soffits.
    Ground prisms have their cap reversed at the footing for walls.footprint.
    """
    from .objects import polygons, prism
    y = f.get('soffit')
    low = mesh[:,:,1].min()
    if np.any((mesh[:,:,1] > low+.02) & (mesh[:,:,1] < y)):
        raise ValueError('Survey has acquired intermediate levels '+f.id)
    upper = mesh.copy()
    upper[:,:,1] = np.maximum(upper[:,:,1],y)
    result = [upper]
    for poly in polygons(f.g):
        base = prism(poly, low, y)
        top = (base[:,:,1] == y).all(axis=1)
        base[top] = base[top,::-1]
        base[top,:,1] = low
        result.append(base)
    return np.concatenate(result)


def grade(city, yard):
    # The old rock ridge bleeds through the receiving doors. Ease back
    # under the warehouse, leaving the cliffs behind it and the tracks.
    patch = Patch(city.land,(1545,-2799,1766,-2540))
    weight = ease(1-patch.distance(yard)/12)*ease((patch.clearance()-18)/10)
    patch.blend(2.94+.0009*(patch.z+2650), weight)


def plantings(city, route):
    # Very narrow YLRE beds fall between the jittered understory samples.
    # Work in the long axis of each recorded bed. Keep out of swept rail.
    plants = defaultdict(list)
    for f in city.streets.near(substring(route.line,1480,2645),19):
        kind = f.get('alatyyppi')
        if kind not in ('Perennat','Pensasryhmät/massaistutukset','Dynaaminen istutusalue'):
            continue
        if not 1.5 < f.g.area < 100:
            continue
        rect = np.array(f.g.minimum_rotated_rectangle.exterior.coords)
        edge = max(np.diff(rect,axis=0),key=np.linalg.norm)
        size = np.linalg.norm(edge)
        centre = np.array(f.g.centroid.coords[0])
        for j,t in enumerate(np.arange(.95,size,2.85)):
            xy = centre+edge*(t/size-.5)
            pt = sh.Point(xy)
            if (not f.g.contains(pt) or city.tracks.touches(pt,3.2) or
                    city.platforms.touches(pt,.85) or city.buildings.touches(pt,1.2)):
                continue
            seed = digest(f.id+'/'+str(j))
            species = 'bush' if kind.startswith('Pensas') else 'flower' if seed%3 else 'grass'
            height = (.84 if species=='bush' else .59)*(1+(seed%19-9)*.018)
            x,z = xy.round(2)
            plants[int(x//T),int(z//T)].append([x,round(city.land.at(x,z),2),z,
                                                round(height,2),species,seed])
    return plants


def prepare(city):
    route = next((r for r in city.routes if r.key == '13-0'),None)
    if route is None:
        return
    openings(city)
    detail = defaultdict(list)
    city.verkko = detail
    def add(kind, a, b, *args):
        p,q = np.asarray(a),np.asarray(b)
        x,z = (p+q)/2
        detail[int(x//T),int(z//T)].append([kind,*p.round(3).tolist(),*q.round(3).tolist(),*args])

    extras = []
    def paint(name, geom, material, priority=5):
        if not geom.is_valid or geom.is_empty:
            raise ValueError(name)
        extras.append(Feature('verkko-'+name,geom,dict(material=material,priority=priority)))

    def strip(name, coords, width, material, priority=5):
        paint(name,LineString(coords).buffer(width/2, cap_style='flat'),material,priority)

    # A closed parking perimeter was being treated as an aisle. Use the
    # surveyed building edges, including the entrance below Vanha talvitie 19.
    parking = city.ways.by_id['w39462252']
    if parking.get('amenity') != 'parking' or not parking.g.is_ring:
        raise ValueError('Review Verkkosaarenkatu parking area')
    parking.p['area'] = 'yes'
    court = Polygon(parking.g)
    paved = area_only(court.difference(city.buildings.union(court)))
    replace = {parking.id: Feature(parking.id,paved,dict(material=ASPHALT_WALK,priority=6))}
    source = city.ways.by_id['w1449865970']
    if source.g.is_ring and source.get('area') == 'yes':
        replace[source.id] = Feature(source.id,Polygon(source.g),dict(material=ASPHALT_WALK,priority=5))
    # Fill the bare intermediate strips between the municipal walkway
    # inventory and the front elevations, leaving all YLRE edges intact.
    for key in ['b793798','b873164','b873165','b873166','b740778','b741145',
                'b743142','b879273','b879294','b741261','b878679','b879531']:
        f = city.buildings.by_id[key]
        paint(key,f.g.buffer(5.2,join_style='mitre'),PAVE,3)
    paint('colonnade',rectangle(-5,-1,59,4.2),STONE,9)
    strip('threshold',[arcade(-3,1.3),arcade(58,1.3)],.36,SETT,10)
    paint('court',Polygon([(1789,-2410),(1806,-2412),(1803,-2434),(1773,-2428),
                           (1777,-2408),(1780,-2361),(1755,-2325),(1796,-2320)]),CONCRETE,4)
    paint('wash',Polygon(city.ways.by_id['w521722751'].g),ASPHALT_WALK)
    paint('wash-pad',city.buildings.by_id['b753010'].g.convex_hull.buffer(3),CONCRETE,6)
    yard = Polygon([(1571,-2756),(1582,-2767),(1615,-2780),(1701,-2680),
                    (1727,-2645),(1757,-2577),(1726,-2550),(1698,-2626),
                    (1671,-2656),(1580,-2712),(1570,-2712)])
    grade(city,yard)
    paint('receiving',yard,ASPHALT_WALK)
    for i,coords in enumerate([[(1580.6,-2724.6),(1618.2,-2701.7)],
                               [(1623.9,-2711.1),(1643.6,-2699.1)],
                               [(1657.4,-2681.4),(1677.1,-2669.4)],
                               [(1702.3,-2628),(1714.1,-2600.3)]]):
        strip('dock'+str(i),coords,14,CONCRETE,6)
        add('dock',*coords,2.94)
    # Spatially continuous margins along the Hermanninranta excavation
    # and the former depot land between the two parallel streets.
    def offset(a,b,d):
        x,_,z,tx,tz = route.pose(np.linspace(a,b,1+int(np.ceil((b-a)/3)))).T
        return np.column_stack((x-d*tz,z+d*tx))
    def ribbon(name,a,b,l,r,m,priority=5):
        paint(name,Polygon(np.vstack((offset(a,b,l),offset(a,b,r)[::-1]))),m,priority)
    ribbon('aggregate',1889,2308,21,62,GRAVEL,3)
    ribbon('spoil',1900,2080,31,77,CONCRETE,4)
    # 2026 orthophoto, open stockpile between the two site entrances.
    # The ridgeline is visible from above, the relief is an estimate.
    patch = Patch(city.land,(1764,-2710,1846,-2645))
    ridge = LineString([(1789,-2673),(1807,-2679),(1820,-2682)])
    d = patch.distance(ridge)
    weight = ease((16-d)/13)*ease((patch.clearance()-28)/7)
    relief = 3.2+.22*np.cos(.93*patch.x+.5*patch.z)+.16*np.sin(1.7*patch.z)
    patch.blend(patch.h+relief,weight)
    paint('stockpile',ridge.buffer(13,quad_segs=5),GRAVEL,6)
    strip('work-road',[(1799,-2618),(1848,-2631),(1872,-2635)],15,GRAVEL,6)
    strip('site-limit',[(1804,-2604),(1851,-2616),(1877,-2621)],3,SETT,6)
    ribbon('silt',2102,2290,30,54,CONCRETE,4)
    ribbon('swale',1940,2260,21,24,GRASS)
    ribbon('bank',2340,2656,21,31,GRASS)
    ribbon('hedge',2355,2654,28,30.5,SHRUB)
    ribbon('shoulder',1940,2254,-30,-24,GRAVEL,3)
    ribbon('west-bank',2010,2200,-28,-25,SHRUB,4)
    for i,(a,b) in enumerate([(1995,2115),(2140,2240),(2350,2640)]):
        strip('gutter'+str(i),offset(a,b,21.5),.72,SETT,6)
    # Avoid planting over access cuts. Exclude paths even where OSM
    # ends at the parcel boundary without a connecting surface polygon.
    for i,coords in enumerate([[(1600,-2842),(1631,-2869)],[(1755,-2690),(1782,-2714)],
                               [(1794,-2610),(1835,-2620)]]):
        strip('access'+str(i),coords,6,ASPHALT_WALK,6)
    city.surfaces = Layer([replace.get(f.id,f) for f in city.surfaces]+extras)
    city.counts['surfaces'] = len(city.surfaces)
    city.verkko_plants = plantings(city,route)

    add('arcade',arcade(0,0),arcade(58,0),9.05)
    add('east',arcade(0,0),arcade(0,29.9),9.05)
    add('wash',(1728.434,-2518.515),(1735.24,-2498.725),6.33)
    add('portal',(1743.717,-2451.75),(1761.555,-2442.752),6.95)
    add('canopy',(1743.4,-2549.1),(1759.4,-2541.1),2.95)
    for key,count in [('b879273',4),('b879294',3),('b873165',2),('b873164',2),('b873166',2)]:
        f = city.buildings.by_id[key]
        ring = list(f.g.exterior.coords)
        edge = sh.Point(min(ring))
        segments = [LineString([a,b]) for a,b in zip(ring,ring[1:])]
        wall = max(segments,key=lambda l:l.length if l.distance(edge)<.2 else 0)
        a,b = sorted(wall.coords,key=lambda p:p[1])
        if wall.length>15:
            add('front',a,b,round(city.land.at(*wall.centroid.coords[0]),2),count)
    for a,b in [((1780,-2413),(1804,-2416)),((1779,-2429),(1802,-2432)),
                ((1772,-2388),(1770,-2409)),((1755,-2365),(1766,-2384))]:
        add('bays',a,b)
    # Survey lines are broken at gates. Further trim around transport
    # surfaces before fitting short fence panels to the lattice.
    boundaries = [city.ways.by_id['w'+str(n)].g for n in
                  (568691747,1027696076,1020372330,753393738,753393739,
                   568691749,568691750,130709460,61182954)]
    boundaries.append(LineString([(1799,-2612),(1828,-2619),(1860,-2627)]))
    boundaries.extend([LineString(offset(a,b,25.5)) for a,b in
                       [(1900,1967),(1980,2058),(2090,2228)]])
    for a,b in [(1985,2056),(2106,2179),(2360,2638)]:
        for i in range(a,b,24):
            ends = offset(i,i+1,21.5)
            add('drain',*ends,round(city.land.at(*ends.mean(axis=0)),2))
    for line in boundaries:
        omit = sh.union_all([f.g for f in city.surfaces.near(line,.4)
                             if f.get('road') or f.get('path') or f.id.startswith('verkko-access')])
        for piece in parts(line.difference(omit.buffer(.4))):
            if piece.length<3:
                continue
            shape = piece.simplify(.23)
            for a,b in zip(shape.coords,list(shape.coords)[1:]):
                span = LineString([a,b])
                n = int(np.ceil(span.length/3.5))
                if not n:
                    continue
                xy = points_at(span,np.linspace(0,span.length,n+1))
                heights = city.land.height(xy).round(2).tolist()
                add('fence',a,b,heights)
