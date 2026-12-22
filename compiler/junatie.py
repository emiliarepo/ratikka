"""The two Junatie landings and Kulosaarensilta. See docs/track-evidence.md."""
import numpy as np
import shapely as sh
from scipy.interpolate import PchipInterpolator

from .geo import Feature, Layer, T
from .landings import Patch, ease
from .layout import ASPHALT_CYCLE, CURB, GRASS, GRAVEL, SETT, SHRUB, STONE
from .sornainen import BASIS, ORIGIN, frame, world

# Lower and upper landings of w17366344 and w37624660, either side
# of the west abutment. Each tuple contains u, y and v in that order.
STAIRS = [(-423.70,3.54,-34.72,-436.50,11.15,-35.80),
          (-423.70,3.54,-50.54,-435.20,11.15,-51.40)]
BRIDGE = 'w442578579'
# At the west abutment the earth return turns away from the public walk.
# Outer face u, v and crown elevation. Carry the taper into the lawn.
WING = [(-55.45,37.35,11.50),(-56.25,40.5,10.48),(-58.1,44,9.37),
        (-60.25,47.5,8.52),(-63.25,51,7.63)]
# Station, riding level, north fascia, path divider, central reserve,
# path divider, south fascia. The REDI fascia and centre barrier are fixed.
# Preserve the wider west exit and the gradual eastward shift of both lanes.
CONTROLS = [
    (-96, 11.15, -3,  1.75, 17.2,   32.25, 37.5),
    (-74, 11.60, -2.7,2.38, 17.0,   32.15, 37.5),
    (-60, 12.02, -2.3,2.87, 16.65,  31.52, 37.0),
    (-38, 12.80, -2,  3.18, 16.075, 29.0,  35.0),
    (222, 12.80, -2,  3.18, 16.075, 29.0,  35.0),
    (232, 12.72, -2,  3.14, 15.70,  28.7,  34.6),
    (257, 12.32, -2,  2.98, 14.68,  25.55, 31.5),
    (285, 12.10, -1.7,2.93, 14.13,  25.38, 31.5),
    (355, 12.16, -1.4,2.80, 14.0,   25.2,  31.9),
    (424, 12.20, -1.2,2.74, 13.86,  25.14, 32.2),
    (435, 12.20, -1.2,2.74, 13.86,  25.14, 32.2),
    (495, 11.07, -3.8,2.65, 13.62,  25.10, 32.6),
    (550,  9.18, -4.4,2.57, 13.36,  25.0,  33.0),
    (573,  8.55, -4.6,2.53, 13.27,  24.94, 33.1),
]
# The detached cycle ramp shares the north path at the last two stations.
RAMP = [(292.65,3.83,-7.10,-2.30), (302,4.18,-7.12,-2.32),
        (416,12.01,-7.25,-2.5), (424,12.26,-7.25,-1.2),
        (435,12.26,-7.25,-1.2)]
# Deck traces erroneously painted on the DEM. Keep Capellan puistotie's
# transverse s468062, s593712, its parking bays and the two footways intact.
UPPER = {
    's64918','s64919','s64921','s64929','s64930','s64933','s64934','s65002',
    's65169','s65170','s65171','s65173','s343785','s343786','s343792',
    's343811','s343814','s343816','s615181','s615183','s615185','s615213',
    's65208','s65209','s65210','s65211','s65212','s65213','s65214',
    's614566','s614568','s614570','s614572','s614593','s614595','s614597',
    's614607','s614611','s614617','s614623','s614627','s614629',
    # These short footways join the overhead w343475043/w1023356145
    # cycle tracks and leave isolated paving discs under the bridge.
    'w1446665254','w1446665255',
    'w32788212','w343853423','w349747645','w442600527','w593108314','w724673757',
}


def sections(controls):
    keys = np.asarray(controls)
    fit = PchipInterpolator(keys[:,0],keys[:,1:])
    # Curves need intermediate samples, straight spans only their ends.
    steps = []
    for a,b in zip(keys[:-1,0],keys[1:,0]):
        spacing = 260 if a==-38 else 12 if a>275 else 5
        steps.append(np.linspace(a,b,1+int(np.ceil((b-a)/spacing))))
    u = np.unique(np.concatenate(steps))
    return np.column_stack((u,fit(u))).round(4)


def shape(rows):
    return sh.Polygon(world(np.vstack((rows[:,[0,2]],rows[::-1,[0,-1]]))))


