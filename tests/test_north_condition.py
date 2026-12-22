"""The bed of the lines beyond Nihti, and the streets that cross above it."""
from types import SimpleNamespace

import numpy as np
from scipy.spatial import cKDTree
import shapely as sh

from compiler import geo, north, terrain
from compiler.geo import Feature, Layer

R = 40


def line(key, z):
    xy = np.column_stack((np.arange(-R, R+.1, .5), np.full(4*R+1, float(z))))
    s = np.r_[0, np.cumsum(np.hypot(*np.diff(xy, axis=0).T))]
    return SimpleNamespace(key=key, xy=xy, h=np.full(len(xy), 4.), station=s, tree=cKDTree(xy), line=sh.LineString(xy),
                           lead=0, tangent=np.tile((1., 0.), (len(xy), 1)))


def test_the_approach_of_a_bridge_over_the_line_keeps_its_level(monkeypatch):
    for module in (geo, terrain):
        for name, value in dict(X0=-R, Z0=-R, X1=R, Z1=R, GRID=(2*R+1, 2*R+1)).items():
            monkeypatch.setattr(module, name, value)
    monkeypatch.setattr(terrain, 'VERTICES', terrain.Affine.translation(-R-.5, -R-.5))
    routes = [line('12-0', 900), line('12-1', 900), line('9-0', 0)]
    tags = dict(highway='residential')
    ways = Layer([Feature('bridge', sh.LineString([(0, -8), (0, 8)]), dict(tags, bridge='yes')),
                  Feature('street', sh.LineString([(0, 8), (0, 39)]), tags),
                  Feature('aside', sh.LineString([(20, 8), (20, 39)]), tags)])

    def bed(approaches):
        z = np.abs(np.arange(-R, R+1))[:, None]
        land = SimpleNamespace(routes=routes, bridges=[], water=np.zeros(geo.GRID, bool), approaches=approaches,
                               h=np.where(z > 7, 10., 4.)*np.ones(geo.GRID))
        north.condition(land)
        return land.h
    found = north.approaches(ways, routes[2:])
    assert len(found) == 1
    before, after = bed(()), bed(found)
    assert before[R+10, R] < 7 and np.allclose(after[R+9:, R], 10)
    # The bed itself and the ground away from the bridge are as they were.
    assert np.allclose(after[R-4:R+5], before[R-4:R+5]) and np.allclose(after[:, R+15:], before[:, R+15:])
