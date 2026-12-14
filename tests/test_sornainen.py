"""Regression walks in REDI's street frame and an optional northern survey replay."""
from types import SimpleNamespace

import numpy as np
import pytest
import rasterio
import shapely as sh
from rasterio.transform import Affine

from compiler import sornainen as street
from compiler.geo import CACHE, ROOT, X0, Z0, Feature, Layer, points_at, read, xz
from compiler.layout import Land, osm_surface
from compiler.space import paint, street_entries


def fixture():
    land = Land.__new__(Land)
    land.h = np.full((-1750-Z0, 1990-X0), 12.8, dtype=np.float32)
    land.water = np.zeros_like(land.h, dtype=bool)
    south = np.arange(-70., 81.)
    routes = [SimpleNamespace(key=f'13-{i}', xy=street.world(np.column_stack(
        (np.full_like(south, u), south))), h=3.54+.006*south) for i,u in enumerate((.4,-2.8))]
    lines = [
        [(-19.4,-25),(-19,55)], [(-21.5,-17),(-19.4,-17)],
        [(-21.5,-10.6),(-19.4,-10.6)], [(16,-25),(16,55)], [(16,-8.6),(24,-8.6)],
    ]
    ways = Layer(Feature(k,sh.LineString(street.world(line)),{'highway':'footway'})
                 for k,line in zip(street.WALKS,lines))
    upper = Feature('s65171',street.frame(-70,31,34,33),dict(priority=13,material=8))
    deck = Feature('w1069670013',street.frame(-38,-2,22,35),{})
    other = Feature('adjacent',street.frame(-100,-2,-39,35),{})
    crossings = Layer([deck,other])
    shore = SimpleNamespace(layer=crossings,by_way={'junatie':deck,'adjacent':other})
    return SimpleNamespace(land=land, routes=routes, ways=ways, counts={}, shore=shore,
                           crossings=crossings, surfaces=Layer([upper]))


def test_separate_ground_without_moving_rail_or_adjacent_approach():
    city = fixture()
    before = [r.h.copy() for r in city.routes]
    city.land.water[-1942-Z0,1742-X0] = True
    street.prepare(city)
    assert city.land.at(1742,-1942) == np.float32(12.8)
    assert city.land.at(1650,-1942) == np.float32(12.8)
    assert list(city.crossings.by_id) == list(city.shore.layer.by_id) == ['adjacent']
    assert list(city.shore.by_way) == ['adjacent']
    cycle = city.surfaces.by_id['s65171'].g
    assert cycle.contains(sh.Point(street.world([-55,32])))
    assert cycle.disjoint(street.frame(-20,30,20,34))
    for key in ('w95841047','w159206278'):
        assert city.ways.by_id[key].g.distance(street.frame(-36,-24,-21,-2)) == pytest.approx(.45)
    east = city.ways.by_id['w1020243044'].g
    for v in (1,16,31):
        assert east.distance(street.frame(14,v,15.55,v+3)) > 1
    assert east.distance(street.frame(14,-16,15.8,-11)) > .8
    for route,h in zip(city.routes,before):
        np.testing.assert_array_equal(route.h,h)
    ids = set(city.surfaces.by_id)
    ground = city.land.h.copy()
    street.prepare(city)
    np.testing.assert_array_equal(city.land.h,ground)
    assert set(city.surfaces.by_id) == ids


def test_no_operating_route_no_change():
    city = fixture()
    city.routes = []
    street.prepare(city)
    assert len(city.surfaces) == 1 and len(city.crossings) == 2
    assert np.all(city.land.h == np.float32(12.8))