def window(land, bounds):
    p = Patch(land,frame(*bounds).bounds)
    u,v = ((p.pts-ORIGIN) @ BASIS.T).T.reshape(2,*p.h.shape)
    return p,u,v


def terrain(land, road):
    p,u,v = window(land,(-160,-28,-21,98))
    # Smooth the two Leonkatu slip roads onto the existing bank, with a
    # common crossfall through their cycle crossing. Match exposed DEM
    # stations on w1085660113, w521568115 and the s595272 return.
    lip = np.interp(u,[-155,-133,-109,-96,-80],[10.61,10.76,10.96,11.15,11.44])
    h = lip - .048*np.maximum(v-26,0) - .036*np.maximum(v-41,0)
    margin = np.minimum.reduce([u+145,-95-u,v-18,54-v])
    p.blend(h,ease((margin+11)/11))
    # Keep the transition from fill to the undercroft inside the abutment.
    elevation = np.interp(u,road[:,0],road[:,1])
    north = np.interp(u,road[:,0],road[:,2])
    south = np.interp(u,road[:,0],road[:,-1])
    margin = np.minimum.reduce([u+98,-55-u,v-north+1.6,south+1.6-v])
    p.blend(elevation-.08+.055*ease((-u-92)/3),ease((margin+7)/7))
    # Pin the last dry vertex beyond the joint. Fade to the tram-derived
    # Sörnäinen plane before reaching either track or the public sidewalk.
    edge = np.minimum.reduce([u+55.5,v+7.5,42-v])
    w = ease((edge+5)/5)*ease((-u-25)/10)
    # Match the metro ground through the northern fascia. The last three
    # metres return to the exposed pavement north of the tracks.
    w = np.maximum(w,ease((u+55.5)/2.5)*ease((-u-25)/10)*ease((v+26)/3)*ease((-v-3)/2))
    p.blend(4.,w)
    # The s595586 lawn falls to the Leonkatu sidewalk. Below the
    # abutment the two paths diverge gently. Keep the high bank behind
    # the retaining face, not across the pedestrian approach.
    toe = 54+.30*(u+107)
    foot = np.clip(8.35-.049*(u+107),4.3,9.25)
    fall = ease((v-38)/np.maximum(8,toe-41))
    # Fan the embankment out across the triangular grass parcel.
    join = ease((u+61+np.maximum(0,v-38)*.7)/(5+1.5*np.maximum(0,v-38)))
    bank = (1-join)*(elevation-.08)+join*4
    h = bank+(foot-bank)*fall
    w = ease((u+114)/14)*ease((-u-24)/10)*ease((v-37.7)/2)
    p.blend(h,w*ease((toe+14-v)/10))
    # The walking line sits beside, not on, the vehicular return.
    p.blend(foot,ease((u+121)/15)*ease((-u-24)/10)*ease((8-np.abs(v-toe))/5))

    # From the shared east plaza to the cross street. Follow the measured
    # lower grade through the cycle ramp toe. Preserve the dry/wet lattice.
    p,u,v = window(land,(152,-78,342,78))
    street = 3.83+.006*(v+4.75)-.85*ease((v-23)/37)
    target = 3.15-.002*v
    target += (street-target)*ease((u-226)/48)
    # Blend back to the bank beyond the sidewalks, not down their length.
    margin = np.minimum.reduce([v+27,39-v,300+.31*v-u])
    p.blend(target,ease((margin+21)/21)*ease((u-215)/6))
    # The upper return leaks through the north windows at (209,-30)
    # and through the south cycle bend at (200,45). Fade behind the
    # glass and carry the street crossfall over both public approaches.
    north = np.minimum.reduce([u-201,248-u,v+65,-24-v])
    plaza = 3.15-.002*v-.19*ease((u-213)/32)
    p.blend(target+(plaza-target)*ease((-v-25)/27),ease((north+10)/10))
    # Rise from the south apron to Arielinkatu. Preserve the joint at
    # v=38 and the surveyed street elevations past the footway.
    south = np.minimum.reduce([u-166,262-u,v-35,65-v])
    road_edge = 3.98-.007*(u-220)
    p.blend(target+(road_edge-target)*ease((v-38)/29)*ease((u-165)/43),
            ease((south+10)/10))
    # On Kulosaari the rising bank reaches the underside before the seam.
    p,u,v = window(land,(548,-14,600,45))
    margin = np.minimum.reduce([u-562,580-u,v+6,34-v])
    p.blend(np.interp(u,road[:,0],road[:,1])-.08+.055*ease((u-569)/3),ease((margin+7)/7))


