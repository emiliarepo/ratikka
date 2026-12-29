"""The ground below bridges, on a small stage."""
import gzip
import hashlib
import json

import numpy as np
import pytest

from scripts import under_decks
from scripts.compact_tiles import fold, unpack_heights
from scripts.retaining_walls import read

AXIS = [90., 60., 1., 0., 20., 16., 16., 0.]


@pytest.fixture
def clear(tmp_path):
    """Runs the step on a tile where a bank crosses the way at x 100. Returns its heights in metres before and after."""
    def run(ways, tracks=(), deck=True, crest=15., keep=(), notch=None, floor=(), trains=(), extra=()):
        z = np.arange(193.)
        h = np.maximum(10., crest-np.maximum(0, np.abs(z-60)-4))[:, None]*np.ones(193)
        if notch:
            h[notch] = 11.
        for row, height in floor:
            h[row] = height
        (tmp_path/'city/tiles').mkdir(parents=True, exist_ok=True)
        files = {}

        def put(name, data):
            data = gzip.compress(json.dumps(data).encode(), mtime=0)
            (tmp_path/'city'/name).write_bytes(data)
            files[name] = hashlib.sha256(data).hexdigest()
        put('tiles/0_0.rc', dict(i=0, k=0, factor=1, hPlanes=fold(np.rint(h*100).astype('<i2')), buildings=[], plants=[], props=[]))
        outline = deck if isinstance(deck, list) else [[90, 55], [110, 55], [110, 65], [90, 65]]
        far = dict(points=[[-500., 0., float(n), 0, 1] for n in range(3)])
        put('paths.rc', dict(routes={'12-0': far, **{f't{n}': dict(points=t) for n, t in enumerate(tracks)}},
                             rata=dict(lines=[dict(points=t) for t in trains], spans=[]),
                             crossings=[dict(way='w9', outline=outline, axis=AXIS, depth=.6, members=['w9']), *extra] if deck else []))
        (tmp_path/'release.json').write_text(json.dumps(dict(format=3, files=files)))
        source = tmp_path/'features.jsonl'
        source.write_text(''.join(json.dumps([name, tags, [(25497000+x, 6673000-z) for x, z in points]])+'\n'
                                  for name, tags, points in ways))
        places = under_decks.apply(tmp_path, keep, source=source)
        name = 'tiles/0_0.rc'
        files = json.loads((tmp_path/'release.json').read_bytes())['files']
        assert files[name] == hashlib.sha256((tmp_path/'city'/name).read_bytes()).hexdigest()
        assert files['paths.rc'] == hashlib.sha256((tmp_path/'city/paths.rc').read_bytes()).hexdigest()
        return places, h, unpack_heights(read(tmp_path/'city'/name)['hPlanes'])/100
    return run


PATH = {'highway': 'cycleway'}


def test_a_path_below_a_bridge_gets_level_ground(clear):
    places, before, after = clear([('w1', PATH, [(100, 20), (100, 100)])])
    assert [p[3:] for p in places] == [('w1', 'w9')]
    assert before[60, 100] == 15 and after[20:100, 100] == pytest.approx(10, abs=.05)
    # The bank stays away from the path.
    assert np.array_equal(after[:, :90], before[:, :90]) and np.array_equal(after[:, 110:], before[:, 110:])


def test_no_ridge_stays_between_the_way_and_a_train_track(clear):
    track = [[105., 10., float(z)] for z in range(0, 190, 10)]
    _, before, after = clear([('w1', PATH, [(100, 20), (100, 100)])], trains=[track])
    # 3 m from the track the bank goes, as beside any way. The ground that carries the track stays.
    assert before[60, 102] == 15 and after[60, 102] < 10.5
    assert np.array_equal(after[:, 103:], before[:, 103:])


def test_the_way_is_read_on_through_the_next_ones(clear):
    _, _, after = clear([('w1', PATH, [(100, 20), (100, 56)]), ('w2', dict(PATH, tunnel='yes', layer='-1'), [(100, 56), (100, 64)]),
                         ('w3', PATH, [(100, 64), (100, 100)])])
    assert after[20:100, 100] == pytest.approx(10, abs=.05)


