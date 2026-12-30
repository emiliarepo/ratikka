"""Streets on their own profiles, and the ground beside them."""
from types import SimpleNamespace

import numpy as np
import pytest
from scipy.spatial import cKDTree
import shapely as sh

from compiler import graded_streets, road_decks, terrain, underpasses
from compiler.geo import Feature, Layer

R = 48
AXIS = np.arange(-R, R+1)


def way(ident, points, **tags):
    return Feature(ident, sh.LineString(points), tags)


@pytest.fixture
def lay(monkeypatch):
    for module in (terrain, graded_streets):
        for key, value in dict(X0=-R, Z0=-R, X1=R, Z1=R, GRID=(2*R+1, 2*R+1)).items():
            monkeypatch.setattr(module, key, value)
    monkeypatch.setattr(terrain, 'VERTICES', terrain.Affine.translation(-R-.5, -R-.5))
    monkeypatch.setattr(underpasses, 'BOUND', sh.box(-R, -R, R, R))

    def run(height, *ways, water=None, streets=(), routes=(), nodes=()):
        land = terrain.Land.__new__(terrain.Land)
        land.routes = list(routes)
        land.h = np.broadcast_to(np.asarray(height, np.float32), terrain.GRID).copy()
        land.water = np.zeros(terrain.GRID, bool) if water is None else water
        ways = Layer(ways)
        tracks = Layer(f for f in ways if f.get('railway') and not f.get('tunnel'))
        city = SimpleNamespace(land=land, ways=ways, streets=Layer(streets), tracks=tracks, nodes=Layer(nodes), counts={})
        graded_streets.apply(city)
        return land.h, city
    return run


def at(h, x, z):
    return h[z+R, x+R]


STREET = way('street', [(-46, 0), (46, 0)], highway='residential')


@pytest.mark.parametrize('kind', ['footway', 'cycleway', 'service', 'residential'])
@pytest.mark.parametrize('bump', [-.65, .65])
def test_a_short_bump_goes_and_the_street_keeps_its_level(lay, kind, bump):
    h, _ = lay(6+bump*np.maximum(0, 1-abs(AXIS)/4), way('street', [(-46, 0), (46, 0)], highway=kind))
    assert abs(at(h, 0, 0)-6) < .3
    assert at(h, 30, 0) == pytest.approx(6, abs=.02)


@pytest.mark.parametrize('apart, named, together', [(3, False, True), (4, False, False), (4, True, False),
                                                   (4.8, True, False), (5, True, False), (9, True, False)])
def test_lanes_of_one_street_lie_on_one_level_and_a_terrace_keeps_its_wall(lay, apart, named, together):
    # The survey shows a face between the two streets, and they meet beyond it.
    face = np.interp(AXIS, [apart/2-.5, apart/2+.5], [0, 2.5])[:, None]*np.interp(AXIS, [-30, -20], [0, 1])
    lanes = [way(n, [(-46, z), (46, z)], highway='unclassified', oneway='yes', name='Katu' if named else n)
             for n, z in (('low', 0), ('high', apart))]
    h, _ = lay(6+face, *lanes)
    step = at(h, 10, round(apart))-at(h, 10, 0)
    assert abs(step) < .3 if together else step == pytest.approx(2.5, abs=.2)
    assert at(h, -40, 0) == pytest.approx(6, abs=.15)


@pytest.mark.parametrize('apart', [4, 4.8])
def test_one_way_lanes_with_a_shared_crossover_stay_level(lay, apart):
    face = np.interp(AXIS, [apart/2-.5, apart/2+.5], [0, 2.5])[:, None]*np.interp(AXIS, [-30, -20], [0, 1])
    tags = dict(highway='unclassified', oneway='yes', name='Katu')
    lanes = [way(n, [(-46, z), (-35, z), (46, z)], **tags) for n, z in (('low', 0), ('high', apart))]
    h, _ = lay(6+face, *lanes, way('link', [(-35, 0), (-35, apart)], **tags))
    assert abs(at(h, 10, round(apart))-at(h, 10, 0)) < .3


def test_a_link_across_such_lanes_cuts_no_slot_into_them(lay):
    face = np.interp(AXIS, [1, 2], [0, 2.5])[:, None]*np.ones(len(AXIS))
    face[:, R-2:R+3] = 0
    lanes = [way(n, [(-46, z), (0, z), (46, z)], highway='unclassified') for n, z in (('low', 0), ('high', 3))]
    h, _ = lay(6+face, *lanes, way('link', [(0, 0), (0, 3)], highway='unclassified'))
    assert np.abs(np.diff(h[R+3, R-20:R+20])).max() < .2


