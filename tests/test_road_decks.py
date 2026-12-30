"""Bridges over dry ground get slabs whose ends meet their banks."""
from types import SimpleNamespace

import numpy as np
import pytest
import shapely as sh

from compiler import road_decks
from compiler.crossings import grade
from compiler.geo import Feature, Layer
from compiler.height_owners import Ground
from scripts.train_room import place


class Land(Ground):
    """Two banks at 10 m with a cutting at 4 m between x = 0 and 30."""
    def __init__(self):
        self.x0 = self.z0 = -60
        z, x = np.mgrid[-60:61, -60:121]
        self.h = np.where((x > 1) & (x < 29), 4., 10.)
        self.water = np.zeros(self.h.shape, bool)
        self.routes = []

    def height(self, p):
        p = np.rint(np.atleast_2d(p)).astype(int)
        return self.h[p[:, 1]-self.z0, p[:, 0]-self.x0]

    def at(self, x, z):
        return float(self.height([[x, z]])[0])


def way(name, points, **tags):
    return Feature(name, sh.LineString(points), tags)


APPROACH = [way('west', [(-40, 0), (0, 0)], highway='primary'), way('east', [(30, 0), (100, 0)], highway='primary')]
BRIDGE = way('bridge', [(0, 0), (30, 0)], highway='primary', bridge='yes', layer='1')
LOWER = way('lower', [(15, -50), (15, 50)], highway='secondary')
NONE = Layer([])


def build(*ways, taken=NONE, land=None):
    return road_decks.build(Layer(ways), NONE, land or Land(), taken)


def test_a_measured_crest_on_one_straight_slab_meets_both_banks_and_the_visible_surface(monkeypatch):
    over = way('over', [(0, 0), (90, 0)], highway='primary', bridge='yes', layer='1')
    east = way('east', [(90, 0), (120, 0)], highway='primary')
    scan = road_decks.bridge_scan
    points = np.array([(x, z, 10+4.8*x*(90-x)/90**2) for x in range(90) for z in (-1, 0, 1)])
    monkeypatch.setattr(scan, 'survey', lambda: scan.Scan(points))
    deck, = build(APPROACH[0], over, east)
    assert deck.id == 'over'
    axis = deck.get('axis')
    np.testing.assert_allclose(axis[5:], [10., 10., 1.2], atol=.05)
    for _, _, face in deck.get('faces'):
        centre = np.reshape(face, (-1, 3, 3)).mean(axis=1)
        np.testing.assert_allclose(centre[:, 1], grade(axis, centre[:, ::2]), atol=.02)
    rim = np.array(deck.get('rim'))
    assert max(rim[:, 1]) == pytest.approx(11.2, abs=.05)


def test_bridge_over_a_cutting_meets_both_banks_and_leaves_the_street_below():
    land = Land()
    decks = build(*APPROACH, BRIDGE, LOWER, land=land)
    assert {m for d in decks for m in d.p['members']} == {'bridge'}
    ends = road_decks.run(decks, [[0, 0], [30, 0]])
    assert np.allclose(ends, 10, atol=.01)
    before = land.h.copy()
    for d in decks:
        road_decks.settle(land, d)
    assert np.array_equal(land.h[:, 62+5:88-5], before[:, 62+5:88-5])  # The cutting floor
    assert abs(land.at(-2, 0)-10) < .05
    # The same street without the bridge tag stays on the ground.
    assert not build(*APPROACH, way('bridge', [(0, 0), (30, 0)], highway='primary'), LOWER)


def test_what_a_survey_left_of_a_deck_between_two_streets_goes_and_banks_stay():
    land = Land()
    # The survey shows the deck over the middle of the cutting, a little wider than the slab.
    land.h[60-6:60+7, 60+12:60+19] = 9.7
    # The bank on the west side runs in under the slab.
    land.h[60-6:60+7, 60+1:60+5] = 9.6
    decks = build(*APPROACH, BRIDGE, land=land)
    for deck in decks:
        road_decks.settle(land, deck)
    bank = land.h[:, :60+7].copy()
    road_decks.empty(land, decks)
    assert land.h[60-2:60+3, 60+9:60+22].max() < 4.6
    assert np.array_equal(land.h[:, :60+7], bank)
    # A ridge that goes on past the slab is real ground.
    ridge = Land()
    ridge.h[:, 60+12:60+19] = 9.7
    before = ridge.h.copy()
    road_decks.empty(ridge, decks)
    assert np.array_equal(ridge.h, before)


@pytest.mark.parametrize('height', [9.7, 7.5])
def test_a_deck_in_the_survey_goes_also_when_the_slab_got_a_better_height(height):
    decks = build(*APPROACH, BRIDGE, land=Land())
    land = Land()
    land.h[60-6:60+7, 60+12:60+19] = height
    road_decks.empty(land, decks)
    assert land.h[60-2:60+3, 60+9:60+22].max() < 4.6
    # A bank between two streets that goes on past the bridge is real ground.
    ridge = Land()
    ridge.h[:, 60+12:60+19] = height
    before = ridge.h.copy()
    road_decks.empty(ridge, decks)
    assert np.array_equal(ridge.h, before)


def test_slab_rises_when_the_street_below_needs_headroom():
    land = Land()
    land.h[:, 62:89] = 9.
    decks = build(*APPROACH, BRIDGE, LOWER, land=land)
    assert road_decks.run(decks, [[15, 0]])[0] > 10.3
    assert np.allclose(road_decks.run(decks, [[0, 0], [30, 0]]), 10, atol=.01)


def test_link_joins_the_middle_of_a_bridge_at_its_height():
    main = way('bridge', [(0, 0), (15, 0), (30, 0)], highway='primary', bridge='yes', layer='1')
    link = way('link', [(15, 0), (15, 40)], highway='primary_link', bridge='yes', layer='1')
    land = Land()
    land.h[100:, :] = 8.
    ramp = way('ramp', [(15, 40), (15, 60)], highway='primary_link')
    decks = build(*APPROACH, main, link, ramp, land=land)
    links = [d for d in decks if 'link' in d.p['members']]
    assert abs(road_decks.run(links, [[15, 1]])[0]-10) < .15
    assert abs(road_decks.run(links, [[15, 40]])[0]-8) < .05