def test_an_uneven_floor_further_in_does_not_hide_the_bank(clear):
    floor = [(45, 13.9), (46, 14.3), (47, 14.3), (48, 13), (49, 12), (50, 11)]
    places, _, after = clear([('w1', dict(PATH, tunnel='yes', layer='-1'), [(100, 20), (100, 100)])], floor=floor)
    assert [p[3:] for p in places] == [('w1', 'w9')] and after[52:69, 100].max() < 11


@pytest.mark.parametrize('tags', [dict(PATH, bridge='yes', layer='1'), {'highway': 'steps'}, {'railway': 'rail'}])
def test_ground_without_a_way_below_stays(clear, tags):
    places, before, after = clear([('w1', tags, [(100, 20), (100, 100)])])
    assert not places and np.array_equal(before, after)


def test_ground_away_from_bridges_stays(clear):
    places, before, after = clear([('w1', PATH, [(100, 20), (100, 100)])], deck=False)
    assert not places and np.array_equal(before, after)


@pytest.mark.parametrize('height, stays', [(11., True), (21., False)])
def test_a_track_keeps_its_bed_but_not_the_ground_below_its_bridge(clear, height, stays):
    track = [[float(x), height, 60., 1, 0] for x in range(80, 121)]
    _, before, after = clear([('w1', PATH, [(100, 20), (100, 100)])], [track])
    assert (after[60, 100] == before[60, 100]) == stays


def test_a_track_keeps_its_bank_up_to_the_end_of_its_bridge(clear):
    # The path is so close to the end of the bridge that its slope would reach the bank under the rails.
    track = [[float(x), 16., 60., 1, 0] for x in range(60, 141)]
    path = [('w1', PATH, [(92.5, 20), (92.5, 100)])]
    _, before, after = clear(path, [track])
    assert after[58:63, 60:91] == pytest.approx(before[58:63, 60:91], abs=.01)
    assert after[20:100, 93] == pytest.approx(10, abs=.05)
    _, _, after = clear(path)
    assert after[60, 88] < before[60, 88]-1


def test_a_track_below_another_one_on_a_bridge_keeps_its_bed(clear):
    over = [[float(x), 21., 60., 1, 0] for x in range(60, 141)]
    under = [[96., 11., float(z), 1, 0] for z in range(40, 81)]
    _, before, after = clear([('w1', PATH, [(100, 20), (100, 100)])], [over, under])
    assert after[50:71, 95:98] == pytest.approx(before[50:71, 95:98], abs=.01)


def test_a_track_beside_the_bridge_keeps_its_bank(clear):
    track = [[float(x), 21., 69., 1, 0] for x in range(80, 121)]
    _, before, after = clear([('w1', PATH, [(100, 20), (100, 100)])], [track], crest=20.)
    assert np.array_equal(after[69, 90:111], before[69, 90:111]) and after[60, 100] < 11


def test_a_kept_tile_and_its_neighbour_share_their_edge(clear):
    _, before, after = clear([('w1', PATH, [(4, 20), (4, 100)])], keep={(-1, 0)}, deck=[[-6, 55], [14, 55], [14, 65], [-6, 65]])
    assert np.array_equal(after[:, 0], before[:, 0])
    assert after[60, 4] < 14


def test_a_street_that_comes_to_the_bridge_keeps_its_bank(clear):
    # The street on top ends at the bridge, 7 m from the middle of the path below.
    street = ('w2', {'highway': 'residential'}, [(60, 60), (90, 60)])
    _, before, after = clear([('w1', PATH, [(92.5, 20), (92.5, 100)]), street,
                               ('w9', {'highway': 'residential', 'bridge': 'yes', 'layer': '1'}, [(90, 60), (110, 60)])])
    assert after[20:100, 93] == pytest.approx(10, abs=.05)
    # The grid has points a metre apart, so the first ones below the bridge carry the street too.
    assert (after[60, 60:91] > before[60, 60:91]-.01).all()
    _, before, after = clear([('w1', PATH, [(92.5, 20), (92.5, 100)])])
    assert after[60, 88] < before[60, 88]-1