def test_such_a_lane_returns_to_its_height_where_it_goes_on_alone(lay):
    # The lower lane turns away at x = 0. Beyond it the survey of the upper one is rough.
    ground = 6+np.interp(AXIS, [1, 2], [0, 2.5])[:, None]*np.ones(len(AXIS))
    ground[R-1:R+8, R:] = 8.5+np.where(np.arange(9) % 2, 1.5, -1.5)[:, None]
    h, _ = lay(ground, way('low', [(-46, 0), (0, 0), (20, -40)], highway='unclassified'),
               way('high', [(-46, 3), (46, 3)], highway='unclassified'))
    assert abs(at(h, -25, 3)-at(h, -25, 0)) < .3
    assert at(h, 25, 3) == pytest.approx(8.5, abs=.4)


def test_a_street_a_storey_above_its_neighbour_stays_there(lay):
    face = np.interp(AXIS, [1, 2], [0, 6])[:, None]
    h, _ = lay(6+face, way('low', [(-46, 0), (46, 0)], highway='unclassified'), way('high', [(-46, 3), (46, 3)], highway='unclassified'))
    assert at(h, 10, 4)-at(h, 10, -1) > 5


def test_the_ground_under_a_model_of_the_game_stays(lay, monkeypatch):
    bump = 6+.65*np.maximum(0, 1-abs(AXIS)/4)
    monkeypatch.setattr(graded_streets, 'MODELLED', [sh.box(-6, -48, 6, 48)])
    h, _ = lay(bump, STREET)
    assert (h[:, R-5:R+6] == bump[R-5:R+6].astype('f4')).all()


@pytest.mark.parametrize('kind', ['footway', 'residential'])
def test_a_grade_stays(lay, kind):
    h, _ = lay(12+.09*AXIS, way('street', [(-46, 0), (46, 0)], highway=kind))
    assert np.diff(h[R, 5:-5]) == pytest.approx(.09, abs=.005)


@pytest.mark.parametrize('sign', [-1, 1])
def test_a_long_crest_is_rounded_but_stays(lay, sign):
    h, _ = lay(12+sign*.06*np.maximum(0, 40-abs(AXIS)), STREET)
    assert 2 < sign*(at(h, 0, 0)-12) < 2.4
    assert sign*(at(h, 0, 0)-at(h, 20, 0)) > .9


def test_a_street_on_a_hillside_is_level_from_side_to_side(lay):
    h, _ = lay(20+.2*AXIS[:, None], STREET)
    assert abs(at(h, 0, 2)-at(h, 0, -2)) < .25  # .8 on the survey
    # The bank joins the hillside a few metres out.
    assert at(h, 0, 12) == pytest.approx(22.4, abs=.02)
    assert np.abs(np.diff(h[:, R])).max() < .5


def test_two_streets_at_two_levels_keep_a_wall_between_them(lay):
    # The survey smears the wall over three metres.
    ground = np.interp(AXIS, [2.5, 5.5], [6., 9.])[:, None]
    h, _ = lay(ground, STREET, way('upper', [(-46, 9), (46, 9)], highway='residential'))
    assert at(h, 0, 0) == pytest.approx(6, abs=.05)
    assert at(h, 0, 9) == pytest.approx(9, abs=.05)
    assert np.diff(h[:, R]).max() > 2.5


def test_streets_at_one_level_blend_where_they_meet(lay):
    h, _ = lay(6+.05*AXIS, STREET, way('side', [(0, 0), (0, 46)], highway='residential'))
    assert np.abs(np.diff(h, axis=0)).max() < .12


def test_a_street_below_a_bridge_ignores_the_deck_in_the_survey(lay):
    ground = np.where(abs(AXIS) < 5, 11., 6.)
    h, _ = lay(ground, STREET, way('bridge', [(0, -46), (0, 46)], highway='residential', bridge='yes', layer='1'))
    assert h[R, 5:-5] == pytest.approx(6, abs=.1)