def rantatie(city):
    """The separate two-lane bridge over Sörnäisten rantatie and its ramps."""
    footprint = city.ways.by_id['w1095468390']
    axis = city.ways.by_id['w17436865']
    if not footprint.g.is_ring or axis.get('bridge')!='yes' or axis.get('lanes')!='2':
        raise ValueError('Check Junatie over Sörnäisten rantatie')
    outline = sh.Polygon((sh.get_coordinates(footprint.g)-ORIGIN) @ BASIS.T)
    rows = []
    levels = PchipInterpolator([-433,-411,-380,-355,-325,-295,-269],
                               [11.29,10.75,10.20,10.23,10.46,10.44,10.45])
    for u in [-433,*range(-430,-270,5),-269]:
        x = np.clip(u,-431,-271)
        sect = outline.intersection(sh.LineString([[x,-60],[x,16]]))
        n,s = sect.bounds[1::2]
        if not 10<s-n<12:
            raise ValueError('Check Junatie beam bridge width')
        rows.append([u,levels(u),n+.22*(u-x),s+.22*(u-x)])
    rows = np.round(rows,4)
    bents = []
    for key in ('s64664','s615221','s615219','s615217','s615215'):
        peg = city.streets.by_id[key]
        if peg.get('alatyyppi')!='Muu rakenne' or not 2.4<peg.g.area<3.6:
            raise ValueError(f'Check Junatie pier {key}')
        u,v = (np.array(peg.g.centroid.coords[0])-ORIGIN) @ BASIS.T
        y = np.interp(u,rows[:,0],rows[:,1])
        size = 1.52 if key=='s64664' else 1.85
        bents.append([u,v,y,size])
        city.junatie_blocks.append(frame(u-size/2,v-size/2,u+size/2,v+size/2))
    for u in (-425,-278):
        n,s = [np.interp(u,rows[:,0],col) for col in rows.T[2:]]
        city.junatie_blocks.append(frame(u-1,n,u+1,s))
    city.junatie_outline = city.junatie_outline.union(shape(rows).buffer(.4))
    city.junatie.update(stairs=STAIRS,spur=rows.tolist(),bents=np.round(bents,4).tolist())
    junction_grade(city.land,rows)


def junction_grade(land,rows):
    # Both the metro and the old road are sampled as ground in this DEM.
    # Hold the paired carriageways, cycle tracks and parking access near
    # their exposed approaches. Rise only behind the two bearing walls.
    p,u,v = window(land,(-455,-101,-248,45))
    north = np.interp(u,rows[:,0],rows[:,2])
    south = np.interp(u,rows[:,0],rows[:,3])
    y = np.interp(u,rows[:,0],rows[:,1])
    target = np.interp(v,[-87,-65,-43,-15,0],[3.38,3.54,3.56,3.23,2.96])
    # The eastbound slip climbs away from the lower crossroads. Leave the
    # higher bank south of it intact at the eastern return.
    target += np.interp(u,[-393,-365,-340,-321,-303,-272],[0,.31,.60,.84,1.52,3.34])
    target += .025*np.maximum(v+14,0)*ease((u+383)/37)
    edge = np.minimum.reduce([u+423,-279-u,v+70, np.maximum(south+4, -10)-v])
    p.blend(target,ease((edge+12)/12))
    # Smooth the approach from Lautatarhankatu up to the north kerb.
    clear = np.minimum.reduce([v+82,-49-v,u+411,-370-u])
    p.blend(target,ease((clear+9)/9))
    edge = np.minimum.reduce([u+439,-263-u,v-north+.9,south+.9-v])
    bank = np.maximum(ease((-u-423)/4),ease((u+279)/4))
    p.blend(y-.04,bank*ease((edge+6)/6))
    # Two mapped step flights turn west against the abutment. Keep the
    # transfer from w17366406 level before climbing to the upper sidewalk.
    for a,base,n,b,top,s in STAIRS:
        t = np.clip((u-a)/(b-a),0,1)
        v0 = n+(s-n)*t
        w = ease((u-b+5)/4)*ease((a+5-u)/3)*ease((3.45-abs(v-v0))/1.85)
        # Recess only the portion hidden by the concrete steps.
        recess = .44*ease(t*7)*ease((1-t)*7)
        p.blend(base+(top-base)*t-recess,w)
    w = ease((u+426)/1.25)*ease((-u-419)/2)*ease((10-abs(v+42.55))/2)
    p.blend(3.54,w)


