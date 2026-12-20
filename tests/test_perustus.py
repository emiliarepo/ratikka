"""Street-level foundation contacts on the same triangle grid as the client."""
from base64 import b64decode, b64encode
from collections import Counter
from types import SimpleNamespace

import numpy as np
import shapely as sh

from compiler.geo import Feature, Layer, X0, Z0
from compiler.objects import prism
from compiler.perustus import elevation, fit, floor_edges, trace
from compiler.walls import footprint


def fixture(grade=3.5, wide=False):
    origin = np.array([X0+96,0,Z0+96])
    g = sh.box(X0+4,Z0+4,X0+14,Z0+12)
    feature = Feature('b1',g,dict(tyyppi='Asuinrakennus'))
    shell = prism(g,4,19)
    floor = shell[:2,::-1].copy()
    floor[:,:,1] = 4
    tri = np.rint((np.concatenate((shell,floor))-origin)*100).astype('<i4' if wide else '<i2')
    b = dict(id='b1',base=4.,top=19.,kind='modern',mesh=True,ratu=1,
             wide=wide,tri=b64encode(tri).decode('ascii'))
    land = SimpleNamespace(h=np.full((24,24),grade,dtype='float32'),
                           height=lambda p:np.full(len(p),grade),
                           in_water=lambda p:np.zeros(len(p),bool))
    city = SimpleNamespace(land=land,bridges=Layer([]),crossings=Layer([]),nodes=Layer([]),
                           ways=Layer([]),counts=Counter())
    return city,feature,b,origin


def decode(b):
    return np.frombuffer(b64decode(b['tri']),'<i4' if b.get('wide') else '<i2').reshape(-1,3,3).astype(int)


def test_diagonal_and_interior_low_point():
    h = np.array([[5.,3.],[3.,5.]])
    points,owner = trace(np.array([[[.1,.1],[.9,.9]]])+[X0,Z0])
    assert len(owner)==3
    assert np.allclose(elevation(h,points),[460,460,300])
    city,f,b,o = fixture(4.1)
    city.land.h[4,9] = 3.6
    assert fit(city,f,b,o)==2
    assert decode(b)[:,:,1].min()==352


