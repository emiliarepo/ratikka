"""Ground rules shared by the bake and the pass over finished tiles."""
from types import SimpleNamespace

import numpy as np
import pytest
import shapely as sh

from compiler import raised_streets, relief
from compiler.corridor import Corridor
from compiler.crossings import carried
from compiler.geo import Feature, Layer
from compiler.height_owners import Ground
from compiler.layout import GRASS, ROAD
from compiler.relief import (BLOCK, HALO, SEA, Relief, Shore, banks, batters, blocks, culverts,
                             inland_level, lakes, pieces)


def steepest(h, where=None):
    where = np.ones(h.shape, bool) if where is None else where
    down = np.abs(np.diff(h, axis=0))[where[1:] & where[:-1]]
    across = np.abs(np.diff(h, axis=1))[where[:, 1:] & where[:, :-1]]
    return max(down.max(initial=0), across.max(initial=0))


def tram(key, xy):
    return SimpleNamespace(key=key, line=sh.LineString(xy))


def world(water, buildings=(), ways=()):
    """A flat neighbourhood far from any tram."""
    empty = Layer([])
    return SimpleNamespace(
        land=SimpleNamespace(sea=Layer([Feature('w', water, {})])), routes=[tram('12-0', [(9000, 0), (9100, 0)])],
        buildings=Layer(buildings), ways=Layer(ways), tracks=empty, bridges=empty, crossings=empty,
        platforms=empty)


def lattice(water, n=200):
    z, x = np.mgrid[:n, :n]
    return x, z, sh.contains_xy(water, x, z)


def test_pond_keeps_its_surveyed_level_and_the_sea_does_not():
    survey = np.full((60, 60), 32.)
    wet = np.zeros(survey.shape, bool)
    wet[20:40, 20:40] = True
    survey[wet] = 31.6
    level = inland_level(survey, wet)
    assert np.allclose(level[wet], 31.6) and np.isnan(level[~wet]).all()
    survey[wet] = .1
    assert np.isnan(inland_level(survey, wet)).all()


def test_river_descends_to_the_sea_without_a_step():
    survey = np.tile(np.linspace(3, 0, 300), (40, 1))
    wet = np.zeros(survey.shape, bool)
    wet[10:30] = True
    y = inland_level(survey, wet)[20]
    inland = y[np.isfinite(y)]
    assert abs(inland[-1]-SEA) < .15
    assert np.abs(np.diff(inland)).max() < .06
    # Only one mouth: water never climbs back above the plane downstream.
    assert np.isnan(y[len(inland):]).all()


def test_natural_shore_eases_down_and_a_quay_stays_vertical():
    water = sh.Polygon([(-50, -50), (90, -50), (110, 250), (-50, 250)])
    x, z, wet = lattice(water)
    h = np.where(wet, -1.6, 2.5)
    signed = Shore([Feature('w', water, {})]).distance(0, 0, wet)
    soft = np.ones(h.shape)
    soft[100:] = 0
    out = banks(h, wet, signed, soft)
    assert steepest(out[:98]) < 1.6 < steepest(h[:98])
    assert np.array_equal(out[100:], h[100:])
    # The bank meets the plane at the mapped edge instead of the square lattice.
    edge = [np.interp(SEA, out[k, 80:120], np.arange(80, 120)) for k in range(5, 95)]
    mapped = 90+20*(np.arange(5, 95)+50)/300
    assert np.abs(np.array(edge)-mapped).max() < 1.


def test_soft_cliff_relaxes_but_buildings_keep_their_footing():
    h = np.full((60, 60), 10.)
    h[:, 30:] = 15
    free = np.ones(h.shape, bool)
    out = batters(h, free)
    assert steepest(out[5:-5]) < 1.6
    assert np.array_equal(out[:, :25], h[:, :25]) and np.array_equal(out[:, 36:], h[:, 36:])
    assert batters(h, np.zeros(h.shape, bool)) is h
    rising = np.zeros(h.shape, bool)
    rising[:, 30:33] = True
    assert (batters(h, free, None, rising)[rising] >= h[rising]).all()


