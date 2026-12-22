"""West Pasila in the station frame. Run immediately after pasilansilta.prepare."""
import numpy as np
import shapely as sh

from .crossings import triangles
from .geo import Feature, Layer
from .landings import Patch, ease
from .layout import PAVE, STONE, ROADSETTS, SHRUB, SETT, FLOWERS
from .pasilansilta import local, world


def paving(key, points, material=STONE, priority=10):
    return Feature(key, sh.Polygon(world(points)), dict(material=material, priority=priority))


def tower_footprints():
    # The upper truss at The Node spans both Teollisuuskatu carriageways.
    # Only the abutments, square core and crane pads reach the lower street.
    # Dimensions match the surveyed station frame in src/town/landmarks/pasila-tower/index.ts.
    angle = .755
    c, s = np.cos(angle), np.sin(angle)
    corners = np.array([[-1,-1],[1,-1],[1,1],[-1,1]])
    tower = corners @ np.array([[c,-s],[s,c]]) * 18.94 + [-48.35,100.34]
    shapes = [tower]
    for x, z, w, d in [(-32,29.93,20,18.14), (-32,84.5,19,9),
                        (-65,83,4,4), (-47,27,4,4)]:
        shapes.append(corners * [.5*w,.5*d] + [x,z])
    return sh.union_all([sh.Polygon(world(ring)) for ring in shapes])


def frontage(city):
    # Kantakartta 13-0-5340: the west walk descends to Firdonkatu.
    # Carry it *inside* the building line to bury the interpolated DEM seam.
    p = Patch(city.land, (-1015, -3240, -834, -2950))
    u,v = local(p.pts).T.reshape(2,*p.h.shape)
    west = np.interp(v, [-149,-141,-125,-105,-91,-80,-60,-41,-21,-14],
                        [21.12,21.28,21.76,22.47,23.04,23.48,24.21,24.83,25.22,25.33])
    mask = ease((u+268)/4)*ease((-u-247)/6)*ease((v+151)/7)*ease((-v-13)/7)
    p.blend(west, mask)
    # Reach the existing 27.23 m door apron and follow the angled edge of
    # the bridge. Leave the lower Veturitie carriageways and piers intact.
    rows = city.land.pasila_rows
    north = np.interp(u,rows[:,0],rows[:,1])
    sill = np.interp(u,rows[:,0],rows[:,14])
    court = np.interp(u,[-261,-256,-236,-215],[24.87,25.61,26.49,27.23])
    # Project onto the oblique return, keeping the crossfall continuous
    # at u=-228. The outer two metres under the fascia support the edge.
    approach = np.interp(v,[-44,-16],[27.23,rows[0,14]])
    target = court + (approach-court)*ease((u+248)/20)
    target += (west-24.87)*ease((-u-237)/24)
    target = np.where(u>=-228, np.maximum(sill,approach), target)
    ramp = np.interp(u,[-263,-252,-228],[25.28,25.61,rows[0,14]])
    target += (ramp-target)*ease((v+39)/23)*ease((-u-228)/14)
    apron = ease((u+264)/4)*ease((-u-160)/8)*ease((v+80)/8)
    distance = np.maximum(-228-u, (north-v)/np.where(u < -215,2.38,1.))
    p.blend(target,apron*ease((distance+3.6)/2)*ease((-v-12)/3))

    # The mapped cliff w1205962977 is real, but raw ground spills into the
    # combined foot/cycle path. Keep a bench clear before the exposed rock.
    street = np.interp(v,[17,28,46,65,86,101],[25.13,24.79,24.22,23.63,22.83,22.23])
    toe = np.interp(v,[20,28,64,82,96],[-248,-258,-258,-257,-250])
    d = u-toe
    rock = street + ease((d-1)/8)*np.interp(v,[19,30,50,70,87,100],[0,4.7,3.8,4,3.1,0])
    p.blend(rock,ease((u+266)/4)*ease((v-15)/8)*ease((100-v)/10)*ease((19-d)/9))
    # Fill slivers between registry polygons at the bridge return. Higher
    # priority street, cycle, curb and crossing materials retain their edges.
    yield paving('w4570449:landing',[(-262,-16),(-228,-16),(-228,15),
                                   (-262,17)],PAVE,6)
    yield paving('w881014889:median',[(-305,-5),(-258,-5),(-258,5),
                                   (-305,5)],SETT,6)
    yield paving('w930189449:edge',[(-262,22),(-258,22),(-256,84),
                                  (-262,84)],PAVE,12)
    # OSM trees in the paved square have small planting beds.
    for node in city.nodes.near(sh.Polygon(world([(-261,-39),(-218,-39),(-218,-19),(-261,-19)]))):
        if node.get('natural')=='tree':
            yield Feature(node.id+':bed',node.g.buffer(1.08,quad_segs=5),
                          dict(material=FLOWERS,priority=11))
    yield paving('w734833795:walk',[(-264,-143),(-255,-143),(-255,-41),(-261,-16),(-264,-16)])
    yield paving('w930189446:court',[(-262,-42),(-246,-42),(-246,-73),(-174,-73),
                                    (-174,-41),(-161,-41),(-161,-39),(-216,-38),
                                    (-228,-15),(-259,-15)])
    yield paving('w930189449:verge',[(-263,18),(-248,18),(-257,28),(-257,82),
                                    (-253,91),(-263,91)], PAVE)
    yield paving('w338700759:crest',[(-250,30),(-243,28),(-242,78),(-248,84),
                                    (-251,64)], SHRUB, 5)


