"""Street finishes and construction boundaries, Nihti to Antareksenkatu."""
from collections import defaultdict
from math import atan2, ceil

import numpy as np
import shapely as sh
from shapely import LineString, Point, Polygon, box
from shapely.affinity import rotate

from .geo import Feature, Layer, X0, Z0, parts
from .layout import CONCRETE, GRAVEL, SETT, STONE, PAVE, CURB, PATH_WIDTH, main_surface
from .space import tile_key

# Entrance nodes in the Helsinki PBF. The filtered ways file omits these tags.
DOORS = {
    12175030357: (1495.74,-980.16), 14410827785: (1603.71,-971.99),
    7674132249: (1845.22,-1382.23), 7674132258: (1838.44,-1352.11),
    7948992615: (1818.44,-1263.92), 7673593613: (1901.41,-1534.6),
    7673632987: (1891.71,-1489.64), 7675889355: (1868.51,-1471.19),
    7675889357: (1870.19,-1478.52), 7675889361: (1874.09,-1495.53),
    3601262772: (1900.05,-1633.04), 7673489858: (1901.37,-1638.33),
    7673489856: (1921.03,-1622.09),
}
# Project shop points onto the street elevation of their own building only.
FOOD = {'b874079': [(9620810044,1819.63,-1279.43)],
        'b874151': [(7947199458,1822.79,-1294.72),(12405011328,1824.96,-1307.37)],
        'b794564': [(13114017401,1838.67,-1371.69)],
        'b878362': [(11916537949,1443.98,-1018.27)],
}


def promenade(city):
    """Continue the dry granite walk to the coping, beyond the DEM falloff."""
    land = city.land
    x,z = np.meshgrid(np.arange(1790,1884),np.arange(-1405,-1095))
    # Aallonhalkoja. Take the parallel inner path as the local datum.
    inner = 1824.9 - .217*(z+1167.3)
    d = x-inner
    wet = land.water[z-Z0,x-X0]
    h = land.h[z-Z0,x-X0]
    ref = land.h[z-Z0,np.rint(inner).astype(int)-X0]
    weight = np.clip(np.minimum.reduce([d/3, (13-d)/3, (z+1405)/16, (-1096-z)/12]),0,1)
    # Preserve the three lower water stairways.
    for key in ('w1067697750','w1067697751','w1067697753'):
        g = city.ways.by_id[key].g
        weight *= np.clip((sh.distance(sh.points(x,z),g)-.55)/1.8,0,1)
    target = ref - np.clip(d,0,6)*.017
    use = (~wet) & (weight>0) & (h<target) & (ref>2.9)
    land.put((z[use]-Z0,x[use]-X0),(h+(target-h)*weight)[use])


def stairs(land,axis):
    # The walking model follows a continuous slope underneath the risers.
    start,end = np.array(axis.coords)
    t = (end-start)/axis.length
    n = np.array([-t[1],t[0]])
    x,z = np.meshgrid(np.arange(1785,1805),np.arange(-1202,-1180))
    u = (np.stack([x,z],axis=-1)-start) @ np.stack([t,n]).T
    s,d = u[:,:,0],abs(u[:,:,1])
    weight = np.clip(np.minimum.reduce([s/2,(axis.length+1-s)/2,(3.2-d)/1.5]),0,1)
    low,high = land.height(np.array([start,end]))
    first,last = 3.4,15.2
    ramp = low+(high-low)*np.clip((s-first)/(last-first),0,1)
    h = land.h[z-Z0,x-X0]
    land.put((z-Z0,x-X0),h+(ramp-h)*weight)
    count = ceil((high-low)/.17)
    points = start+np.linspace(first,last,count+1)[:,None]*t
    return np.column_stack((points[:,0],np.linspace(low,high,count+1),points[:,1])).round(3).tolist()


