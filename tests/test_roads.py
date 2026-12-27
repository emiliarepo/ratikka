"""Joined carriageways: stable kerbs, small shifts and packed lane data."""
from collections import defaultdict
from types import SimpleNamespace

import numpy as np
import pytest
import shapely as sh

from compiler.geo import T, Feature, Layer
from compiler.layout import ROAD, carriageway, municipal, width
from compiler.roads import (CLASSES, CUT_LANES, DECK, FAST, ONEWAY, RANK, Roads, chains, normals, placement, smooth)


def way(ident, points, **tags):
    return Feature(ident, sh.LineString(points), {'highway': 'tertiary', 'name': 'Meritie', **tags})


def roads(*ways, extra=None, **options):
    return Roads(Layer(ways), extra=(extra or {}, []), **options)


def widths(street):
    return street.left+street.right


def city(ways, nodes=(), crossings=()):
    empty = sh.Point(9999, 9999)
    return SimpleNamespace(ways=Layer(ways), nodes=Layer(nodes or [Feature('n0', empty, {})]),
                           crossings=Layer(crossings), tracks=Layer([]), land=SimpleNamespace(obsolete=set()))


def test_joined_ways_share_one_direction_and_street():
    ways = [way('w1', [(0, 0), (50, 0)]), way('w2', [(120, 0), (50, 0)]), way('w3', [(50, 0), (50, 60)])]
    assert sorted(len(c) for c in chains(ways)) == [1, 2]
    # Never join one-way ways head to head.
    ways = [way('w1', [(0, 0), (50, 0)], oneway='yes'), way('w2', [(120, 0), (50, 0)], oneway='yes')]
    assert [len(c) for c in chains(ways)] == [1, 1]


def test_missing_lane_tags_no_longer_step_the_kerb():
    r = roads(way('w1', [(0, 0), (80, 0)], lanes='2'), way('w2', [(80, 0), (160, 0)]),
              way('w3', [(160, 0), (240, 0)], lanes='2'))
    assert np.ptp(widths(r.streets[0])) == 0


def test_a_real_lane_change_tapers():
    r = roads(way('w1', [(0, 0), (120, 0)], lanes='2'), way('w2', [(120, 0), (240, 0)], lanes='3'))
    street = r.streets[0]
    w = widths(street)
    assert w.max() == pytest.approx(carriageway('tertiary', 3))
    assert w.min() == pytest.approx(carriageway('tertiary', 2))
    assert np.abs(np.diff(w)/np.diff(street.s)).max() < .21


def test_curves_round_sparse_vertices_within_the_tolerance():
    a = np.linspace(0, 1.2, 6)
    arc = 150*np.column_stack((np.sin(a), 1-np.cos(a)))
    p = smooth(arc)
    turn = np.abs(np.diff(np.unwrap(np.arctan2(*np.diff(p, axis=0).T[::-1]))))
    assert turn.max() < .1 < np.diff(a).max()
    line = sh.LineString(p)
    assert max(line.distance(sh.Point(q)) for q in arc) <= .36
    assert sh.LineString(arc).hausdorff_distance(line) < .75
    assert np.allclose(p[[0, -1]], arc[[0, -1]], atol=.01)


def test_corners_and_tram_streets_stay_where_they_are_mapped():
    corner = smooth([(0, 0), (40, 0), (40, 40)])
    assert sh.LineString(corner).distance(sh.Point(40, 0)) < .01
    wavy = [(0, 0), (30, .3), (60, -.3), (90, .3), (120, 0)]
    r = roads(way('w1', wavy), tracks=Layer([Feature('t', sh.LineString([(0, 2), (120, 2)]), {})]))
    assert all(r.streets[0].line.distance(sh.Point(q)) < .02 for q in wavy)