def test_north_survey():
    north = CACHE/'north'
    if not all(p.exists() for p in (north/'osm/features.jsonl', north/'helsinki/raw/terrain.tif', CACHE/'rails/routes.json')):
        pytest.skip('Optional northern OSM and matched rails required')
    from compiler import geo
    city = fixture()
    routes = read(CACHE/'rails/routes.json')['routes']
    levels = read(ROOT/'compiler/overrides/13.json')['projected']
    for route in city.routes:
        route.xy = xz(routes[route.key]['points'])
        s = np.r_[0,np.cumsum(np.linalg.norm(np.diff(route.xy,axis=0),axis=1))]
        knots = np.array([row[:4] for row in levels[route.key]])
        route.h = np.interp(s,knots[:,0],knots[:,3])
    x,z = np.meshgrid(np.arange(1670,1800),np.arange(-2000,-1830))
    with rasterio.open(north/'helsinki/raw/terrain.tif') as src:
        en = zip(25497000+x.ravel(),6673000-z.ravel())
        city.land.h[z-Z0,x-X0] = np.array(list(src.sample(en))).reshape(x.shape)
    with pytest.MonkeyPatch.context() as patch:
        patch.setattr(geo,'GEODATA',north,raising=False)
        patch.setattr(geo,'CACHE',north)
        city.ways,_ = geo.osm()
    area = sh.box(1670,-2000,1800,-1830)
    city.surfaces = Layer(s for w in city.ways.near(area) if (s:=osm_surface(w)))
    assert city.land.at(1742,-1942) > 11
    street.prepare(city)
    for route in city.routes:
        u,v = ((route.xy-street.ORIGIN)@street.BASIS.T).T
        use = (abs(u)<6) & (v>=-23) & (v<=40)
        assert use.sum() > 40
        h = city.land.height(route.xy[use])
        assert np.max(abs(h-route.h[use])) < .035
        assert np.min(10.38-h) > 6.4
    ground = paint(street_entries(city),x.shape,Affine.translation(1669.5,-2000.5))
    ways = city.ways.by_id
    # The north zebra is access=no. Follow both mapped platforms south,
    # then the open zebra and western pavement to both station thresholds.
    zebra = ways['w1020243043']
    assert zebra.get('highway') == 'footway' and zebra.get('access') != 'no'
    west = ways['w404491055'].g
    for key in ('w1196773163','w1245492413'):
        assert ways[key].g.intersects(zebra.g)
    assert zebra.g.intersects(west)
    # The scheduled stop this week is at Leonkatu. Its two west ramps
    # connect to the shared crossing, then to the south side of the street.
    shared = ways['w1548056834']
    assert shared.get('foot') == 'designated'
    for island,ramp in [('w1548056830','w1548056835'),('w1548056831','w1548056836')]:
        assert ways[island].g.intersects(ways[ramp].g)
        assert ways[ramp].g.intersects(shared.g)
    approaches = [shared,ways['w1056623976'],ways['w1172712766'],
                  ways['w1134539569'],ways['w1020243044'],zebra,ways['w404491055']]
    for a,b in zip(approaches,approaches[1:]):
        assert a.get('access') not in ('no','private')
        assert a.g.intersects(b.g), (a.id,b.id)
    assert ways['w628777095'].g.distance(ways['w1020243044'].g) < .001
    # Trace the rest of the approach outside the slab on the ungraded DEM.
    # This includes the raised kerb at the southern zebra.
    for key in ('w1196773163','w1245492413','w1020243043','w404491055'):
        line = ways[key].g
        p = points_at(line,np.arange(0,line.length,.25))
        p = p[((p-street.ORIGIN)@street.BASIS.T)[:,1] >= -17]
        assert np.max(abs(np.diff(city.land.height(p)))) < .25*.16
    for key in street.WALKS:
        line = ways[key].g
        if key in ('w95841047','w159206278'):
            assert line.intersects(west)
            assert line.distance(street.frame(-36,-24,-21,-2)) < .46
        points = points_at(line,np.arange(0,line.length,.25))
        u,v = ((points-street.ORIGIN)@street.BASIS.T).T
        walk = points[(v>=-24)&(v<=40)&(u>=-20.7)&(u<=19.5)]
        assert len(walk) >= 4
        i,j = np.rint(walk).astype(int).T
        assert np.all(ground[j+2000,i-1670] == street.PAVE)
        assert np.max(abs(np.diff(city.land.height(walk)))) < .25*.05


def test_frontage_graph_has_clearance_and_shared_nodes():
    # The source line clips the projecting south return. At the narrowest
    # corner preserve at least .65 m to glass and 1.9 m to the tram centre.
    chains = [(354380964,False,[[i,*street.world(p)] for i,p in enumerate(
        [(83.951,108.18),(44.12,96.86),(19.9,87.79)],1)]),
        (731943692,False,[[4,*street.world((87.97,109.65))],[1,*street.world((83.951,108.18))]]),
        (1134539569,True,[[5,*street.world((19.59,90.96))],[3,*street.world((19.9,87.79))]])]
    street.walking_graph(chains)
    a,b,c = [chain for _,_,chain in chains]
    assert a[0] == b[-1] and a[-1] == c[-1]
    assert [row[0] for row in a] == [1,-354380964,2,3]
    wall = sh.LineString(street.world([(20,88),(63,108),(88,110)]))
    rail = sh.LineString(street.world([(20.3,97.43),(45,105.38),(63.19,111.02),(80.4,116.26)]))
    line = sh.LineString([row[1:] for row in a])
    assert line.distance(wall) > .65
    assert line.distance(rail) > 1.9


def test_threshold_and_cycle_surfaces():
    city = fixture()
    street.prepare(city)
    layers = street_entries(city)
    def at(u,v):
        q = sh.Point(street.world([u,v]))
        return next(f.get('material') for f in reversed(layers) if f.g.covers(q))
    for v in [-8.63,49.5]:
        for u in np.arange(16,22,.2):
            assert at(u,v) == street.PAVE
    for v in [-10.56,-16.9]:
        for u in np.arange(-23,-18,.2):
            assert at(u,v) == street.PAVE
    for v in np.arange(-6.3,1.9,.05):
        assert at(7,v) == street.ROAD
        assert at(10,v) == street.ASPHALT_CYCLE
        assert at(-10,v) == street.ROAD


def test_dry_passages_below_eastern_decks():
    land = fixture().land
    x,z = np.rint(street.world([212,8])).astype(int)
    land.water[z-Z0,x-X0] = True
    street.east_grade(land)
    assert land.at(x,z) == pytest.approx(12.8)
    for u in [100,195,221]:
        v = np.arange(-24,39.)
        samples = street.world(np.column_stack((np.full_like(v,u),v)))
        np.testing.assert_allclose(land.height(samples),3.15-.002*v,atol=.001)
    assert land.at(1742,-1942) == pytest.approx(12.8)
    before = land.h.copy()
    street.east_grade(land)
    np.testing.assert_array_equal(land.h,before)
    assert land.height(street.world([[138,84]]))[0] < 3.19