def prepare(city):
    if not any(r.key=='13-0' for r in city.routes):
        return
    promenade(city)
    passage = city.ways.by_id['w1285960458']
    if passage.get('tunnel')!='building_passage' or passage.get('highway')!='steps':
        raise ValueError('Recheck Aallonhalkoja 9 passage')
    city.sompa_steps = stairs(city.land,passage.g)
    city.sompa_cut = passage.g.buffer(1.42,cap_style='square')
    city.sompa = defaultdict(list)
    city.sompa_blocks = {}
    surfaces = list(city.surfaces)

    def finish(key,g,mat,priority=4):
        surfaces.append(Feature('sompa/'+key,g,dict(material=mat,priority=priority)))

    def place(kind,key,x,z,yaw,length,depth):
        y = city.land.at(x,z)
        city.sompa[tile_key(x,z)].append([kind,key,round(x,2),round(y,2),round(z,2),
                                           round(yaw,5),round(length,2),round(depth,2)])
        shape = rotate(box(x-length/2,z-depth/2,x+length/2,z+depth/2),
                       yaw,use_radians=True)
        city.sompa_blocks[key] = shape

    finish(passage.id,city.sompa_cut,STONE,9)
    # Fill survey gaps only. YLRE edges, streets and paths keep precedence.
    for key in ('w1024835270','w1420867823','w1420867824','w1315687421','w1298618201'):
        axis = city.ways.by_id[key].g
        finish(key,axis.buffer(3.35),GRAVEL)
        finish(key+'/edge',axis.buffer(3.65).difference(axis.buffer(3.35)),CURB)
    for key in ('w1082941349','w1272212791','w1082941348','w1082941350','w1082941352'):
        finish(key,city.ways.by_id[key].g.buffer(5.2),SETT)
    # Hiekkasilta and Junonkadun silta landing fans, outside the water cut.
    for key,ring in {
        'hiekka':[(1682,-974),(1702,-998),(1717,-1004),(1731,-991),(1711,-974),(1691,-965)],
        'juno':[(1839,-1419),(1858,-1418),(1878,-1413),(1874,-1396),(1847,-1400)],
        'parru':[(1856,-1437),(1861,-1451),(1886,-1444),(1880,-1431)],
        'loop':[(1404,-966),(1498,-969),(1503,-958),(1412,-955)],
        'tihtaali':[(1520,-976),(1683,-980),(1681,-966),(1520,-961)],
        'satama':[(1486,-945),(1688,-951),(1687,-940),(1486,-935)],
    }.items():
        # A nearby feature may be the full length of a line. Clip before
        # noding overlapping services and buffering, beyond the cut margin.
        area = Polygon(ring)
        halo = area.envelope.buffer(4, join_style='mitre')
        avoid = sh.union_all([f.g.intersection(halo) for f in city.tracks.near(area,4)])
        fan = area.difference(avoid.buffer(2.2))
        finish(key,fan,STONE)
    # Paved margins reconnect the public paths with thresholds and courtyards.
    route = LineString(next(r for r in city.routes if r.key=='13-0').xy[:951])
    city.sompa_route = route
    loop = box(1390,-1060,1533,-960)
    for f in city.buildings.near(route.union(loop),32):
        if f.g.bounds[1] < -1700:
            continue
        finish(f.id,f.g.buffer(2.8,join_style='mitre'),PAVE,3)
        finish(f.id+'/plinth',f.g.buffer(.68,join_style='mitre'),SETT,5)
    for key,(x,z) in DOORS.items():
        p = Point(x,z)
        paths = [f for f in city.ways.near(p,10) if f.get('highway') in PATH_WIDTH
                 and main_surface(f) and not f.get('layer') and not f.g.is_ring]
        if paths:
            path = min(paths,key=lambda f:p.distance(f.g))
            finish(str(key),sh.shortest_line(p,path.g).buffer(1.05),STONE,6)

    # Break the two active parcels into work bays. Clip at all public ways,
    # including unfinished streets and the non-revenue turning track.
    area = box(1370,-1145,1720,-870)
    keep = [f.g.buffer(4) for f in city.tracks.near(area,5)]
    keep += [f.g.buffer(3) for f in city.buildings.near(area,4)]
    keep += [f.g.buffer(4.5 if f.get('highway') not in PATH_WIDTH else 1.8)
             for f in city.ways.near(area,6) if f.get('highway') and main_surface(f)]
    keep += [f.g.buffer(1) for f in city.platforms.near(area,2)]
    clear = sh.union_all(keep)
    for parcel,lines in {
        'w1113132956': [[(1388,-923),(1573,-927)],[(1608,-928),(1699,-931)],
                        [(1490,-924),(1490,-896)],[(1680,-930),(1674,-901)]],
        'w1113132955': [[(1465,-1068),(1491,-1112)],[(1477,-1098),(1509,-1080)],
                        [(1465,-1068),(1493,-1052)],[(1499,-1049),(1517,-1039)],
                        [(1521,-1038),(1563,-1061)],[(1636,-979),(1645,-1018)]],
    }.items():
        soil = Polygon(city.ways.by_id[parcel].g).buffer(0)
        for j,ends in enumerate(lines):
            edge = LineString(ends).intersection(soil).difference(clear)
            for m,part in enumerate(parts(edge)):
                if part.length<3:
                    continue
                a,b = part.coords[0],part.coords[-1]
                yaw = atan2(b[1]-a[1],b[0]-a[0])
                key = f'{parcel}/{j}/{m}'
                finish(key,part.buffer(1.15),GRAVEL)
                count = ceil(part.length/4.2)
                for i in range(count):
                    p = part.interpolate((i+.5)/count,normalized=True)
                    place('fence',f'{key}/{i}',p.x,p.y,yaw,part.length/count,.28)
    for i,(x,z,yaw,kind) in enumerate([
        (1456,-915,-.02,'hut'),(1463,-915,-.02,'bin'),(1515,-916,-.02,'hut'),
        (1559,-910,-.02,'bin'),(1638,-915,-.03,'hut'),(1645,-915,-.03,'hut'),
        (1664,-921,-.03,'bin'),(1494,-1078,.52,'bin'),(1502,-1073,.52,'hut')]):
        p = Point(x,z)
        if p.distance(clear)>4 and city.land.at(x,z)>2:
            finish(f'yard{i}',p.buffer(6.6),CONCRETE)
            place(kind,f'w111313295{6 if z>-950 else 5}/yard/{i}',x,z,yaw,6,2.45)
    for i,(x,z,yaw) in enumerate([(1660,-902,-.28),(1504,-1092,.46)]):
        if Point(x,z).distance(clear)>5 and city.land.at(x,z)>2:
            finish(f'crane{i}',Point(x,z).buffer(5),CONCRETE)
            place('crane',f'w111313295{6-i}/crane/{i}',x,z,yaw,4.6,4.6)

    # Reversible timber seating with low planting, in the deep plaza margins.
    # Keep the OSM through lines, track sweeps and the landing fan open.
    for i,(x,z,yaw) in enumerate([(1447,-964,-.035),(1456,-964.3,-.035),(1473,-964.9,-.035),
                                  (1635,-966.4,-.035),(1645,-966.7,-.035),(1666,-967.4,-.035),
                                  (1875,-1407,-1.35),(1695,-967,-.88),(1848,-1410,.23)]):
        p = Point(x,z)
        if (city.tracks.touches(p,4.6) or city.platforms.touches(p,2.7) or city.buildings.touches(p,2.3)
                or city.trees.touches(p,2.6) or city.land.at(x,z)<3):
            continue
        shape = rotate(box(x-1.9,z-.64,x+1.9,z+.64),yaw,use_radians=True)
        if any(f.get('highway') and not f.g.is_ring for f in city.ways.near(shape,.9)):
            continue
        place('seat',f'sompa/seat/{i}',x,z,yaw,3.8,1.28)
        finish(f'seat{i}',shape.buffer(.65),SETT,6)
    city.surfaces = Layer(surfaces)
    city.counts['surfaces'] = len(surfaces)


