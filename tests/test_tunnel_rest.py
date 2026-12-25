"""An underpass that is mapped in pieces opens as a whole."""
import numpy as np
import pytest
import shapely as sh

from compiler import tunnel_mouths, tunnel_rest
from compiler.geo import Feature
from test_graded_streets import AXIS, R, at, lay, way  # noqa: F401 (fixture)
from test_tunnel_mouths import HILL, OUT, dig, tops  # noqa: F401 (fixture)

PATH = dict(highway='cycleway', tunnel='yes', layer='-1')
IN = way('in', [(-46, 0), (0, 0)], highway='cycleway')
MAIN = way('main', [(0, 0), (30, 0)], **PATH)
STAIR = way('stair', [(30, 0), (30, 11)], highway='steps')
RIDGE = np.minimum(np.interp(AXIS, [-36.5, -33.5], [4., 11.]), np.interp(AXIS, [35.5, 38.5], [11., 4.]))


def wall_at(decks, x, z):
    """Whether a wall stands within half a metre of a point."""
    p = sh.Point(x, z)
    return any(sh.LineString([a[::2], b[::2]]).dwithin(p, .5) for d in decks for a, b, _ in d.get('walls'))


def test_a_tunnel_opens_up_to_the_stair_at_its_end(dig):  # noqa: F811
    _, h, decks, city = dig(HILL, IN, MAIN, STAIR)
    assert h[R, 5:R+30] == pytest.approx(4, abs=.15)
    assert not wall_at(decks, 18, 0) and len(decks) == 2
    # The stairwell climbs from the floor to the street above.
    well = np.array([at(h, 30, z) for z in range(2, 12)])
    assert well[0] < 4.5 and well[-1] > 10.4 and (np.diff(well) > 0).all() and np.diff(well).max() < 1.2
    assert city.counts['tunnel_rest'] == 1


def test_a_long_path_tunnel_opens_from_end_to_end(dig):  # noqa: F811
    _, h, decks, _ = dig(RIDGE, way('in', [(-47, 0), (-34, 0)], highway='cycleway'), way('long', [(-34, 0), (36, 0)], **PATH),
                         way('out', [(36, 0), (47, 0)], highway='cycleway'))
    assert h[R, R-33:R+36] == pytest.approx(4, abs=.2)
    assert not any(wall_at(decks, x, 0) for x in range(-32, 34))
    # The slabs touch each other and do not overlap.
    slabs = [d.g for d in decks]
    assert sum(g.area for g in slabs) == pytest.approx(sh.union_all(slabs).area, abs=.1)
    assert sh.union_all(slabs).buffer(.01).contains(sh.LineString([(-32, 0), (34, 0)]))


def test_a_road_tunnel_keeps_its_dark_end(dig):  # noqa: F811
    road = dict(PATH, highway='primary')
    _, h, _, _ = dig(RIDGE, way('in', [(-47, 0), (-34, 0)], highway='primary'), way('long', [(-34, 0), (36, 0)], **road),
                     way('out', [(36, 0), (47, 0)], highway='primary'))
    assert at(h, 0, 0) == pytest.approx(11, abs=.1)


def test_a_side_passage_gets_a_door_in_the_wall(dig):  # noqa: F811
    side = way('side', [(12, 0), (12, 20)], **PATH)
    up = way('up', [(12, 20), (-1, 20)], highway='steps')
    _, h, decks, _ = dig(HILL, IN, MAIN, side, up)
    assert [at(h, 12, z) for z in range(0, 20)] == pytest.approx([4]*20, abs=.15)
    half = 2.65/2+tunnel_mouths.SHOULDER
    assert not wall_at(decks, 12, half) and wall_at(decks, 6, half) and wall_at(decks, 12, -half)
    slabs = [d.g for d in decks]
    assert sum(g.area for g in slabs) == pytest.approx(sh.union_all(slabs).area, abs=.1)


def test_a_piece_goes_on_from_the_floor_of_a_station(dig, monkeypatch):  # noqa: F811
    monkeypatch.setitem(tunnel_rest.PASSAGES, 'hall', (4., 5.))
    monkeypatch.setattr(tunnel_mouths, 'MODELLED', {'hall'})
    hall, rest = way('hall', [(-20, 0), (0, 0)], **PATH), way('rest', [(0, 0), (30, 0)], **PATH)
    was, h, decks, _ = dig(11, hall, rest, STAIR)
    assert h[R, R+1:R+30] == pytest.approx(4, abs=.05)
    # It is as wide as the hall, and the ground above the hall stays for the station to cut.
    assert at(h, 15, 2) == pytest.approx(4, abs=.05) and (h[:, :R-2] == was[:, :R-2]).all()
    assert h[R, R-1:R+1] == pytest.approx(4, abs=.05)
    assert not wall_at(decks, 0, 0)


@pytest.mark.parametrize('more', [
    [],                                                                        # nothing at the far end
    [way('stair', [(30, 0), (30, 4)], highway='steps')],                        # a stair as steep as a ladder
    [STAIR, way('over', [(24, 5), (40, 5)], highway='residential')],            # a street across the stairwell
])
def test_a_tunnel_without_a_way_out_keeps_its_end(dig, more):  # noqa: F811
    _, h, decks, _ = dig(HILL, IN, MAIN, *more)
    assert at(h, 25, 0) == pytest.approx(11, abs=.1) and wall_at(decks, 18, 0) and len(decks) == 1