def test_a_cycleway_below_the_corner_of_a_wide_approach_keeps_its_floor(lay):
    z, x = np.mgrid[-R:R+1, -R:R+1]
    ground = np.where((x <= 0) & (z >= -2), 16., 6.)
    road = way('road', [(-46, 0), (0, 0)], highway='primary', lanes='4')
    bridge = way('over', [(0, 0), (46, 0)], highway='primary', lanes='4', bridge='yes', layer='1')
    path = way('below', [(-31, -36), (41, 36)], highway='cycleway')
    h, city = lay(ground, road, bridge, path)
    along = np.arange(-12, 12)
    assert h[R+along, R+along+5] == pytest.approx(6., abs=.05)
    assert h[R, R-8:R+1] == pytest.approx(16., abs=.05)

    # Raising the abutment to the measured slab must leave the same opening.
    deck = road_decks.Deck('over', bridge.g.buffer(7, cap_style='flat'),
                           dict(axis=[0, 0, 1, 0, 46, 17, 17, 0], members=['over']))
    deck.original_axis = [0, 0, 1, 0, 46, 16, 16, 0]
    deck.ends, deck.extra = (True, False), (9., 0.)
    city.land.x0 = city.land.z0 = -R
    road_decks.settle(city.land, deck, ways=city.ways)
    assert h[R+along, R+along+5] == pytest.approx(6., abs=.05)
    assert at(h, -1, 0) == pytest.approx(17., abs=.05)


def test_a_platform_between_two_paths_passes_below_the_bridge(lay, monkeypatch):
    ground = np.where(abs(AXIS) < 16, 11., 6.)
    platform = way('stop', [(-19, 0), (19, 0)], highway='platform', public_transport='platform')
    bridge = way('over', [(0, -46), (0, 46)], highway='primary', bridge='yes', layer='1')
    west = way('west', [(-46, 0), (-19, 0)], highway='footway')
    east = way('east', [(19, 0), (46, 0)], highway='footway')
    h, city = lay(ground, platform, bridge, west, east)
    assert h[R, 5:-5] == pytest.approx(6., abs=.1)
    # Keep every survey section when clearance no longer forces a crest.
    points = np.array([(x, z, 11.-.01*z) for x in (-1, 0, 1) for z in range(-45, 46, 2)])
    scan = road_decks.bridge_scan
    monkeypatch.setattr(scan, 'survey', lambda: scan.Scan(points))
    shape = bridge.g.buffer(4, cap_style='flat')
    slab = [bridge], bridge.g, shape, np.array([0., 92.]), np.array([11., 11.]), shape
    along, y, *_ = next(road_decks.profiles([slab], city.ways, city.land))
    assert len(along) == 5
    assert y == pytest.approx(11.46-.01*along, abs=.1)
    assert max(abs(np.diff(np.diff(y)/np.diff(along)))) < .03


@pytest.mark.parametrize('rise, connected', [(5., False), (1., True)])
def test_a_platform_keeps_its_own_terrace_without_two_entrances_or_a_false_crest(lay, rise, connected):
    ground = np.where(abs(AXIS) < 16, 6.+rise, 6.)
    platform = way('stop', [(-19, 0), (19, 0)], highway='platform')
    bridge = way('over', [(0, -46), (0, 46)], highway='primary', bridge='yes', layer='1')
    west = way('west', [(-46, 0), (-19, 0)], highway='footway')
    east = way('east', [(19 if connected else 21, 0), (46, 0)], highway='footway')
    h, _ = lay(ground, platform, bridge, west, east)
    assert at(h, 0, 0) == 6.+rise


def test_a_bridleway_and_the_path_under_the_road_take_their_level_from_the_open_ends(lay):
    ground = np.where(abs(AXIS) < 5, 12., 6.)
    bridge = way('over', [(0, -46), (0, 46)], highway='primary', bridge='yes', layer='1')
    horse = way('horse', [(-44, 0), (0, 0), (44, 0)], highway='bridleway')
    trail = way('along', [(1, -22), (1, 23)], highway='path')
    branch = way('branch', [(-44, 12), (44, 12)], highway='path')
    lower = [way(str(z), [(x, z), (1, z)], highway='cycleway') for x, z in ((-44, -22), (44, 23))]
    h, _ = lay(ground, bridge, horse, trail, branch, *lower)
    assert h[R, 5:-5] == pytest.approx(6., abs=.1)
    # Even on the narrow trail, the corners of the metre cells underfoot must be clear.
    assert h[R-22:R+24, R:R+3] == pytest.approx(6., abs=.1)
    assert h[R+11:R+14, R-4:R+5] == pytest.approx(6., abs=.1)


