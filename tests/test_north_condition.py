"""The bed of the lines beyond Nihti, and the streets that cross above it."""
from types import SimpleNamespace

import numpy as np
import pytest
from scipy.spatial import cKDTree
import shapely as sh

from compiler import geo, north, terrain
from compiler.geo import Feature, Layer
from compiler.height_owners import Ground

R = 40


def line(key, z):
    xy = np.column_stack((np.arange(-R, R+.1, .5), np.full(4*R+1, float(z))))
    s = np.r_[0, np.cumsum(np.hypot(*np.diff(xy, axis=0).T))]
    return SimpleNamespace(key=key, xy=xy, h=np.full(len(xy), 4.), station=s, tree=cKDTree(xy), line=sh.LineString(xy),
                           lead=0, tangent=np.tile((1., 0.), (len(xy), 1)))


@pytest.fixture
def small(monkeypatch):
    for module in (geo, terrain):
        for name, value in dict(X0=-R, Z0=-R, X1=R, Z1=R, GRID=(2*R+1, 2*R+1)).items():
            monkeypatch.setattr(module, name, value)
    monkeypatch.setattr(terrain, 'VERTICES', terrain.Affine.translation(-R-.5, -R-.5))
    return [line('12-0', 900), line('12-1', 900), line('9-0', 0)]


def bed(routes, height, **shapes):
    land = Ground(routes=routes, bridges=[], water=np.zeros(geo.GRID, bool), h=height*np.ones(geo.GRID), **shapes)
    north.condition(land)
    return land.h


def test_a_tunnel_leaves_the_hill_above_it_alone(small):
    routes = [*small[:2], line('15-0', 0)]
    after = bed(routes, 12., jokeri_inventory={'15-0': [dict(kind='tunnel', start=R, end=2*R)]})
    assert (after[:, R:] == 12).all()
    assert np.allclose(after[R, :R], 4-.035)


def test_the_approach_of_a_bridge_over_the_line_keeps_its_level(small):
    tags = dict(highway='residential')
    ways = Layer([Feature('bridge', sh.LineString([(0, -8), (0, 8)]), dict(tags, bridge='yes')),
                  Feature('street', sh.LineString([(0, 8), (0, 39)]), tags),
                  Feature('aside', sh.LineString([(20, 8), (20, 39)]), tags)])

    height = np.where(np.abs(np.arange(-R, R+1))[:, None] > 7, 10., 4.)
    found = north.approaches(ways, small[2:])
    assert len(found) == 1
    before, after = bed(small, height), bed(small, height, approaches=found)
    assert before[R+10, R] < 7 and np.allclose(after[R+9:, R], 10)
    # The bed itself and the ground away from the bridge are as they were.
    assert np.allclose(after[R-4:R+5], before[R-4:R+5]) and np.allclose(after[:, R+15:], before[:, R+15:])


def test_a_path_down_to_a_tunnel_beside_the_line_stays_down(small):
    # The path runs 9 m from the track, falls to a tunnel at x = 10 and lies three metres below the rails there.
    tags = dict(highway='cycleway')
    ways = Layer([Feature('tunnel', sh.LineString([(10, 9), (24, 9)]), dict(tags, tunnel='yes', layer='-1')),
                  Feature('down', sh.LineString([(-40, 9), (10, 9)]), tags),
                  Feature('far', sh.LineString([(24, 9), (24, 39)]), tags),
                  Feature('street', sh.LineString([(10, 9), (10, -20)]), dict(highway='residential'))])
    x = np.arange(-R, R+1)
    height = np.interp(x, [-20, 10], [4., 1.])[None]
    found = north.sunken(ways, small[2:])
    assert len(found) == 4  # The tunnel counts at both ends.
    before, after = bed(small, height), bed(small, height, sunken=found)
    path = after[R+9]
    assert before[R+9, R+17] > 2.5 and np.allclose(path[R+10:R+24], 1, atol=.05)
    # It joins the level of the bed without a step.
    assert np.abs(np.diff(path[:R+24])).max() < .25 and path[R-20] == pytest.approx(3.97, abs=.05)
    assert np.allclose(after[R-4:R+5], before[R-4:R+5])
    assert np.allclose(after[:, :R-38], before[:, :R-38]) and np.allclose(after[R+13:, R-30:R+20], before[R+13:, R-30:R+20])