def test_a_split_around_a_median_keeps_the_outer_kerbs_straight():
    r = roads(way('w1', [(-100, 0), (0, 0)], lanes='2'),
              way('w2', [(0, 0), (20, 4), (200, 6)], lanes='1', oneway='yes'),
              way('w3', [(200, -6), (20, -4), (0, 0)], lanes='1', oneway='yes'))
    ground = sh.union_all([f.g for f in r.surfaces()])
    before = ground.intersection(sh.LineString([(-5, -20), (-5, 20)])).length
    after = ground.intersection(sh.LineString([(4, -20), (4, 20)])).length
    assert before == pytest.approx(carriageway('tertiary', 2), abs=.05)
    assert before-.1 < after < before+1.8


def test_survey_edges_replace_the_class_width():
    survey = Layer([Feature('s1', sh.box(-5, -4.2, 205, 5.6), {})])
    street = roads(way('w1', [(0, 0), (200, 0)], lanes='2'), survey=survey).streets[0]
    assert street.left[0] == pytest.approx(4.2, abs=.01) and street.right[0] == pytest.approx(5.6, abs=.01)


def test_class_sets_the_width():
    assert carriageway('motorway', 2, True) > 9.5 > carriageway('primary', 2, True) > 7
    assert carriageway('residential') < carriageway('tertiary') < carriageway('primary')
    assert width({'lanes': '2', 'oneway': 'yes', 'width': '3'}, 'motorway') == carriageway('motorway', 2, True)


def test_placement_counts_lanes_from_the_left():
    assert placement('right_of:1', 3) == 1 and placement('middle_of:2', 3) == 1.5
    assert placement('transition', 3) is None and placement(None, 2) is None


def test_records_are_split_at_tiles_and_follow_the_street():
    ways = [way('w1', [(-100, 50), (150, 50), (400, 60)], highway='motorway', lanes='3', oneway='yes', maxspeed='80')]
    r = roads(*ways)
    tiles = r.tiles(city(ways), {})
    assert set(tiles) == {(-1, 0), (0, 0), (1, 0), (2, 0)}
    for (i, k), fields in tiles.items():
        (kind, flags, lanes, forward, speed, start, flat, *_), = fields['streets']
        assert (CLASSES[kind], lanes, forward, speed) == ('motorway', 3, 3, 80)
        assert flags & FAST and flags & ONEWAY and not flags & DECK
        points = np.cumsum(np.reshape(flat, (-1, 4)), axis=0)/100
        assert ((points[:, :2] >= -.01) & (points[:, :2] <= T+.01)).all()
        assert np.allclose(points[:, 2:].sum(axis=1), carriageway('motorway', 3), atol=.03)
        assert start == pytest.approx(max(0, i*T+100)*10, abs=15)


def test_lines_run_on_through_a_tunnel_that_lies_open():
    ways = [way('w1', [(0, 50), (60, 50)], lanes='2'), way('w2', [(60, 50), (90, 50)], lanes='2', tunnel='yes', layer='-1'),
            way('w3', [(90, 50), (180, 50)], lanes='2')]

    def drawn(**more):
        c = city(ways)
        vars(c).update(more)
        rows = roads(*ways).tiles(c, {})[0, 0]['streets']
        return sum(np.ptp(np.cumsum(np.reshape(r[6], (-1, 4)), axis=0)[:, 0]) for r in rows)/100
    assert drawn() == pytest.approx(150, abs=.1)
    assert drawn(open_ways={'w2'}) == pytest.approx(180, abs=.1)


def test_lane_lines_break_at_junctions_but_not_at_driveways():
    main = way('w1', [(0, 50), (90, 50), (180, 50)], lanes='2')
    side = way('w2', [(90, 50), (90, 150)], name='Sivu', lanes='2')
    drive = way('w3', [(30, 50), (30, 90)], highway='service', name=None)
    ways = [main, side, drive]
    row = roads(*ways).tiles(city(ways), {})[0, 0]['streets']
    record = next(r for r in row if r[6][1] == 5000)
    lanes = [r for r in np.reshape(record[7], (-1, 3)).tolist() if r[2] & CUT_LANES]
    assert len(lanes) == 1 and lanes[0][0] < 900 < lanes[0][1]