def test_paved_edges_and_tram_streets_stay_exact():
    water = sh.box(-10, -10, 60, 210)
    _, _, wet = lattice(water)
    h = np.where(wet, -1.6, 3.)
    ground = np.full(h.shape, ROAD, 'u1')
    city = world(water)
    assert np.array_equal(Relief(city).apply(h, wet, ground, 0, 0), h)
    ground[:] = GRASS
    assert not np.array_equal(Relief(city).apply(h, wet, ground, 0, 0), h)
    city.routes = [tram('12-0', [(100, 0), (100, 200)])]
    assert np.array_equal(Relief(city).apply(h, wet, ground, 0, 0), h)


@pytest.mark.parametrize('barrier, kept', [('retaining_wall', True), ('fence', False)])
def test_a_mapped_wall_beside_line_15_keeps_its_step(barrier, kept):
    z, x = np.mgrid[:200, :200]
    h = np.where(x < 100, 10., 12.)
    city = world(sh.box(5000, 5000, 5001, 5001), ways=[Feature('wall', sh.LineString([(99.5, 0), (99.5, 200)]), dict(barrier=barrier))])
    city.routes = [tram('15-0', [(75, 0), (75, 200)])]
    out = Relief(city).apply(h, np.zeros(h.shape, bool), np.full(h.shape, GRASS), 0, 0)
    assert (steepest(out[20:180, 80:120]) > 1.9) == kept


def test_a_brook_beside_line_15_eases_down_but_its_track_bed_stays():
    brook = sh.Polygon([(40, -10), (52, -10), (60, 210), (48, 210)])
    _, _, wet = lattice(brook)
    h = np.where(wet, 1.5, 3.5)
    ground = np.full(h.shape, GRASS, 'u1')
    city = world(brook)
    city.routes = [tram('15-0', [(75, 0), (75, 200)])]
    city.tracks = Layer([Feature('t', city.routes[0].line.buffer(2.8), {})])
    out = Relief(city).apply(h, wet, ground, 0, 0)
    assert steepest(out[5:-5]) < 1.2 < steepest(h[5:-5])
    assert np.array_equal(out[:, 69:82], h[:, 69:82])
    # Where an older line shares the street, its reviewed ground stays.
    city.routes.append(tram('13-0', [(90, 0), (90, 200)]))
    assert np.array_equal(Relief(city).apply(h, wet, ground, 0, 0), h)


def test_paving_above_a_cliff_keeps_its_edge():
    h = np.full((200, 200), 4.)
    h[:, 100:] = 1
    ground = np.full(h.shape, GRASS, 'u1')
    ground[:, :98] = ROAD
    out = Relief(world(sh.box(5000, 5000, 5001, 5001))).apply(h, np.zeros(h.shape, bool), ground, 0, 0)
    # The paving is drawn up to vertex 98.
    assert np.array_equal(out[:, :99], h[:, :99])
    assert steepest(out[5:-5]) < 1.2 < steepest(h)


def test_a_cliff_right_beside_paving_rises_towards_it():
    h = np.full((200, 200), 4.)
    h[:, 98:] = 1
    ground = np.full(h.shape, GRASS, 'u1')
    ground[:, :98] = ROAD
    out = Relief(world(sh.box(5000, 5000, 5001, 5001))).apply(h, np.zeros(h.shape, bool), ground, 0, 0)
    assert np.array_equal(out[:, :98], h[:, :98])
    assert steepest(out[5:-5]) < 1.2 < steepest(h)
    # And paving at the foot of a cliff gets no taller edge either.
    out = Relief(world(sh.box(5000, 5000, 5001, 5001))).apply(5-h, np.zeros(h.shape, bool), ground, 0, 0)
    assert steepest(out[5:-5]) < 1.2