def test_a_house_or_a_bridge_over_the_rest_keeps_it_shut(dig):  # noqa: F811
    house = Feature('house', sh.box(22, -9, 28, 9), {})
    _, h, decks, _ = dig(HILL, IN, MAIN, STAIR, houses=[house])
    assert at(h, 25, 0) == pytest.approx(11, abs=.1) and len(decks) == 1


def test_no_ground_sticks_through_the_walls_of_a_slanting_tunnel(dig):  # noqa: F811
    # The walls cut the metre lattice at a slant, and a slope of the ground starts at the last point that is dug.
    turn = np.array([[np.cos(.4), -np.sin(.4)], [np.sin(.4), np.cos(.4)]])

    def turned(f):
        return Feature(f.id, sh.LineString(np.array(f.g.coords)@turn.T), f.p)
    x, z = np.meshgrid(AXIS, AXIS)
    along = x*turn[0, 0]+z*turn[1, 0]
    _, h, decks, _ = dig(np.interp(along, [-2.5, .5], [4., 11.]), *(turned(f) for f in (IN, MAIN, STAIR)))
    half = 2.65/2+tunnel_mouths.SHOULDER
    s, d = (q.ravel() for q in np.meshgrid(np.arange(20, 27, .25), np.linspace(-half+.05, half-.05, 15)))
    p = np.column_stack((s, d))@turn.T
    i, k = np.floor(p).astype(int).T
    # The highest corner of the cell stands for either way to split it.
    top = np.max([h[k+R+b, i+R+a] for a in (0, 1) for b in (0, 1)], axis=0)
    assert top.max() < 4.3
    # And the roof covers the slope beside the walls.
    low = sh.points(x[h < 10.5], z[h < 10.5])
    middle = sh.LineString(np.array([[20, 0], [27, 0]])@turn.T)
    low = low[(sh.distance(middle, low) < 6) & (np.abs(sh.line_locate_point(middle, low)-3.5) < 3.4)]
    assert len(low) and sh.covers(sh.union_all([d.g for d in decks]).buffer(.01), low).all()


def test_a_stairwell_beside_a_house_is_free_from_wall_to_wall(dig):  # noqa: F811
    # The house stands 1.2 m from the middle of the stair, as at Tikkurila.
    house = Feature('house', sh.box(31.2, -20, 45, 20), {})
    _, h, decks, city = dig(HILL, IN, MAIN, STAIR, houses=[house])
    half, size = tunnel_rest.WELL, STAIR.g.length
    for z in np.arange(2.2, size, .25):
        slope = 4+7*max(0, z-2.025)/(size-2.025)
        cell = [at(h, x, k) for x in (28, 29, 30, 31, 32) for k in (int(z), int(z)+1)]
        # A cell reaches half a step up the slope beyond the point.
        assert max(cell) < slope+7/(size-2.025)
    # The house keeps the ground that was there, in the form that `objects` reads.
    assert set(city.footings) == {'house'} and all(y[0].min() > 10.9 for y in city.footings.values())
    # Walls on both sides, none across the foot of the stair, and nothing overhead further up.
    assert wall_at(decks, 30-half, 7) and wall_at(decks, 30+half, 7)
    assert not any(sh.LineString([a[::2], b[::2]]).intersects(sh.box(30-half+.1, .1, 30+half-.1, size+1)) for d in decks for a, b, _ in d.get('walls'))
    slabs = sh.union_all([d.g for d in decks])
    assert not slabs.intersects(sh.box(30-half+.1, 7, 30+half-.1, size-.1)) and not slabs.intersects(house.g.buffer(-.01))
    assert not any('stair' in d.get('members') for d in decks)
    # The slab beside the well covers the ditch between its wall and the ground.
    assert slabs.contains(sh.Point(30-half-1, 7))


def test_the_slab_beside_a_stair_is_level_with_the_pavement(dig):  # noqa: F811
    # The street above falls along the stair and along the tunnel.
    x, z = np.meshgrid(AXIS, AXIS)
    ground = np.minimum(HILL, 11-.05*z-.05*(x-10))
    was, _, decks, _ = dig(ground, IN, MAIN, STAIR)
    p = tops(decks[-1])
    p = p[(p[:, 2] > 5) & (p[:, 0] > 27)]
    assert len(p) and np.abs(p[:, 1]-(11-.05*p[:, 2]-.05*(p[:, 0]-10))).max() < .05


def test_the_roof_ends_where_the_ground_beside_it_drops(dig):  # noqa: F811
    # A lower road runs beside the tunnel, below a wall three metres from its middle.
    ground = np.broadcast_to(HILL, (len(AXIS), len(AXIS))).copy()
    ground[AXIS < -3] = 4.2
    _, _, decks, _ = dig(ground, IN, MAIN, STAIR)
    assert len(decks) == 2
    p, half = tops(decks[-1]), 2.65/2+tunnel_mouths.SHOULDER
    # The slab stays level over the whole passage, and does not hang over the road.
    assert p[:, 1].min() > 10 and -3.6 < decks[-1].g.bounds[1] <= -half
    assert decks[-1].g.bounds[3] > half+2.5