def test_lanes_side_by_side_share_a_slab_and_bends_share_their_cut():
    lane = way('lane', [(0, 5.5), (30, 5.5)], highway='cycleway', bridge='yes', layer='1')
    decks = build(*APPROACH, BRIDGE, lane, way('w2', [(-40, 5.5), (0, 5.5)], highway='cycleway'),
                  way('e2', [(30, 5.5), (100, 5.5)], highway='cycleway'))
    assert len(decks) == 1 and decks[0].p['members'] == ['bridge', 'lane']
    turn = np.radians(np.linspace(0, 60, 13))
    curve = way('curve', list(zip(60*np.sin(turn), 60-60*np.cos(turn))), highway='primary', bridge='yes', layer='1')
    land = Land()
    land.h[:] = 10.
    decks = build(way('west', [(-40, 0), (0, 0)], highway='primary'), curve, land=land)
    assert len(decks) > 3
    whole = sh.union_all([d.g.buffer(.01) for d in decks])
    assert whole.geom_type == 'Polygon'
    assert sum(d.g.area for d in decks)-whole.area < 1
    for d in decks:
        assert d.p['axis'][4] > 0 and all(len(f[2]) % 9 == 0 for f in d.p['faces'])
        assert np.isfinite(grade(d.p['axis'], np.array(d.p['outline']))).all()


def test_lanes_at_different_heights_get_slabs_of_their_own():
    land = Land()
    land.h[3-land.z0:] -= 1.5
    lane = way('lane', [(0, 5.5), (30, 5.5)], highway='cycleway', bridge='yes', layer='1')
    streets = [*APPROACH, BRIDGE, lane, way('w2', [(-40, 5.5), (0, 5.5)], highway='cycleway'),
               way('e2', [(30, 5.5), (100, 5.5)], highway='cycleway')]
    assert sorted({tuple(d.p['members']) for d in build(*streets, land=land)}) == [('bridge',), ('lane',)]
    # Over a railway the lanes rise together, so that no lane hangs in the way of the trains.
    rail = way('rail', [(15, -40), (15, 40)], railway='rail')
    assert {tuple(d.p['members']) for d in build(*streets, rail, land=land)} == {('bridge', 'lane')}


@pytest.mark.parametrize('extra', [dict(tunnel='yes'), dict(indoor='yes'), dict(highway='proposed')])
def test_other_ways_get_no_slab(extra):
    assert not build(*APPROACH, Feature('bridge', BRIDGE.g, {**BRIDGE.p, **extra}))


def test_a_bridge_that_another_module_built_keeps_its_model():
    taken = Layer([Feature('old', sh.box(-1, -8, 31, 8), {})])
    assert not build(*APPROACH, BRIDGE, taken=taken)


def test_misread_bank_leaves_the_bridge_out():
    land = Land()
    land.h[:, 89:] = 30.
    assert not build(*APPROACH, BRIDGE, land=land)


def test_a_bridge_from_the_side_of_a_pavement_reaches_the_door_above_a_courtyard():
    side = way('path', [(0, -20), (0, 0), (0, 20)], highway='footway', footway='sidewalk')
    link = way('door', [(7, 0), (0, 0)], highway='footway', bridge='yes')
    houses = Layer([Feature('house', sh.box(7, -5, 20, 5), {})])
    ways = Layer([side, link])
    decks = road_decks.build(ways, NONE, Land(), NONE, buildings=houses)
    assert np.allclose(road_decks.run(decks, [[0, 0], [7, 0]]), 10)
    assert not road_decks.build(ways, NONE, Land(), NONE, buildings=NONE)
    beyond = way('yard', [(7, 0), (15, 0)], highway='footway')
    through = Layer([side, link, beyond])
    assert road_decks.levels(through, [link], NONE, Land(), buildings=houses) == (
        road_decks.levels(through, [link], NONE, Land(), buildings=NONE))


@pytest.mark.parametrize('reverse', [False, True])
def test_sidewalk_stays_open_and_the_lower_path_has_headroom(reverse):
    side = way('side', [(0, -20), (0, 0), (0, 20)], highway='footway', footway='sidewalk')
    ends = [(7, 0), (0, 0)]
    link = way('door', ends[::-1] if reverse else ends, highway='footway', bridge='yes')
    houses = Layer([Feature('house', sh.box(7, -5, 20, 5), {})])
    yard = way('yard', [(5, -10), (5, 10)], highway='footway')
    land = Land()
    land.h[:, 65] = 8
    ways = Layer([side, link, yard])
    deck, = road_decks.build(ways, NONE, land, NONE, buildings=houses)
    assert deck.ends == (reverse, not reverse)
    assert deck.g.bounds[0] == pytest.approx(0)
    assert grade(deck.get('axis'), np.array([[5, 0]]))[0]-deck.get('depth') >= 8+2.1
    rim = deck.get('rim')
    rails = [sh.LineString([(a[0], a[2]), (b[0], b[2])]) for a, b in zip(rim, rim[1:]) if a[3]]
    assert rails and all(g.distance(side.g) > 1 for g in rails)
    land.h[:, 65] = 9
    assert not road_decks.build(ways, NONE, land, NONE, buildings=houses)
    stair = way('steps', [(5, 0), (5, 10)], highway='steps')
    assert not road_decks.build(Layer([side, link, stair]), NONE, Land(), NONE, buildings=houses)
    cycle = way('cycle', list(side.g.coords), highway='cycleway')
    assert not road_decks.build(Layer([cycle, link]), NONE, Land(), NONE, buildings=houses)


def test_catalogue_counts_every_member(monkeypatch):
    monkeypatch.setattr('compiler.corridor.entrances', dict)
    city = SimpleNamespace(ways=Layer([*APPROACH, BRIDGE]), buildings=NONE, streets=NONE, land=Land(), crossings=NONE, bridges=NONE,
                           shore=SimpleNamespace(runs={}), counts={})
    road_decks.prepare(city)
    assert list(city.shore.runs) == ['bridge'] and city.counts['road_decks'] == len(city.crossings)