@pytest.mark.parametrize('rise, connected', [(6., False), (1., True)])
def test_a_trail_under_a_bridge_keeps_its_survey_without_a_second_exit_or_steep_approach(lay, rise, connected):
    ground = np.where(abs(AXIS) < 5, 6.+rise, 6.)
    bridge = way('over', [(0, -46), (0, 46)], highway='primary', bridge='yes', layer='1')
    trail = way('along', [(1, -22), (1, 23)], highway='path')
    west = way('west', [(-44, -22), (1, -22)], highway='footway')
    east = way('east', [(1 if connected else 2, 23), (44, 23)], highway='cycleway')
    h, _ = lay(ground, bridge, trail, west, east)
    assert at(h, 1, 0) == pytest.approx(6.+rise, abs=.1)


@pytest.mark.parametrize('joined', [True, False])
def test_a_path_turning_out_from_under_a_bridge_meets_the_lower_road(lay, joined):
    ground = np.where(abs(AXIS) < 5, 11., 6.)
    bridge = way('over', [(0, -46), (0, 46)], highway='primary', bridge='yes', layer='1', width='12')
    path = way('path', [(-3, -21.7), (1, -17.7), (1, 0), (1, 4), (44, 4)], highway='footway', width='1.5')
    continuation = way('next', [(-3, -21.7), (-3, -36)], highway='footway')
    road = way('road', [(-44, 0), (1 if joined else 2, 0), (44, 0)], highway='unclassified')
    h, _ = lay(ground, bridge, path, continuation, road)
    if joined:
        assert h[R, 5:-5] == pytest.approx(6., abs=.1)
        assert h[R-31:R-22, R-3] == pytest.approx(6., abs=.1)
        # Both triangles of every cell across the diagonal must be low.
        for i in range(4):
            assert h[R-22+i:R-19+i, R-3+i:R-1+i] == pytest.approx(6., abs=.1)
    else:
        assert at(h, 1, -12) > 10.


def test_a_strip_that_two_streets_cut_free_does_not_stand_alone(lay):
    # The survey shows an old plateau here. The streets on both sides now run 3 m lower.
    strip = np.where(((AXIS == 0) | (AXIS == 1))[:, None], 9., np.full(len(AXIS), 6.))
    terrace = np.where((abs(AXIS) <= 1)[:, None], 9., np.full(len(AXIS), 6.))
    plateau, free = np.full(strip.shape, 9.), np.ones(strip.shape, bool)
    h = strip.copy()
    graded_streets.shave(h, plateau, free)
    assert np.ptp(h) == 0
    # A ridge that the survey knows, a terrace of three points and a street stay.
    for ground, was, loose in ((strip, strip, free), (terrace, plateau, free), (strip, plateau, ~free)):
        h = ground.copy()
        graded_streets.shave(h, was, loose)
        assert (h == ground).all()


def test_water_and_distant_ground_stay(lay):
    water = np.zeros((2*R+1, 2*R+1), bool)
    water[R+3:] = True
    rng = np.random.default_rng(4)
    before = (6+rng.random(water.shape)*.4).astype(np.float32)
    h, _ = lay(before, STREET, water=water)
    np.testing.assert_array_equal(h[water], before[water])
    np.testing.assert_array_equal(h[:R-14], before[:R-14])


def test_ground_beside_a_railway_never_rises(lay):
    # A railway in a cutting, right below a street.
    ground = np.interp(AXIS, [2, 4], [9., 5.])[:, None]
    h, _ = lay(ground, STREET, way('rail', [(-46, 6), (46, 6)], railway='rail'))
    assert (h[R+4:R+9] <= np.broadcast_to(ground, h.shape)[R+4:R+9]+1e-4).all()


def test_an_old_cutting_over_a_railway_tunnel_does_not_pull_the_street_down(lay):
    # The survey is from before the roof, and the roof is a model of its own.
    ground = 8-6*np.clip((11-abs(AXIS))/3, 0, 1)
    h, _ = lay(ground, STREET, way('rail', [(0, -46), (0, 46)], railway='rail', tunnel='yes'))
    assert at(h, 0, 0) == pytest.approx(2, abs=.05)
    assert at(h, 13, 0) == pytest.approx(8, abs=.1) and at(h, 30, 0) == pytest.approx(8, abs=.05)


