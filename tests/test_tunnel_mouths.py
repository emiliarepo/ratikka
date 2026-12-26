"""A street that enters a mapped tunnel gets an opening instead of a wall of earth."""
from types import SimpleNamespace

import numpy as np
import pytest
import shapely as sh

from compiler import height_owners, road_decks, tunnel_mouths, underpasses
from compiler.geo import Feature, Layer
from compiler.objects import footing
from test_graded_streets import AXIS, R, at, lay, way  # noqa: F401 (fixture)

OUT = way('out', [(-46, 0), (0, 0)], highway='primary')
LONG = way('tunnel', [(0, 0), (90, 0)], highway='primary', tunnel='yes', layer='-1')
SHORT = way('tunnel', [(0, 0), (24, 0)], highway='primary', tunnel='yes', layer='-1')
BACK = way('back', [(24, 0), (46, 0)], highway='primary')
# A street on 4 m, and a hill on 11 m whose face the survey smears over three metres.
HILL = np.interp(AXIS, [-2.5, .5], [4., 11.])
RIDGE = np.minimum(HILL, np.interp(AXIS, [23.5, 26.5], [11., 4.]))


@pytest.fixture
def dig(lay, monkeypatch):  # noqa: F811
    monkeypatch.setattr(tunnel_mouths, 'BOUND', sh.box(-200, -200, 200, 200))

    def run(ground, *ways, **more):
        was, city = lay(ground, *ways, streets=more.get('streets', ()))
        was = was.copy()
        city.crossings, city.surfaces = Layer(more.get('decks', [])), Layer([])
        city.shore = SimpleNamespace(by_way={})
        if 'houses' in more:
            city.buildings = Layer(more['houses'])
            tunnel_mouths.extend(city)
        return was, city.land.h, tunnel_mouths.prepare(city), city
    return run


def tops(deck):
    return np.concatenate([np.reshape(f[2], (-1, 3)) for f in deck.get('faces')])


def test_the_street_runs_on_into_a_long_tunnel_and_ends_at_a_wall(dig):
    was, h, (deck,), city = dig(HILL, OUT, LONG)
    # The street in front is not dragged up the hill, and the floor goes on at its level.
    assert h[R, 5:R+18] == pytest.approx(4, abs=.1)
    assert at(h, 20, 0) == pytest.approx(11, abs=.05)
    assert np.abs(np.diff(h[R, 5:R+18])).max() < .08
    # The hill beside the opening and above it stays.
    far = np.abs(AXIS) > deck.g.bounds[3]+tunnel_mouths.REACH
    assert (h[far] == was[far]).all()
    assert tops(deck)[:, 1] == pytest.approx(11, abs=.1)
    # Two sides, and one wall across the end.
    ends = [w for w in deck.get('walls') if abs(w[0][0]-18) < .1 and abs(w[1][0]-18) < .1]
    assert len(ends) == 1 and all(w[2] < 4 for w in deck.get('walls'))
    assert city.counts['tunnel_mouths'] == 1


def test_a_short_tunnel_opens_from_end_to_end(dig):
    _, h, (deck,), _ = dig(RIDGE, OUT, SHORT, BACK)
    assert h[R, 5:-5] == pytest.approx(4, abs=.1)
    assert not [w for w in deck.get('walls') if abs(w[0][2]+w[1][2]) < .1]


def test_a_lorry_fits_and_the_roof_covers_the_slope_beside_the_walls(dig):
    _, h, (deck,), _ = dig(HILL, OUT, LONG)
    low = tops(deck)[:, 1].min()-deck.get('depth')
    assert low-4 >= tunnel_mouths.ROOM
    # No point beside the trench stands lower than the hill unless the roof covers it.
    z, x = np.nonzero(h < 10.5)
    inside = x-R > 1
    p = sh.points(x[inside]-R, z[inside]-R)
    assert sh.covers(deck.g.buffer(.01), p).all()


def test_the_floor_keeps_the_grade_of_the_street(dig):
    down = np.where(AXIS < 0, 4-.05*AXIS, 4.)
    _, h, (deck,), _ = dig(np.where(AXIS > -1, 11., down), OUT, LONG)
    assert at(h, 15, 0) == pytest.approx(3.25, abs=.25)