def overlap(decks):
    return max((a.g.intersection(b.g).area for n, a in enumerate(decks) for b in decks[:n]), default=0)


def test_streets_that_share_a_mapped_bridge_divide_it():
    land = Land()
    land.h[:] = 10.
    land.h[46:75, 62:89] = 4.
    square = Feature('outline', sh.LinearRing([(0, -15), (30, -15), (30, 15), (0, 15)]),
                     dict(man_made='bridge', layer='1'))
    along = [way('a', [(0, 0), (15, 0)], highway='primary', bridge='yes', layer='1'),
             way('b', [(15, 0), (30, 0)], highway='primary', bridge='yes', layer='1')]
    across = [way('c', [(15, -15), (15, 0)], highway='secondary', bridge='yes', layer='1'),
              way('d', [(15, 0), (15, 15)], highway='secondary', bridge='yes', layer='1')]
    decks = build(*APPROACH, square, *along, *across, land=land)
    assert {m for d in decks for m in d.p['members']} == {'a', 'b', 'c', 'd'}
    assert overlap(decks) < 2
    # Together they still cover the mapped bridge.
    assert sh.Polygon(square.g).difference(sh.union_all([d.g for d in decks]).buffer(.1)).area < 5
    # Where the survey already shows the plaza, only the lanes are drawn.
    land.h[:] = 10.
    lanes = sh.union_all([f.g for f in (*along, *across)]).buffer(6, cap_style='square')
    assert all(lanes.covers(d.g) for d in build(*APPROACH, square, *along, *across, land=land))


def test_crossing_bridges_overlap_only_at_different_heights():
    land = Land()
    land.h[:] = 10.
    across = way('across', [(15, -20), (15, 20)], highway='secondary', bridge='yes', layer='2')
    assert overlap(build(*APPROACH, BRIDGE, across, land=land)) < 2
    land.h[:30] = land.h[90:] = 16.
    assert overlap(build(*APPROACH, BRIDGE, way('across', [(15, -40), (15, 40)], highway='secondary', bridge='yes',
                                                layer='2'), land=land)) > 40


def test_a_street_over_a_path_tunnel_gets_no_slab_beside_the_roof_of_a_tram_tunnel():
    over = way('street-over-tunnel-0', [(0, 0), (30, 0)], highway='cycleway', bridge='yes', layer='1')

    def roof(x):
        return Layer([Feature('roof', sh.box(x, -30, 60, 30), {})])
    assert build(*APPROACH, over)
    assert build(*APPROACH, over, taken=roof(27))
    assert not build(*APPROACH, over, taken=roof(18))
    # A mapped bridge that reaches as far in under the roof stands on its own.
    assert build(*APPROACH, BRIDGE, LOWER, taken=roof(18))


def test_a_deck_that_carries_trams_does_not_rise_over_them():
    land = Land()
    land.h[:, 62:89] = 9.
    line = sh.LineString([(15, -50), (15, 50)])
    land.routes = [SimpleNamespace(line=line, station=np.array([0., 100.]), h=np.array([10., 10.]))]
    assert 9.9 < road_decks.run(build(*APPROACH, BRIDGE, LOWER, land=land), [[15, 0]])[0] < 10
    land.routes[0].h[:] = 4.  # Trams on the street below still need their room.
    assert road_decks.run(build(*APPROACH, BRIDGE, LOWER, land=land), [[15, 0]])[0] > 10.3


def test_a_bridge_over_a_railway_leaves_room_for_the_train():
    land = Land()
    land.h[:, 62:89] = 5.
    # Under the bridge the survey shows the deck, not the track.
    land.h[52:69, 62:89] = 9.5
    rail = way('rail', [(15, -50), (15, 50)], railway='rail')
    decks = build(*APPROACH, BRIDGE, rail, land=land)
    assert not decks or road_decks.run(decks, [[15, 0]])[0] > 5+4.4


def test_a_low_approach_becomes_a_ramp_when_trains_need_the_room():
    land = Land()
    land.h[:] = 5.
    rail = way('rail', [(15, -50), (15, 50)], railway='rail')
    paths = [way(n, p, highway='cycleway', **t) for n, p, t in (
        ('west', [(-40, 0), (0, 0)], {}), ('east', [(30, 0), (100, 0)], {}),
        ('bridge', [(0, 0), (30, 0)], dict(bridge='yes', layer='1')))]
    road_decks.RAMPS.clear()
    decks = build(*paths, rail, land=land)
    assert not decks and not road_decks.RAMPS  # Three metres and more is no survey gap
    land.h[:] = 5.
    land.h[52:69, 70:81] = 3.6  # The railway in a shallow cutting
    decks = build(*paths, rail, land=land)
    assert road_decks.run(decks, [[15, 0]])[0] > 3.6+4.9
    assert len(road_decks.RAMPS) == 2
    for ramp in road_decks.RAMPS:
        road_decks.climb(land, *ramp)
    top = road_decks.run(decks, [[1, 0]])[0]
    assert land.at(-1, 0) == pytest.approx(top, abs=.3) and land.at(-35, 0) == 5
    assert abs(land.at(-10, 0)-land.at(-11, 0)) < .1 and land.at(-10, 6) == 5
    road_decks.RAMPS.clear()


def test_the_track_below_is_read_beside_the_bridge():
    land = Land()
    land.h[:, 62:89] = 5.
    land.h[52:69, 62:89] = 9.5
    track = sh.LineString([(15, -5), (15, 5)])
    assert road_decks.track_level(land, track, sh.Point(15, 0)) < 6


def test_a_terrace_beside_a_bridge_end_keeps_its_height():
    land = Land()
    land.h = land.h.copy()
    before = land.at(35, 12)
    land.h[60+10:60+16, 60+31:60+40] = 14.
    [deck] = build(*APPROACH, BRIDGE, land=land)
    road_decks.settle(land, deck)
    assert before == 10 and land.at(35, 12) > 13.9
    # The street itself still meets the slab.
    assert abs(land.at(31, 0)-road_decks.run([deck], [[30, 0]])[0]) < .1


