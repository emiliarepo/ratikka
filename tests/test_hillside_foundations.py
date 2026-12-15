"""Deep uphill terrain must not justify filling an opening downhill."""
from base64 import b64encode

import numpy as np
import shapely as sh

from compiler.geo import Feature, Layer, X0, Z0
from compiler.perustus import fit
from test_perustus import decode, fixture


def hillside():
    city,f,b,o = fixture()
    city.buildings = Layer([f])
    city.land.h[:] += np.clip(np.arange(24)[:,None]-4,0,8)*.55
    return city,f,b,o


def test_only_the_mild_edge_of_a_closed_residential_shell():
    city,f,b,o = hillside()
    old = b.copy()
    assert fit(city,f,b,o)==2
    t = decode(b)
    assert np.array_equal(t[:-2],decode(old))
    assert np.all(t[-2:,:,2]==(Z0+4-o[2])*100)
    assert b=={**old,'tri':b['tri']}
    assert fit(city,f,b,o)==0


def test_access_and_uncertain_features_beyond_the_normal_wall_buffer():
    for layer,tags in [('ways',{'tunnel':'building_passage'}),('ways',{'barrier':'retaining_wall'}),
                       ('ways',{'access':'delivery','highway':'service'}),
                       ('nodes',{'amenity':'parking_entrance'}),('nodes',{'entrance':'garage'}),
                       ('nodes',{}),('tracks',{}),('platforms',{})]:
        city,f,b,o = hillside()
        point = sh.Point(X0+9,Z0+2.5)
        setattr(city,layer,Layer([Feature('1',point,tags)]))
        old = b.copy()
        assert fit(city,f,b,o)==0 and b==old


def test_nested_parts_missing_roof_and_uncertain_heights():
    city,f,b,o = hillside()
    city.buildings = Layer([f,Feature('wing',f.g.buffer(-2),{})])
    assert fit(city,f,b,o)==0
    city,f,b,o = hillside()
    t = decode(b)
    inner = t.copy()
    inner[:,:,[0,2]] = (inner[:,:,[0,2]]+8700)//2-8700
    inner[:,:,1] = inner[:,:,1]//2+300
    for faces in (t[1:],np.concatenate((t,inner))):
        assert fit(city,f,dict(b,tri=b64encode(faces.astype('<i2')).decode()),o)==0
    for h in (np.nan,2.,5.):
        city,f,b,o = hillside()
        city.land.h[5,9] = h
        assert fit(city,f,b,o)==0
    city,f,b,o = hillside()
    del city.buildings
    assert fit(city,f,b,o)==0


def test_skip_whole_edge_if_even_one_terrain_break_meets_the_wall():
    city,f,b,o = hillside()
    city.land.h[4,9] = 4.01
    old = b.copy()
    assert fit(city,f,b,o)==0 and b==old
