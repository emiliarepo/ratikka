"""Street-level cuts must keep the original roof and a closed walking outline."""
from base64 import b64encode

import numpy as np
from shapely import Polygon, box
from shapely.ops import unary_union

from compiler.geo import Feature
from compiler.objects import prism
from compiler.verkko import prepare, shell
from compiler.walls import footprint


def test_recess_keeps_soffit_and_ground_walls():
    block = box(10,10,30,30)
    lower = block.difference(box(16,8,21,32))
    f = Feature('fixture',lower,dict(soffit=7.4))
    source = prism(block,1.5,26.8)
    roof = source[(source[:,:,1]==26.8).all(axis=1)]
    floor = roof[:,::-1].copy()
    floor[:,:,1] = 1.5
    mesh = shell(f,np.concatenate((source,floor)))
    np.testing.assert_array_equal(roof,mesh[(mesh[:,:,1]==26.8).all(axis=1)])
    assert len(mesh[(mesh[:,:,1]==7.4).all(axis=1)]) == len(floor)
    cm = np.rint((mesh-[96,0,96])*100).astype('<i2')
    rings = footprint(dict(tri=b64encode(cm),mesh=True),0,0,lambda pts:3.1)
    assert unary_union([Polygon(r[0],r[1:]) for r in rings]).equals(lower)


def test_no_north():
    class South:
        routes = []
    city = South()
    prepare(city)
    assert not vars(city)