def test_extending_a_measured_ramp_leaves_the_lower_parallel_road_open(monkeypatch):
    land = Land()
    scan = road_decks.bridge_scan
    points = np.array([(x, z, 11.) for x in range(30) for z in (-1, 0, 1)])
    monkeypatch.setattr(scan, 'survey', lambda: scan.Scan(points))
    lower = way('low', [(-20, 8), (60, 8)], highway='primary_link', lanes='1', oneway='yes')
    land.h[66:71] = 8.
    ways = [*APPROACH, BRIDGE, lower]
    [deck] = build(*ways, land=land)
    road_decks.settle(land, deck, ways=Layer(ways))
    assert land.at(31, 0) == pytest.approx(11., abs=.05)
    assert land.h[66:71, 90:105] == pytest.approx(8., abs=.01)


def test_parallel_cycle_bridge_keeps_its_own_approach():
    land = Land()
    land.h[66:71, 90:] = 7.
    deck = road_decks.Deck('bridge', BRIDGE.g.buffer(4, cap_style='flat'),
                           dict(axis=[0, 0, 1, 0, 30, 11., 11., 0], members=['bridge']))
    deck.ends, deck.extra = (False, True), (0., 12.)
    path = way('path', [(30, 8), (60, 8)], highway='cycleway')
    cycle = way('cycle', [(0, 8), (30, 8)], highway='cycleway', bridge='yes')
    road_decks.settle(land, deck, ways=Layer([*APPROACH, BRIDGE, path, cycle]))
    assert land.h[68, 91:105] == pytest.approx(7., abs=.01)
    assert land.at(31, 0) == pytest.approx(11., abs=.05)


def test_a_bridge_the_client_draws_gets_no_second_slab():
    city = SimpleNamespace(junatie_outline=sh.box(-1, -8, 31, 8))
    assert not build(*APPROACH, BRIDGE, taken=Layer(list(road_decks.drawn(city))))


def test_a_path_beside_tracks_on_one_bridge_leaves_the_tracks_free():
    square = Feature('outline', sh.LinearRing([(0, -3), (30, -3), (30, 20), (0, 20)]), dict(man_made='bridge', layer='1'))
    path = way('path', [(0, 0), (30, 0)], highway='cycleway', bridge='yes', layer='1')
    rail = way('rail', [(-40, 10), (0, 10), (30, 10), (100, 10)], railway='rail', bridge='yes', layer='1')
    decks = build(*APPROACH, square, path, rail)
    assert decks and max(d.g.bounds[3] for d in decks) < 6
    assert max(d.g.bounds[3] for d in build(*APPROACH, square, path)) > 15


@pytest.mark.parametrize('lower_name', ['a', 'z'])
def test_a_bridge_end_where_two_levels_meet_takes_the_level_of_the_other_end(lower_name):
    land = Land()
    # A path down into the cutting starts at the same point as the street above.
    land.h[60+1:60+12, 60-14:60+1] = 6.
    down = way(lower_name, [(0, 0), (-10, 8)], highway='footway')
    decks = build(*APPROACH, BRIDGE, LOWER, down, land=land)
    assert road_decks.run(decks, [[0, 0], [30, 0]]) == pytest.approx(10, abs=.05)


@pytest.mark.parametrize('stairs', [False, True])
def test_a_footbridge_to_a_door_or_a_stair_is_level(stairs):
    # The bridge leaves the bank at 10 m and ends over the cutting, where the ground is at 4 m.
    path = way('path', [(-40, 0), (0, 0)], highway='footway')
    bridge = way('bridge', [(0, 0), (15, 0)], highway='footway', bridge='yes', layer='1')
    down = [way('stairs', [(15, 0), (24, 0)], highway='steps')] if stairs else []
    decks = build(path, bridge, *down)
    assert np.allclose(road_decks.run(decks, [[0, 0], [14, 0]]), 10, atol=.05)


def test_a_stair_in_the_middle_of_a_footbridge_does_not_pull_it_down():
    a = way('a', [(0, 0), (15, 0)], highway='footway', bridge='yes', layer='1')
    b = way('b', [(15, 0), (30, 0)], highway='footway', bridge='yes', layer='1')
    ends = [way('west', [(-40, 0), (0, 0)], highway='footway'), way('east', [(30, 0), (70, 0)], highway='footway')]
    decks = build(*ends, a, b, way('stairs', [(15, 0), (15, 9)], highway='steps'))
    assert np.allclose(road_decks.run(decks, [[1, 0], [15, 0], [29, 0]]), 10, atol=.05)


def test_two_carriageways_in_one_outline_both_get_a_slab():
    # A gap lies between them, so together they are no single shape.
    far = [way('far', [(0, 16), (30, 16)], highway='primary', bridge='yes', layer='1'),
           way('w2', [(-40, 16), (0, 16)], highway='primary'), way('e2', [(30, 16), (100, 16)], highway='primary')]
    middle = way('rail', [(-40, 8), (0, 8), (30, 8), (100, 8)], railway='rail', bridge='yes', layer='1')
    square = Feature('outline', sh.LinearRing([(0, -5), (30, -5), (30, 21), (0, 21)]), dict(man_made='bridge', layer='1'))
    decks = build(*APPROACH, BRIDGE, square, middle, *far)
    assert {m for d in decks for m in d.p['members']} == {'bridge', 'far'}
    assert len({d.id for d in decks}) == len(decks)
    assert all(any(d.g.contains(sh.Point(15, z)) for d in decks) for z in (0, 16))


def test_a_bridge_goes_on_behind_another_one_that_lies_across():
    path = way('path', [(0, 0), (30, 0)], highway='cycleway', bridge='yes', layer='1')
    other = Layer([Feature('other', sh.box(12, -20, 16, 20), {})])
    ends = [way('west', [(-40, 0), (0, 0)], highway='cycleway'), way('east', [(30, 0), (100, 0)], highway='cycleway')]
    decks = build(*ends, path, taken=other)
    assert all(any(d.g.contains(sh.Point(x, 0)) for d in decks) for x in (3, 9, 19, 27))