def test_overlapping_windows_give_the_same_vertices():
    rng = np.random.default_rng(4)
    water = sh.Polygon([(0, 100), (520, 260), (520, 300), (0, 160)])
    x, z, wet = lattice(water, 520)
    h = np.where(wet, 5., 8+3*(x+z > 540)+rng.normal(0, .1, x.shape))
    h = h.round(2)
    ground = np.full(h.shape, GRASS, 'u1')
    relief = Relief(world(water, [Feature('b', sh.box(300, 180, 330, 210), {})]))
    whole = relief.apply(h, wet, ground, 0, 0)
    a, b = 260-HALO, 260+HALO
    left = relief.apply(h[:, :b], wet[:, :b], ground[:, :b], 0, 0)
    right = relief.apply(h[:, a:], wet[:, a:], ground[:, a:], a, 0)
    assert not np.array_equal(whole, h)
    core = np.s_[HALO:-HALO]
    assert np.array_equal(np.rint(left[core, :261]*100), np.rint(whole[core, :261]*100))
    assert np.array_equal(np.rint(right[core, 260-a:]*100), np.rint(whole[core, 260:]*100))


def test_blocks_own_each_vertex_once():
    seen = np.zeros((2*BLOCK+5, BLOCK+1), int)
    for x, z, u, w in blocks(0, 0, BLOCK, 2*BLOCK+4):
        seen[z:w, x:u] += 1
    assert (seen == 1).all()


def path(key, xy, **tags):
    return Feature(key, sh.LineString(xy), {'highway': 'footway', **tags})


def test_short_path_over_a_brook_is_piped_but_a_jetty_is_not():
    brook = Layer([Feature('w', sh.box(0, 40, 900, 46), {})])
    ways = Layer([path('over', [(20, 0), (20, 90)]), path('jetty', [(60, 0), (60, 44)]),
                  path('bridge', [(90, 0), (90, 90)], bridge='yes')])
    dry = culverts(ways, brook, lambda xy: np.full(len(np.atleast_2d(xy)), 5.))
    assert len(dry) == 1 and dry[0].contains(sh.LineString([(20, 40), (20, 46)]))
    assert culverts(ways, brook, lambda xy: np.zeros(len(np.atleast_2d(xy)))) == []
    painted = list(lakes(brook, {(0, 0)}, dry))
    assert painted and not any(f.g.contains(sh.Point(20, 43)) for f in painted)


def test_split_shoreline_covers_the_same_water():
    ring = [(2000*np.cos(t), 900*np.sin(t)) for t in np.linspace(0, 2*np.pi, 400)]
    sea = [Feature('w', sh.Polygon(ring, [[(-50, -50), (50, -50), (50, 50), (-50, 50)]]), {})]
    cut = pieces(sea, 300)
    assert len(cut) > 10
    assert sh.union_all([f.g for f in cut]).symmetric_difference(sea[0].g).area < 1e-3


DECK = sh.box(0, 40, 20, 60)


@pytest.mark.parametrize('xy, tags, member', [
    ([(10, 0), (10, 100)], {'layer': '1'}, True),
    ([(10, 0), (10, 100)], {}, False),
    ([(10, 0), (10, 50)], {'layer': '1'}, False),
    ([(10, 0), (10, 100)], {'layer': '1', 'tunnel': 'yes'}, False),
    ([(10, 0), (10, 100)], {'layer': '2'}, False),
])
def test_only_a_road_raised_across_the_deck_belongs_to_it(xy, tags, member):
    part = carried(path('w1', xy, **tags), Feature('d', DECK.exterior, {'layer': '1'}), DECK)
    assert (part is not None) == member
    if member:
        assert part.g.length == pytest.approx(20)


def test_detail_follows_open_rail_and_doors_not_only_trams():
    rail = [Feature('open', sh.LineString([(0, 0), (500, 0)]), {'railway': 'subway'}),
            Feature('bored', sh.LineString([(0, 3000), (500, 3000)]), {'railway': 'subway', 'tunnel': 'yes'}),
            Feature('yard', sh.LineString([(0, 6000), (500, 6000)]), {'railway': 'rail', 'service': 'yard'})]
    corridor = Corridor(SimpleNamespace(ways=Layer(rail)), {'n1': [200, 9000]})
    tile = lambda z: sh.box(0, z, 192, z+192)  # noqa: E731
    assert [corridor.factor(tile(z), 5000) for z in (100, 3000, 6000, 9000, 12000)] == [3, 1, 1, 3, 1]
    # Tram tiles keep their own detail and planting bands.
    assert corridor.factor(tile(12000), 300) == 3
    assert corridor.planting(tile(100), 300) == 300
    assert corridor.planting(tile(100), 5000) == 0