@pytest.mark.parametrize('tags', [
    dict(highway='steps'), dict(highway='service', bridge='yes'), dict(highway='footway', tunnel='yes'),
    dict(highway='footway', layer='-1'), dict(highway='pedestrian', area='yes'), dict(highway='corridor'),
    dict(highway='footway', indoor='yes'), dict(railway='tram')])
def test_only_streets_on_the_ground_are_graded(lay, tags):
    before = np.broadcast_to(6+.5*np.maximum(0, 1-abs(AXIS)/4), (2*R+1, 2*R+1)).astype(np.float32)
    far = way('far', [(-46, 40), (-30, 40)], highway='footway')
    h, _ = lay(before, way('other', [(-46, 0), (46, 0)], **tags), far)
    np.testing.assert_array_equal(h[:R+20], before[:R+20])


def test_the_foot_and_the_top_of_a_stair_keep_their_levels(lay):
    ground = np.interp(AXIS, [-3, 3], [6., 9.])
    h, _ = lay(ground, way('lower', [(-46, 0), (-3, 0)], highway='footway'),
               way('stair', [(-3, 0), (3, 0)], highway='steps'), way('upper', [(3, 0), (46, 0)], highway='footway'))
    assert at(h, -3, 0) == pytest.approx(6, abs=.2) and at(h, 3, 0) == pytest.approx(9, abs=.2)


def test_a_stair_climbs_evenly_between_two_streets(lay):
    # Without the stair the ground keeps the face of the terrace between the streets.
    ground = np.interp(AXIS, [8, 11], [6., 11.])[:, None]
    upper = way('upper', [(-46, 18), (46, 18)], highway='residential')
    without, _ = lay(ground, STREET, upper)
    h, _ = lay(ground, STREET, upper, way('stair', [(0, 0), (0, 18)], highway='steps'))
    assert np.diff(without[R:R+19, R]).max() > 1.5
    assert np.diff(h[R:R+19, R]).max() < .5
    assert at(h, 0, 0) == pytest.approx(6, abs=.05) and at(h, 0, 18) == pytest.approx(11, abs=.05)
    # Away from the stair nothing changes.
    assert np.allclose(h[:, :R-12], without[:, :R-12]) and np.allclose(h[:, R+13:], without[:, R+13:])


def test_a_path_joins_a_stair_at_its_landing(lay):
    ground = np.interp(AXIS, [0, 10, 14, 30], [6., 9., 9., 15.])[:, None]
    ways = (STREET, way('upper', [(-46, 30), (46, 30)], highway='residential'),
            way('side', [(0, 12), (46, 12)], highway='footway'),
            way('stair', [(0, 0), (0, 12), (0, 30)], highway='steps'))
    h, _ = lay(ground, *ways)
    assert at(h, 0, 12) == pytest.approx(9, abs=.15)
    assert np.abs(np.diff(h[R+12, R:R+12])).max() < .15
    assert np.diff(h[R:R+31, R]).max() < .6


def test_a_stair_too_steep_for_its_length_keeps_the_survey(lay):
    ground = np.interp(AXIS, [4, 8], [6., 16.])[:, None]
    ways = STREET, way('upper', [(-46, 12), (46, 12)], highway='residential')
    plain, _ = lay(ground, *ways)
    h, _ = lay(ground, *ways, way('stair', [(0, 0), (0, 12)], highway='steps'))
    assert np.array_equal(h, plain)


def test_a_stair_under_a_roof_or_on_a_deck_shapes_no_ground(lay):
    ground = np.interp(AXIS, [0, 12], [6., 11.])[:, None]
    upper = way('upper', [(-46, 12), (46, 12)], highway='residential')
    plain, _ = lay(ground, STREET, upper)
    for tags in (dict(indoor='yes'), dict(layer='1'), dict(covered='yes')):
        h, _ = lay(ground, STREET, upper, way('stair', [(0, 0), (0, 12)], highway='steps', **tags))
        assert np.array_equal(h, plain)


def test_the_rail_decides_the_level_of_its_street(lay):
    rail = np.column_stack((np.arange(-46, 47), np.zeros(93)))
    track = SimpleNamespace(line=sh.LineString(rail), tree=cKDTree(rail), h=np.full(len(rail), 6.535))
    h, _ = lay(6., STREET, routes=[track])
    assert at(h, 0, 2) == pytest.approx(6.5, abs=.03)


