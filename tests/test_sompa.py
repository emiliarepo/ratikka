"""Small geometry checks independent of city extracts."""
from types import SimpleNamespace

import numpy as np
import pytest
import shapely as sh
from shapely import LineString, box

from compiler.objects import prism
from compiler.sompa import prepare, open_passage, SOFFIT


def test_line12_only_has_no_district_dependency():
    city = SimpleNamespace(routes=[SimpleNamespace(key='12-0'),SimpleNamespace(key='12-1')])
    prepare(city)
    assert not hasattr(city,'sompa')


def test_opening_leaves_the_roof_and_two_separate_feet():
    shape = box(0,0,20,16)
    mesh = prism(shape,2.54,23.7)
    cut = LineString([(10,-2),(10,18)]).buffer(1.42)
    out = open_passage(mesh,cut)
    assert np.isfinite(out).all()
    for height,expected in [(2.54,shape.difference(cut)),(SOFFIT,shape.intersection(cut)),(23.7,shape)]:
        faces = out[(out[:,:,1]==height).all(axis=1)]
        region = sh.union_all(sh.polygons(faces[:,:,[0,2]]))
        assert region.symmetric_difference(expected).area<1e-6
        normal = np.cross(faces[:,1]-faces[:,0],faces[:,2]-faces[:,0])
        assert ((normal[:,1]>0)==(height==23.7)).all()
    with pytest.raises(ValueError,match='Recheck'):
        open_passage(mesh,box(0,0,1,1))