def supports(road, ramp):
    # One row either side of Capellan puistotie, outside both sidewalks.
    # Each entry gives u, v, seat, width along and across, underside cut.
    for u in (-44,225,252,308,345,383,423,463,503,540):
        y,n,_,mid,_,s = [np.interp(u,road[:,0],a) for a in road.T[1:]]
        for v in (n+5.0,mid,s-5.0):
            yield [u,v,y,1.65,2.45,2.30]
    for u in (317,343,370,397,420):
        y,n,s = [np.interp(u,ramp[:,0],a) for a in ramp.T[1:]]
        yield [u,(n+s)/2,y,1.05,1.25,.82]


def blocks(columns):
    for u,v,_,w,d,_ in columns:
        yield frame(u-w/2,v-d/2,u+w/2,v+d/2)
    yield frame(-61,-3,-55.32,37.4)
    yield frame(-56.66,-5.24,-55.52,-2.93)
    edge = np.array(WING)[:,:2]
    yield sh.Polygon(world(np.vstack((edge,edge[::-1]-[1,0]))))
    yield frame(559.67,-4.55,564,33)
    # The backing is buried at the toe. Keep the first metre free of a
    # ground obstacle so a swept disc can transfer onto the rising path.
    yield frame(293.65,-7.05,313.4,-2.4)


def walls(result, city):
    """Same full polygons for occupied() and swept discs across tile edges."""
    for i,polygon in enumerate(getattr(city,'junatie_blocks',())):
        ring = np.array(polygon.exterior.coords)[:-1].round(3)
        a,b = np.floor((ring.min(axis=0)-1)/T).astype(int)
        c,d = np.floor((ring.max(axis=0)+1)/T).astype(int)
        for x in range(a,c+1):
            for z in range(b,d+1):
                result[x,z].append([f'junatie-{i}',[ring.tolist()]])


def surfaces(city):
    cut = sh.union_all([frame(-95,-7,-24,39),frame(180,-9,572,38)])
    for item in city.surfaces:
        if item.id in UPPER:
            item = item.cut(cut)
            if item.g.is_empty:
                continue
        yield item

    def patch(name,g,mat,priority):
        return Feature(name,g,dict(material=mat,path=mat in (STONE,ASPHALT_CYCLE),
                                   priority=priority))

    def polygon(points):
        return sh.Polygon(world(points))

    # The lower cycle ramp flares into the bridge toe.
    yield patch('junatie-entry',frame(285,-7.1,293,-2.3),ASPHALT_CYCLE,15)
    # Infill the narrow gap between the two recorded lawn polygons.
    lawn = sh.Polygon(world([[-99,45],[-41,48],[-35,39],[-31,39],
                             [-41,54],[-99,50]]))
    yield patch('s595586-bank',lawn,GRASS,3)
    yield patch('junatie-west',frame(-56,-9,-20,39),SETT,6)
    yield patch('junatie-return',frame(-55,35,-24,41),STONE,7)
    yield patch('junatie-east',polygon([(199,-22),(258,-22),(278,33),(199,35)]),GRAVEL,4)
    yield patch('junatie-plaza',frame(202,-8,232,34),SETT,6)
    yield patch('junatie-apron',polygon([(207,33),(278,30),(280,34),(207,37)]),STONE,6)
    for key in ('w792635992','w835038221','w792635991','w989352626'):
        way = city.ways.by_id[key]
        yield patch(key+'-under',way.g.buffer(1.63),ASPHALT_CYCLE,16)

    # North square. The YLRE openings include two tree grates and the
    # cycle stands. Bed the latter in setts below the surveyed surfaces.
    square = city.streets.by_id['s468081']
    yield patch('s468081-bays',sh.Polygon(square.g.exterior),SETT,5)
    yield patch('s468081-return',polygon([(204,-68.5),(211,-68.5),(211,-28),
                                          (226,-28),(217,-4),(204,-4)]),STONE,6.5)
    # Meet both surveyed lane edges at the end of s635027. The OSM
    # buffer on w989352628 runs into the sidewalk next to this joint.
    yield patch('s635021-link',polygon([(222,-22),(231,-22),(224.5,-8),
                                        (264,-8),(266,-4),(216,-4)]),STONE,8)
    yield patch('s635023-tie',polygon([(224.3,-21.1),(227.8,-21.1),
                                       (221.6,-4.3),(218.6,-5.5)]),ASPHALT_CYCLE,15)
    drain = city.streets.by_id['s635027']
    if drain.get('alatyyppi')!='Pintavesikourut':
        raise ValueError('Recheck s635027 drainage channel')
    # Include the edging stones so the channel clears a diagonal of
    # the 1/3 m surface grid even at its narrowest point.
    yield patch(drain.id,drain.g.buffer(.1,join_style='mitre'),CURB,18)
    yield patch('s635021-verge',polygon([(228,-20),(247,-59),(261,-20)]),GRASS,4.5)
    # Paved strip below the metro, with granite flanking the cycleway.
    yield patch('junatie-metro',polygon([(218,-20),(261,-20),(265,-8),(218,-8)]),SETT,6)
    yield patch('junatie-link',polygon([(218,-8),(265,-8),(268,-1),(217,-1)]),STONE,6.5)

    # Granite along the south forecourt, then a soft edge at the vacant
    # plot. Keep the public cycle link visible all the way to the square.
    yield patch('s468069-return',polygon([(178,35),(221,34),(209,65),
                                          (203,77),(170,71)]),STONE,6.5)
    plot = city.ways.by_id.get('w1449865959')
    if plot and plot.get('landuse')=='brownfield' and plot.g.is_ring:
        # Gravel shoulder up to the Arielinkatu footway.
        yield patch(plot.id+'-yard',sh.Polygon(plot.g).buffer(2.6,join_style='mitre'),GRAVEL,3)
    # A narrow, low verge keeps the tree line away from the fascia.
    yield patch('junatie-bank',polygon([(219,36),(267,34),(269,40),
                                        (217,43)]),GRASS,5)
    yield patch('junatie-hedge',polygon([(220,38),(247,37),(248,39),
                                         (219,40)]),SHRUB,5.5)
    link = city.ways.by_id['w1075866427'].g.buffer(1.63).intersection(frame(155,30,212,80))
    yield patch('w1075866427-under',link,ASPHALT_CYCLE,16)
    for u,v,_,w,d,_ in city.junatie['columns']:
        if 220<u<260:
            yield patch(f'junatie-foot-{u}-{v}',frame(u-w,v-d,u+w,v+d),SETT,9)