def test_raised_street_joins_both_junctions_and_leaves_the_plaza_below():
    rule = raised_streets.RULES[0]
    lane = [(-13250, 1818), (-13182, 2030)]
    ways = Layer([Feature('w588019598', sh.LineString(lane), {}), Feature('w1387938787', sh.LineString(lane), {}),
                  Feature(rule['deck'], sh.box(-13230, 1926, -13173, 1989).exterior, {})])
    x0, z0 = -13400, 1740
    h = np.full((400, 400), 1.9)
    dry = lambda h, x0, z0: Ground(h=h, water=np.zeros(h.shape, bool), x0=x0, z0=z0)  # noqa: E731
    raised_streets.apply(dry(h, x0, z0), ways)
    at = lambda x, z: h[z-z0, x-x0]  # noqa: E731
    # Under the deck only the lower plaza's own +3.4 paving and bank may rise.
    assert 1.9 <= at(-13201, 1955) < 3.4 and at(-13215, 1955) == 1.9
    assert at(-13249, 1821) == pytest.approx(6.6, abs=.2)
    assert at(-13217, 1920) > 9 and at(-13194, 1992) > 7
    assert at(-13162, 2071) == pytest.approx(1.9, abs=.2)
    assert at(-13100, 1830) == 1.9
    # A window that meets only the southern approach gets the same heights.
    part = np.full((120, 120), 1.9)
    raised_streets.apply(dry(part, -13220, 2010), ways)
    assert np.allclose(part, h[2010-z0:2130-z0, -13220-x0:-13100-x0])
    far = np.full((50, 50), 3.)
    raised_streets.apply(dry(far, 0, 0), ways)
    assert (far == 3).all()


@pytest.mark.parametrize('factor', [1, 3])
def test_flooding_a_finished_tile_matches_a_fresh_bake(factor):
    from compiler.edges import compile_edges, flood
    from compiler.layout import WATER
    from compiler.objects import encode
    from compiler.space import Space

    def surface(key, g, material, priority):
        return Feature(key, g, dict(material=material, priority=priority))
    empty = Layer([])
    space = object.__new__(Space)
    space.trackbeds, space.props, space.plants = empty, {}, {}
    land = [surface('g', sh.box(-9, -9, 210, 210), GRASS, 1),
            surface('r', sh.LineString([(-9, 30), (210, 120)]).buffer(4), ROAD, 14)]
    lake = surface('w', sh.Point(100, 130).buffer(40), WATER, 30)
    space.city = SimpleNamespace(buildings=empty, tracks=empty, platforms=empty, bridges=empty)

    def bake(layers):
        space.city.surfaces = Layer(layers)
        ground = space.textures(0, 0, factor)
        return dict(i=0, k=0, factor=factor, ground=encode(ground), **compile_edges(space, 0, 0, factor, ground))
    dry, wet = bake(land), bake([*land, lake])
    flooded = dict(dry)
    flood(flooded, Layer([lake]))
    assert flooded['ground'] == wet['ground'] != dry['ground']
    assert flooded['edges'] == wet['edges']
    flood(dry, Layer([surface('far', sh.box(900, 900, 950, 950), WATER, 30)]))
    assert dry == bake(land)


def test_street_returns_over_covered_track_but_not_over_the_open_cutting():
    h = np.full((300, 300), 12.)
    h[:, 140:160] = 6
    rail = [Feature('lid', sh.LineString([(150, -50), (150, 150)]), {'railway': 'subway', 'tunnel': 'yes'}),
            Feature('open', sh.LineString([(150, 150), (150, 400)]), {'railway': 'subway'})]
    city = world(sh.box(5000, 5000, 5001, 5001), ways=rail)
    wet = np.zeros(h.shape, bool)
    out = Relief(city).apply(h, wet, np.full(h.shape, ROAD, 'u1'), 0, 0)
    assert np.abs(out[60:148]-12).max() < .05
    assert np.array_equal(out[152:], h[152:])
    rail[0].p['layer'] = '-4'
    bored = Relief(world(sh.box(5000, 5000, 5001, 5001), ways=rail)).apply(h, wet, np.full(h.shape, ROAD, 'u1'), 0, 0)
    assert np.array_equal(bored, h)


