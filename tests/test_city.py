import numpy as np
import pytest
import shapely as sh
from compiler.geo import Feature,Layer,OUT,xz
from compiler.objects import prism
from compiler.layout import osm_surface,municipal,ROAD,SETT,GRASS
from compiler.rail import bounded
from compiler.validate import check, unpack


def test_local_coordinates_preserve_millimetres():
    assert np.allclose(xz([25496999.144,6673000.109]),[-.856,-.109],atol=1.e-7)


def test_prism_courtyard():
    p=sh.Polygon([(0,0),(20,0),(20,18),(0,18)],holes=[[(3,3),(3,7),(9,7),(9,3)]])
    tri=prism(p,0.,10.)
    cross=np.cross(tri[:,1]-tri[:,0],tri[:,2]-tri[:,0])
    assert np.isclose(cross[:,1].sum()*.5,p.area)
    assert cross[:,1].min()==0


def test_stable_index_respects_holes():
    geom=sh.Point(1,1).buffer(10).difference(sh.Point(1,1).buffer(5))
    layer=Layer([Feature('a',geom,{}),Feature('b',geom,{})])
    assert [f.id for f in layer.near(sh.Point(1,1),6)]==['a','b']
    assert not layer.touches(sh.Point(1,1),4.4)
    with pytest.raises(ValueError):
        Layer(list(layer)*2)


def test_no_street_level_bridge_or_tunnel_paint():
    path=sh.LineString([(0,0),(20,0)])
    for tag in ({'bridge':'yes'},{'tunnel':'yes'},{'layer':'-1'}):
        assert osm_surface(Feature('w1',path,{'highway':'secondary',**tag})) is None
    assert osm_surface(Feature('w1',path,{'highway':'secondary'})).get('material')==ROAD
    assert municipal(Feature('s1',path,{'alatyyppi':'Jalankulkualue','paatyyppi':'Kevyt liikenne',
                                        'materiaali':'Noppakivi'}))==SETT


def test_profile_limits_are_in_metres():
    heights=np.r_[np.zeros(60),np.ones(8)*1.8,np.zeros(60)]
    h=bounded(heights,np.full(len(heights)-1,.039))
    assert np.max(np.abs(np.diff(h)))<=.039001


@pytest.mark.skipif(not (OUT/'city.json').exists(),reason='compile the city first')
def test_compiled_city():
    report=check()
    keys = unpack('paths.rc')['routes']
    assert report['stations'] == sum(len(r['stops']) for r in keys.values())
    assert sum(len(keys['12-'+d]['stops']) for d in '01')==25
    assert report['runs']>0
    assert report['cells']>25