@pytest.mark.parametrize('line, tags', [([(60, 60), (140, 60)], dict(bridge='yes', layer='1')),
                                        ([(60, 60), (140, 60)], {})])
def test_a_street_on_the_bridge_leaves_the_path_open(clear, line, tags):
    _, before, after = clear([('w1', PATH, [(100, 20), (100, 100)]), ('w9', dict({'highway': 'residential'}, **tags), line)])
    assert after[20:100, 100] == pytest.approx(10, abs=.05)
    assert after[60, 60:91] == pytest.approx(before[60, 60:91], abs=.01)


def test_a_way_that_meets_the_path_comes_down_to_it(clear):
    side = ('w2', PATH, [(100, 66), (160, 66)])
    _, before, after = clear([('w1', PATH, [(100, 20), (100, 66), (100, 100)]), side], crest=14.,
                             deck=[[80, 45], [102, 45], [102, 75], [80, 75]])
    assert after[20:100, 100] == pytest.approx(10, abs=.05)
    assert np.abs(np.diff(after[66, 100:160])).max() < .5


def test_both_arms_of_a_service_loop_meet_the_lowered_road(clear):
    loop = ('w2', {'highway': 'service'}, [(100, 66), (140, 66), (140, 110), (60, 110), (60, 66), (100, 66)])
    _, before, after = clear([('w1', PATH, [(100, 20), (100, 66), (100, 100)]), loop], crest=14.,
                             deck=[[80, 45], [102, 45], [102, 75], [80, 75]])
    assert after[66, 100] == pytest.approx(10, abs=.05)
    assert np.abs(np.diff(after[66, 60:141])).max() < .5
    assert np.array_equal(after[66, [60, 140]], before[66, [60, 140]])


def test_a_tunnel_that_comes_back_to_its_mouth_cuts_no_trench(clear):
    loop = [(100, 20), (100, 60), (150, 60), (150, 140), (104, 140), (104, 62), (100, 61), (100, 100)]
    _, before, after = clear([('w1', PATH, loop)])
    assert np.array_equal(after[70:, 140:], before[70:, 140:])


BEHIND = [('w9', dict(PATH, bridge='yes', layer='1'), [(90, 60), (110, 60)]), ('w1', PATH, [(110, 60), (160, 60)])]


def test_a_notch_between_a_bridge_and_the_street_behind_it_closes(clear):
    notch = np.s_[:, 105:114]
    _, before, after = clear(BEHIND, crest=16., notch=notch)
    assert before[60, 109:114].max() == 11 and after[60, 109:130] == pytest.approx(16, abs=.05)
    assert np.array_equal(after[:, :108], before[:, :108])  # The ground below the bridge
    # A street that leads down from the bridge, and one that only passes by, keep their ground.
    _, before, after = clear(BEHIND, crest=16., notch=np.s_[:, 105:])
    assert np.array_equal(after, before)
    _, before, after = clear([BEHIND[0], ('w1', PATH, [(112, 20), (112, 100)])], crest=16., notch=notch)
    assert np.array_equal(after[:, 105:], before[:, 105:])


def test_clearing_a_path_keeps_the_edge_of_a_road_just_outside_the_cut():
    from shapely import LineString, box

    road = LineString([(10.25, 4), (10.25, 20)])
    paths = under_decks.Standing([(road, 3., False, False, 'w1')])
    area = box(0, 0, 10, 10)
    kept = paths.over(area, LineString([(5, 0), (5, 10)]), box(2, 1, 8, 3))
    assert kept.covers(box(8, 5, 10, 10))
    assert kept.disjoint(box(4, 5, 6, 10))


