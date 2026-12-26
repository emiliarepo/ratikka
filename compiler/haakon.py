"""Line 11, Haakoninlahdenpuisto. See docs/landmark-evidence.md for sources and assumptions."""
from collections import defaultdict
from math import ceil

import numpy as np
from scipy.ndimage import gaussian_filter
import shapely as sh
from shapely import LineString, Point, Polygon, box

from .geo import Feature, Layer, T, X0, Z0, points_at
from .layout import (ASPHALT_WALK, CONCRETE, CURB, CYCLE, FLOWERS, GRASS, GRAVEL,
                     PAVE, ROAD, ROCK, SHRUB, SOIL)
from .terrain import project_rail, smooth

# The neighbouring section starts at z=553. Preserve the Koirasaarentie tie-in.
WINDOW = box(3840, 155, 4250, 553)
ASTRID, TURUMA, POJAMA, DISA = 576084799, 1144907924, 1144902957, 546598803
VARIS, PITKA, STANSVIK = 576084784, 1207082854, 1223819945
PARK, PLAY = 1223773005, 1444339068
LEDGE = [(4119,410),(4126,404),(4132,394),(4136,382),(4137,369),(4130,345),(4126,333)]


def way(city, ref):
    return city.ways.by_id['w'+str(ref)].g


def grade(city, pair):
    """Continue the finished road section past the old spoil banks and into side streets."""
    x0,z0,x1,z1 = map(int, WINDOW.bounds)
    z,x = np.mgrid[z0:z1,x0:x1]
    area = np.s_[z0-Z0:z1-Z0,x0-X0:x1-X0]
    h = city.land.h[area]
    uv = np.column_stack((x.ravel(),z.ravel()))
    a,_,u = project_rail(pair[0],uv)
    b,_,v = project_rail(pair[1],uv)
    d = np.minimum(a,b).reshape(h.shape)
    target = (u+(v-u)*smooth(.5+(a-b)/4)).reshape(h.shape)-.035
    # Limit projection seams inside bends. Keep the existing rail and island
    # contact, with room for a level footway to the apartment thresholds.
    target = gaussian_filter(target, 3.5)
    blend = smooth((d-6)/6)
    weight = smooth((34-d)/16)
    out = h+(target-h)*weight
    # The 2021 DEM predates the excavation facing numbers 1 and 3. Lower the
    # works apron behind the kerb, leaving the cut farther back on the site.
    cut = smooth((x-4159+.5*(z-210)-5)/7)*smooth((315-z)/35)*smooth((z-165)/27)
    apron = target+np.clip(d-14,0,25)*.065
    out += (np.minimum(out,apron)-out)*cut*smooth((56-d)/25)

    # Local station in metres from the first OSM vertex. Tie into existing
    # road levels at the far ends and distribute the rise over the approach.
    for ref, half, stations, levels in (
        (PARK, 2.5, [0,30,85,110,146,185], [5.74,5.35,5.08,5.65,6.85,6.64]),
        (PLAY, 2.3, [0,8,27,32], [4.42,4.67,5.61,5.72]),
        (TURUMA, 5, [0,32,55,71], [10.21,9.52,9.55,9.68]),
        (POJAMA, 6, [0,34,46], [16.39,14.18,14.1]),
        (DISA, 6, [0,17,50,56], [9.32,9.47,11.58,11.69]),
        (VARIS, 5, [0,75,116,179,198], [13.44,18.48,18.26,14.24,14.1]),
        (PITKA, 5, [0,13,65,90,171], [9.72,9.73,7.88,8.38,13.94]),
        (STANSVIK, 5, [0,10,84], [9.33,9.48,15.88]),
    ):
        axis = way(city,ref)
        l,t,r,s = axis.buffer(16).bounds
        ix = (x>l)&(x<r)&(z>t)&(z<s)
        p = sh.points(x[ix],z[ix])
        side = sh.distance(p,axis)
        y = np.interp(sh.line_locate_point(axis,p),stations,levels)
        reach = 8 if ref in (PLAY,POJAMA,DISA,STANSVIK) else 12
        taper = smooth((half+10-side)/10)*smooth((d[ix]-reach)/8)
        if ref==PITKA:
            # Join the uphill side street without levelling its lower end.
            taper *= smooth((axis.length-sh.line_locate_point(axis,p))/15)
        out[ix] += (y-out[ix])*taper
    # Hold a shelf behind the stone edge below the exposed rock. The grid
    # steps up behind the coping and eases back into the existing hillside.
    offset = x-np.interp(z,*np.asarray(LEDGE[::-1]).T)
    shelf = smooth(offset/2)*smooth((12-offset)/7)*smooth((410-z)/7)*smooth((z-333)/9)
    out += np.maximum(0,target+.87-out)*shelf
    edge = np.minimum.reduce([z-z0,z1-z,x-x0,x1-x])
    blend *= smooth(edge/12)
    # Protect the shared junction even on builds with a different line 12 profile.
    corner = (x>4150)&(z<175)
    for route in city.routes:
        if route.key.startswith('12-'):
            gap,_,_ = project_rail(route,uv[corner.ravel()])
            blend[corner] *= smooth((gap-4)/4)
    dry = (~city.land.water[area]) & (blend>0)
    city.land.put(area,np.where(dry,h+(out-h)*blend,h))


