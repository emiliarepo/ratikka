"""Partial agreement between the measured solid and the registry footprint."""
import numpy as np
import shapely as sh

from compiler.geo import Feature, Layer, X0, Z0
from compiler.perustus import fit
from compiler.walls import footprint
from test_perustus import decode, fixture


def annex(grade=3.5):
    city,f,b,o = fixture(grade)
    f.g = f.g.union(sh.box(X0+12,Z0+6,X0+17,Z0+10))
    return city,f,b,o


def test_only_confirmed_walls_and_no_change_to_collision():
    city,f,b,o = annex()
    before = b.copy()
    assert fit(city,f,b,o)==6
    faces = decode(b)[-6:]
    assert not np.any((faces[:,:,0]==(X0+14-o[0])*100).all(axis=1))
    assert np.array_equal(decode(before),decode(b)[:-6])
    args = (X0//192,Z0//192,city.land.height)
    assert footprint(before,*args)==footprint(b,*args)
    assert fit(city,f,b,o)==0
    assert fit(city,f,before,o)==6 and before==b


def test_protect_the_measured_extent_outside_registry():
    for layer,tags in [('ways',{'highway':'steps'}),('ways',{'railway':'tram'}),
                       ('bridges',{}),('crossings',{}),('tracks',{}),('platforms',{}),
                       ('nodes',{'barrier':'gate'})]:
        city,f,b,o = fixture()
        f.g = sh.box(X0+4,Z0+4,X0+10,Z0+12)
        setattr(city,layer,Layer([Feature('1',sh.Point(X0+14,Z0+8),tags)]))
        before = b.copy()
        assert fit(city,f,b,o)==0 and before==b


def test_no_partial_datum_change_or_door_cover():
    city,f,b,o = annex(5.)
    before = b.copy()
    assert fit(city,f,b,o)==0 and before==b
    city,f,b,o = annex()
    city.nodes = Layer([Feature('n1',sh.Point(X0+8,Z0+4),{'entrance':'main'})])
    assert fit(city,f,b,o)==4
    assert not np.any((decode(b)[-4:,:,2]==(Z0+4-o[2])*100).all(axis=1))


def test_opposite_sides_of_shared_boundary_and_invalid_registry():
    city,f,b,o = fixture()
    f.g = sh.box(X0+14,Z0+4,X0+24,Z0+12)
    assert fit(city,f,b,o)==0
    f.g = sh.Polygon([(0,0),(20,20),(0,20),(30,0)])
    assert not f.g.is_valid and fit(city,f,b,o)==0