def test_the_outer_lane_continues_over_a_path_below_the_corner_of_the_road(tmp_path, monkeypatch):
    import shapely as sh
    from compiler.bridge_scan import Scan
    from compiler.crossings import grade
    from compiler.layout import ROAD

    monkeypatch.setattr(under_decks, 'survey', lambda: Scan(np.empty((0, 3))))
    ground = under_decks.Ground(tmp_path)
    z, x = np.indices((193, 193))
    bank = 16.-.06*(x-110)
    ground.tiles[0, 0] = bank.copy()
    deck = dict(way='w9', axis=AXIS, source='road', kinds=[ROAD])
    line = sh.LineString([(110., 60.), (142., 60.)])

    def cover():
        return under_decks.corner(ground, deck, 'w1', 5., line, 16.)

    assert cover() is None
    ground.tiles[0, 0][(z > 61) & (x < 118)] = 9.
    cap = cover()
    axis = cap['axis']
    assert ground.at([(113., 64.)])[0] == 9
    assert grade(axis, np.array([[113., 64.]]))[0] > 15.7
    assert axis[5] == 16 and axis[6] == pytest.approx(16-.06*axis[4])
    assert axis[6]-axis[5]+4*axis[7] == pytest.approx(0.)
    assert np.reshape(cap['faces'][0][2], (-1, 3))[:, 1].min() == pytest.approx(axis[6], abs=.01)

    # Deck returns carry on above the bank. A different storey and a
    # second bridge after a gap must not prolong the approach.
    points = [[x, 62., 16.] for x in (111, 115, 119, 124, 129, 141)]
    points.append([134, 61., 10.])
    monkeypatch.setattr(under_decks, 'survey', lambda: Scan(np.array(points)))
    assert axis[4] == 8.
    assert cover()['axis'][4] == 19.
    # A missing bank across the entire road still belongs to the ground.
    ground.tiles[0, 0][:, :118] = 9.
    assert cover() is None


def test_another_way_below_keeps_its_ground_when_a_notch_closes(clear):
    lower = ('w2', dict(PATH, layer='-1'), [(113, 20), (113, 100)])
    _, before, after = clear([*BEHIND, lower], crest=16., notch=np.s_[:, 105:116])
    assert after[60, 113] == before[60, 113]


def test_low_ground_under_a_slab_that_reaches_past_its_way_is_no_notch(clear):
    slab = [[90, 55], [113, 55], [113, 65], [90, 65]]
    _, before, after = clear(BEHIND, deck=slab, crest=16., notch=np.s_[:, 105:113])
    assert before[60, 111] == 11 and np.array_equal(after, before)


def test_a_short_landing_between_a_bridge_and_a_stair_comes_up_to_both(clear):
    landing = ('w1', {'highway': 'footway', 'layer': '1'}, [(110, 60), (111.4, 60)])
    stair = ('w2', {'highway': 'steps'}, [(111.4, 60), (111.4, 80)])
    _, before, after = clear([BEHIND[0], landing, stair], crest=16., notch=np.s_[:, 105:112])
    assert before[60, 111] == 11 and after[60, 109:114] == pytest.approx(16, abs=.05)


def test_a_ramp_over_a_railway_keeps_the_gap_below_its_first_slab(clear):
    ramp = dict(way='w9/ramp1-0', members=['w9'], depth=.45, axis=[110., 60., 1., 0., 8., 16., 15.2, 0.],
                outline=[[110, 58], [118, 58], [118, 62], [110, 62]])
    _, before, after = clear(BEHIND, crest=16., notch=np.s_[:, 105:117], extra=[ramp])
    assert before[60, 111] == 11 and np.array_equal(after, before)


def test_a_landing_leaves_the_stair_below_it_free(clear):
    # The stair goes on straight ahead and leads down to the ground. Another path leaves the same end the other way.
    landing = ('w1', {'highway': 'footway', 'layer': '1'}, [(110, 60), (112, 60)])
    stair = ('w2', {'highway': 'steps', 'bridge': 'yes', 'layer': '1'}, [(112, 60), (116, 60)])
    path = ('w3', {'highway': 'footway', 'layer': '1'}, [(110, 60), (95, 57)])
    _, before, after = clear([BEHIND[0], landing, stair, path], crest=16., notch=np.s_[:, 111:])
    assert np.array_equal(after[:, 113:], before[:, 113:])


