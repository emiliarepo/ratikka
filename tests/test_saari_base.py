"""Kultaveneenkatu 2 has a solid base beside the courtyard path."""
from base64 import b64decode
from collections import Counter
from types import SimpleNamespace

import numpy as np
import shapely as sh

from compiler.geo import Feature, Layer, X0, Z0
from compiler.objects import building_data, prism
from compiler.saari_base import support
from compiler.walls import footprint


def site():
    shape = sh.Polygon([(3846.56,39.31), (3853.92,33.60), (3858.69,29.90), (3861.54,27.69),
                        (3864.09,25.71), (3873.12,18.69), (3871.27,16.30), (3872.08,14.45),
                        (3865.55,11.58), (3862.65,13.82), (3860.69,11.29), (3853.78,16.64),
                        (3851.08,18.74), (3844.06,24.17), (3846.17,26.88), (3842.78,29.51),
                        (3844,35.99)])
    shell = prism(sh.orient_polygons(shape), 9.44, 23.94)
    floor = shell[:15, ::-1].copy()
    floor[:, :, 1] = 9.44
    origin = np.array([3936, 0, 96])
    b = dict(mesh=True, base=9.44, ratu=71003, **building_data(np.concatenate((shell, floor)), origin))
    packed = np.frombuffer(b64decode(b['tri']), '<i2').reshape(-1, 3, 3)
    slope = np.clip(9.2-(np.arange(Z0, 45)-12)*.16, 4.9, 9.2)
    h = np.broadcast_to(slope[:, None], (len(slope), 3880-X0))
    land = SimpleNamespace(h=h, in_water=lambda p: np.zeros(len(p), bool))
    city = SimpleNamespace(land=land, counts=Counter(), bridges=Layer([]), crossings=Layer([]),
                           ways=Layer([]), nodes=Layer([]))
    return city, Feature('b877864', shape, {}), b, packed, origin


def test_solid_base_leaves_yard_open():
    city, f, b, packed, origin = site()
    assert support(city, f, b, packed, origin) == 49
    result = np.frombuffer(b64decode(b['tri']), '<i2').reshape(-1, 3, 3)
    assert np.array_equal(result[:len(packed)], packed)
    assert result[:, :, 1].min() == 482
    walls = footprint(b, 20, 0, lambda p: np.full(len(p), 4.9))
    shape = sh.Polygon(walls[0][0])
    assert shape.hausdorff_distance(f.g) < .01
    assert shape.disjoint(sh.Point(3851.56, 41.56))
    assert support(city, f, b, result, origin) == 0


def test_reject_changed_grade_access_and_open_shell():
    city, f, b, packed, origin = site()
    before = b.copy()
    assert support(city, f, b, packed[:-1], origin) == 0
    for key in ('w1446332994', 'w1'):
        city.ways = Layer([Feature(key, f.g.exterior, dict(highway='pedestrian', area='yes'))])
        assert support(city, f, b, packed, origin) == 0
    city.ways = Layer([])
    city.land.h = np.broadcast_to(4., city.land.h.shape)
    assert support(city, f, b, packed, origin) == 0
    assert b == before