def test_the_floor_is_paved_like_the_street(dig):
    _, _, (deck,), city = dig(HILL, OUT, LONG)
    stone, road = city.surfaces
    assert stone.g.buffer(.01).contains(road.g) and road.get('priority') > stone.get('priority')
    assert road.get('road')


def test_a_path_above_the_mouth_keeps_its_way_over_the_roof(dig):
    path = way('path', [(8, -46), (8, 46)], highway='footway')
    _, _, (deck,), city = dig(HILL, OUT, LONG, path)
    assert deck.get('members') == ['path'] and city.shore.by_way['path'] is deck
    assert 'path' in {f[1] for f in deck.get('faces')}


def test_the_roof_takes_the_paving_above_but_not_that_of_a_bridge(dig):
    paved = Feature('s1', sh.box(4, -20, 10, 20), dict(paatyyppi='Kevyt liikenne', alatyyppi='Aukiot'))
    bridge = Feature('s2', sh.box(10, -20, 14, 20), dict(paatyyppi='Silta', alatyyppi='Ajorata'))
    _, _, (deck,), _ = dig(HILL, OUT, LONG, streets=[paved, bridge])
    sources = {f[1] for f in deck.get('faces')}
    assert 's1' in sources and None not in {f[0] for f in deck.get('faces')}


def test_the_opening_stops_before_a_house(dig):
    house = Feature('house', sh.box(12, -10, 40, 10), {})
    _, h, (deck,), _ = dig(HILL, OUT, LONG, houses=[house])
    assert at(h, 10, 0) == pytest.approx(4, abs=.1) and at(h, 12, 0) == pytest.approx(11, abs=.1)
    # Right at the mouth it stays closed, also with a second house behind.
    row = [Feature('a', sh.box(-1, -10, 8, 10), {}), Feature('b', sh.box(8, -10, 40, 10), {})]
    assert dig(HILL, OUT, LONG, houses=row)[2] == []
    assert dig(HILL, OUT, LONG, houses=[Feature('house', sh.box(3, -10, 40, 10), {})])[2] == []


def test_a_house_with_a_corner_over_the_opening_stays_on_the_hill(dig):
    side = next(f for f in dig(HILL, OUT, LONG)[3].surfaces if f.id.endswith('-floor')).g.bounds[3]
    house, far = Feature('house', sh.box(6, side-.1, 14, side+8), {}), Feature('far', sh.box(6, side+9, 14, side+20), {})
    _, _, decks, city = dig(HILL, OUT, LONG, houses=[house, far])
    assert len(decks) == 1 and list(city.footings) == ['house']
    corners, rim = city.footings['house']
    assert footing(corners) == pytest.approx(11, abs=.1)
    # The height of a house on a slope is judged against that ground too, not against the pit.
    assert rim.min() == pytest.approx(11, abs=.1) and len(rim) > len(corners)
    assert footing(city.land.height(sh.get_coordinates(house.g))) < 10


@pytest.mark.parametrize('ground', [
    np.full(2*R+1, 4.),                        # The survey shows the way open
    np.interp(AXIS, [-2.5, .5], [4., 6.5]),    # No lorry fits below this roof
])
def test_ground_without_room_for_a_tunnel_stays(dig, ground):
    was, h, decks, city = dig(ground, OUT, LONG)
    assert decks == [] and (h == was).all() and city.counts['tunnel_mouths_left'] == 1


def test_a_street_climbs_where_the_mouth_stays_shut(dig):
    # Two metres of earth cover no tunnel, so the street has to follow the rise before it.
    _, h, decks, _ = dig(np.interp(AXIS, [-14, -4, 0], [4., 4., 6.]), OUT, LONG)
    assert not decks
    assert h[R, R-1] > 4.3


def surface(deck):
    faces = np.concatenate([np.reshape(f[2], (-1, 3, 3)) for f in deck.get('faces')])
    return sh.union_all([sh.Polygon(t) for t in faces[:, :, ::2]])