def test_a_footbridge_along_the_edge_of_a_deck_leaves_the_path_below_open(clear):
    # Its middle line runs just inside the edge, and half its width reaches over the path.
    edge = ('w2', {'highway': 'footway', 'bridge': 'yes', 'layer': '1'}, [(109.5, 50), (109.5, 70)])
    _, _, after = clear([('w1', PATH, [(107.5, 20), (107.5, 100)]), edge])
    assert after[57:64, 107:109] == pytest.approx(10, abs=.05)


SIDE = [('w9', dict(PATH, bridge='yes', layer='1'), [(90, 60), (100, 60), (110, 60)]), ('w1', PATH, [(100, 60), (100, 53)]),
        ('w2', {'highway': 'steps'}, [(100, 53), (100, 39)]), ('w3', PATH, [(100, 39), (100, 20)])]


def test_a_stair_beside_a_bridge_runs_from_its_slab_to_the_path_below(clear, tmp_path):
    # The survey shows no landing, and a heap where the foot of the stair is.
    _, _, after = clear(SIDE, crest=10., notch=np.s_[38:42, 98:103])
    _, steps = read(tmp_path/'city/paths.rc')['crossings']
    assert steps['source'] == 'stair' and steps['members'] == ['w2']
    assert steps['onBank']
    triangles = np.reshape(steps['faces'][0][2], (-1, 3, 3))
    assert np.ptp(triangles[::4, :, 1], axis=1).max() == 0
    assert np.diff(triangles[::4, 0, 1]).min() > .1
    way = after[36:54, 100]
    assert after[53:55, 100] == pytest.approx(16, abs=.1) and way[:2] == pytest.approx(10, abs=.05)
    assert np.diff(way).min() >= 0 and np.diff(way).max() < .5
    assert after[57:, 100] == pytest.approx(10)  # below the bridge


def test_a_way_from_the_side_of_a_bridge_without_a_stair_to_climb_keeps_its_ground(clear):
    level = [*SIDE[:2], ('w2', {'highway': 'steps'}, [(100, 53), (100, 10)]), ('w3', PATH, [(100, 10), (100, 4)])]
    apart = [('w9', dict(PATH, bridge='yes', layer='1'), [(90, 60), (110, 60)]), *SIDE[1:]]
    for ways in (SIDE[:2], level, apart):
        _, before, after = clear(ways, crest=10.)
        assert np.array_equal(after, before)


def test_a_flight_with_its_own_treads_keeps_the_ground_below_it(clear):
    flight = dict(way='stair-w2', source='stair', members=['w2'], depth=.3,
                  outline=[[99, 39], [101, 39], [101, 53], [99, 53]], axis=[100., 39., 0., 1., 14., 10., 16., 0.])
    _, before, after = clear(SIDE, crest=10., extra=[flight])
    assert np.array_equal(after, before)


def test_a_mapped_railway_bridge_without_a_deck_opens_the_path_and_gains_a_slab(clear, tmp_path):
    rail = [[20., 16., 60.], [180., 16., 60.]]
    ways = [('w1', PATH, [(100, 8), (100, 112)]),
            ('w2', dict(railway='rail', bridge='yes'), [(90, 60), (110, 60)])]
    places, before, after = clear(ways, trains=[rail], deck=False)
    assert [p[3:] for p in places] == [('w1', 'w2')]
    assert after[50:71, 100] == pytest.approx(10, abs=.05)
    assert np.array_equal(after[:, 80], before[:, 80])
    slab, = read(tmp_path/'city/paths.rc')['rata']['spans']
    assert slab['viaduct']
    assert min(x for x, _, _ in slab['points']) < 98 and max(x for x, _, _ in slab['points']) > 102