def finishes(city):
    surfaces = list(city.surfaces)
    def add(key,g,material,priority=4):
        shape = g.intersection(WINDOW)
        if shape.area:
            surfaces.append(Feature('haakon/'+str(key),shape,dict(
                material=material,priority=priority,road=material==ROAD,
                path=material in (ASPHALT_WALK,CYCLE,PAVE))))

    # Private frontages outside the street inventory. Respect mapped plantings,
    # construction, courtyards, paths and YLRE finishes above this substrate.
    for ref in (1308497380,751160577,1308497381,1308497387,1308497382):
        add(ref,Polygon(way(city,ref)),PAVE,1.5)
    # Paved shared courtyards between registered building wings and roads.
    add('court',Polygon([(3853,374),(3881,267),(3909,176),(3983,222),
                         (3995,257),(4062,278),(4095,295),(4087,315),(4104,373),
                         (4058,410),(3995,462),(3944,387)]),PAVE,1.4)
    add('apron',Polygon([(3901,551),(3925,514),(3987,536),(3994,553)]),GRAVEL,1.4)
    add('play',Polygon(way(city,1573183079)),PAVE,1.5)
    add('back',Polygon([(3982,493),(4004,488),(4036,552),(3986,552)]),GRAVEL,1.4)
    for key in ('west','east','north','south'):
        strip = city.surfaces.by_id['koirasaaret-'+key+'-walk'].g
        add(key,strip.buffer(3.1),PAVE,3.2)
    for ref in (ASTRID,TURUMA,POJAMA,DISA,VARIS):
        axis = way(city,ref)
        add(ref,axis.buffer(5.45),ASPHALT_WALK,5.4)
        add(str(ref)+'-kerb',axis.buffer(2.94),CURB,5.6)
    for ref in (PITKA,STANSVIK):
        axis = way(city,ref)
        add(ref,axis.buffer(5.8),CONCRETE,4.1)
        add(str(ref)+'-base',axis.buffer(3.55),GRAVEL,4.2)
    # Paved neutral bands and an actual curb at the edges of the traffic lanes.
    # Work in the road margin where the cycle strip would pinch the walk against
    # a façade. Narrow the margin, keeping the 1.5 m cycle track and lane axes.
    for key in ('west','east'):
        prefix = 'koirasaaret-'+key
        road = city.surfaces.by_id[prefix+'-road'].g
        margin = city.surfaces.by_id[prefix+'-margin'].g
        cycle = city.surfaces.by_id[prefix+'-cycle'].g
        add(key+'-kerb',road.buffer(.22).difference(road),CURB,7.35)
        for bid in (('b877000','b874933') if key=='west' else ('b881926',)):
            wall = city.buildings.by_id[bid].g
            band = wall.buffer(4.17).intersection(margin.union(cycle))
            # Constrain the outside edge, then inset the same width. Only
            # change the street side, excluding driveways and carriageways.
            replacement = band.difference(wall.buffer(2.67)).difference(road.buffer(.24))
            add(bid+'-walk',band,ASPHALT_WALK,7.65)
            add(bid+'-cycle',replacement,CYCLE,7.7)

    # The north park is being landscaped. The south playground, meadow and
    # paved entries already have YLRE polygons. Retain the works yard west
    # of the gravel route and the old timber site office.
    park = Polygon(way(city,1223773008))
    add('park',park,GRASS)
    add('works',Polygon(way(city,1444339048)),GRAVEL)
    add('spine',way(city,PARK).buffer(1.95),GRAVEL,6.5)
    add('fork',LineString([(3861,383),(3896,403),(3912,408),(3929,401),(3942,403)]).buffer(1.38),GRAVEL,6.5)
    add('cross',LineString([(3904,444),(3912,425),(3936,419),(3950,414)]).buffer(1.55),GRAVEL,6.5)
    add('verge',LineString([(3971,469),(3968,455),(3962,437),(3946,408)]).buffer(4.4),GRASS)
    add('meadow',Polygon([(3868,393),(3909,397),(3926,404),(3908,407),(3887,402)]),FLOWERS,4.4)
    add('border',LineString([(3957,446),(3959,453),(3961,467),(3960,475)]).buffer(1.36),SHRUB,4.4)
    add('link',LineString([(3972,471),(3952,461),(3930,439),(3926,423)]).buffer(1.42),GRAVEL,6.5)
    add('garden',Polygon([(3967,485),(3959,478),(3963,451),(3970,472)]),FLOWERS,4.4)
    add('work-pad',Polygon([(3882,490),(3920,520),(3911,546),(3860,528)]),GRAVEL)
    add('school',Polygon(way(city,1444339054)),CONCRETE,3)
    add('site',Polygon(way(city,1445357736)),GRAVEL,3)
    add('bank',Polygon(way(city,1445357735)),ROCK,3)
    # Preserve a ledge above the cut through the rock, and expose the bench
    # behind the work fence along the north half of the hill.
    add('cut',Polygon([(4130,322),(4148,288),(4179,226),(4203,234),
                       (4174,306),(4154,326)]),GRAVEL,3)
    add('fill',Polygon([(4166,295),(4174,269),(4193,248),(4192,291)]),SOIL,3.1)
    for ref in (1144907928,1144907918,1069537187,1133540797,1144902958,1291589554,1144907926):
        add(ref,way(city,ref).buffer(1.55),PAVE,7.32)
    # Restore the four low median beds in OSM, with a clearance to both rails.
    avoid = sh.union_all([r.line.intersection(WINDOW).buffer(1.9) for r in city.routes if r.key.startswith('11-')])
    for ref in (1446891975,1446891976,1446891978,1446891979):
        bed = Polygon(way(city,ref)).difference(avoid)
        add(ref,bed,SHRUB,7.54)
    city.surfaces = Layer(surfaces)
    city.counts['surfaces'] = len(surfaces)