def test_a_path_bridge_beside_a_station_door_stands_over_a_real_gap():
    path = way('path', [(0, 0), (30, 0)], highway='footway', bridge='yes', layer='1')
    ends = [way('west', [(-40, 0), (0, 0)], highway='footway'), way('east', [(30, 0), (100, 0)], highway='footway')]
    door = [sh.Point(-5, 8)]
    ways = Layer([*ends, path])
    assert road_decks.build(ways, NONE, Land(), NONE, door)
    # A level walkway there is the floor of the station.
    land = Land()
    land.h[:] = 10.
    assert not road_decks.build(ways, NONE, land, NONE, door)


def test_the_street_and_the_tram_that_lead_onto_a_bridge_are_not_below_it():
    streets = [*APPROACH, way('tram-west', [(-40, 1), (.6, 1)], railway='tram'),
               way('tram', [(.6, 1), (29.4, 1)], railway='tram', bridge='yes', layer='1'),
               way('tram-east', [(29.4, 1), (100, 1)], railway='tram')]
    decks = build(*streets, BRIDGE)
    assert road_decks.run(decks, [[0, 0], [15, 0], [30, 0]]) == pytest.approx(10, abs=.05)
    # A slanting end of the slab reaches over the last metres of the street.
    slant = way('slant', [(0, 0), (30, 12)], highway='primary', bridge='yes', layer='1')
    decks = build(way('w', [(-40, 6), (0, 0)], highway='primary'), slant, way('e', [(30, 12), (90, 12)], highway='primary'))
    assert road_decks.run(decks, [[15, 6]])[0] == pytest.approx(10, abs=.05)


def test_a_short_bridge_from_the_middle_of_another_one_to_a_stair_is_level():
    a = way('a', [(0, 0), (15, 0)], highway='footway', bridge='yes', layer='1')
    b = way('b', [(15, 0), (30, 0)], highway='footway', bridge='yes', layer='1')
    ends = [way('west', [(-40, 0), (0, 0)], highway='footway'), way('east', [(30, 0), (70, 0)], highway='footway')]
    side = way('side', [(15, 0), (15, 6)], highway='footway', bridge='yes', layer='1')
    decks = build(*ends, a, b, side, way('stairs', [(15, 6), (15, 16)], highway='steps'))
    assert road_decks.run([d for d in decks if 'side' in d.p['members']], [[15, 5]])[0] == pytest.approx(10, abs=.05)
    assert road_decks.run([d for d in decks if 'a' in d.p['members']], [[14, 0]])[0] == pytest.approx(10, abs=.05)


def test_two_bridges_meet_at_the_surveyed_height(monkeypatch):
    monkeypatch.setattr(road_decks, 'SURVEYED', {'a': 11.5})
    a = way('a', [(0, 0), (15, 0)], highway='footway', bridge='yes', layer='1')
    b = way('b', [(15, 0), (30, 0)], highway='footway', bridge='yes', layer='1')
    ends = [way('west', [(-40, 0), (0, 0)], highway='footway'), way('east', [(30, 0), (70, 0)], highway='footway')]
    assert np.allclose(road_decks.run(build(*ends, a, b), [[0, 0], [14.9, 0], [15.1, 0], [30, 0]]), [10, 11.5, 11.5, 10], atol=.1)


def test_a_path_that_dips_beside_a_street_leaves_the_slab_of_the_street_straight():
    street = way('street', [(0, 0), (30, 0)], highway='trunk', bridge='yes', layer='1')
    path = way('path', [(0, 5), (12, 5), (30, 5)], highway='footway', bridge='yes', layer='1')
    s, y = road_decks.profile(street.g, [street, path], {'street': [(0., 10.), (30., 10.)], 'path': [(0., 10.), (12., 4.), (30., 9.8)]})
    assert s.tolist() == [0, 30] and y == pytest.approx([10, 9.9])


def test_a_scrap_of_a_path_below_the_finished_bridge_beside_it_goes():
    path = way('path', [(0, 0), (30, 0)], highway='footway', bridge='yes', layer='1')
    ends = [way('west', [(-40, 0), (0, 0)], highway='footway'), way('east', [(30, 0), (70, 0)], highway='footway')]

    def made(top):
        # The measured model of the same bridge covers its middle.
        model = Feature('model', sh.box(16, -5, 22, 5), dict(way='model', axis=[16, 0, 1, 0, 6, top, top, 0], meshLevels=True))
        return sorted(round(d.g.bounds[0]) for d in build(*ends, path, taken=Layer([model])))
    assert len(made(10.)) == 2 and len(made(12.)) == 1


def test_a_slit_inside_a_slab_closes_and_a_real_hole_stays():
    slab = sh.box(0, 0, 30, 20).difference(sh.box(5, 5, 6.2, 15)).difference(sh.box(15, 5, 20, 15))
    assert road_decks.whole(slab).area == pytest.approx(550)


def carried(deck_list, way_):
    """Share of a bridge way that has a deck under it."""
    return way_.g.intersection(sh.union_all([d.g for d in deck_list])).length/way_.g.length


OUTLINE = way('outline', [(0, -14), (30, -14), (30, 14), (0, 14), (0, -14)], man_made='bridge', layer='1')


def test_both_halves_of_a_wide_road_get_a_deck(monkeypatch):
    # One mapped outline holds both, with an open gap between them. Only the longer half used to stay.
    halves = [way('north', [(0, -8), (30, -8)], highway='motorway', bridge='yes', layer='1', lanes='3', oneway='yes'),
              way('south', [(30, 8), (1, 8)], highway='motorway', bridge='yes', layer='1', lanes='2', oneway='yes')]
    monkeypatch.setattr(road_decks, 'hollow', lambda *a: False)
    decks = build(*halves, OUTLINE)
    assert [round(carried(decks, h), 2) for h in halves] == [1, 1]
    assert not any({'north', 'south'} <= set(d.get('members')) for d in decks)
    for h in halves:
        assert np.allclose(road_decks.run([d for d in decks if h.id in d.get('members')], h.g.coords), 10, atol=.05)