def test_the_roof_covers_the_slope_behind_the_end_wall(dig):
    # The end wall falls between two points of the lattice.
    _, h, (deck,), _ = dig(HILL, way('out', [(-46, 0), (.4, 0)], highway='primary'),
                           way('tunnel', [(.4, 0), (90, 0)], highway='primary', tunnel='yes', layer='-1'))
    s = np.arange(0, 40, .25)
    low = [x for x in s if np.interp(x, AXIS, h[R]) < 10.8]
    assert max(low) > 18.4 and all(surface(deck).dwithin(sh.Point(x, 0), .02) for x in low if x > 1)


def test_two_tunnels_side_by_side_both_get_a_flat_roof(dig):
    pair = [way(f'{f}{n}', [(a, z), (b, z)], highway='footway', **more) for n, z in enumerate((0, 4))
            for f, a, b, more in (('out', -46, 0, {}), ('tunnel', 0, 90, dict(tunnel='yes', layer='-1')))]
    _, _, decks, _ = dig(HILL, *pair)
    assert len(decks) == 2
    for deck in decks:
        assert tops(deck)[:, 1] == pytest.approx(11, abs=.1)


def test_the_roof_of_a_bent_tunnel_has_no_holes(dig):
    bent = way('tunnel', [(0, 0), (8, 0), (15, 9), (60, 60)], highway='primary', tunnel='yes', layer='-1')
    _, _, (deck,), _ = dig(HILL, OUT, bent)
    assert deck.g.difference(surface(deck).buffer(.02)).area < .1


def test_a_tunnel_that_lies_open_for_a_part_opens_where_the_hill_covers_it(dig):
    ground = np.interp(AXIS, [-2.5, .5, 9, 11], [4., 11., 11., 4.])
    _, h, (deck,), _ = dig(ground, OUT, way('tunnel', [(0, 0), (40, 0)], highway='primary', tunnel='yes', layer='-1'),
                           way('back', [(40, 0), (60, 0)], highway='primary'))
    assert h[R, 5:R+40] == pytest.approx(4, abs=.1)
    assert deck.g.bounds[2] < 14


def test_the_street_climbs_to_a_mouth_that_a_bridge_keeps_shut(dig):
    bridge = way('bridge', [(8, -20), (8, 20)], highway='residential', bridge='yes', layer='1')
    _, _, _, city = dig(HILL, OUT, LONG, bridge)
    assert not any(m.opens for m in city.mouths)


def test_a_street_along_the_end_wall_keeps_its_paving_on_the_roof(dig):
    street = way('street', [(18.9, -20), (18.9, 20)], highway='residential')
    _, _, (deck,), _ = dig(HILL, OUT, LONG, street)
    assert 'street' in deck.get('members')
    # The street that leads into the tunnel does not climb onto its roof.
    assert 'out' not in deck.get('members')


def test_a_cutting_below_a_railway_is_paved_like_the_street(dig):
    flat = np.full(len(AXIS), 4.)
    _, h, decks, city = dig(flat, OUT, SHORT, BACK)
    road, = [f for f in city.surfaces if f.id.endswith('-way')]
    assert not decks and road.get('road') and road.g.covers(sh.LineString([(1, 0), (23, 0)]))
    # A street on level ground across it means that the survey hides the tunnel.
    cross = way('cross', [(12, -20), (12, 20)], highway='residential')
    assert not dig(flat, OUT, SHORT, BACK, cross)[3].surfaces.features


RAIL = way('rail', [(12, -46), (12, 46)], railway='rail')


def below_a_railway(z=6., heap=0., bank=11.):
    """A trench on 4 m through a bank, with a heap that the survey left where the bridge was."""
    x, across = np.meshgrid(AXIS, AXIS)
    floor = 4+heap*np.interp(x, [6, 9, 15, 18], [0, 1, 1, 0])
    return np.where((abs(x-12) < 14) & (abs(across) > z), bank, np.where(abs(across) > z, 4., floor))


@pytest.mark.parametrize('heap', [0., 2.])
def test_a_heap_in_a_trench_below_a_railway_goes_and_the_street_runs_on(dig, heap):
    was, h, decks, city = dig(below_a_railway(heap=heap), OUT, SHORT, BACK, RAIL)
    assert not decks and h[R, 5:-5] == pytest.approx(4, abs=.1)
    road, = [f for f in city.surfaces if f.id == 'tunnel-way']
    assert road.get('road') and road.g.covers(sh.LineString([(1, 0), (23, 0)]))
    assert (h[abs(AXIS) > 8] == was[abs(AXIS) > 8]).all()