def test_blocks_agree_on_the_ground_between_them(lay, monkeypatch):
    rng = np.random.default_rng(1)
    ground = 8+.03*AXIS+.4*np.sin(AXIS/9)[:, None]+rng.normal(0, .05, (2*R+1, 2*R+1))
    ways = [STREET, way('side', [(0, 0), (12, 46)], highway='residential'),
            way('wide', [(-24, -46), (-24, 46)], highway='primary', lanes='6'),
            way('path', [(-46, 7), (46, 7)], highway='footway')]
    whole, _ = lay(ground, *ways)
    monkeypatch.setattr(graded_streets, 'BLOCK', 40)
    split, _ = lay(ground, *ways)
    assert not np.array_equal(whole, ground)
    assert np.abs(split-whole).max() < .005


def test_a_walkway_a_storey_above_the_street_has_a_level_edge(lay):
    # The survey smears the wall between them over three metres and tilts the walkway.
    ground = np.interp(AXIS, [4, 7], [4., 9.])[:, None]+.06*np.maximum(0, AXIS-7)[:, None]*(AXIS[:, None] < 12)
    deck = way('deck', [(-46, 9), (46, 9)], highway='pedestrian', layer='1')
    h, _ = lay(ground, STREET, deck)
    assert at(h, 0, 3) == pytest.approx(4, abs=.05)
    assert abs(at(h, 0, 8)-at(h, 0, 10)) < .1
    # Where it crosses the street it is a bridge, and where it dips it is no floor.
    over = way('over', [(0, -30), (0, 30)], highway='footway', layer='1')
    h, _ = lay(ground, STREET, over)
    assert at(h, 0, 0) == pytest.approx(4, abs=.05)
    assert at(h, 0, 5) == pytest.approx(at(h, 20, 5), abs=.05)


def test_a_path_along_a_ragged_edge_never_sinks_below_the_cut(lay):
    # The path climbs steeply on the right. On the left it runs on the edge of a cut from 24 down to 14 m.
    climb = np.interp(AXIS, [-4, 26], [14., 26.])
    cut = np.interp(AXIS, [-1, 1], [14., 24.])[:, None]
    h, _ = lay(np.where(AXIS < -4, cut, climb), way('path', [(-40, 0), (30, 0)], highway='footway'))
    assert h[R, 10:44].min() > 13.6


def test_a_street_runs_straight_on_to_its_bridge(lay):
    # The survey smears the edge of the cut over five metres of the street.
    ground = np.interp(AXIS, [0, 5], [4., 10.])
    bridge = way('bridge', [(-30, 0), (0, 0)], highway='residential', bridge='yes', layer='1')
    h, _ = lay(ground, way('street', [(0, 0), (46, 0)], highway='residential'), bridge)
    assert at(h, 1, 0) == pytest.approx(10, abs=.3)
    assert at(h, 20, 0) == pytest.approx(10, abs=.05)
    # A path that passes below the end of the bridge stays down.
    h, _ = lay(ground, bridge, way('path', [(-3, -40), (-3, 40)], highway='footway'))
    assert at(h, -3, 0) == pytest.approx(4, abs=.05)


def test_a_pavement_below_an_upper_walkway_is_level_with_its_street(lay):
    # The survey smears the walkway above onto the pavement.
    ground = np.where(AXIS > 3, 8.4, 6.)[:, None]
    pavement = way('pavement', [(-46, 5), (46, 5)], highway='footway', footway='sidewalk')
    deck = way('deck', [(-46, 6), (46, 6)], highway='pedestrian', bridge='yes', layer='1')
    h, _ = lay(ground, STREET, pavement, deck)
    assert at(h, 0, 5) == pytest.approx(6, abs=.1)
    # Without the walkway the ledge is real.
    h, _ = lay(ground, STREET, pavement)
    assert at(h, 0, 5) == pytest.approx(8.4, abs=.1)


def test_a_bridge_ties_the_streets_at_its_ends(lay):
    # The survey smears both banks: one side seems to climb to the bridge, the other to fall away.
    ground = np.interp(AXIS, [-46, -14, -6.5, -5, 5, 6.5, 14, 46], [10, 10, 12.3, 5, 5, 7.7, 10, 10])
    bridge = way('bridge', [(-6, 0), (6, 0)], highway='footway', bridge='yes', layer='1')
    ends = [way(n, p, highway='footway') for n, p in (('west', [(-46, 0), (-6, 0)]), ('east', [(6, 0), (46, 0)]))]
    h, _ = lay(ground, *ends)
    loose = at(h, -7, 0)-at(h, 7, 0)
    h, _ = lay(ground, *ends, bridge)
    assert abs(at(h, -7, 0)-at(h, 7, 0)) < .5*loose
    # The gap itself stays open.
    assert at(h, 0, 0) == pytest.approx(5, abs=.1)


