import pytest

pytest.importorskip('scipy')
from qa.street_scan.__main__ import Doors, compared, gathered, lines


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
        fault=fault, pixels=pixels, distance=5, size=1, at=[x, 2, 0], eye=[0, 1.6, 0], way='w1', material=material)
    found = gathered([hit(5.9, 20), hit(6.1, 90), hit(40, 30), hit(80, 3)])
    assert [(f['x'], f['pixels'], f['views']) for f in found] == [(6.1, 90, 2), (40, 30, 1)]
    # Rock and lawn may be steep.
    assert gathered([hit(0, 50, 'spike of ground', 4)]) == []
    assert len(gathered([hit(0, 50, 'spike of ground')])) == 1


def test_a_way_may_lead_into_a_house_at_its_end_or_through_a_passage():
    street, passage = way([(0, 0), (50, 0)]), way([(20, -5), (20, 5)], 'passage')
    passage[0] = 'w2'
    doors = Doors([street, passage])
    hit = lambda x: dict(fault='house across', pixels=50, distance=2, size=1, at=[x, 1, 0], eye=[0, 1.6, 0], way='w1', material=7)
    assert [f['x'] for f in gathered([hit(48), hit(21), hit(35)], doors)] == [35]


def test_only_a_new_place_is_new():
    find = lambda x, kind='wall across': dict(kind=kind, x=x, y=1, z=5)
    old = dict(cells=[[0, 0]], findings=[find(10), find(60), find(100, 'house across')])
    new = dict(cells=[[0, 0], [1, 0]], findings=[find(14), find(100), find(100, 'house across'), find(250)])
    table, fresh = compared(new, old)
    assert fresh == [find(100)]
    assert '| wall across | 2 | 2 | 1 | 1 |' in table
    assert '| house across | 1 | 1 | 0 | 0 |' in table