TENANTS = {9620810044:("Putte's","restaurant"),7947199458:("Takapiha","pub"),
           12405011328:("The Butter Boys","restaurant"),13114017401:("Bui Ramen","restaurant"),
           11916537949:("Kotipizza","restaurant")}
LABELS = {14410827785:'8C'}


def frontages(city,b,shape):
    """Use physical ground walls, leaving openings and soffits clear."""
    terrain = city.land
    fronts = []
    panels = []
    tunnel = []
    for poly in parts(sh.orient_polygons(shape.simplify(.055),exterior_cw=True)):
        if poly.geom_type!='Polygon':
            continue
        coords = np.array(poly.exterior.coords)
        for a,c in zip(coords,coords[1:]):
            line = LineString([a,c])
            length = line.length
            if length<2.1:
                continue
            t = (c-a)/length
            n = np.array([-t[1],t[0]])
            mid = (a+c)/2
            if b['id']=='b873795' and city.sompa_cut.boundary.distance(Point(mid))<.035:
                steps = np.linspace(.08,length-.08,ceil(length)+1)
                points = a + steps[:,None]*t + n*.06
                tunnel.append(np.column_stack((points[:,0],terrain.height(points),points[:,1])).round(2).tolist())
                continue
            # The west elevation of Junonkatu 4 leans out 1.5 m from
            # ground to eaves. Vertical shop glass would cut those wedges.
            if b['id']=='b741791' and mid[0]<1926 and mid[1]<-1600:
                continue
            # Include canal returns and plaza faces, exclude adjoining buildings.
            street = city.sompa_route
            if mid[0]<1530:
                street = city.tracks.nearest(Point(mid)).g
            if line.distance(street)>26 or line.distance(street)<LineString([a+n,c+n]).distance(street)-.25:
                continue
            outside = LineString([a+t*.5+n*.58,c-t*.5+n*.58])
            if shape.buffer(.1).intersects(outside):
                continue
            if any(f.id!=b['id'] and f.g.intersects(outside) for f in city.buildings.near(outside)):
                continue
            wall = [*a,*c]
            shops,doors = [],[]
            for ident,x,z in FOOD.get(b['id'],[]):
                p = Point(x,z)
                if line.distance(p)>4.8 or length<3.4 or not .1<np.dot([x,z]-a,t)<length-.1:
                    continue
                width = min(length-.5,6.7)
                u = float(np.clip(line.project(p),width/2+.18,length-width/2-.18))
                name,kind = TENANTS[ident]
                shops.append(dict(id='n'+str(ident),x=round(u,2),y=round(terrain.at(*(a+t*u+n*.3)),2),
                                  name=name,kind=kind,width=round(width,2)))
            for ident,q in DOORS.items():
                p = Point(q)
                u = line.project(p)
                if line.distance(p)>2.05 or min(u,length-u)<.45:
                    continue
                u = max(1.,min(length-1.,u))
                label = LABELS.get(ident,b['address'].split(' ')[-1])
                doors.append(dict(id='n'+str(ident),x=round(u,2),y=round(terrain.at(*(a+t*u+n*.35)),2),
                                  label=label))
            # The tunnel side walls were consumed above. Stop frames short
            # of the opening, including oblique wall ends at the portals.
            if shops or doors:
                fronts.append(dict(wall=wall,shops=shops,doors=doors))
            # Plinth, storey-height screens and entry niches follow local grade.
            count = max(1,round(length/4.15))
            for i in range(count):
                u = length*(i+.5)/count
                pos = a+t*u
                if b['id']=='b873795' and Point(pos).distance(city.sompa_cut)<length/count*.5+.15:
                    continue
                h = terrain.height(np.array([pos-t*length/count*.48,pos,pos+t*length/count*.48])+n*.32)
                if np.ptp(h)>.65:
                    continue
                clear = min([abs(u-d['x'])-.95 for d in doors]+[abs(u-s['x'])-s['width']/2 for s in shops]+[100])
                panels.append([*pos.round(2),round(atan2(t[1],t[0]),5),round(length/count,2),
                               round(float(h[1]),2),round(float(min(h)),2),clear>length/count*.46])
    if panels or tunnel:
        b['sompa'] = dict(fronts=fronts,panels=panels)
        if tunnel:
            b['sompa'].update(tunnel=tunnel,steps=city.sompa_steps,head=SOFFIT)