def test_halves_that_touch_still_share_one_slab():
    halves = [way('north', [(0, -4), (30, -4)], highway='primary', bridge='yes', layer='1', lanes='2'),
              way('south', [(0, 3), (30, 3)], highway='primary', bridge='yes', layer='1', lanes='2')]
    decks = build(*halves, OUTLINE)
    assert {tuple(d.get('members')) for d in decks} == {('north', 'south')}


def test_a_gently_curved_bridge_is_covered_to_its_edges():
    # It turns too little to be cut, and the arc leaves its chord by 9 m, more than half its width.
    x = np.linspace(0, 470, 24)
    arc = way('arc', np.column_stack((x, 9-9*((x-235)/235)**2)).tolist(), highway='primary', bridge='yes', layer='1')
    flat = SimpleNamespace(routes=[], at=lambda x, z: 10., height=lambda p: np.full(len(np.atleast_2d(p)), 10.))
    decks = build(arc, land=flat)
    assert len(decks) == 1
    lanes = road_decks.driven([arc])
    assert lanes.difference(sh.union_all([d.g for d in decks])).area < 1


def test_a_box_that_holds_two_lanes_apart_keeps_both(monkeypatch):
    # A short lane in the middle joins the halves at the west end. Past it, one box holds two pieces.
    fork = [way(name, [(0, z), (size, z)], highway='primary', bridge='yes', layer='1', lanes='1', oneway='yes')
            for name, z, size in (('left', -5, 30), ('right', 5, 30), ('middle', 0, 10))]
    monkeypatch.setattr(road_decks, 'hollow', lambda *a: False)
    flat = SimpleNamespace(routes=[], at=lambda x, z: 10., height=lambda p: np.full(len(np.atleast_2d(p)), 10.))
    decks = build(*fork, OUTLINE, land=flat)
    assert [carried(decks, f) > .95 for f in fork] == [True]*3
    assert len({d.id for d in decks}) == len(decks)
    assert overlap(decks) < 1
    # Later steps read the place along the bridge from the name.
    assert all(place(d.id) for d in decks) and any(place(d.id)[1] for d in decks)


def test_a_side_link_only_opens_its_own_width_on_an_unsplit_bridge():
    deck, = build(BRIDGE)
    edge = deck.g.bounds[3]
    link = way('link', [(28, 30), (28, edge)], highway='footway', bridge='yes', layer='2')
    joined = next(d for d in build(BRIDGE, link) if d.id == 'bridge')
    assert joined.g.equals(deck.g)
    rim = joined.get('rim')
    rails = sh.union_all([sh.LineString([a[:3:2], b[:3:2]]) for a, b in zip(rim, rim[1:]) if a[3]])
    assert rails.distance(sh.Point(28, edge)) > .8
    assert rails.distance(sh.Point(14, edge)) < .01
    assert rails.distance(sh.Point(28, -edge)) < .01


def test_a_bridge_that_touches_one_corner_leaves_the_railing_of_the_rest(monkeypatch):
    fork = [way(name, [(0, z), (size, z)], highway='primary', bridge='yes', layer='1', lanes='1', oneway='yes')
            for name, z, size in (('left', -5, 30), ('right', 5, 30), ('middle', 0, 10))]
    monkeypatch.setattr(road_decks, 'hollow', lambda *a: False)
    flat = SimpleNamespace(routes=[], at=lambda x, z: 10., height=lambda p: np.full(len(np.atleast_2d(p)), 10.))
    link = way('link', [(28, 30), (28, 7.6)], highway='footway', bridge='yes', layer='2')
    decks = build(*fork, OUTLINE, link, land=flat)
    right = [d for d in decks if 'right' in d.get('members')]
    edge = max(d.g.bounds[3] for d in right)
    rails = sh.union_all([sh.LineString([a[:3:2], b[:3:2]]) for d in right for a, b in zip(d.get('rim'), d.get('rim')[1:])
                          if a[3] and max(a[2], b[2]) > edge-.1])
    beside = sh.LineString([(27, edge), (29, edge)])
    assert rails.intersection(beside.buffer(.1)).length == 0  # People walk through here
    assert rails.length > 26