def test_the_bank_of_a_stair_is_no_rim_for_the_lid_over_covered_track():
    from compiler.geo import GRID, X0, Z0
    rail = [Feature('lid', sh.LineString([(X0+150, Z0-50), (X0+150, Z0+350)]), {'railway': 'subway', 'tunnel': 'yes'})]
    city = world(sh.box(5000, 5000, 5001, 5001), ways=rail)
    street = np.full((300, 300), 7.6)
    h = street.copy()
    h[100:200, 125:130] = h[100:200, 165:170] = h[100:105, 125:170] = h[195:200, 125:170] = 12
    wet, ground = np.zeros(h.shape, bool), np.full(h.shape, ROAD, 'u1')
    assert Relief(city).apply(h, wet, ground, X0, Z0)[150, 147] > 11
    bank = np.flatnonzero(h > street)
    z, x = np.divmod(bank, h.shape[1])
    city.land.stair_banks = z*GRID[1]+x, street.flat[bank]
    out = Relief(city).apply(h, wet, ground, X0, Z0)
    assert abs(out[150, 147]-7.6) < .05 and out[150, 127] == 12


def test_trunks_leave_doors_and_path_centres_but_line_the_path():
    ways = [Feature('p', sh.LineString([(0, 0), (100, 0)]), {'highway': 'footway'}),
            Feature('r', sh.LineString([(0, 50), (100, 50)]), {'highway': 'residential'})]
    corridor = Corridor(SimpleNamespace(ways=Layer(ways)), {'n1': [50, 20]})
    assert [corridor.blocks_way(p) for p in ((50, 25), (50, 27), (30, .5), (30, 1.5), (30, 50))] == [
        True, False, True, False, False]


def test_ground_meets_station_door_and_stays_below_its_hall():
    z, x = np.mgrid[:200, :200]
    h = 12+np.clip((x-100)*.45, 0, 1.4)+np.clip(100-x, 0, 5)
    hall, shed = sh.box(60, 80, 98, 120), sh.box(60, 130, 98, 150)
    city = world(sh.box(5000, 5000, 5001, 5001), [Feature('hall', hall, {}), Feature('shed', shed, {})])
    wet, ground = np.zeros(h.shape, bool), np.full(h.shape, ROAD, 'u1')
    out = Relief(city, [(100, 100)]).apply(h, wet, ground, 0, 0)
    assert out[100, 100] == h[100, 100] == 12
    assert np.abs(out[100, 100:108]-12).max() < .33 < h[100, 103]-12
    assert out[82:119, 63:94].max() < 12 < h[100, 90]
    # Just inside the door the ground still reaches the sill.
    assert np.allclose(out[98:103, 95:98], 12)
    # Another building nearby and the street farther out keep their ground.
    assert np.array_equal(out[131:149], h[131:149])
    assert np.array_equal(out[:, 117:], h[:, 117:])
    # A door by a stairwell does not pull the street down to it.
    deep = np.where(x > 104, 20., 12.)
    assert np.array_equal(Relief(city, [(100, 100)]).apply(deep, wet, ground, 0, 0)[:, 105:], deep[:, 105:])


def test_station_pockets_are_paved_only_when_shut_in_by_hard_ground():
    from compiler.layout import PAVE
    def streets(x):
        return [Feature(f's{x}{n}', g, {'material': ROAD}) for n, g in enumerate((
            sh.box(x, 20, x+30, 24), sh.box(x, 40, x+30, 44), sh.box(x, 20, x+4, 44), sh.box(x+26, 20, x+30, 44)))]
    lawn = Feature('lawn', sh.box(-30, 20, -4, 44), {'material': GRASS})
    city = SimpleNamespace(surfaces=Layer([*streets(0), *streets(-30), lawn]), buildings=Layer([]), ways=Layer([]))
    paved = sh.union_all([f.g for f in Corridor(city, {'n1': [0, 0]}).forecourts() if f.get('material') == PAVE])
    assert paved.contains(sh.Point(15, 30)) and paved.contains(sh.Point(0, 8))
    assert not paved.contains(sh.Point(-15, 30))  # Mapped grass
    assert not paved.contains(sh.Point(30, 5))  # Open ground


