"""A footway to a door need not leave the downhill side unsupported."""
import numpy as np
import shapely as sh

from compiler.geo import Feature, Layer, X0, Z0
from compiler.perustus import fit
from compiler.walls import footprint
from test_perustus import decode, fixture


def approach(points, grade=3.5, **tags):
    city,f,b,o = fixture(grade)
    path = sh.LineString(np.array(points)+[X0,Z0])
    city.ways = Layer([Feature('w',path,{'highway':'footway'} | tags)])
    return city,f,b,o


def test_support_opposite_wall_preserving_the_approach():
    for points in ([(9,1),(9,4.02)],[(9,3.8),(9,1)]):
        city,f,b,o = approach(points)
        old = b.copy()
        assert fit(city,f,b,o)==6
        tri = decode(b)
        assert np.array_equal(tri[:-6],decode(old))
        assert not np.any((tri[-6:,:,2]==(Z0+4-o[2])*100).all(axis=1))
        args = (X0//192,Z0//192,city.land.height)
        assert footprint(old,*args)==footprint(b,*args)
        assert fit(city,f,b,o)==0


def test_no_passages_ramps_or_grade_changes():
    for tags in ({'highway':'service'},{'highway':'steps'},{'tunnel':'building_passage'},
                 {'covered':'yes'},{'bridge':'yes'},{'indoor':'yes'},{'layer':'-1'},
                 {'area':'yes'},{'entrance':'main'}):
        assert fit(*approach([(9,1),(9,4)],**tags))==0
    for points in ([(9,1),(9,13)],[(9,1),(9,6)],[(9,1),(9,4),(9,1)],
                   [(1,3.9),(16,3.9)]):
        assert fit(*approach(points))==0
    city,f,b,o = approach([(9,1),(9,4)],5.)
    old = b.copy()
    assert fit(city,f,b,o)==0 and b==old


def test_corner_and_measured_extent_stay_clear():
    assert fit(*approach([(4,1),(4,4)]))==4
    city,f,b,o = approach([(9,1),(9,5)])
    f.g = sh.box(X0+4,Z0+5,X0+14,Z0+12)
    assert fit(city,f,b,o)==0


def test_approach_does_not_override_other_uses_on_the_downhill_wall():
    for tags,geometry in [
            ({'barrier':'retaining_wall'},sh.LineString([(6,12.17),(12,12.17)])),
            ({'amenity':'parking'},sh.box(6,11.8,12,16)),
            ({'amenity':'parking_entrance'},sh.Point(9,12)),
            ({'parking':'underground'},sh.box(6,11.9,12,16))]:
        city,f,b,o = approach([(9,1),(9,4)])
        nearby = Feature('protected',sh.transform(geometry,lambda p:p+[X0,Z0]),tags)
        if geometry.geom_type=='Point':
            city.nodes = Layer([nearby])
        else:
            city.ways = Layer([*city.ways,nearby])
        old = decode(b)
        added = fit(city,f,b,o)
        assert added==4 and np.array_equal(old,decode(b)[:-added])
        for panel in decode(b)[-added:]:
            segment = sh.LineString(panel[:,[0,2]]*.01+o[[0,2]])
            assert segment.distance(nearby.g)>.65


def test_closed_parking_way_can_surround_a_whole_edge_or_the_building():
    # osm() retains closed ways as line strings. Even the nearest ring
    # segment can be metres away from the foundation inside its area.
    for outline,expected in [(sh.box(2,10,16,15),0),(sh.box(0,0,20,20),0),
                             (sh.box(2,13,16,15),6)]:
        city,f,b,o = approach([(9,1),(9,4)])
        ring = sh.LineString(outline.exterior)
        way = Feature('w1',sh.transform(ring,lambda p:p+[X0,Z0]),{'amenity':'parking'})
        city.ways = Layer([*city.ways,way])
        assert fit(city,f,b,o)==expected


def test_recessed_door_in_registry_only_keeps_the_whole_approach_clear():
    city,f,b,o = approach([(9,0),(9,6.3)])
    f.g = f.g.difference(sh.box(X0+8,Z0+3,X0+10,Z0+6.3))
    assert fit(city,f,b,o)==6
    assert not np.any((decode(b)[-6:,:,2]==(Z0+4-o[2])*100).all(axis=1))


def test_path_crossing_a_measured_annex_is_not_an_approach():
    city,f,b,o = approach([(9,0),(9,13)])
    f.g = sh.box(X0+4,Z0+4,X0+14,Z0+14).difference(sh.box(X0+8,Z0+3,X0+10,Z0+13))
    assert fit(city,f,b,o)==0


def test_deep_recess_and_parking_stay_unchanged():
    city,f,b,o = approach([(9,0),(9,7.1)])
    f.g = f.g.difference(sh.box(X0+8,Z0+3,X0+10,Z0+7.1))
    assert fit(city,f,b,o)==0
    for kind in ('Autotalli','Paikoitustalo'):
        city,f,b,o = approach([(9,0),(9,4)])
        f.p['tyyppi'] = kind
        assert fit(city,f,b,o)==0