def test_surveyed_floor_survives_and_new_panels_face_out():
    for wide in (False,True):
        city,f,b,o = fixture(wide=wide)
        initial = b.copy()
        city.land.h += np.arange(24)*.04
        assert fit(city,f,b,o)==6
        tri = decode(b)
        assert np.array_equal(tri[:-6],decode(initial))
        n = np.cross(tri[-6:,1]-tri[-6:,0],tri[-6:,2]-tri[-6:,0])
        centre = np.array([X0+9,0,Z0+8])
        assert (n[:,1]==0).all()
        assert np.all(np.sum(n*(tri[-6:,0]*.01+o-centre),axis=1)>0)
        assert b['base']==4 and b['top']==19
        args = (X0//192,Z0//192,city.land.height)
        assert footprint(initial,*args)==footprint(b,*args)
        assert fit(city,f,b,o)==0


def test_guarded_ground_and_buildings():
    for key in ('tunnel','bridge','highway','entrance','cutting','railway'):
        city,f,b,o = fixture()
        city.ways = Layer([Feature('w1',f.g.boundary,{key:'yes'})])
        assert fit(city,f,b,o)==0
    for extra in ({'landmark':'station'},{'mesh':False},{'ratu':285}):
        city,f,b,o = fixture()
        assert fit(city,f,{**b,**extra},o)==0
    for key in ('b794284','b881427','b872803','b739969'):
        city,f,b,o = fixture()
        f.id = b['id'] = key
        assert fit(city,f,b,o)==0
    city,f,b,o = fixture()
    city.land.h[3,7] = 1.
    assert fit(city,f,b,o)==0
    city,f,b,o = fixture()
    city.land.height = lambda p:np.full(len(p),1.)
    assert fit(city,f,b,o)==0
    city,f,b,o = fixture()
    f.g = f.g.difference(f.g.buffer(-2))
    assert fit(city,f,b,o)==0
    for grade in (2.,8.,np.nan):
        city,f,b,o = fixture(grade)
        initial = b.copy()
        assert fit(city,f,b,o)==0 and b==initial


def test_split_floor_soffit_and_open_wall():
    _,_,b,_ = fixture()
    tri = decode(b)
    assert floor_edges(tri) is not None
    assert floor_edges(tri[:-1]) is None
    assert floor_edges(np.delete(tri,6,axis=0)) is None
    assert floor_edges(np.concatenate([tri,tri[-1:]+[0,320,0]])) is None
    assert floor_edges(np.concatenate([tri,tri+[1300,0,0]])) is None


def test_buried_window_datum_preserves_vertices_and_hillside():
    city,f,b,o = fixture(5.)
    initial = b.copy()
    assert fit(city,f,b,o)==0
    assert b=={**initial,'base':4.94}
    city.land.h[4,9] = 4.1
    assert fit(city,f,initial,o)==0
    assert initial['base']==4.


def test_gate_bridge_shore_and_actual_wide_range():
    city,f,b,o = fixture()
    city.nodes = Layer([Feature('n1',sh.Point(f.g.exterior.coords[0]),{'barrier':'gate'})])
    assert fit(city,f,b,o)==0
    city.nodes = Layer([])
    city.bridges = Layer([Feature('bridge',f.g,{})])
    assert fit(city,f,b,o)==0
    city.bridges = Layer([])
    city.land.in_water = lambda p:np.ones(len(p),bool)
    assert fit(city,f,b,o)==0
    city,f,b,o = fixture(wide=True)
    o[0] -= 576
    b['tri'] = b64encode((decode(b)+[57600,0,0]).astype('<i4')).decode('ascii')
    assert fit(city,f,b,o)==8
    assert decode(b)[:,:,0].min()>32767


def test_walk_area_boundary_is_not_a_path_below_an_ordinary_wall():
    city, f, b, origin = fixture()
    x, z, right, _ = f.g.bounds
    pavement = sh.box(x-1, z-3, right+1, z+.03)
    city.ways = Layer([Feature('w2', pavement.exterior, dict(highway='pedestrian', area='yes'))])
    assert fit(city, f, b, origin) == 8
    for extra in (dict(tunnel='yes'), dict(bridge='yes'), dict(entrance='yes'),
                  dict(highway='service'), dict(area='no'), dict(covered='yes')):
        city, f, b, origin = fixture()
        tags = dict(highway='pedestrian', area='yes') | extra
        city.ways = Layer([Feature('w3', pavement.exterior, tags)])
        assert fit(city, f, b, origin) == 0
    for closed in [sh.box(x+1,z-2,right-1,z+.8).exterior,
                   sh.LineString([(x,z),(right,z)])]:
        city, f, b, origin = fixture()
        city.ways = Layer([Feature('w4', closed, dict(highway='pedestrian', area='yes'))])
        assert fit(city, f, b, origin) == 0


def test_defer_entrance_wall_without_floating_the_other_three():
    city, f, b, origin = fixture()
    city.nodes = Layer([Feature('n2',sh.Point(X0+9,Z0+4),{'entrance':'main'})])
    before = b.copy()
    assert fit(city, f, b, origin) == 6
    tri = decode(b)
    assert not np.any((tri[-6:,:,2]==(Z0+4-origin[2])*100).all(axis=1))
    args = (X0//192, Z0//192, city.land.height)
    assert footprint(b,*args) == footprint(before,*args)
    city.nodes = Layer([Feature('n2',sh.Point(X0+9,Z0+4),{'barrier':'gate'})])
    assert fit(city, f, before, origin) == 0


def test_uphill_bank_does_not_hide_unsupported_street_edge():
    city, f, b, origin = fixture()
    city.land.h[3,5:14] += .9
    assert fit(city, f, b, origin) == 8
    city, f, b, origin = fixture()
    city.land.h[3,5:14] -= .9
    assert fit(city, f, b, origin) == 0


def extrusion_fixture():
    from collections import defaultdict
    from compiler.objects import Buildings

    city,f,_,_ = fixture(5.)
    f.p = dict(building='house',high=8)
    model = Buildings.__new__(Buildings)
    model.city,model.colour = city,{}
    model.by_tile,model.skyline = defaultdict(list),defaultdict(list)

    def pack():
        model.add(f,None)
        return next(iter(model.by_tile.values()))[-1]

    return model,f,pack


def test_extruded_home_follows_downhill_wall_between_corners():
    model,f,pack = extrusion_fixture()
    city = model.city
    city.land.h[4,9] = 2.8
    home = pack()
    assert home['base']==5 and home['top']==13
    assert decode(home)[:,:,1].min()==272
    assert pack()==home
    assert next(iter(model.skyline.values()))[0][0]<=2.8
    city.land.h[4,9] = 5
    control = pack()
    assert decode(control)[:,:,1].min()==340
    assert np.array_equal(decode(home)[:,:,[0,2]],decode(control)[:,:,[0,2]])
    city.land.h[4,9] = 2.8
    for tag in ('trimmed','parking','soffit','layer','min_height','building:min_level',
                'building:part','bridge','tunnel'):
        f.p[tag] = True
        assert pack()==control
        del f.p[tag]
    city.ways = Layer([Feature('way',sh.LineString([(X0+9,Z0),(X0+9,Z0+16)]),
                               dict(highway='footway'))])
    assert pack()==control
    city.ways = Layer([])
    city.nodes = Layer([Feature('door',sh.Point(X0+9,Z0+4),dict(entrance='yes'))])
    assert pack()==control
    city.nodes = Layer([])
    city.bridges = Layer([Feature('bridge',f.g,{})])
    assert pack()==control
    city.bridges = Layer([])
    city.land.h[4,9] = .5
    assert pack()==control
    city.land.h[4,9] = 2.8
    city.land.in_water = lambda p: np.ones(len(p),bool)
    assert pack()==control


def test_buried_uphill_door_leaves_downhill_extrusion_supported():
    model,f,pack_home = extrusion_fixture()
    city = model.city
    z,x = np.indices(city.land.h.shape)
    city.land.h[:] = 5 - np.maximum(0, 2.2-.44*abs(x-9)-.4*abs(z-4))
    city.land.height = lambda p: city.land.h[(p[:,1]-Z0).astype(int),(p[:,0]-X0).astype(int)]
    terrain = city.land.h.copy()

    def pack(*nodes):
        city.nodes = Layer(nodes)
        return pack_home()

    supported = pack()
    assert supported['base']==5 and supported['top']==13
    assert decode(supported)[:,:,1].min()==272
    uphill = Feature('up',sh.Point(X0+9,Z0+12),dict(entrance='main'))
    assert decode(pack(uphill))[:,:,1].min()==272
    assert pack(uphill)==supported
    assert np.array_equal(city.land.h,terrain)

    downhill = Feature('down',sh.Point(X0+5,Z0+4),dict(entrance='yes'))
    blocked = pack(downhill)
    assert decode(blocked)[:,:,1].min()==340
    assert pack(uphill,downhill)==blocked
    assert pack(Feature('corner',sh.Point(X0+4,Z0+4),dict(entrance='main')))==blocked
    f.p['min_height'] = 2
    assert pack(uphill)==blocked
    del f.p['min_height']
    assert pack(Feature('inside',sh.Point(X0+9,Z0+8),dict(entrance='yes')))==blocked
    assert pack(Feature('garage',uphill.g,dict(entrance='garage')))==blocked
    city.land.h[12,6] = 3.45
    assert pack(uphill)==blocked
    city.land.h[4:13] = terrain[4:13][::-1]
    assert pack(downhill)==supported
    assert pack(uphill)==blocked
    city.land.h[:] = terrain
    city.ways = Layer([Feature('bank',sh.LineString([(X0+6,Z0+4),(X0+12,Z0+4)]),
                               dict(barrier='retaining_wall'))])
    assert pack(uphill)==blocked
    city.ways = Layer([Feature('passage',sh.LineString([(X0+9,Z0),(X0+9,Z0+16)]),
                               dict(highway='footway',tunnel='building_passage'))])
    assert pack(uphill)==blocked
