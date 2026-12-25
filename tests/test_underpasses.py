"""Streets over path tunnels run on level on a slab, and the path below stays open."""
import numpy as np
import pytest
import shapely as sh

from compiler import road_decks, underpasses
from compiler.geo import Layer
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


def test_recorded_paving_below_a_mapped_bridge_stays(lay):  # noqa: F811
    outline = way('bridge', [(-12, -9), (12, -9), (12, 9), (-12, 9), (-12, -9)], man_made='bridge')
    _, city = lay(TRENCH, STREET, TUNNEL, *PATHS, outline)
    assert len(city.underpass_slabs) == 1 and not list(underpasses.floors(city))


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


# A street in a cut five metres deep, and a square on top of it from -9 to 7. The survey shows the square.
CUT = np.where(abs(AXIS)[:, None] < 6, 4., 9.)*np.ones((1, 2*R+1))
SQUARE = np.where((AXIS > -9) & (AXIS < 7), 9., CUT)
BRIDGE = way('bridge', [(-2, -7), (-2, 7)], highway='pedestrian', bridge='yes', layer='1')


def test_a_street_runs_on_below_a_square(lay):  # noqa: F811
    h, city = lay(SQUARE, STREET, BRIDGE, way('walk', [(-46, 4.5), (46, 4.5)], highway='footway'))
    assert h[R, 5:-5] == pytest.approx(4, abs=.1)
    assert at(h, -1, 4) == pytest.approx(4, abs=.2)
    slab, = city.underpass_slabs
    x0, z0, x1, z1 = slab.g.bounds
    # As large as the lid, and it rests on both walls.
    assert -10 < x0 < -7.5 and 5.5 < x1 < 8
    assert -7.6 < z0 < -6 and 6 < z1 < 7.6
    assert slab.get('lid') and slab.id in city.bridge_ways.by_id
    assert city.counts['lids'] == 1 and city.counts['underpasses'] == 0
    # The square itself stays.
    assert at(h, 0, 20) == pytest.approx(9, abs=.05)


def test_a_path_on_the_square_does_not_lift_the_street(lay):  # noqa: F811
    path = way('path', [(-8, 3), (6, 3)], highway='footway')
    h, _ = lay(SQUARE, STREET, BRIDGE, path)
    assert h[R, 5:-5] == pytest.approx(4, abs=.1)


def test_a_street_that_ends_below_a_square_stays_level(lay):  # noqa: F811
    ground = np.where((AXIS > -9) & (AXIS < 30), 10., np.where(abs(AXIS)[:, None] < 6, 4-.1*AXIS, 10.))
    h, _ = lay(ground, way('street', [(-46, 0), (22, 0)], highway='service'), way('far', [(-40, 40), (40, 40)], highway='footway'),
               way('deck', [(5, -9), (5, 9)], highway='footway', bridge='yes', layer='1', width='30'))
    assert h[R, R-5:R+20].min() > 3.3


def test_a_street_below_a_house_gets_no_slab(lay):  # noqa: F811
    h, city = lay(SQUARE, STREET)
    assert h[R, 5:-5] == pytest.approx(4, abs=.1)
    assert not len(city.underpass_slabs)


@pytest.mark.parametrize('ground', [
    np.interp(AXIS, [-9, -6, 6, 9], [4, 4, 9, 9]),            # A steep street
    np.interp(AXIS, [-20, -4, 4, 20], [4, 9, 9, 4]),          # A hump
    np.where(abs(AXIS) < 40, 9., 4.),                         # A long hill between two banks
])
def test_a_street_that_climbs_is_no_lid(ground):
    from compiler.underpasses import bumps
    y = np.interp(np.arange(-46, 46, .5), AXIS, ground)
    assert not list(bumps(y, .5))


def test_a_wide_trench_gets_a_slab_when_it_is_deep(lay):  # noqa: F811
    def trench(depth):
        return 10-depth*np.clip((17-abs(AXIS))/12, 0, 1)
    h, city = lay(trench(4.), STREET, TUNNEL, *PATHS)
    assert city.counts['underpasses'] == 1
    assert 28 < city.underpasses.features[0].g.length < 36
    assert h[R-12:R+13, R] == pytest.approx(6, abs=.1)
    # The same width without headroom for a path is a dip in the street.
    assert lay(trench(2.), STREET, TUNNEL, *PATHS)[1].counts['underpasses'] == 0


def test_two_streets_that_part_above_a_path_share_its_slab(lay):  # noqa: F811
    """The slab was left out, because the ground at the fork is the floor of the trench."""
    ways = [way('trunk', [(-46, 0), (-2, 0)], highway='secondary'), way('left', [(-2, 0), (2, 0), (46, 4)], highway='secondary'),
            way('right', [(-2, 0), (2, 0), (46, -4)], highway='secondary_link')]
    _, city = lay(TRENCH, *ways, TUNNEL, *PATHS)
    assert len(city.underpasses) == 2
    road_decks.LEFT.clear()
    decks = road_decks.build(city.bridge_ways, Layer([]), city.land, Layer([]))
    assert decks and not road_decks.LEFT
    held = sh.union_all([d.g for d in decks])
    assert all(held.contains(sh.Point(x, 0)) for x in (-7, -3, 0, 3, 7))
    for d in decks:
        assert d.get('axis')[5:7] == pytest.approx([10, 10], abs=.2)
        assert {'left', 'right', 'trunk'} == {m.split('-over-')[0] for m in d.get('members')}


def rails(decks):
    return sh.union_all([sh.LineString([(a[0], a[2]), (b[0], b[2])]) for d in decks
                         for a, b in zip(d.get('rim'), d.get('rim')[1:]) if a[3]])


def slabs(lay, ground, *ways):
    _, city = lay(ground, *ways)
    return rails(road_decks.build(city.bridge_ways, Layer([]), city.land, Layer([])))


def test_a_street_that_joins_on_the_slab_meets_no_railing(lay):  # noqa: F811
    side = way('side', [(6.6, 0), (6.6, 40)], highway='residential')
    plain, joined = slabs(lay, TRENCH, STREET, TUNNEL, *PATHS), slabs(lay, TRENCH, STREET, side, TUNNEL, *PATHS)
    assert plain.intersects(side.g) and joined.distance(side.g) > .8 and joined.length > 22
    # The other side and the edge above the path keep their railing.
    assert joined.intersection(sh.box(-3, -9, 3, 9)).length == pytest.approx(plain.intersection(sh.box(-3, -9, 3, 9)).length)
    # A path that ends at the foot of the slab leaves the railing whole.
    below = way('below', [(3, 0), (3, 40)], highway='footway')
    assert slabs(lay, TRENCH, STREET, below, TUNNEL, *PATHS).equals_exact(plain, .1)


def test_no_railing_stands_between_two_carriageways_past_the_trench(lay):  # noqa: F811
    """A tunnel that crosses at a slant makes the carriageways end at different places."""
    z = AXIS[:, None]
    trench = 10-3.*np.clip((7-abs(AXIS-z*.3))/4, 0, 1)
    north = way('north side', [(-46, -5), (46, -5)], highway='secondary', lanes='2', oneway='yes')
    south = way('south side', [(-46, 5), (46, 5)], highway='secondary', lanes='2', oneway='yes')
    tunnel = way('tunnel', [(-4.2, -14), (4.2, 14)], highway='cycleway', tunnel='yes', layer='-1')
    left = slabs(lay, trench, north, south, tunnel)
    assert left.length > 18 and left.intersection(sh.box(-46, -4, 46, 4)).is_empty