def test_planned_plaza_banks_dry_ground_and_leaves_water():
    h = np.full((160, 160), 1.8)
    h[150:] = -1.6
    wet = np.zeros(h.shape, bool)
    wet[:, 150:] = True
    h[:, 150:] = 1.2
    source = h.copy()
    raised_streets.plazas(Ground(h=h, water=wet, x0=-13250, z0=1870))
    assert np.isclose(h[1940-1870, -13190+13250], 3.37)
    assert np.abs(np.diff(h[:140, 90])).max() <= .26
    assert np.array_equal(h[150:], source[150:]) and np.array_equal(h[:, 150:], source[:, 150:])
    assert np.array_equal(h[:20], source[:20])


def test_buildings_rise_with_their_street_but_not_with_a_filled_lake():
    from base64 import b64encode
    import compiler.regional_ground as rg
    ring = lambda x: [[[x, 0], [x+20, 0], [x+20, 20], [x, 20]]]  # noqa: E731
    row = lambda name, x, base: dict(  # noqa: E731
        id=name, mesh=False, rings=[ring(x)], base=base, top=base+4,
        tri=b64encode(np.array([[0, base*100, 0], [1, base*100+400, 1]], '<i2')).decode())
    before = np.zeros((60, 200), 'i2')+600
    after = before.copy()
    before[:, 100:112], before[:, 112:] = -160, 7400
    after[:, :50], after[:, 100:112], after[:, 112:] = 1200, 7390, 7400
    keep = rg.X0, rg.Z0
    rg.X0, rg.Z0 = 0, 0
    try:
        space = SimpleNamespace(packed=SimpleNamespace(h=before), city=SimpleNamespace(land=SimpleNamespace(lattice=after)))
        tile = dict(buildings=[row('mall', 10, 6.), row('pier', 100, 74.), row('house', 60, 6.)])
        assert rg.lift_buildings(space, tile) == {'mall': 6.}
    finally:
        rg.X0, rg.Z0 = keep
    assert [b['base'] for b in tile['buildings']] == [12., 74., 6.]


def test_a_facade_ridge_goes_but_steps_and_slopes_beside_a_building_stay():
    from compiler.relief import footings
    solid = np.zeros((40, 40), bool)
    solid[10:30, 10:30] = True
    hill = np.tile(np.arange(40)*.4, (40, 1))
    ridge = hill.copy()
    ridge[10, 10:30] += 3
    out = footings(ridge, solid)
    assert (out[10, 10:30] <= hill[10, 10:30]+1.81).all() and (out[10, 10:30] < ridge[10, 10:30]-1.1).all()
    np.testing.assert_array_equal(footings(hill, solid), hill)
    cellar = np.where(solid, 2., 6.)
    np.testing.assert_array_equal(footings(cellar, solid), cellar)
    np.testing.assert_array_equal(footings(ridge, np.zeros_like(solid)), ridge)


def test_a_hall_keeps_ground_level_with_its_door_and_loses_the_bank():
    h = np.full((80, 80), 4.2)
    h[40:] += np.linspace(0, .1, 40)[:, None]
    solid = np.zeros(h.shape, bool)
    solid[40:, 20:60] = True
    halls = np.where(solid, 1, 0), [1]
    level = relief.thresholds(h, [(40, 40)], solid, halls, 0, 0)
    np.testing.assert_array_equal(level, h)
    # A hillside inside the walls goes below the floor and leaves no step beside it.
    bank = h.copy()
    bank[56:, :] += np.linspace(0, 6, 24)[:, None]
    out = relief.thresholds(bank, [(40, 40)], solid, halls, 0, 0)
    assert out[58:78, 25:55].max() < 4.6 and out[62:78, 25:55].max() < 4.2
    np.testing.assert_array_equal(out[:56], h[:56])
    np.testing.assert_array_equal(out[:, :18], bank[:, :18])


