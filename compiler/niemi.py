"""Koirasaaret in transition. Local survey controls and temporary works, in metres."""
from collections import defaultdict
import math

import numpy as np
from scipy.ndimage import distance_transform_edt
import shapely as sh
from shapely.ops import substring

from .geo import Feature, Layer, T, X0, Z0, digest
from .layout import ASPHALT_WALK, CYCLE, GRASS, GRAVEL, PAVE, ROAD, ROCK, SETT, SHRUB, SOIL, STONE
from .terrain import project_rail, smooth


# Keep the named side streets continuous through gaps in the municipal inventory.
def _axis(city, *refs):
    return sh.line_merge(sh.MultiLineString([city.ways.by_id[f'w{i}'].g for i in refs]))


def _grade(city, routes):
    # The 2021 DTM predates the fill. Keep the existing rail strip, water
    # mask and northern tie. Carry the street profiles into the work plots.
    z,x = np.mgrid[553:948,3730:4032]
    region = np.s_[553-Z0:948-Z0,3730-X0:4032-X0]
    h, wet = city.land.h[region],city.land.water[region]
    points = np.column_stack((x.ravel(),z.ravel()))
    rail = np.minimum.reduce([project_rail(r,points)[0] for r in routes]).reshape(h.shape)
    weight = smooth((rail-11)/8)*smooth((z-553)/20)*smooth((948-z)/27)*smooth((x-3730)/45)
    # Mirandankuja, Saaristolaivastonkatu and the southbound tie. Local
    # slope along the built frontage, then the lower level of the works yard.
    west = 4.3+.021*(3892-x)-.011*(z-658)
    shore = 3.78+.21*smooth((730-z)/55)
    level = shore+smooth((3890-x)/30)*(west-shore)*smooth((747-z)/60)
    level += .62*smooth((654-z)/85)
    level += (.35*np.sin((x+z)*.055)-.52)*smooth((z-840)/34)
    # Preserve the small granite knoll in 49297 and the spoil bank opposite.
    knoll = ((x-3887+.35*(z-758))/27)**2+((z-758)/28)**2
    level += 2.24*smooth(1-knoll)
    core = ((x-3929+.8*(z-711))/39)**2+((z-711)/21)**2
    level += .88*smooth(1-core)
    zone = smooth((4019-x)/21)*smooth((z-612)/25)
    zone *= np.maximum(smooth((z-640)/26),smooth((3869-x)/29))
    # Do not pull down the courtyard behind the measured street wall.
    zone *= smooth((z-.383*(x-3838)-617)/20)
    grade = h+(level-h)*zone
    # Carry the northern footway to Mirandankatu over the old excavation.
    approach = smooth((x-3925)/21)*smooth((4031-x)/20)*smooth((709-z)/15)
    grade += (3.85+.006*(690-z)-grade)*approach
    shape = sh.points(points)
    for refs,start,end,width in [
            ((576084797,),6.35,4.23,9), ((443929537,),6.4,3.8,11),
            ((1556615013,1556615014,576084800),3.57,3.25,8)]:
        axis = _axis(city,*refs)
        if refs[0]==443929537:
            axis=substring(axis,axis.length-136,axis.length)
        if refs[0]==1556615013:
            axis=substring(axis,0,131)
        t = sh.line_locate_point(axis,shape).reshape(h.shape)/axis.length
        distance = sh.distance(axis,shape).reshape(h.shape)
        grade += (start+t*(end-start)-grade)*smooth((width+12-distance)/12)
    # Riprap ends at the original surveyed sea polygon. Keep the graded
    # strip wider than the largest block in the stone facing.
    coast = distance_transform_edt(~wet)
    slope = smooth((z-721)/18)*smooth((914-z)/32)*smooth((x-3950)/15)
    grade += (.38+(grade-.38)*smooth((coast-.5)/8)-grade)*slope
    city.land.put(region,np.where(wet,h,h+(grade-h)*weight))


