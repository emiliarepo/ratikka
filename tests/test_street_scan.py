import json
import sys

import numpy as np
import pytest

pytest.importorskip('scipy')
from qa.street_scan.__main__ import Doors, Source, gathered, lines, main, robbed
from qa.street_scan.compare import blocked, compared, listed, moved


def way(points, below=None):
    return ['w1', 'footway', below, 0, 1., '', [v for p in points for v in p]]


def test_ways_lose_small_bends_and_stay_near_the_tiles():
    straight = way([(10, 10), (20, 10.05), (30, 10)])
    assert lines([straight], {(0, 0)}) == [['w1', 0, [10., 10., 30., 10.]]]
    assert lines([straight], {(5, 5)}) == []
    assert lines([way([(10, 10), (30, 10)], 'underpass')], {(0, 0)}) == []
    # A long way is only followed to the first place outside.
    long = way([(100, 10), (150, 40), (250, 10), (450, 90), (700, 10)])
    assert lines([long], {(0, 0)}) == [['w1', 0, [100., 10., 150., 40., 250., 10.]]]


def test_views_of_one_place_become_one_finding():
    hit = lambda x, pixels, fault='gap under a house', material=7: dict(
        t='hit', fault=fault, pixels=pixels, distance=5, size=1, at=[x, 2, 0], eye=[0, 1.6, 0], way='w1', material=material)
    found = gathered([hit(5.9, 20), hit(6.1, 90), hit(40, 30), hit(80, 3)])
    assert [(f['x'], f['pixels'], f['views']) for f in found] == [(6.1, 90, 2), (40, 30, 1)]
    # Rock and lawn may be steep.
    assert gathered([hit(0, 50, 'spike of ground', 4)]) == []
    assert len(gathered([hit(0, 50, 'spike of ground')])) == 1


def test_a_way_may_lead_into_a_house_at_its_end_or_through_a_passage():
    street, passage = way([(0, 0), (50, 0)]), way([(20, -5), (20, 5)], 'passage')
    passage[0] = 'w2'
    doors = Doors([street, passage])
    hit = lambda x: dict(t='hit', fault='house across', pixels=50, distance=2, size=1, at=[x, 1, 0], eye=[0, 1.6, 0], way='w1', material=7)
    assert [f['x'] for f in gathered([hit(48), hit(21), hit(35)], doors)] == [35]


def test_only_a_new_place_is_new():
    find = lambda x, kind='wall across': dict(kind=kind, x=x, y=1, z=5)
    old = dict(cells=[[0, 0]], findings=[find(10), find(60), find(100, 'house across')])
    new = dict(cells=[[0, 0], [1, 0]], findings=[find(14), find(100), find(100, 'house across'), find(250)])
    table, fresh = compared(new, old)
    assert fresh == [find(100)]
    assert '| wall across | 2 | 2 | 1 | 1 |' in table
    assert '| house across | 1 | 1 | 0 | 0 |' in table


def test_a_way_that_moved_up_or_down_is_listed_once():
    places = lambda *heights: np.array([(10*n, 5, y, 0, .2, 10*n, 5) for n, y in enumerate(heights)], 'f4')
    city = lambda way, *heights: dict(ways=[way], places=places(*heights))
    old = city('w1', 2, 2, 2, 2, 2, 2, np.nan)
    assert moved(city('w1', 2, 2.9, 2, 2, 1.1, 2, 9), old) == []
    found = moved(city('w1', 2, 5, 4, 2, 2, .5, 9), old)
    assert [(f['kind'], f['x'], f['size'], f['what']) for f in found] == [('way raised', 10, 3, 'w1'), ('way lowered', 50, -1.5, 'w1')]
    assert found[0]['eye'][0] in (0, 20)
    # A way of the same place with another number is another way.
    assert moved(city('w2', 5, 5), old) == []
    empty = dict(cells=[[0, 0]], findings=[])
    table, fresh = compared(empty, empty, found)
    assert '1 places with a way raised over 1 m' in table and fresh == found