def kronqvist(city):
    # The two tunneled ways and the open sunken court form one service loop.
    # The T above is the pedestrian level, not a second road on the DEM.
    ids = ('w25950076','w339028230','w339028231')
    ways = city.ways.by_id
    lines = [ways[key].g for key in ids]
    if any(ways[k].get('layer')!='-1' for k in ids):
        raise ValueError('Recheck the levels at Kronqvistinkuja')
    p = Patch(city.land,(-1148,-3340,-1067,-3256))
    u,v = local(p.pts).T.reshape(2,*p.h.shape)
    # Flat landings at the west, east and north ends of the upper paths.
    upper = 24.44
    for a,b,du,dv in [(-381,-247.5,2,6),(-343,-247.5,2,6),(-352,-280,6,2)]:
        p.blend(upper-.025,ease((du+4-abs(u-a))/4)*ease((dv+4-abs(v-b))/4))
    loop = sh.union_all(lines)
    lower = np.interp(v,[-270,-247,-240,-226],[20.19,20.05,20.14,20.7])
    p.blend(lower,ease((7-p.distance(loop))/3.2)*ease((-v-231)/7))
    # Keep the whole portal flat up to its wing walls, including the
    # interpolated corners. The lower lane ends square at the asphalt.
    for a,b,c,d in [(-375,-348,-252,-243),(-356.3,-348,-273,-239),
                    (-374,-357,-264,-251)]:
        inset = np.minimum.reduce([u-a,b-u,v-c,d-v])
        p.blend(lower,ease((inset+2.6)/1.8))
    yield Feature('w339028231:access',loop.buffer(3.55,cap_style='flat',join_style='round')
                  .union(lines[-1].buffer(3.55)),
                  dict(material=ROADSETTS,priority=19))
    yield paving('w339028231:court',[(-379,-253),(-376,-267),(-368,-275),(-348,-275),
                                    (-348,-243),(-379,-243)],PAVE,16)
    outline = [(-381,-252.5),(-356.6,-252.5),(-356.6,-280),(-347.5,-280),
               (-347.5,-252.5),(-343,-252.5),(-343,-242.5),(-381,-242.5)]
    area = sh.Polygon(world(outline))
    a,b = world([[-381,-247],[-343,-247]])
    axis = [*a,*((b-a)/38),38,upper,upper,0.]
    edge = np.asarray(area.exterior.segmentize(1.8).coords)
    x,z = local((edge[1:]+edge[:-1])*.5).T
    rail = (x > -380.99)&(x < -343.01)&(z > -279.99)
    rim = np.column_stack((edge[:,0],np.full(len(edge),upper),edge[:,1],np.r_[rail,False]))
    key = 'w24284806'
    deck = Feature(key,area,dict(way=key,name='Kronqvistinkatu',source='estimated-width',
        axis=axis,outline=world(outline).round(3).tolist(),meshLevels=True,depth=.46,
        rim=rim.round(3).tolist(),supports=[],members=[key,'w16276589'],
        faces=[[STONE,key,triangles(area,axis)]],kinds=[STONE],ties=True))
    city.crossings = Layer([*city.crossings,deck])


def prepare(city):
    if not getattr(city,'pasila',None):
        return
    city.surfaces = Layer([*city.surfaces,*frontage(city),*kronqvist(city)])
    city.counts['surfaces'] = len(city.surfaces)