def _paving(city, add):
    # An unbuilt block is compacted aggregate, not meadow. Use the existing
    # asphalt, setts, gritted path, soil and rock finishes in the terrain kit.
    fill = sh.Polygon([(3740,617),(3808,592),(3878,652),(3923,556),(3976,556),
                       (4008,685),(4029,721),(3991,929),(3740,923)])
    add('reclamation',fill,GRAVEL,3)
    # The maintained footway has a band of small granite paving out to
    # the rail. The temporary road forks into the material yards to the south.
    sea_side=sh.LineString([(3941,840),(3965,797),(3989,753),(4001,730)])
    add('promenade',sea_side.buffer(-4.3,single_sided=True),SETT,6.7)
    add('rubble-toe',sea_side.buffer(2.2,single_sided=True),ROCK,6.7)
    add('laydown',sh.LineString([(3952,583),(3962,623),(3974,636)]).buffer(8.5),GRAVEL,5.5)
    for name,coords in {
        'miranda':[(3755,618),(3806,606),(3837,644),(3870,668),(3854,710),(3775,679)],
        'east':[(3956,568),(3978,578),(4002,697),(3920,653)],
        'south':[(3841,824),(3920,855),(3957,920),(3811,913)],
        'west':[(3748,699),(3839,742),(3814,790),(3740,810)],
        'inner':[(3902,677),(3976,711),(3955,755),(3934,761),(3888,706)]
    }.items():
        add(name,sh.Polygon(coords),SOIL,4)
    for name,coords,radius in [
        ('north',[(3898,692),(3917,695),(3959,716),(3962,724)],5),
        ('point',[(3916,738),(3938,750),(3951,748)],3),
        ('bund',[(3770,767),(3794,776),(3813,783)],5),
        ('grade',[(3923,868),(3938,864),(3954,867)],6),
        ('apron',[(3762,712),(3802,728),(3834,747),(3824,768)],7),
        ('piles',[(3769,624),(3793,630),(3813,655)],8),
        ('cut',[(3934,633),(3944,650),(3956,650)],10)]:
        add('stone-'+name,sh.LineString(coords).buffer(radius),ROCK,4.2)
    add('bank',city.land.sea.union(sh.box(3960,716,4030,933)).boundary.intersection(
        sh.box(3960,724,4025,919)).buffer(9).intersection(sh.box(3950,715,4031,929)),ROCK,4.3)
    add('knoll',sh.Polygon([(3875,729),(3893,737),(3920,778),(3863,786),(3866,753)]),GRASS,5)
    add('outcrop',sh.Polygon([(3884,743),(3893,749),(3901,767),(3886,781),(3871,773)]),ROCK,5.1)
    add('heath',sh.LineString([(3874,743),(3890,748),(3900,757)]).buffer(3.2),SHRUB,5.2)
    # Diagonal and bayside links include both ends, even where an OSM path
    # meets the middle of the street. Preserve the carriageway and cycle lane.
    for ref,half,kind in [(1078172057,2.4,ASPHALT_WALK),(1574124897,2,ASPHALT_WALK),
                          (1133540805,1.9,PAVE),(1194422855,1.7,STONE),
                          (1574124901,1.7,STONE),(1574124902,1.7,STONE)]:
        add(str(ref),_axis(city,ref).buffer(half),kind,7.5)
    south = substring(_axis(city,1556615013,1556615014,576084800),0,130)
    add('laivakoira',south.buffer(6.6),ASPHALT_WALK,7.2)
    add('laivakoira-road',south.buffer(3.45),ROAD,8.2)
    miranda = _axis(city,576084794)
    add('miranda-verge',miranda.buffer(-7.1,single_sided=True),SETT,7.35)
    add('miranda-walk',miranda.buffer(-10.2,single_sided=True),PAVE,7.21)
    # Material breaks under the construction haul roads, beyond public paths.
    for i,coords in enumerate([
        [(3892,705),(3912,721),(3945,733),(3955,729)],
        [(3771,651),(3839,682),(3845,693),(3819,698)],
        [(3976,571),(3983,641),(3962,647),(3947,668)],
        [(3837,881),(3895,901),(3954,892)],
        [(3824,850),(3885,874),(3922,886),(3955,889)]]):
        lane=sh.LineString(coords)
        add(f'haul-{i}',lane.buffer(3.1),GRAVEL,5.4)
        for side in (-1,1):
            add(f'rut-{i}-{side}',lane.offset_curve(side*1.14).buffer(.29),SOIL,5.5)


