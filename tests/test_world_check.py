import os

import numpy as np

from qa.world import land, probe, report, ways
from qa.world.__main__ import stamp


def row(x, kind='footway closed by wall', severity='severe', seen=1., group='get through'):
    return dict(group=group, kind=kind, severity=severity, x=x, z=0., y=0., size=1., unit='', what='w1', seen=seen)


def test_the_table_keeps_what_got_worse_apart_from_what_got_better():
    old = [row(0), row(100), row(200, 'footway closed by water')]
    new = [row(3), row(300), row(400), row(500), row(600, seen=.05)]
    assert report.table(new, old) == [('get through', 'severe', 3, 5, 3, 4, 3, 2)]
    assert report.worse(new, old) == {'footway closed by wall': (2, 4)}
    assert report.worse(old, old) == {}


def test_a_fault_is_the_same_only_with_the_same_kind_nearby():
    assert report.unmatched([row(5)], [row(0)]) == []
    assert len(report.unmatched([row(5)], [row(0, 'footway closed by water')])) == 1
    assert len(report.unmatched([row(50)], [row(0)])) == 1


def test_faults_of_a_new_line_are_kept_apart():
    line = lambda x: [(x, z) for z in range(-200, 201, 10)]
    old = report.Players({'tram': line(0), 'train': [], 'metro': [], 'stop': [(0, 0)], 'walk': []})
    tram, train = row(5, 'wall in the way of a tram', group='vehicle clearance'), row(5, 'wall in the way of a train', group='vehicle clearance')
    far, unseen, away = row(500), row(500, seen=.05), row(900, seen=.05)
    both, added = report.parts([tram, train, far, unseen, away], old, {(0, 0), (2, 0)})
    assert both == [tram, unseen] and added == [train, far, away]
    assert report.blocking(added) == [train]


def test_something_on_the_tracks_counts_whatever_the_other_city_has():
    lies = lambda kind, **more: row(5, kind, group='vehicle clearance', **more)
    ground, house, bridge = (lies(f'{what} in the way of a {mode}') for what, mode in (('ground', 'metro'), ('house', 'train'), ('bridge', 'tram')))
    others = [lies('ground in the way of a lorry'), lies('station in the way of a train'), lies('light in the way of a metro', severity='medium'), row(5)]
    assert report.covered([ground, *others, house, bridge]) == [ground, house, bridge]


def test_one_obstacle_along_a_track_is_one_finding():
    rows = [dict(mode='tram', line='13', what='wall 0_0/1', size=.1*n, at=[2.*n, 0., 0.]) for n in range(8)]
    found = list(probe.cleared([*rows, dict(rows[0], what='zebra n1')]))
    assert [(f['kind'], f['size'], f['length']) for f in found] == [('wall in the way of a tram', .7, 16)]


def test_a_tile_that_does_not_open_is_named_once():
    ends = [{'broken': [['-2_3', 'Bad RC edge run']]}, {'broken': [['-2_3', 'Bad RC edge run']]}]
    assert [(f['x'], f['z'], f['what']) for f in probe.unreadable(ends)] == [(-288., 672., '-2_3: Bad RC edge run')]


def test_cellars_are_left_out_and_long_ways_are_cut():
    assert ways.under({'tunnel': 'building_passage'}) == 'passage'
    assert ways.under({'tunnel': 'yes'}) == 'underpass'
    assert ways.under({'layer': '-1'}) == 'cellar'
    assert ways.under({'bridge': 'yes', 'layer': '1'}) is None
    line = np.column_stack((np.arange(0, 1001, 50), np.full(21, 5))).ravel().tolist()
    cut = ways.pieces([['w1', 'road', None, 0, 3., '', line]], {(i, 0) for i in range(6)})
    assert len(cut) == 3 and sorted((c[4][0], c[5]) for c in cut) == [(0, 1), (400, 0), (800, 2)]
    assert ways.pieces([['w1', 'road', None, 0, 3., '', line]], {(9, 9)}) == []