def prepare(city):
    routes = {r.key:r for r in city.routes}
    if '11-0' not in routes:
        return
    grade(city,(routes['11-0'],routes['11-1']))
    finishes(city)
    details(city)


def details(city):
    """Emit surveyed wall axes, estimated offsets and both ends of each sloping panel."""
    from .objects import rings
    city.haakon = defaultdict(list)
    city.haakon_walls = defaultdict(list)

    def segment(kind,key,a,b,value=0,depth=0):
        line = LineString([a,b])
        x,z = line.centroid.coords[0]
        if not WINDOW.covers(line):
            raise ValueError(f'Outside Haakoninlahdenpuisto: {key}')
        if depth:
            poly = line.buffer(depth*.5,cap_style='flat')
            if city.tracks.touches(poly,3.35) or city.buildings.touches(poly):
                raise ValueError(f'Check {key} clearance')
            left,top,right,bottom = poly.buffer(1).bounds
            for i in range(int(left//T),int(right//T)+1):
                for k in range(int(top//T),int(bottom//T)+1):
                    city.haakon_walls[i,k].append(['haakon/'+key,[r.round(2).tolist() for r in rings(poly)]])
        p,q = city.land.height(np.array([a,b],float))
        row = [kind,key,a[0],float(p),a[1],b[0],float(q),b[1],value]
        city.haakon[int(x//T),int(z//T)].append([*row[:2],*[round(v,3) for v in row[2:]]])

    def panels(kind,key,points,depth,height,length):
        for j,(a,b) in enumerate(zip(points,points[1:])):
            line = LineString([a,b])
            n = ceil(line.length/length)
            pts = points_at(line,np.linspace(0,line.length,n+1))
            for i,(p,q) in enumerate(zip(pts,pts[1:])):
                segment(kind,f'{key}/{j}/{i}',p,q,height,depth)

    # Guard rails w1455132666/7. Use the actual island backs with both ramps open.
    for ref,code in ((1455132666,'H0878'),(1455132667,'H0879')):
        plat = city.platforms.by_id[code]
        pts = np.array(plat.get('points'))[2:-2]
        rim = pts[:,[0,2]]+pts[:,[4,3]]*[-1,1]*(plat.get('width')+1.47)*plat.get('side')
        if not way(city,ref).buffer(.6).covers(LineString(rim)):
            raise ValueError(f'Recheck {code} guard alignment')
        panels('guard',str(ref),rim,.084,1.34,2)
    # A low retaining edge on the approach to the wooded rock cutting.
    panels('stone','rock',LEDGE,.52,1.06,2.4)
    panels('stone','park-edge',[(3958,474),(3956,464),(3950,453)],.48,.57,2.4)
    # Seats face the path, outside its walking width.
    for i,(a,b) in enumerate([((3967.9,465.3),(3968.4,467.3)),((3961.3,443.2),(3960.5,441.6)),
                              ((3940,406.5),(3938.4,405.6)),((3992,516),(3992.4,518))]):
        segment('seat','seat/'+str(i),a,b,.46,.61)
    # Discrete work fronts. Keep all side streets and the two gravel site gates clear.
    for key,points in (
        ('stansvik-n',[(4188,182),(4177,205)]),
        ('stansvik-s',[(4168,224),(4135,289)]),
        ('pitka',[(4089,432),(4116,412)]),
        ('helmi',[(4019,482),(4048,461),(4059,452)]),
        ('astrid',[(3920,529),(3913,546)]),
        ('park',[(3889,463),(3926,495)]),
    ):
        panels('fence',key,points,.24,1.95,3.45)
    for i,(a,b) in enumerate([((4150,280),(4153,274)),((4154,282),(4157,276)),
                              ((4107,432),(4112,428)),((3902,532),(3905,526))]):
        segment('storage','yard/'+str(i),a,b,i,2.5)
    for i,(x,z) in enumerate([(3997,531),(4006,543),(4007,522)]):
        segment('shade','play/'+str(i),(x-.08,z),(x+.08,z),i,.16)

    # Ends of vertical municipal LoD2 planes in local metres. The positive
    # normal faces the street. Preserve the cut-back upper floor on Turumankatu.
    for bid,a,b,roof in (
        ('b877256',(3985.87,464.12),(3997.13,455.46),31.50),
        ('b877000',(3997.13,455.46),(4049.28,415.20),27.10),
        ('b874933',(4064.09,404.97),(4098.04,376.81),30.20),
        ('b874933',(4102.97,373.01),(4086.84,323.41),30.20),
        ('b874933',(4085.75,314.12),(4096.54,293.33),30.20),
        ('b881926',(4053.38,471.53),(4003.80,487.87),15.70),
        ('b881926',(4066.53,442.37),(4053.38,471.53),20.50),
        ('b881926',(4016.79,512.13),(4023.67,524.98),15.70),
        ('b874073',(4119.81,246.71),(4125.72,234.86),31.30),
        ('b874073',(4130.38,225.50),(4137.30,211.64),31.30),
        ('b874075',(4153.29,179.38),(4163.66,159.09),30.70),
    ):
        key = f'{bid}/{a[0]}'
        line = LineString([a,b])
        if not city.buildings.by_id[bid].g.buffer(2).covers(line):
            raise ValueError('Recheck '+key)
        kind = 'school' if bid=='b881926' else 'flats' if bid=='b877256' else 'base'
        # The district renderer already supplies Turumankatu's upper balconies.
        # Sample shorter façades on the steep, curved school forecourt.
        n = ceil(line.length/11) if kind=='school' or bid=='b874933' else 1
        pts = points_at(line,np.linspace(0,line.length,n+1))
        for i,(p,q) in enumerate(zip(pts,pts[1:])):
            segment(kind,f'{key}/{i}',p,q,roof)

    # Small urban trees, deliberately separate from the municipal registry.
    # Check clearance again in Space.generate_trees when grading is final.
    trees = list(city.trees)
    for x,z in [(3965,478),(3963,469),(3950,448),(3944,430),(3944,414),(3918,399),
                (3892,394),(3870,392),(3932,428),(3930,408),(3977,467),
                (3978,513),(3966,526),(3992,504),
                (4105,357),(4101,345),(4097,333),
                (4124,389),(4127,378),(4125,361),(4122,350)]:
        p = Point(x,z)
        if city.tracks.touches(p,4) or city.buildings.touches(p,2.6):
            continue
        trees.append(Feature(f'haakon/tree/{x}/{z}',p,dict(kokoluokka='10 cm',suku='Betula' if x%3 else 'Tilia')))
    city.trees = Layer(trees)
    city.counts['trees'] = len(trees)


def attach(raw,city):
    key = raw['i'],raw['k']
    if key in getattr(city,'haakon',{}):
        raw['haakon'] = city.haakon[key]
    if key in getattr(city,'haakon_walls',{}):
        raw['walls'] = [*raw['walls'],*city.haakon_walls[key]]