def test_slabs_with_the_same_street_get_names_that_later_steps_can_read(monkeypatch):
    road = way('w1', [(0, 0), (30, 0)], highway='primary', bridge='yes', layer='1')
    models = road_decks.models
    monkeypatch.setattr(road_decks, 'models', lambda slabs, *a: models([*slabs, *slabs], *a))
    names = [d.id for d in build(road, OUTLINE)]
    assert len(set(names)) == len(names) and {n.split('/')[0] for n in names} == {'w1'}
    assert sorted(half for _, half in map(place, names)) == [0]*(len(names)//2)+[1]*(len(names)//2)


def test_rounding_the_outlines_at_a_fork_leaves_no_hole_under_a_walker():
    west = way('west', [(-27, -4.5), (0, 0)], highway='primary', bridge='yes', layer='1')
    east = way('east', [(0, 0), (87, 7)], highway='primary', bridge='yes', layer='1')
    ramp = way('ramp', [(0, 0), (19.5, 9.6), (27.5, 18.6)], highway='primary_link', bridge='yes', layer='1')
    decks = {d.id: sh.Polygon(d.get('outline')) for d in build(west, east, ramp)}
    for name in ('east', 'west'):
        assert decks[name].covers(sh.Point(0, 0))


def test_a_ramp_that_parts_from_its_road_does_not_fold_the_centre_line():
    road = way('road', [(0, 0), (30, 0)], highway='motorway', bridge='yes', layer='1')
    ramp = way('ramp', [(30, 7), (0, 0)], highway='motorway_link', bridge='yes', layer='1')
    assert road_decks.hairpin(sh.LineString([(30, 0), (0, 0), (30, 7)]))
    assert not road_decks.hairpin(sh.LineString([(0, 0), (20, 0), (20, 20)]))
    assert road_decks.spine([road, ramp]).length < 31
    # Two pieces of one street still make one run.
    halves = [way('a', [(0, 0), (15, 0)], highway='primary'), way('b', [(15, 0), (30, 0)], highway='primary')]
    assert road_decks.spine(halves).length == 30


def test_a_boardwalk_that_leaves_the_side_of_a_street_starts_on_the_street():
    # Straight ahead of the boardwalk, past the street, the ground climbs a cliff.
    land = Land()
    land.h[:] = 6.
    land.h[:60-3] = 10.
    street = way('street', [(-40, 0), (0, 0), (40, 0)], highway='service')
    walk = way('walk', [(0, 0), (0, 30)], highway='path', bridge='boardwalk')
    on = way('on', [(0, 30), (0, 60)], highway='path')
    decks = build(street, walk, on, land=land)
    assert np.allclose(road_decks.run(decks, [[0, 1], [0, 15], [0, 29]]), 6, atol=.1)


def test_a_street_that_a_path_bridge_cuts_in_two_keeps_both_ends():
    # The longer path lies across the street at its level, a little before the end of the street.
    street = way('street', [(0, 0), (30, 0)], highway='primary', bridge='yes', layer='1')
    path = way('path', [(22, -20), (22, 20)], highway='cycleway', bridge='yes', layer='1')
    flat = SimpleNamespace(routes=[], at=lambda x, z: 10., height=lambda p: np.full(len(np.atleast_2d(p)), 10.))
    decks = build(*APPROACH, street, path, land=flat)
    whole = sh.union_all([d.g for d in decks]).buffer(.1)
    assert street.g.difference(whole).length < .1 and path.g.difference(whole).length < .1
    assert overlap(decks) < 1


def test_a_street_meets_the_path_that_crosses_it_on_a_square():
    street = way('street', [(0, 0), (60, 0)], highway='primary', bridge='yes', layer='1')
    banks = [way('west', [(-40, 0), (0, 0)], highway='primary'), way('east', [(60, 0), (100, 0)], highway='primary')]
    path = way('path', [(30, -30), (30, 30)], highway='footway')
    outline = Feature('outline', sh.LinearRing([(0, -7), (60, -7), (60, 7), (0, 7)]), dict(man_made='bridge', layer='1'))

    def ground(p, square):
        p = np.atleast_2d(p)
        on = np.abs(p[:, 0]-30) < 12
        return np.where(on, np.where(np.abs(p[:, 1]) < (99 if square else 8), 10.6, 6.), np.where(np.abs(p[:, 1]) < 5, 10., 6.))

    def at_path(square):
        land = SimpleNamespace(routes=[], height=lambda p: ground(p, square), at=lambda x, z: float(ground([(x, z)], square)[0]))
        decks = build(street, *banks, path, outline, land=land)
        rails = [sh.LineString([a[:3:2], b[:3:2]]) for d in decks for a, b in zip(d.get('rim'), d.get('rim')[1:]) if a[3]]
        deck = min(decks, key=lambda d: d.g.distance(sh.Point(30, 0)))
        return float(grade(deck.get('axis'), np.array([[30., 0.]]))[0]), sh.union_all(rails).distance(path.g), sum(r.length for r in rails)
    y, rail, size = at_path(True)
    assert y == pytest.approx(10.6, abs=.1) and rail > .5 and size > 90
    # Where the survey shows only the bridge itself over the path, its railing stays.
    _, rail, _ = at_path(False)
    assert rail == 0


def test_a_path_beside_a_street_on_one_mapped_bridge_gets_a_deck_near_a_door():
    outline = Feature('outline', sh.LinearRing([(0, -6), (30, -6), (30, 12), (0, 12)]), dict(man_made='bridge', layer='1'))
    street = way('street', [(0, 0), (20, 0), (30, 0)], highway='primary', bridge='yes', layer='1')
    # The path turns to the street over the gap, so the ground between its two ends falls evenly.
    path = way('path', [(27, 9), (20, 9)], highway='cycleway', bridge='yes', layer='1')
    link = way('link', [(20, 9), (20, 0)], highway='cycleway', bridge='yes', layer='1')
    door = [sh.Point(15, 25)]
    made = lambda *f: {m for d in road_decks.build(Layer([*APPROACH, *f]), NONE, Land(), NONE, door) for m in d.p['members']}
    assert {'street', 'link', 'path'} <= made(outline, street, path, link)
    assert made(street, path, link) == {'street'}
    # A path that leads to the stair of the station belongs to it.
    assert made(outline, street, path, link, way('stair', [(27, 9), (27, 20)], highway='steps')) == {'street', 'link'}


def test_a_pavement_that_the_survey_shows_gets_no_slab_of_its_own():
    outline = Feature('outline', sh.LinearRing([(0, -9), (60, -9), (60, 9), (0, 9)]), dict(man_made='bridge', layer='1'))
    street = way('street', [(0, 0), (60, 0)], highway='primary', bridge='yes', layer='1')
    path = way('path', [(0, 7), (60, 7)], highway='footway', bridge='yes', layer='1')
    ends = [way('west', [(-40, 0), (0, 0)], highway='primary'), way('foot', [(-40, 7), (0, 7)], highway='footway')]

    def made(low):
        height = lambda p: np.where((np.atleast_2d(p)[:, 0] > 2) & (np.atleast_2d(p)[:, 0] < 58), low, 10.)
        land = SimpleNamespace(routes=[], height=height, at=lambda x, z: float(height([(x, z)])[0]))
        return {m for d in build(outline, street, path, *ends, land=land) for m in d.p['members']}
    assert made(10.) == {'street'} and made(5.) == {'street', 'path'}


def test_a_bridge_meets_a_path_past_the_hole_that_the_survey_shows_there():
    path = sh.LineString([(-30, 0), (0, 0), (30, 0)])
    hole = lambda p: np.where(abs(np.atleast_2d(p)[:, 0]) < 3.5, 6., 10.)  # noqa: E731
    slope = lambda p: 10+.1*np.atleast_2d(p)[:, 0]  # noqa: E731
    assert road_decks.alongside(SimpleNamespace(height=hole), path, (0., 0.)) == pytest.approx(10)
    assert road_decks.alongside(SimpleNamespace(height=slope), path, (0., 0.)) == pytest.approx(10)


def test_a_slab_that_ends_in_the_air_gets_no_bank():
    """A path runs below the end, where only a stair goes on."""
    bridge = way('bridge', [(0, 0), (20, 0)], highway='footway', bridge='yes', layer='1')
    stair = way('stair', [(20, 0), (20, 12)], highway='steps')
    land = SimpleNamespace(height=lambda p: np.full(len(np.atleast_2d(p)), 4.))
    assert road_decks.hangs(Layer([bridge, stair]), land, [bridge], bridge.g, -1, 11.)
    assert not road_decks.hangs(Layer([bridge, stair]), land, [bridge], bridge.g, -1, 5.)
    # A path that goes on there needs its bank.
    assert not road_decks.hangs(Layer([bridge, stair, way('on', [(20, 0), (40, 0)], highway='footway')]), land, [bridge], bridge.g, -1, 11.)
    # So does a path beside the street that shares the slab.
    beside = way('beside', [(0, 3), (18, 3)], highway='cycleway', bridge='yes', layer='1')
    on = way('on', [(18, 3), (40, 3)], highway='cycleway')
    assert not road_decks.hangs(Layer([bridge, stair, beside, on]), land, [bridge, beside], bridge.g, -1, 11.)


@pytest.mark.parametrize('measured', [8., 12.])
def test_surveyed_bank_has_a_driveable_grade_and_keeps_the_lower_road(monkeypatch, measured):
    land = Land()
    land.h[land.h == 4.] = 1.
    scan = road_decks.bridge_scan.Scan(np.array([(x, z, measured) for x in range(1, 30, 2) for z in (-2, 0, 2)]))
    monkeypatch.setattr(road_decks.bridge_scan, 'survey', lambda: scan)
    decks = build(*APPROACH, BRIDGE, LOWER, land=land)
    assert decks
    for deck in decks:
        road_decks.settle(land, deck)
    assert land.at(15, 0) == 1.
    for end, direction in [(0, -1), (30, 1)]:
        top = road_decks.run(decks, [[end, 0]])[0]
        bank = np.array([land.at(end+direction*i, 0) for i in range(22)])
        assert abs(top-measured) <= .3
        assert abs(bank[1]-top) < .1
        assert bank[-1] == 10.
        assert abs(np.diff(bank)).max() <= .121


def test_lowering_a_deck_does_not_cut_a_new_pit_in_the_ground_below_it():
    decks = build(*APPROACH, BRIDGE, land=Land())
    land = Land()
    land.h[60-6:60+7, 60+12:60+19] = 6.
    before = land.h.copy()
    for deck in decks:
        deck.p['axis'][5:7] = [9., 9.]
    road_decks.empty(land, decks)
    assert np.array_equal(land.h, before)


def test_a_covered_cycle_bridge_spans_a_cutting_but_an_indoor_link_stays_out():
    def span(**extra):
        return way('span', [(0, 0), (30, 3.4)], highway='cycleway', bridge='yes', layer='1', covered='yes', **extra)

    ends = [way('west', [(-40, 0), (0, 0)], highway='cycleway'), way('east', [(30, 3.4), (100, 3.4)], highway='cycleway')]
    deck, = build(*ends, span())
    rim = deck.get('rim')
    guarded = sum(np.hypot(a[0]-b[0], a[2]-b[2]) for a, b in zip(rim, rim[1:]) if a[3])
    assert guarded > 2*(30-5)
    assert not build(*ends, span(indoor='yes'))
    assert not build(*ends, span(tunnel='yes'))
    assert not build(*ends, span(access='private'))
    flat = Land()
    flat.h[:] = 10.
    assert not build(*ends, span(), land=flat)


def test_a_narrow_paved_shoulder_does_not_cover_the_cycleway_after_rounding():
    shoulder = sh.Polygon([(0, 0), (0, 60), (.3, 60), (.3, .001), (1.6, 0)])
    shoulder = sh.affinity.rotate(shoulder, -6.926, origin=(0, 0))
    packed = road_decks.triangles(shoulder, [0, 0, 0, 1, 60, 10, 10, 0])
    faces = np.array(packed).reshape(-1, 3, 3)[:, :, (0, 2)]
    assert sum(sh.area(sh.polygons(faces))) == pytest.approx(shoulder.area, abs=.6)


def test_a_bridge_scan_can_recover_a_bank_above_the_floor_of_a_cutting(monkeypatch):
    land = Land()
    land.h[:] = 5.
    land.h[:, :24] = 9.
    land.h[:, 30:62] = 6.7
    land.h[:, 89:] = 10.
    rail = way('rail', [(5, -50), (5, 50)], railway='subway')
    scan = road_decks.bridge_scan
    road_decks.RAMPS.clear()
    points = np.array([(x, z, 10.2) for x in range(-40, 31) for z in (-1, 1)])
    monkeypatch.setattr(scan, 'survey', lambda: scan.Scan(points[points[:, 0] >= 0]))
    assert not build(*APPROACH, BRIDGE, rail, land=land)
    monkeypatch.setattr(scan, 'survey', lambda: scan.Scan(points))
    decks = build(*APPROACH, BRIDGE, rail, land=land)
    assert decks and road_decks.run(decks, [[5, 0]])[0] >= 10.
    assert not road_decks.RAMPS
    assert any(d.g.covers(sh.Point(-20, 0)) and 'west' in d.get('members') for d in decks)
    path = way('beside', [(-40, 4), (0, 4)], highway='cycleway')
    measured = np.vstack([points, [(x, 4, 10.1) for x in range(-40, 0)]])
    monkeypatch.setattr(scan, 'survey', lambda: scan.Scan(measured))
    decks = build(*APPROACH, BRIDGE, rail, path, land=land)
    assert any('beside' in d.get('members') for d in decks)
    road_decks.RAMPS.clear()
    across = way('across', [(-10, -20), (-10, 20)], highway='cycleway')
    assert not build(*APPROACH, BRIDGE, rail, across, land=land)
    assert not road_decks.RAMPS