def prepare(city):
    routes = [r for r in city.routes if r.key in ('11-0','11-1')]
    if not routes:
        return
    if len(routes)!=2:
        raise ValueError('Koirasaaret requires both directions')
    _grade(city,routes)
    surfaces,trees,objects,walls = [],[],defaultdict(list),defaultdict(list)
    city.niemi_blocks = []
    city.niemi = objects,walls

    def add(name,g,kind,priority):
        surfaces.append(Feature('niemi-'+name,g,dict(material=kind,priority=priority,
            road=kind==ROAD,path=kind in (CYCLE,ASPHALT_WALK,PAVE,STONE))))

    def block(key,g):
        city.niemi_blocks.append(g)
        a,b,c,d = g.bounds
        ring = np.asarray(g.exterior.coords)[:-1].round(2).tolist()
        for i in range(math.floor((a-1)/T),math.floor((c+1)/T)+1):
            for k in range(math.floor((b-1)/T),math.floor((d+1)/T)+1):
                walls[i,k].append(['niemi-'+key,[ring]])

    def place(key,kind,x,z,angle=0,length=1,rise=0,y=None):
        height = city.land.at(x,z) if y is None else y
        objects[math.floor(x/T),math.floor(z/T)].append(
            [kind,round(x,3),round(float(height),3),round(z,3),round(angle,5),
             round(length,3),round(float(rise),3),'niemi-'+key])

    _paving(city,add)
    _plant(city,trees,add,place)
    _works(city,block,place)
    _bank(city,place)
    _street(city,place)
    city.niemi_crossing = _crossing(city)
    city.surfaces = Layer([*city.surfaces,*surfaces])
    city.trees = Layer([*city.trees,*trees])
    city.counts['surfaces'],city.counts['trees'] = len(city.surfaces),len(city.trees)


def _plant(city,trees,add,place):
    # Plan 30094/100. Put saplings in the granite margin, clear of the actual
    # (wider) boarding areas, the diagonal, existing trees and crossings.
    rows = [
        ('north',576084794,-5.95,[20,38,56,74]),
        ('haakon',1217137531,-5.95,[28,44,55]),
        ('low',1292909327,-5.95,[21,35]),
        ('west',1292909327,5.95,[20,35]),
        ('bottom',1217137530,-5.95,[24]),
        ('south',1217137530,6.1,[16,36]),
        ('bend',996658560,-5.95,[13]),
        ('bay',996658560,6,[50,61,126,137]),
        ('rise',980848748,-6.06,[64,90,111]),
        ('fall',980848748,6.06,[64,91,111])]
    for name,ref,side,stations in rows:
        axis=_axis(city,ref)
        for s in stations:
            a,b = axis.interpolate(s-1),axis.interpolate(s+1)
            angle=math.atan2(b.y-a.y,b.x-a.x)
            x,z = axis.interpolate(s).coords[0]
            x,z = x-side*math.sin(angle),z+side*math.cos(angle)
            p=sh.Point(x,z)
            if (city.tracks.touches(p,3.7) or city.platforms.touches(p,1.1) or
                    city.trees.touches(p,4) or city.buildings.touches(p,2) or
                    any(g.get('material') in (ROAD,CYCLE) and g.g.distance(p)<.77
                        for g in city.surfaces.near(p,.8) if g.get('priority')>=7.6)):
                continue
            key=f'{name}-{s}'
            add(key+'-grate',p.buffer(.92,quad_segs=5),SOIL,7.8)
            trees.append(Feature('niemi-'+key,p,dict(genus='Tilia',kokoluokka='5 cm')))
            place(key,'stake',x,z,angle)
    for i,(x,z) in enumerate([(3878,749),(3898,765),(3886,770),(3874,764),(3903,773)]):
        trees.append(Feature(f'niemi-knoll-{i}',sh.Point(x,z),
                     dict(genus='Betula' if i%2 else 'Pinus',kokoluokka='23 cm')))