def test_every_end_of_a_bridge_is_a_walk_of_its_own():
    way = lambda ident, bridge, *p: [ident, 'footway', None, bridge, 1., '', [v for q in p for v in q]]
    rows = [way('w1', 1, (20., 5.), (40., 5.)), way('w2', 0, (40., 5.), (41., 5.)), way('w3', 0, (0., 5.), (20., 5.)),
            way('w4', 1, (41., 5.), (60., 5.)), way('w5', 0, (0., 5.), (0., 50.))]
    found = {j[0]: j[1:] for j in ways.joints(rows, {(0, 0)})}
    assert set(found) == {'w1 to w3 at 20.0, 5.0', 'w1 to w2 at 40.0, 5.0', 'w4 to w2 at 41.0, 5.0'}
    assert found['w1 to w3 at 20.0, 5.0'] == [[25., 5., 20., 5., 12., 5.], 0]
    assert ways.joints(rows, {(1, 0)}) == []


def test_a_bridge_end_that_closes_is_named_even_when_another_opens():
    end = lambda what, x=0: dict(row(x, 'end of a bridge closed by step in the ground', 'medium'), what=what, joint=[x, 0.])
    old, new = [end('a'), end('b')], [end('a'), end('c'), end('d', 900)]
    assert [r['what'] for r in report.shut(new, old, {(0, 0)})] == ['c']


def flat(level=5., paint=7):
    return np.full((193, 193), level), np.full((192, 192), paint, 'u1')


def test_water_above_its_shore_is_a_fault_and_a_bank_above_it_is_not():
    h, g = flat()
    g[60:120, 60:120] = 255
    h[60:121, 60:121] = 4.4
    assert list(land.wet(h, g, 0, 0)) == []
    h[60:121, 60:121] = 7
    assert {r['kind'] for r in land.wet(h, g, 0, 0)} == {'water stands above its shore'}


def test_a_railing_with_teeth_is_found_and_a_corner_is_not():
    def wall(points):
        return {'retaining': [['stone', [v for x, z in points for v in (x, z, 0., 2.)], 1]]}
    assert list(land.jagged(wall([(0, 0), (10, 0), (10, 10), (20, 10)]))) == []
    teeth = [(n, n % 2) for n in range(8)]
    assert [r['kind'] for r in land.jagged(wall(teeth))] == ['jagged railing']


def test_a_house_on_a_slope_is_not_buried():
    h, _ = flat()
    house = dict(id='b1', kind='house', rings=[[[[10, 10], [20, 10], [20, 20], [10, 20], [10, 10]]]], base=3., top=15.)
    assert list(land.buried({'buildings': [house]}, h, 0, 0)) == []
    assert [r['severity'] for r in land.buried({'buildings': [dict(house, base=-6., top=6.)]}, h, 0, 0)] == ['severe']


def test_the_survey_distribution_counts_all_ground():
    assert land.spread(np.array([50, 25, 0, 0, 0, 0, 25]))['within 0.25 m'] == 75


def test_rails_up_a_bank_are_found():
    rails = lambda grade: {'rails': [['w1', [[float(n), grade*max(0, n-10), 0., 1., 0.] for n in range(20)]]]}
    assert list(land.climbing(rails(.06))) == []
    assert [r['severity'] for r in land.climbing(rails(.5))] == ['severe']


def test_a_city_that_is_written_during_a_run_is_noticed(tmp_path):
    (tmp_path/'tiles').mkdir()
    tile = tmp_path/'tiles/0_0.rc'
    tile.write_bytes(b'a')
    before = stamp(tmp_path)
    assert stamp(tmp_path) == before
    os.utime(tile, ns=(1, 1))
    assert stamp(tmp_path) != before


def test_the_mouth_of_an_underpass_starts_on_the_way_that_leads_in():
    def way(ident, below, *p, bridge=0):
        return [ident, 'road', below, bridge, 3., '', [float(v) for v in p]]
    rows = [way('in', None, -50, 0, 0, 0), way('aside', None, 0, 0, 0, 40), way('under', 'underpass', 0, 0, 90, 0)]
    (ident, kind, _, _, line, _, mouth), = ways.mouths(rows, {(0, 0)})
    assert (ident, kind, line, mouth) == ('under', 'road', [-8, 0, 0, 0, 6, 0], 8)
    assert ways.mouths(rows, {(5, 5)}) == []
    assert ways.mouths(rows[2:], {(0, 0)}) == []
    found = list(probe.walked([dict(way='under', kind='road', why='wall', size=1, at=[0, 0, 0], mouth=True)], {'under': 'underpass'}))
    assert [(r['kind'], r['severity']) for r in found] == [('road into an underpass closed by wall', 'severe')]