def test_a_bank_that_carries_its_railway_stays(dig):
    # The survey shows no trench, and no train could run over two metres of air.
    was, h, decks, city = dig(below_a_railway(bank=6.2, heap=2.2), OUT, SHORT, BACK, RAIL)
    assert not decks and (h == was).all() and not city.surfaces.features


def test_a_path_right_beside_the_road_runs_through_the_trench_too(dig):
    path = [way('path-out', [(-46, 6), (0, 6)], highway='cycleway'), way('path-back', [(24, 6), (46, 6)], highway='cycleway'),
            way('path', [(0, 6), (24, 6)], highway='cycleway', tunnel='yes', layer='-1')]
    _, h, _, city = dig(below_a_railway(z=9, heap=1.5), OUT, SHORT, BACK, RAIL, *path)
    assert {'tunnel-way', 'path-way'} <= {f.id for f in city.surfaces}
    assert h[R+6, R:R+24] == pytest.approx(4, abs=.1)


def test_the_strip_between_two_ways_in_one_trench_has_a_floor(dig):
    path = [way('path-out', [(-46, 9), (0, 9)], highway='cycleway'), way('path-back', [(24, 9), (46, 9)], highway='cycleway'),
            way('path', [(0, 9), (24, 9)], highway='cycleway', tunnel='yes', layer='-1')]
    _, h, _, city = dig(below_a_railway(z=12, heap=1.5), OUT, SHORT, BACK, RAIL, *path)
    floor = sh.union_all([f.g for f in city.surfaces])
    assert floor.buffer(.02).covers(sh.box(1, 0, 23, 9))
    assert h[R:R+10, R+1:R+23] == pytest.approx(4, abs=.1)


def test_the_map_can_start_a_tunnel_a_few_metres_before_the_hill(dig):
    late = np.interp(AXIS, [2.5, 5.5], [4., 11.])
    _, h, (deck,), _ = dig(late, OUT, LONG)
    assert h[R, 5:R+18] == pytest.approx(4, abs=.1)
    assert 1 < deck.g.bounds[0] < 4 and tops(deck)[:, 1] == pytest.approx(11, abs=.1)


def test_a_place_with_a_model_of_its_own_stays(dig):
    was, h, decks, _ = dig(HILL, OUT, LONG, decks=[Feature('own', sh.box(5, -3, 9, 3), {})])
    assert decks == [] and (h == was).all()


def test_a_tunnel_that_a_station_draws_itself_stays(dig):
    own = way('w60082977', [(0, 0), (40, 0)], highway='primary', tunnel='yes', layer='-1')
    was, h, decks, city = dig(HILL, OUT, own)
    assert decks == [] and not len(city.mouths) and (h == was).all()


def test_an_arcade_and_a_tunnel_without_a_street_are_no_mouths(lay):  # noqa: F811
    arcade = way('tunnel', [(0, 0), (40, 0)], highway='footway', tunnel='building_passage')
    for ways in ((OUT, arcade), (LONG,)):
        assert not len(lay(HILL, *ways)[1].mouths)


def test_an_opening_is_kept_for_the_passes_after_the_bake(lay):  # noqa: F811
    _, city = lay(HILL, OUT, LONG)
    city.crossings, city.surfaces, city.shore = Layer([]), Layer([]), SimpleNamespace(by_way={})
    heights = city.land.heights = height_owners.Heights(city.land)
    before = city.land.h.copy()
    with city.land.writing('tunnel_mouths', height_owners.OPENING):
        tunnel_mouths.prepare(city)
    tally = heights.passes[-1]
    (row,) = heights.openings
    assert row['way'] == 'tunnel' and 0 <= row['line'][0][0] < 1 and row['above'] == 'soil' and not row['through']
    assert row['floor'] == pytest.approx([4, 4], abs=.1) and row['room'] == pytest.approx(7, abs=.2)
    # The trench, but not the street in front of it.
    assert heights.owner_at(R, R+9) == height_owners.OPENING and heights.owner_at(R, R-5) == height_owners.SOIL
    assert tally['refused'] == 0 and tally['points']['opening'] > 50
    # The trench only goes down. The bank beside its roof goes up and is booked as the soil that it was.
    trench = heights.owner.all() == height_owners.OPENING
    raised = city.land.h > before
    assert (city.land.h[trench] <= before[trench]).all()
    assert (heights.owner.all()[raised] == height_owners.SOIL).all() and tally['points'].get('soil', 0) >= raised.sum()