def test_guard_rails_and_walls_are_cut_to_tiles():
    ways = [way('w1', [(0, 50), (300, 50)]),
            Feature('w5', sh.LineString([(100, 40), (300, 40)]), {'barrier': 'guard_rail'})]
    wall = Feature('w6', sh.LineString([(10, 20), (90, 20)]), {'wall': 'noise_barrier', 'height': '4'})
    r = Roads(Layer(ways), extra=({}, [wall]))
    tiles = r.tiles(city(ways), {})
    assert sorted(b[:2] for b in tiles[0, 0]['barriers']) == [[0, 75], [1, 400]]
    assert sum(tiles[1, 0]['barriers'][0][2][::2][:1]) == 0


def test_fast_roads_get_tall_lamps():
    ways = [way('w1', [(0, 50), (180, 50)], highway='trunk', maxspeed='80')]
    props = defaultdict(list, {(0, 0): [['light', 20, 0, 60, 0, 1., 'a'], ['light', 20, 0, 120, 0, 1., 'b']]})
    roads(*ways).tiles(city(ways), props)
    assert [p[5] for p in props[0, 0]] == [1.5, 1.]


def test_normals_point_right_of_travel():
    assert np.allclose(normals(np.array([(0., 0.), (5., 0.), (10., 0.)])), (0, 1))
    assert RANK['motorway'] > RANK['primary'] > RANK['residential']
    assert ROAD == 7


def part(ident, shape, main, kind):
    return Feature(ident, shape, dict(paatyyppi=main, alatyyppi=kind))


def painted(*features):
    """Area by material, with the paint order of the compiler."""
    out, seen = defaultdict(lambda: sh.Polygon()), sh.Polygon()
    for f in sorted(features, key=lambda f: -f.get('priority')):
        out[f.get('material')] = out[f.get('material')].union(f.g.difference(seen))
        seen = seen.union(f.g)
    return out


def test_a_street_newer_than_the_survey_runs_on_over_its_woods():
    # Surveyed asphalt at the start, then the wood that stood there before.
    wood = part('s1', sh.box(20, -40, 160, 40), 'Metsät', 'Metsä')
    start = part('s2', sh.box(0, -4, 20, 4), 'Ajorata', 'Ajorata')
    r = roads(way('w1', [(0, 0), (160, 0)]))
    survey = [Feature(f.id, f.g, dict(material=municipal(f), priority=14 if f is start else 12)) for f in (wood, start)]
    line = sh.LineString([(1, 0), (159, 0)])
    assert painted(*survey, *r.surfaces())[ROAD].intersection(line).length < 20
    assert painted(*survey, *r.surfaces(), *r.newer([wood, start]))[ROAD].covers(line)


@pytest.mark.parametrize('tags', [{}, dict(tunnel='yes'), dict(covered='yes'), dict(bridge='yes')])
def test_the_survey_stays_where_it_knows_the_street(tags):
    lawn = part('s1', sh.box(0, 2, 160, 40), 'Nurmikot ja niityt', 'Nurmikko')
    # The map draws the street a metre and a half beside the survey, or on another level.
    survey = [lawn] if tags else [lawn, part('s2', sh.box(0, -6, 160, 2), 'Ajorata', 'Ajorata')]
    r = roads(way('w1', [(0, 3.5), (160, 3.5)], **tags))
    assert not list(r.newer(survey))


def test_a_driveway_across_a_narrow_verge_leaves_the_verge():
    verge = part('s1', sh.box(20, -40, 30, 40), 'Nurmikot ja niityt', 'Nurmikko')
    assert not list(roads(way('w1', [(0, 0), (60, 0)], highway='service')).newer([verge]))