def _works(city,block,place):
    # Break the perimeter into short panels, sampling both feet. Continuous
    # outlines cross cell seams, so walking cannot slip through a streamed join.
    for name,kind,coords in [
        ('north','mesh',[(3898,696),(3905,678),(3967,708),(3974,718),(3952,757)]),
        ('point','mesh',[(3948,764),(3937,766),(3913,734),(3898,714)]),
        ('west-yard','barrier',[(3818,799),(3803,795),(3793,792)]),
        ('west-stock','mesh',[(3808,837),(3790,841),(3776,836)]),
        ('west','mesh',[(3867,668),(3839,658),(3816,653)]),
        ('cut','barrier',[(3870,673),(3855,711)]),
        ('yard','mesh',[(3833,743),(3814,790)]),
        ('south','barrier',[(3851,818),(3897,836)]),
        ('south-gate','mesh',[(3910,855),(3931,862),(3956,854)]),
        ('cutting','mesh',[(3801,874),(3812,845),(3815,838)]),
        ('low','mesh',[(3856,797),(3865,805),(3904,819),(3915,817),(3924,809)]),
        ('east','mesh',[(3923,652),(3970,674),(3983,677)]),
        ('gate','barrier',[(3916,645),(3933,601)]),
        ('shore','rail',[(3941,840),(3965,797),(3989,753),(4001,730)])]:
        for j,(a,b) in enumerate(zip(coords,coords[1:])):
            line=sh.LineString([a,b])
            key=f'{name}-{j}'
            block(key,line.buffer(.27 if kind=='barrier' else .105,cap_style='flat'))
            count=math.ceil(line.length/(3.5 if kind!='rail' else 2.5))
            angle=math.atan2(b[1]-a[1],b[0]-a[0])
            xs,zs=np.linspace(a,b,count+1).T
            ys=city.land.height(np.column_stack((xs,zs)))
            for n in range(count):
                place(f'{key}-{n}',kind,xs[n],zs[n],angle,line.length/count,
                      ys[n+1]-ys[n],ys[n])
    for key,kind,x,z,angle,length,width in [
        ('dig','digger',3917,704,.74,4.7,3.3),
        ('west-cut','digger',3810,812,2.91,4.7,3.3),
        ('stock','box',3802,844,-.33,6.1,2.5),
        ('stock-2','box',3795,846,-.33,6.1,2.5),
        ('stock-3','box',3788,848,-.33,6.1,2.5),
        ('stock-4','pipes',3812,803,.22,6.1,2.7),
        ('haul','digger',3846,876,2.7,4.7,3.3),
        ('store','box',3948,734,-.49,6.1,2.5),
        ('storage','box',3949.6,737,-.49,6.1,2.5),
        ('foreman','hut',3830,665,.37,9.3,3.2),
        ('crew','hut',3818,660,.37,9.3,3.2),
        ('supplies','box',3813,666,.37,6.1,2.5),
        ('service','hut',3953,598,1.35,12.2,3.4),
        ('parking','hut',3956,612,1.35,12.2,3.4),
        ('wharf','hut',3851,862,.37,12.2,3.4),
        ('wharf-2','box',3863,867,.37,6.1,2.5),
        ('spares','box',3868,899,.22,6.1,2.5),
        ('spares-2','box',3875,900.5,.22,6.1,2.5),
        ('formwork','box',3901,861,.37,6.1,2.5),
        ('formwork-2','box',3895,859,.37,6.1,2.5),
        ('formwork-3','box',3889,857,.37,6.1,2.5),
        ('pipe','pipes',3905,701,.48,6.1,2.7),
        ('pipe-2','pipes',3842,684,.34,6.1,2.7),
        ('pipe-3','pipes',3881,861,.37,6.1,2.7),
        ('pipe-4','pipes',3924,800,-1.05,6.1,2.7)]:
        dx,dz=.5*length*math.cos(angle),.5*length*math.sin(angle)
        outline=sh.LineString([(x-dx,z-dz),(x+dx,z+dz)]).buffer(width/2,cap_style='flat')
        if kind=='digger':
            arm=sh.LineString([(x,z),(x+5.4*math.cos(angle),z+5.4*math.sin(angle))])
            outline=outline.union(arm.buffer(1.25,cap_style='flat'))
        block(key,outline)
        place(key,kind,x,z,angle,length,width)

    # Parked work vehicles stand perpendicular to the haul road. Omit
    # a bay if a revised footway, serving road or wall needs the space.
    for name,x,z,a,spaces in [('crew',3806,676,.31,7),('store',3979,603,1.34,8),
                              ('wharf',3863,885,.37,6),('west',3794,857,-.38,4)]:
        for i in range(spaces):
            if (i+2)%5==0:
                continue
            u,v=x+3.26*i*math.cos(a),z+3.26*i*math.sin(a)
            angle=a+math.pi*(.5 if i%3 else -.5)
            dx,dz=2.57*math.cos(angle),2.57*math.sin(angle)
            g=sh.LineString([(u-dx,v-dz),(u+dx,v+dz)]).buffer(1.09,cap_style='flat')
            if any(g.distance(b)<.35 for b in city.niemi_blocks) or any(
                    f.get('road') or f.get('path') for f in city.surfaces.near(g,.5)):
                continue
            key=f'van-{name}-{i}'
            block(key,g)
            place(key,'van',u,v,angle,5.14,2.18)


