import pytest

pytest.importorskip('scipy')
from qa.street_scan.__main__ import gathered, lines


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