def test_a_floor_below_the_sea_is_held_dry(dig):
    # The street outside falls to the shore, so its grade would take the floor under water.
    down = np.where(AXIS < 0, .5-.05*AXIS, .5)
    _, h, (deck,), _ = dig(np.where(AXIS > -1, 11., down), OUT, LONG)
    assert h[R, 5:R+18].min() == pytest.approx(tunnel_mouths.DRY, abs=.01)


def test_nobody_falls_between_the_roof_and_the_hill(dig):
    # The survey lets the hill slope down over eight metres, and the roof is level to its front.
    hill = np.interp(AXIS, [-1, 7], [4., 11.])
    _, h, (deck,), _ = dig(hill, OUT, LONG)
    front, side = deck.g.bounds[0], deck.g.bounds[3]
    roof = np.interp(np.arange(1, 17), *np.sort(tops(deck)[:, :2], axis=0)[[0, -1]].T)
    beside = np.array([at(h, x, z) for x in range(1, 17) for z in (int(side+1), -int(side+1))])
    assert front < 1 and (np.repeat(roof, 2)-beside).max() < .6
    # The street in front keeps its level, and a path beside the opening does too.
    assert h[R, 5:R+17] == pytest.approx(4, abs=.2)
    path = way('path', [(-46, 10), (1, 10), (1, 46)], highway='footway')
    _, h, _, _ = dig(hill, OUT, LONG, path)
    assert at(h, 0, 10) < 6.5


def carriageways(lay, monkeypatch, far, *more, slant=0, nodes=()):  # noqa: F811
    """A path below two streets at z -8 and `far`. The survey shows the trench below the first one only."""
    monkeypatch.setattr(tunnel_mouths, 'BOUND', sh.box(-200, -200, 200, 200))
    x, z = np.meshgrid(AXIS, AXIS)
    ground = np.where((abs(z) < 15) | (abs(x) > 9), 10., np.interp(abs(x), [4, 9], [6.5, 10]))
    ground = np.where(abs(z+8-x*slant/46) < 4 if slant else abs(z+8) < 6, np.interp(abs(x), [2, 6], [7., 10.]), ground)
    path = [way('north', [(0, -46), (0, -15)], highway='cycleway'), way('south', [(0, 15), (0, 46)], highway='cycleway'),
            way('tunnel', [(0, -15), (0, 15)], highway='cycleway', tunnel='yes', layer='-1')]
    streets = [way('near', [(-46, -8-slant), (46, -8+slant)], highway='secondary'), way('far', [(-46, far), (46, far)], highway='secondary')]
    h, city = lay(ground, *path, *streets, *more, nodes=nodes)
    city.surfaces, city.shore = Layer([]), SimpleNamespace(by_way={})
    city.crossings = Layer(road_decks.build(city.bridge_ways, Layer([]), city.land, Layer([])))
    for deck in city.crossings:
        road_decks.settle(city.land, deck)
    return city, tunnel_mouths.prepare(city), city.land.h


def test_a_path_below_two_carriageways_opens_when_the_survey_shows_one_gap(lay, monkeypatch):  # noqa: F811
    city, _, h = carriageways(lay, monkeypatch, 8)
    assert {f.id.split('-over-')[0] for f in city.underpasses} == {'near', 'far'}
    assert h[R-30:R+31, R] == pytest.approx(6.5, abs=.3)
    # Both streets run on level.
    for z in (-8, 8):
        decks = [d for d in city.crossings if d.g.contains(sh.Point(0, z))]
        assert decks and road_decks.run(decks, [[0, z]])[0] == pytest.approx(10, abs=.15)