def test_a_street_goes_down_to_a_long_even_stretch(lay):
    # Ten metres of level ground four metres down are no notch in the survey.
    h, _ = lay(np.interp(AXIS, [-6, -5, 5, 6], [10, 6, 6, 10]), STREET)
    assert at(h, 0, 0) < 8
    # Four metres can be the shadow of something else.
    h, _ = lay(np.interp(AXIS, [-3, -2, 2, 3], [10, 6, 6, 10]), STREET)
    assert at(h, 0, 0) == pytest.approx(10, abs=.1)


@pytest.mark.parametrize(('height', 'stays'), [(1.2, False), (4., True)])
def test_a_low_mound_between_two_streets_goes_and_a_terrace_stays(lay, height, stays):
    north, south = (way(n, [(-46, z), (46, z)], highway='footway') for n, z in (('north', -5), ('south', 5)))
    paving = Feature('square', sh.box(-46, -8, 46, 8), dict(alatyyppi='Pihapiiri'))
    ground = np.where(abs(AXIS) <= 2, 6+height, 6.)[:, None]
    h, city = lay(ground, north, south, streets=[paving])
    assert (at(h, 0, 0) > 6+height-.3) == stays
    if not stays:
        assert at(h, 0, 0) == pytest.approx(6, abs=.15)


def test_street_blend_starts_each_point_with_its_own_samples():
    # A single section gets its full height even beside a point with several contributors.
    level = graded_streets.blend(np.array([101., 100., 100.4, 12., 98.]),
                                  np.array([1., 1., .25, 0., 1.]), np.array([0, 1, 4]))
    np.testing.assert_allclose(level, [101., 100.08, 98.])


def test_street_drop_stops_before_writing(lay, monkeypatch):
    fit = graded_streets.fit

    def drop(*args):
        cells, h, *rest = fit(*args)
        h[cells == R*len(AXIS)+R] = 1.04
        return cells, h, *rest

    monkeypatch.setattr(graded_streets, 'fit', drop)

    def surveys(shape, transform):
        assert shape == (1, 1)
        return np.full(shape, 101.38), np.full(shape, 101.77)

    monkeypatch.setattr(terrain, 'surveys', surveys)
    with pytest.raises(ValueError, match='street.*0, 0.*1.04.*101.38.*101.77'):
        lay(101.3, STREET)
    # A newer survey can show a cutting still missing from the older one.
    monkeypatch.setattr(terrain, 'surveys', lambda shape, transform: (np.full(shape, 101.), np.ones(shape)))
    h, _ = lay(101.3, STREET)
    assert at(h, 0, 0) == pytest.approx(1.04)


def test_a_road_mapped_down_a_cliff_keeps_the_survey_but_a_steep_street_is_graded(lay):
    ramp = np.clip((AXIS+8)/16, 0, 1)
    hill = 33+38*ramp
    # Rough shoulders make the fit trust the flat ground on either side.
    shape = np.where(abs(AXIS) < 20, AXIS[:, None]*.65, 0)
    road = way('haul', [(-46, 0), (46, 0)], highway='unclassified', surface='compacted')
    h, _ = lay(hill+shape, road)
    np.testing.assert_allclose(h[R, R-8:R+9], hill[R-8:R+9], atol=.01)
    ordinary = 33+3*ramp+.6*np.maximum(0, 1-abs(AXIS)/3)
    h, _ = lay(ordinary, road)
    assert abs(at(h, 0, 0)-34.5) < .3


def test_height_check_lists_all_bad_samples_before_writing(lay, monkeypatch):
    fit = graded_streets.fit

    def displaced(*args):
        cells, h, *rest = fit(*args)
        h[cells == R*len(AXIS)+R] = 50
        h[cells == R*len(AXIS)+R+2] = 1
        return cells, h, *rest

    monkeypatch.setattr(graded_streets, 'fit', displaced)
    monkeypatch.setattr(terrain, 'surveys', lambda shape, transform: (np.full(shape, 30.), np.full(shape, 30.)))
    with pytest.raises(ValueError) as error:
        lay(30., STREET)
    assert 'street at 0, 0' in str(error.value)
    assert 'street at 2, 0' in str(error.value)