def prepare(city):
    if not any(r.key in ('13-0','11-0') for r in city.routes):
        return
    ways = city.ways.by_id
    if ways[BRIDGE].get('man_made')!='bridge' or not ways[BRIDGE].g.is_ring:
        raise ValueError('Recheck Kulosaarensilta outline')
    road,ramp = sections(CONTROLS),sections(RAMP)
    if not shape(ramp).buffer(.05).union(shape(road)).covers(ways['w265932306'].g):
        raise ValueError('Check north ramp and merge')
    columns = np.round(list(supports(road,ramp)),4).tolist()
    lamps = []
    for node in city.nodes.near(shape(road)):
        if node.get('highway')!='street_lamp':
            continue
        u,v = (np.array(node.g.coords[0])-ORIGIN) @ BASIS.T
        if abs(v-np.interp(u,road[:,0],road[:,4]))<1 and (u<-38 or u>222):
            lamps.append([node.id,round(float(u),3)])
    city.junatie = dict(road=road.tolist(),ramp=ramp.tolist(),columns=columns,lamps=lamps,wing=WING)
    city.junatie_blocks = list(blocks(columns))
    city.junatie_outline = sh.union_all([shape(road),shape(ramp)]).buffer(.4)
    terrain(city.land,road)
    rantatie(city)
    city.surfaces = Layer(surfaces(city))
    # Reserve the mown verges from random trees and flower clumps near
    # the fascias. Keep the low hedge in the existing shrub batch.
    ground = city.surfaces.by_id
    lawn = ground['junatie-bank'].g.difference(ground['junatie-hedge'].g)
    city.junatie_outline = sh.union_all([city.junatie_outline,lawn,ground['s635021-verge'].g])
    city.counts['surfaces'] = len(city.surfaces)
    # The former generic slab also raised unrelated ground paths.
    city.crossings = Layer(f for f in city.crossings if f.id!=BRIDGE)
    city.shore.layer = Layer(f for f in city.shore.layer if f.id!=BRIDGE)
    city.shore.by_way = {k:f for k,f in city.shore.by_way.items() if f.id!=BRIDGE}
    city.counts['water_crossings'] = len(city.shore.layer)
    city.counts['crossing_members'] = len(city.shore.by_way)