def test_ways_that_were_free_and_are_blocked_come_first_and_from_the_line():
    def city(near, far):
        rows = [(10*n, 5, 2, 0, step, 10*n+4, 5) for n, step in enumerate(near)]+[(10*n, 90, 2, 1, step, 10*n+4, 90) for n, step in enumerate(far)]
        return dict(ways=['w1', 'w2'], kinds=['footway', 'steps'], places=np.array(rows, 'f4'), line=np.array([(10*n, 0) for n in range(6)]), stops=np.array([(0, 0)]), names=['Tori'])
    live, middle = city([.2, .2, .2, .2, .2], [.2, 1.8, .2]), city([.2, 3, .2, .2, .2], [.2, 1.9, .2])
    shut, opened = blocked([live, middle, city([.2, .2, .2, .2, 2], [.2, 4, .2])])
    # The stairs had a high step before. What came with the city in between is free again.
    assert [(f['what'], f['x'], f['line'], f['stop']) for f in shut] == [('w1', 44, 6, ['Tori', 44])]
    assert np.allclose(shut[0]['steps'], [.2, .2, 2])
    assert [(f['what'], f['x']) for f in opened] == [('w1', 14)]
    assert listed(opened) == '  0.2 > 3.0 > 0.2 m, footway w1 at 14.0, 5.0, 6 m from a line, 15 m from Tori'
    # Where nobody can stand, as in a house, there is no height to look from.
    lost = city([.2, .2, .2, .2, 2], [.2, .2, .2])
    lost['places'][3, 2] = np.nan
    assert blocked([live, lost])[0][0]['eye'] == [40, 3.6, 5]
    # A way with a single place is seen from beside it.
    one = dict(live, places=live['places'][:1])
    assert blocked([one, dict(one, places=one['places']+np.array([0, 0, 0, 0, 3, 0, 0], 'f4'))])[0][0]['eye'] == [0, 3.6, 5]
    # A way that the first city does not have, and a step that hardly grew.
    assert blocked([dict(live, ways=['w8', 'w9']), middle]) == ([], [])
    assert blocked([city([.9]*5, [.2]*3), city([1.2]*5, [.2]*3)]) == ([], [])


def test_the_map_source_decides_what_is_a_fault():
    track = lambda i, z, **tags: (i, dict(railway='light_rail', **tags), np.array([(0, z), (100, z)], float))
    source = Source([track('w1', 0, tunnel='yes', layer='-1'), track('w2', 50), track('w3', 90, bridge='yes')])
    earth = lambda z: dict(t='track', track='15-0', size=9, at=[40, 5, z], eye=[40, 6, z+8])
    # A hill belongs over a tunnel. Where the source has no track, nobody can tell.
    assert [f['z'] for f in source.buried([earth(1), earth(51), earth(200)])] == [51]
    assert source.note('w9', 40, 2) == 'over a mapped tunnel'
    assert source.note('w9', 40, 88) == 'below a mapped bridge'
    assert source.note('w2', 40, 50).startswith('neither')


def test_a_house_without_its_walls_comes_with_the_area():
    house = lambda name, area: dict(t='house', house=name, triangles=2, area=area, at=[1, 2, 3], eye=[13, 1.6, 3])
    assert [(f['what'], f['size']) for f in robbed([house('b1', 3), house('b2', 90.5)])] == [('b2', 90.5), ('b1', 3)]
    assert gathered([house('b1', 3)]) == []


def test_the_highest_step_of_a_place_comes_first():
    step = lambda x, size: dict(t='hit', fault='step in the way', pixels=0, distance=5, size=size, at=[x, 2, 0], eye=[0, 1.6, 0], way='w1')
    assert [(f['x'], f['size'], f['views']) for f in gathered([step(0, 1.2), step(3, 4), step(50, 2)])] == [(3, 4, 2), (50, 2, 1)]


def test_a_new_low_deck_is_reported_even_where_the_path_already_had_a_step():
    step = dict(t='hit', fault='step in the way', pixels=0, distance=1, size=1.28,
                at=[10, 48, 20], eye=[11, 49.6, 20], way='w1')
    low = dict(step, fault='low headroom', size=.7)
    nearby = dict(low, at=[7, 48, 20])
    before = dict(cells=[[0, 0]], findings=gathered([step, nearby]))
    after = dict(before, findings=gathered([dict(step, size=1.51), nearby, low, low]))
    assert [f['kind'] for f in compared(after, before)[1]] == ['low headroom']
    assert compared(before, after)[1] == []


def test_a_saved_report_stands_in_for_its_city(tmp_path, monkeypatch, capsys):
    def saved(name, findings):
        file = tmp_path/f'{name}.json'
        file.write_text(json.dumps(dict(cost={}, cells=[[0, 0]], findings=findings)))
        np.savez_compressed(file.with_suffix('.npz'), ways=np.array(['w1']), kinds=np.array(['footway']), places=np.zeros((0, 7), 'f4'),
                            line=np.zeros((1, 2)), stops=np.zeros((1, 2)), names=np.array(['A']))
        return str(file)
    spike = dict(kind='spike of ground', x=1., y=0., z=1., size=1., pixels=90, distance=3., eye=[0, 0, 0], what='w1', views=1)
    (tmp_path/'map.jsonl').write_text('')
    new, old = saved('new', [spike]), saved('old', [])

    def scan(*args):
        monkeypatch.setattr(sys, 'argv', ['qa.street_scan', *args, '--map', str(tmp_path/'map.jsonl')])
        return main()
    assert scan(new) == 0
    assert 'spike of ground: 1' in capsys.readouterr().out
    assert scan(new, '--against', old, '--strict') == 1
    assert scan(old, '--against', new, '--strict') == 0
