"""Streets over path tunnels run on level on a slab, and the path below stays open."""
import numpy as np
import pytest
import shapely as sh

from compiler import underpasses
from compiler.layout import STONE
from test_graded_streets import AXIS, R, at, lay, way  # noqa: F401 (fixture)

STREET = way('street', [(-46, 0), (46, 0)], highway='secondary')
TUNNEL = way('tunnel', [(0, -9), (0, 9)], highway='cycleway', tunnel='yes', layer='-1')
PATHS = way('north', [(0, -46), (0, -9)], highway='cycleway'), way('south', [(0, 9), (0, 46)], highway='cycleway')
# The survey shows a trench with sloping banks and no bridge.
TRENCH = 10-3.*np.clip((7-abs(AXIS))/4, 0, 1)


def test_the_street_runs_on_a_slab_and_the_path_stays_below(lay):  # noqa: F811
    h, city = lay(TRENCH, STREET, TUNNEL, *PATHS)
    assert city.counts['underpasses'] == 1
    span, = city.underpasses
    slab, = city.underpass_slabs
    assert (span.get('bridge'), span.get('highway')) == ('yes', 'secondary')
    assert 10 < span.g.length < 18
    assert slab.g.bounds[1] < -3 and slab.g.bounds[3] > 3
    # The floor is open from side to side with no ridge below the edge of the slab.
    assert h[R-12:R+13, R] == pytest.approx(7, abs=.1)
    for x in (-10, 10):
        assert at(h, x, 0) == pytest.approx(10, abs=.15)


def test_the_floor_is_paved_and_the_path_keeps_its_surface(lay):  # noqa: F811
    _, city = lay(TRENCH, STREET, TUNNEL, *PATHS)
    slope, path = underpasses.floors(city)
    assert slope.get('material') == STONE and path.get('material') != STONE
    assert slope.g.buffer(.01).contains(path.g) and path.get('priority') > slope.get('priority') > 18
    # Past both long edges of the slab, but short of its ends.
    x0, z0, x1, z1 = city.underpass_slabs.features[0].g.bounds
    a0, b0, a1, b1 = slope.g.bounds
    assert b0 < z0-1 and b1 > z1+1 and a0 > x0+.4 and a1 < x1-.4


@pytest.mark.parametrize('ground', [
    np.full(2*R+1, 10.),                              # The survey kept the street
    10-3.*np.clip((30-abs(AXIS))/4, 0, 1),            # A wide valley is no trench
    10-.4*np.clip((7-abs(AXIS))/4, 0, 1),             # Too shallow to tell from a dip
])
def test_other_ground_gets_no_slab(lay, ground):  # noqa: F811
    _, city = lay(ground, STREET, TUNNEL, *PATHS)
    assert city.counts['underpasses'] == 0 and city.bridge_ways is city.ways


def test_a_street_and_its_pavement_share_a_slab(lay):  # noqa: F811
    walk = way('walk', [(-46, 8), (46, 8)], highway='footway')
    _, city = lay(TRENCH, STREET, walk, way('tunnel', [(0, -12), (0, 14)], highway='cycleway', tunnel='yes', layer='-1'))
    assert len(city.underpasses) == 2 and len(city.underpass_slabs) == 1
    assert sh.Point(0, 5.5).within(city.underpass_slabs.features[0].g)