@pytest.mark.parametrize('height, bridge', [(11., 'yes'), (16., 'no')])
def test_an_at_grade_track_or_an_unmarked_bank_keeps_its_ground(clear, height, bridge):
    rail = [[20., height, 60.], [180., height, 60.]]
    ways = [('w1', PATH, [(100, 8), (100, 112)]),
            ('w2', dict(railway='rail', bridge=bridge), [(90, 60), (110, 60)])]
    places, before, after = clear(ways, trains=[rail], deck=False)
    assert not places and np.array_equal(before, after)


def test_the_existing_deck_carries_the_train_only_at_track_height(tmp_path):
    source = tmp_path/'rail.jsonl'
    source.write_text(json.dumps(['w2', dict(railway='rail', bridge='yes'), [[25497090, 6672940], [25497110, 6672940]]]))
    deck = dict(outline=[[80, 55], [120, 55], [120, 65], [80, 65]], axis=AXIS)
    paths = dict(crossings=[deck], rata=dict(lines=[dict(points=[[20., 16., 60.], [180., 16., 60.]])]))
    assert not under_decks.railway_bridges(source, paths)
    deck['axis'] = [90., 60., 1., 0., 20., 25., 25., 0.]
    assert len(under_decks.railway_bridges(source, paths)) == 1


@pytest.mark.parametrize('end, crest', [(60, 13.), (100, 10.8)])
def test_an_inferred_bridge_leaves_a_station_entrance_and_a_low_rise_alone(clear, end, crest):
    rail = [[20., 16., 60.], [180., 16., 60.]]
    ways = [('w1', PATH, [(100, 8), (100, end)]),
            ('w2', dict(railway='rail', bridge='yes'), [(90, 60), (110, 60)])]
    places, before, after = clear(ways, trains=[rail], deck=False, crest=crest)
    assert not places and np.array_equal(before, after)


@pytest.mark.parametrize('start, cleared', [(8, True), (58, False)])
def test_a_way_ending_below_a_wide_railway_needs_one_open_approach(clear, start, cleared):
    rail = [[20., 16., 60.], [180., 16., 60.]]
    ways = [('w1', PATH, [(100, start), (100, 62)]),
            ('w2', dict(railway='rail', bridge='yes'), [(90, 60), (110, 60)])]
    places, before, after = clear(ways, trains=[rail], deck=False, floor=[(58, 10.), (62, 10.)])
    assert bool(places) == cleared
    assert after[60, 100] == pytest.approx(10 if cleared else before[60, 100], abs=.05)


def test_neighbouring_railway_outlines_are_not_joined_into_another_bridge(tmp_path):
    source = tmp_path/'rail.jsonl'
    source.write_text(''.join(json.dumps([way, dict(railway='rail', bridge='yes'),
                                          [[25497090, 6673000-z], [25497110, 6673000-z]]])+'\n'
                              for way, z in [('w2', 60), ('w3', 68)]))
    decks = [dict(way=way, source='outline', members=[way], axis=[90., z, 1., 0., 20., 16., 16., 0.],
                  outline=[[90, z-2], [110, z-2], [110, z+2], [90, z+2]]) for way, z in [('w2', 60), ('w3', 68)]]
    paths = dict(crossings=decks, rata=dict(lines=[dict(points=[[20., 16., z], [180., 16., z]]) for z in [60, 68]]))
    assert not under_decks.railway_bridges(source, paths)


def test_return_flight_reaches_the_street_across_a_buried_landing(clear, tmp_path):
    ways = [('w1', PATH, [(110, 50), (100, 50)]),
            ('w2', {'highway': 'steps'}, [(100, 50), (100, 35), (97.5, 35), (97.5, 50)]),
            ('w3', PATH, [(97.5, 50), (93, 50)]),
            ('w4', {'highway': 'service'}, [(93, 30), (93, 50), (93, 70)])]
    _, before, after = clear(ways, deck=False, crest=10., floor=[(np.s_[:, :96], 17.)])
    landing, flight = read(tmp_path/'city/paths.rc')['crossings']
    assert landing['axis'][5:7] == [17, 17] and flight['axis'][5:7] == [10, 17]
    assert landing['members'] == ['w3'] and flight['members'] == ['w2']
    assert np.array_equal(before[:, 93], after[:, 93])
    assert not flight.get('onBank')
    # A raised end without a street does not establish a landing.
    clear(ways[:-1], deck=False, crest=10., floor=[(np.s_[:, :96], 17.)])
    assert not read(tmp_path/'city/paths.rc')['crossings']
    # A short path on level ground needs no slab.
    clear(ways, deck=False, crest=10.)
    assert not read(tmp_path/'city/paths.rc')['crossings']