def _bank(city,place):
    # Five staggered rows intersect the graded shore. The seaward row
    # straddles the waterline to break up the 1 m terrain silhouette.
    clip=sh.box(3960,725,4023,907)
    bank=city.land.sea.union(clip).boundary.intersection(clip)
    rng=np.random.default_rng(digest('niemi-riprap'))
    for i,edge in enumerate(sh.get_parts(bank)):
        if edge.length<1:
            continue
        for row,distance in enumerate((.15,1.75,3.45,5.25,7.15)):
            for j,s in enumerate(np.arange(.3+row%2,edge.length,1.86)):
                a,b=edge.interpolate(max(0,s-2)),edge.interpolate(s+2)
                dx,dz=b.x-a.x,b.y-a.y
                d=math.hypot(dx,dz)
                if d<.01:
                    continue
                sign=1 if dz>0 else -1
                offset=(distance+rng.uniform(-.45,.45))*sign/d
                x,z=edge.interpolate(s).coords[0]
                x,z=x-offset*dz,z+offset*dx
                if city.buildings.touches(sh.Point(x,z),1.6) or any(
                        f.get('path') for f in city.surfaces.near(sh.Point(x,z),2)):
                    continue
                h=max(.11,city.land.at(x,z))
                place(f'bank-{i}-{row}-{j}','rock',x,z,rng.uniform(-3,3),
                      rng.uniform(1.05,1.94),rng.uniform(.59,1.29),h)
    for i,(a,b,width) in enumerate([
        ((3899,693),(3959,720),4),((3912,732),(3944,750),3),
        ((3771,767),(3816,783),4),((3923,868),(3954,865),5),
        ((3775,714),(3822,735),6),((3931,637),(3956,647),5),
        ((3875,771),(3892,765),2),((3902,771),(3911,776),1.5)]):
        for j,(x,z) in enumerate(np.linspace(a,b,math.ceil(math.dist(a,b)))):
            x,z=np.array([x,z])+rng.uniform(-width,width,2)
            if any(f.get('path') or f.get('road') for f in city.surfaces.near(sh.Point(x,z),2.3)):
                continue
            angle,size,height=rng.uniform(-3,3),rng.uniform(.72,2.16),rng.uniform(.42,1.64)
            if any(g.distance(sh.Point(x,z))<size for g in city.niemi_blocks):
                continue
            place(f'spoil-{i}-{j}','rock',x,z,angle,size,height)