def test_the_hill_between_a_slab_and_the_mouth_becomes_a_roof(lay, monkeypatch):  # noqa: F811
    # Without a second street the rest of the hill stays above the path.
    city, decks, h = carriageways(lay, monkeypatch, 40)
    assert h[R-30:R+31, R] == pytest.approx(6.5, abs=.3)
    assert decks and any(d.g.contains(sh.Point(0, 8)) for d in decks)
    # A railway there has no slab, and the tunnel stays as it is.
    rail = way('rail', [(-46, 8), (46, 8)], railway='rail')
    _, decks, h = carriageways(lay, monkeypatch, 40, rail)
    assert not decks and at(h, 0, 8) > 9


def test_a_roof_meets_a_street_that_crosses_the_tunnel_at_a_slant(lay, monkeypatch):  # noqa: F811
    city, decks, _ = carriageways(lay, monkeypatch, 40, slant=20)
    slabs = sh.union_all([d.g for d in city.crossings if d.id.startswith('near')])
    roof = max(decks, key=lambda d: d.g.area)
    # From the slab to the middle of the roof nobody finds a gap or a railing.
    strip = sh.box(-1.5, -8, 1.5, 8)
    assert strip.difference(sh.union_all([slabs, roof.g]).buffer(.05)).area < .1
    rim = roof.p['rim']
    assert not [p for p in rim if p[3] and slabs.distance(sh.Point(p[0], p[2])) < .5]
    assert tops(roof)[:, 1] == pytest.approx(10, abs=.2)


def test_the_head_of_a_mouth_stands_a_little_above_a_low_hill(dig):
    # A lorry needs 4.05 m with the roof, and the hill has 3.7 m at the mouth.
    low = np.interp(AXIS, [-2.5, .5, 12], [4., 7.7, 9.])
    _, h, (deck,), _ = dig(low, OUT, LONG)
    assert h[R, 5:R+17] == pytest.approx(4, abs=.1)
    y = tops(deck)
    assert y[y[:, 0] < 3, 1] == pytest.approx(8.05, abs=.15)
    assert y[:, 1].min()-deck.get('depth')-4 >= tunnel_mouths.ROOM-.1


def test_the_way_between_two_tunnels_is_read_before_the_hill_of_the_next_one():
    between = way('between', [(0, 0), (12, 0)], highway='cycleway')
    here = way('here', [(-20, 0), (0, 0)], highway='cycleway', tunnel='yes')
    there = way('there', [(12, 0), (40, 0)], highway='cycleway', tunnel='yes')
    lead = tunnel_mouths.leads(Layer([between, here, there]), sh.reverse(here.g))
    assert lead.length == pytest.approx(12-tunnel_mouths.BLUR)
    assert tunnel_mouths.leads(Layer([between, here]), sh.reverse(here.g)).length == pytest.approx(12)


def test_a_street_with_a_zebra_crossing_and_no_gap_stays_on_the_ground(lay, monkeypatch):  # noqa: F811
    # The street that the survey leaves whole keeps its crossing, and the tunnel stays shut.
    def crossing(kind='traffic_signals'):
        return [Feature('zebra', sh.Point(1, 8), dict(highway='crossing', crossing=kind))]
    city, decks, h = carriageways(lay, monkeypatch, 8, nodes=crossing())
    assert {f.id.split('-over-')[0] for f in city.underpasses} == {'near'}
    assert not decks and not len(city.surfaces) and at(h, 0, 8) == pytest.approx(10, abs=.15)
    # A roof does not carry it either, where the street has no slab of its own.
    with monkeypatch.context() as patch:
        patch.setattr(underpasses, 'beside', lambda *_: None)
        _, decks, h = carriageways(lay, monkeypatch, 8, nodes=crossing())
        assert not decks and at(h, 0, 8) > 9
    # Without stripes there is nothing to lose.
    city, _, h = carriageways(lay, monkeypatch, 8, nodes=crossing('unmarked'))
    assert {f.id.split('-over-')[0] for f in city.underpasses} == {'near', 'far'}
    assert at(h, 0, 8) == pytest.approx(6.5, abs=.3)