def test_a_winding_stair_leaves_the_lower_path_open(clear, tmp_path):
    steps = dict(highway='steps', bridge='yes')
    turn = [(50, 30), (49, 31), (50, 32), (51, 31), (50, 30.2),
            (48.8, 31), (50, 32), (51, 31), (51, 29), (49, 29), (48, 31), (49, 32), (50, 33)]
    straight = [(60, 30+z/3) for z in range(10)]
    _, before, after = clear([('w1', steps, turn[::-1]), ('w2', steps, straight)], deck=False, floor=[(33, 13.7)])
    assert np.array_equal(before, after)
    stair, = read(tmp_path/'city/paths.rc')['crossings']
    assert stair['members'] == ['w1']
    assert stair['axis'][5:7] == [10, 13.7]
    assert all(not rail for _, y, _, rail in stair['rim'] if y < 10.4)
    assert any(rail for _, y, _, rail in stair['rim'] if y > 11)


def test_two_tunnel_roofs_carry_one_level_path_across_their_join():
    from scripts.under_decks import join_roofs

    def roof(key, x, low):
        return dict(way=key+'-mouth-0', members=['w1'], outline=[[x, 0], [x+4, 0], [x+4, 6], [x, 6]],
                    faces=[[24, 'w1', [3, 27, 1, 4, low, 2, 3, 27, 3]], [1, 'infill', [4, low, 2, 5, 24, 4, 3, 27, 3]]],
                    rim=[[4, low, 2, 0]], walls=[])
    a, b = roof('a', 0, 27), roof('b', 3, 26.24)
    assert join_roofs([a, b]) == 1
    assert b['faces'][0][2][4] == b['faces'][1][2][1] == b['rim'][0][1] == 27
    assert b['faces'][1][2][4] == 24
    assert join_roofs([a, b]) == 0
    assert join_roofs([a, roof('b', 3, 26.95)]) == 0


def test_a_closed_tunnel_keeps_its_roof_but_the_driveway_reaches_the_bank(clear, monkeypatch):
    monkeypatch.setattr(under_decks, 'SHUT', {'w1'})
    ways = [('w1', dict(highway='service', tunnel='yes', layer='-1'), [(100, 30), (100, 60)]),
            ('w2', dict(highway='service'), [(100, 60), (100, 95)])]
    _, before, after = clear(ways, deck=False, floor=[(slice(65, 75), 10.)])
    assert np.all(after[63:66, 100] == 10.)
    assert 10 < after[62, 100] < before[62, 100]
    assert np.array_equal(after[:62], before[:62])
    assert np.array_equal(after[:, 105:], before[:, 105:])


def test_a_centimetre_crack_in_a_slab_carries_a_foot_but_a_wider_opening_stays_open():
    # The tips of the pavement and infill disagree by one centimetre.
    def slab(width):
        a, b, c = [0, 10, 0], [width, 10, 0], [0, 10.1, 2]
        left, right, top = [-2, 10, -1], [2, 10, -1], [0, 10.2, 4]
        return dict(source='slab', meshLevels=True, faces=[
            [7, 'street', left+c+a+left+top+c+left+a+b+left+b+right],
            [6, 'infill', right+b+c+right+c+top],
        ])

    crack, opening = slab(.01), slab(.5)
    before = json.dumps(opening)
    assert under_decks.close_cracks([crack, opening]) == 1
    assert json.dumps(opening) == before
    face = np.reshape(crack['faces'][-1][-1], (3, 3))
    assert sorted(face.tolist()) == [[0, 10, 0], [0, 10.1, 2], [.01, 10, 0]]
    assert under_decks.close_cracks([crack]) == 0