def _street(city,place):
    # Hang the standard light head over the carriageway. The island
    # furniture and its identifier plates remain owned by the stop kit.
    for name,ref,side,stations in [
        ('miranda',576084794,5.4,[17,48,81]),
        ('west',1217137531,-5.7,[22,51]),
        ('haakon',1292909327,5.8,[27]),
        ('south',1217137530,5.6,[26]),
        ('bay',996658560,-5.5,[19,47,80,113,139]),
        ('south-tie',1556615013,4.35,[21,44]),
        ('top',980848748,-5.7,[80,116])]:
        axis=_axis(city,ref)
        for s in stations:
            a,b=axis.interpolate(s-1),axis.interpolate(s+1)
            angle=math.atan2(b.y-a.y,b.x-a.x)
            x,z=axis.interpolate(s).coords[0]
            x,z=x-side*math.sin(angle),z+side*math.cos(angle)
            p=sh.Point(x,z)
            if city.tracks.touches(p,3.3) or city.platforms.touches(p,.9):
                continue
            place(f'light-{name}-{s}','light',x,z,angle if side<0 else angle+math.pi)

    for i,(ref,x,z,side) in enumerate([
            (1217137531,3889,669,1),(1217137531,3870,718,-1),
            (1292909327,3862,738,1),(1217137530,3849,805,-1),
            (996658560,3907,830,1),(996658560,3949,793,-1),
            (996658560,3990,718,1),(576084794,3902,662,1)]):
        axis=_axis(city,ref)
        s=axis.project(sh.Point(x,z))
        a,b=axis.interpolate(max(0,s-1)),axis.interpolate(s+1)
        angle=math.atan2(b.y-a.y,b.x-a.x)
        x,z=axis.interpolate(s).coords[0]
        x-=side*(5.32*math.sin(angle)+2.05*math.cos(angle))
        z+=side*(5.32*math.cos(angle)-2.05*math.sin(angle))
        p=sh.Point(x,z)
        if not (city.tracks.touches(p,2.7) or city.platforms.touches(p,.75)):
            place(f'crossing-{i}','sign',x,z,angle)


def _crossing(city):
    # 30094/100 and the orthophoto agree on the crossing at the lower end
    # of H0881. The mapped walkway joins here without a marked OSM node.
    from .suojatie import direction, stripes
    way=_axis(city,1194422855)
    street=_axis(city,996658560)
    origin=np.asarray(way.coords[0])
    axis=direction(street,sh.Point(origin))
    step=np.array([-axis[1],axis[0]])
    a,b=origin-4.25*step,origin+4.25*step
    line=sh.LineString([a,b])
    footprint=line.buffer(1.5,cap_style='flat')
    if city.platforms.touches(footprint):
        raise ValueError('Recheck Koirasaaret south crossing against H0881')
    key=tuple(np.floor(origin/T).astype(int))
    if not sh.box(key[0]*T,key[1]*T,(key[0]+1)*T,(key[1]+1)*T).contains(footprint):
        raise ValueError('Split Koirasaaret south crossing across cells')
    bars=stripes(line,axis,step,footprint)
    rings=[np.rint((sh.get_coordinates(g)[:-1]-np.array(key)*T)*100).astype(int).ravel().tolist()
           for g in bars]
    return key,['w1194422855','w996658560',False,rings]


def detail(city,raw):
    """Add optional scenery and full collision outlines to their owning cells."""
    if not hasattr(city,'niemi'):
        return
    objects,walls=city.niemi
    key=raw['i'],raw['k']
    cell,crossing=city.niemi_crossing
    if key==cell:
        existing=raw.get('crosswalks',{})
        if not any(row[0]==crossing[0] for row in existing.values()):
            raw['crosswalks']={**existing,'niemi-saaristolaivastonkuja':crossing}
    if key in walls:
        raw['walls']=[*raw['walls'],*walls[key]]
    if key not in objects:
        return
    rows=[]
    raw['props']=list(raw['props'])
    trees={p[6] for p in raw['plants'] if len(p)>6}
    for row in objects[key]:
        if row[0]=='stake' and row[7] not in trees:
            continue
        if row[0]=='light':
            raw['props'].append([*row[:6],row[7]])
        else:
            rows.append(row)
    if rows:
        raw['niemi']=rows