def test_workers_give_the_same_lines():
    ways = [way(f'w{n}', [(0, n*40), (90, n*40+9), (400, n*40)], lanes='2') for n in range(90)]
    ways += [way('x', [(200, -20), (200, 3700)], lanes='2')]
    one, many = (roads(*ways).tiles(city(ways), {}, workers) for workers in (1, 2))
    assert len(one) > 40 and list(one.items()) == list(many.items())


def test_lines_lie_on_a_slab_over_an_underpass():
    """The map has no bridge there, so the lines used to lie at the bottom of the trench below."""
    w = way('w1', [(0, 50), (100, 50)], lanes='2')
    a, b, y = 40., 52., 7.
    top = [a, y, 40., a, y, 60., b, y+.6, 60., a, y, 40., b, y+.6, 60., b, y+.6, 40.]
    slab = Feature('w1-over-w9-0/0', sh.box(a, 40, b, 60), dict(
        source='road', members=['w1-over-w9-0'], axis=[a, 50, 1, 0, b-a, y, y+.6, 0], faces=[[ROAD, 'w1-over-w9-0', top]]))
    other = Feature('w2-over-w9-0/0', slab.g, {**slab.p, 'members': ['w2-over-w9-0']})
    r = roads(w)
    before, = r.tiles(city([w]), {})[0, 0]['streets']
    assert r.tiles(city([w], crossings=[other]), {})[0, 0]['streets'] == [before]
    # A slab that only touches the street leaves its lines whole.
    corner = Feature(slab.id, sh.box(a, 40, a+.4, 60), slab.p)
    assert r.tiles(city([w], crossings=[corner]), {})[0, 0]['streets'] == [before]
    rows = r.tiles(city([w], crossings=[slab]), {})[0, 0]['streets']
    assert [bool(q[1] & DECK) for q in rows] == [False, True, False]
    assert [q[5]/10 for q in rows] == pytest.approx([0, a, b], abs=.6)
    levels = np.array(rows[1][10])/100
    assert (levels[0], levels[-1]) == pytest.approx((y, y+.6), abs=.05)
    # The lines run on without a gap.
    assert [q[5]/10+q[6][-4]/100 for q in rows[:1]] == pytest.approx([rows[1][5]/10], abs=.1)


def test_guard_keeps_the_open_side_of_parallel_lanes_and_leaves_the_crossing_clear():
    lanes = [way(f'w{i}', [(10, z), (70, z)], highway='unclassified', oneway='yes') for i, z in enumerate((20, 24.7))]
    path = way('path', [(40, 15), (40, 30)], highway='footway')
    tunnel = Feature('rail', sh.LineString([(10, 26), (70, 26)]), {'railway': 'proposed', 'tunnel': 'yes'})
    ways = [*lanes, path, tunnel]
    block = city(ways)
    block.land.height = lambda p: np.where(p[:, 1] > 27, 4., 7.)
    rows = roads(*ways).tiles(block, {})[0, 0]['barriers']
    rail = [np.cumsum(np.reshape(q, (-1, 2)), axis=0)/100 for _, _, q in rows]
    assert len(rail) == 2
    assert all(np.allclose(p[:, 1], 26.15) and np.min(abs(p[:, 0]-40)) > 2 for p in rail)
    block.land.height = lambda p: np.full(len(p), 7.)
    assert not roads(*ways).tiles(block, {})[0, 0].get('barriers')


def test_lines_follow_the_crest_between_two_straight_bridge_spans():
    w = way('w1', [(10, 50), (41, 50)], lanes='2', bridge='yes', layer='1')
    slabs = [Feature(f'w1/{i}', sh.box(x, 45, x+15.5, 55), dict(
        source='road', members=['w1'], axis=[x, 50, 1, 0, 15.5, a, b, 0]))
        for i, (x, a, b) in enumerate([(10, 5.66, 5.74), (25.5, 5.74, 5.56)])]
    row, = roads(w).tiles(city([w], crossings=slabs), {})[0, 0]['streets']
    x = np.cumsum(row[6][::4])/100
    assert np.interp(25.5, x, row[10]) == pytest.approx(574, abs=1)