def test_a_door_point_caught_on_a_roof_or_hillside_does_not_lift_the_hall():
    h = np.full((80, 80), 4.)
    solid = np.zeros(h.shape, bool)
    solid[40:, 20:60] = True
    h[40:] = 7
    out = relief.thresholds(h, [(40, 40)], solid, (np.where(solid, 1, 0), [1]), 0, 0)
    assert out[50:78, 25:55].max() < 4


@pytest.mark.parametrize('factor', [1, 3])
def test_a_house_keeps_a_whole_strip_of_earth_between_its_floor_and_a_paved_yard(factor):
    from compiler.layout import GROUND, PAVE
    from compiler.space import Space
    empty = Layer([])
    space = object.__new__(Space)
    space.trackbeds = empty
    house = sh.affinity.rotate(sh.box(40, 40, 70, 60), 20)
    yard = Feature('y', sh.box(-9, -9, 210, 210).difference(house.buffer(1.3)), dict(material=PAVE, priority=1))
    space.city = SimpleNamespace(surfaces=Layer([yard]), buildings=empty)
    bare = space.textures(0, 0, factor) == GROUND
    space.city.buildings = Layer([Feature('h', house, {})])
    ground = space.textures(0, 0, factor)
    xz = (np.arange(len(ground))-.5)/factor
    inside = sh.contains_xy(house, *np.meshgrid(xz, xz))
    assert (ground[inside] == PAVE).all()
    assert np.array_equal(ground == GROUND, bare & ~inside)


def test_quay_walk_keeps_the_seabed_out_of_the_paving():
    from compiler.layout import QUAY

    h = np.full((16, 16), relief.BED)
    h[:, :8] = 1.25
    paint = np.full(h.shape, GRASS)
    paint[4:12, 7] = QUAY
    path = sh.STRtree([sh.LineString([(107.8, -16), (107.8, -9)])])
    at_grade = np.array([True])
    out = relief.quay_walks(h, paint, path, at_grade, 100, -20)
    # The last dry vertex is at x=7. Both corners support the walk at x=7.8.
    assert np.all(out[4:12, 7:9] == 1.25)
    assert np.array_equal(out[:, 9:], h[:, 9:])
    assert np.array_equal(out[:, :8], h[:, :8])

    # The same path on a natural shore, or one already on land, moves no water.
    assert np.array_equal(relief.quay_walks(h, np.full_like(paint, GRASS), path, at_grade, 100, -20), h)
    inland = sh.STRtree([sh.LineString([(106.8, -16), (106.8, -9)])])
    assert np.array_equal(relief.quay_walks(h, paint, inland, at_grade, 100, -20), h)
    assert np.array_equal(relief.quay_walks(h, paint, path, ~at_grade, 100, -20), h)


def test_a_wall_can_pull_the_shore_triangle_under_a_previously_dry_walk():
    from compiler.layout import QUAY

    h = np.full((16, 16), relief.BED)
    h[:, :8] = 1.25
    paint = np.full(h.shape, GRASS)
    paint[4:12, 7] = QUAY
    path = sh.STRtree([sh.LineString([(106.8, -16), (106.8, -9)])])
    dx = np.zeros_like(h)
    dx[6:9, 7] = -.6
    out = relief.quay_walks(h, paint, path, np.array([True]), 100, -20, shift=(dx, np.zeros_like(h)))
    assert out[7, 8] == 1.25
    assert out[10, 8] == relief.BED
    np.testing.assert_array_equal(out[:, 9:], h[:, 9:])

    # The wet edge of a seawall stays under water even when the path is above it.
    dx[:, 8] = -.45
    wet = relief.quay_walks(h, paint, path, np.array([True]), 100, -20, shift=(dx, np.zeros_like(h)))
    np.testing.assert_array_equal(wet, h)