def complete(city,blocks):
    """Run after wall consolidation, including a one-metre collision halo."""
    if not hasattr(city,'sompa'):
        return
    from .walls import compile_walls,outlines
    barriers = {key:outlines(g) for key,g in city.sompa_blocks.items()}
    sites = {key:[dict(id=item[1]) for item in rows] for key,rows in city.sompa.items()}
    for key,rows in compile_walls(sites,city.land.height,barriers).items():
        blocks.walls[key].extend(rows)
    for key,buildings in blocks.by_tile.items():
        if not (7<=key[0]<=10 and -9<=key[1]<=-5):
            continue
        for b in buildings:
            if b['id'] in ('b878604','b878834') or b['top']-b['base']<8:
                continue
            shape = city.buildings.by_id[b['id']].g
            if shape.bounds[1]<-1700 or (shape.distance(city.sompa_route)>27 and
                                         not shape.intersects(box(1390,-1055,1526,-959))):
                continue
            wall = sh.union_all([Polygon(r[0],r[1:]) for ident,r in blocks.walls[key] if ident==b['id']])
            if not wall.is_empty:
                frontages(city,b,wall)


SOFFIT = 9.45


def open_passage(mesh,cut):
    """Retain the LoD2 roof and outline. Split the flat shell at the soffit.

    The lower street is at +3.3, the raised court +6.3. Clearance and
    2.84 m width are inferred, not a measured portal section.
    """
    from .objects import polygons,prism
    normal = np.cross(mesh[:,1]-mesh[:,0],mesh[:,2]-mesh[:,0])
    roof = mesh[normal[:,1]>.99*np.linalg.norm(normal,axis=1)]
    outline = sh.union_all(sh.polygons(roof[:,:,[0,2]]))
    if np.ptp(roof[:,:,1])>.02 or not 38<outline.intersection(cut).area<52:
        raise ValueError('Recheck Aallonhalkoja 9 roof and passage alignment')
    low,high = mesh[:,:,1].min(),mesh[:,:,1].max()
    head = SOFFIT
    out = [roof]
    for g,bottom,top in [(outline,head,high),(outline.difference(cut),low,head)]:
        for poly in polygons(g):
            faces = prism(poly,bottom,top)
            cap = (faces[:,:,1]==top).all(axis=1)
            out.append(faces[~cap])
            if bottom==low:
                floor = faces[cap,::-1].copy()
                floor[:,:,1] = low
                out.append(floor)
    for poly in polygons(outline.intersection(cut)):
        faces = prism(poly,low,head)
        out.append(faces[(faces[:,:,1]==head).all(axis=1),::-1])
    return np.concatenate(out)