def test_lawn_bank_rounds_a_run_but_keeps_path_verge_and_fixed_ground():
    from compiler.layout import ASPHALT_CYCLE
    paint = np.full((29, 33), GRASS)
    paint[9] = ASPHALT_CYCLE
    h = np.tile(np.clip(np.arange(29.)-11, 0, 3)[:, None]*.8, (1, 33))
    free = np.ones_like(h, bool)
    free[:, :8] = False
    out = relief.lawn_banks(h, paint, free)
    assert out[11, 20] > h[11, 20] and out[14, 20] < h[14, 20]
    assert np.abs(out-h).max() <= .200001
    assert np.array_equal(out[:11], h[:11])
    assert np.array_equal(out[:, :9], h[:, :9])
    assert np.array_equal(relief.lawn_banks(h/2, paint, free), h/2)
    assert np.array_equal(relief.lawn_banks(h, np.full_like(paint, GRASS), free), h)


def test_quay_uses_the_slope_of_the_cap_and_leaves_water_and_carriageway_alone():
    from compiler.layout import STONE
    h = np.full((12, 12), 3.)
    h[:, :3] = -1.6
    h[7, 4] = 4.
    paint = np.full(h.shape, STONE)
    paint[4] = ROAD
    edge = ['q', 1, [103, 3.1, 20], [103, 3.3, 30]]
    out = relief.quay_apron(h, paint, [edge], 100, 20)
    assert out[5, 4] == pytest.approx(3.04)
    assert out[7, 4] == 4.
    assert np.array_equal(out[:, :3], h[:, :3])
    assert np.array_equal(out[:, 6:], h[:, 6:])
    assert np.array_equal(out[4], h[4])
    assert np.array_equal(relief.quay_apron(h[:, 2:], paint[:, 2:], [edge], 102, 20), out[:, 2:])


def test_quay_first_water_cell_can_cover_a_dry_vertex_but_not_raise_the_seabed():
    from compiler.layout import SOIL, WATER
    h = np.full((7, 7), 3.)
    h[:, :2] = -1.6
    paint = np.full(h.shape, SOIL)
    paint[:, :3] = WATER
    edge = ['q', 1, [2, 3.1, 0], [2, 3.1, 6]]
    out = relief.quay_apron(h, paint, [edge], 0, 0)
    assert np.allclose(out[:, 2:4], 2.94)
    assert np.array_equal(out[:, :2], h[:, :2])


def test_high_returns_under_a_sea_bridge_do_not_make_a_pond():
    # Identical flat returns in a filled-in part of the survey and a nearby lake.
    marine = Feature('coast', sh.box(100, -90, 125, -30), {'tyyppi': 'Merialue'})
    lake = Feature('pond', sh.box(140, -90, 165, -30), {'tyyppi': 'OSM water'})
    sea = relief.Sea([marine, lake], Layer([]))
    survey = np.full((61, 66), 2.7)
    wet = np.ones_like(survey, bool)
    wet[:, 26:40] = False
    level = sea.inland(survey, wet, 100, -90)
    assert np.isnan(level[:, :40]).all()
    np.testing.assert_allclose(level[:, 40:], 2.7)
    # A regional refit can start anywhere in the same sea polygon.
    np.testing.assert_allclose(sea.inland(survey[:, 10:], wet[:, 10:], 110, -90), level[:, 10:])


def test_a_quay_walk_keeps_its_ground_but_a_bridge_does_not_raise_the_sea():
    water = Feature('coast', sh.box(0, 0, 40, 40), {'tyyppi': 'Merialue'})
    walk = Feature('walk', sh.LineString([(0, 10), (40, 10)]), dict(highway='footway'))
    bridge = Feature('deck', sh.LineString([(0, 27), (40, 27)]), dict(highway='footway', bridge='yes'))
    sea = relief.Sea([water], Layer([walk, bridge]))
    level = sea.inland(np.full((41, 41), 2.7), np.ones((41, 41), bool), 0, 0)
    np.testing.assert_allclose(level[8:13], 2.7)
    assert np.isnan(level[20:]).all()
