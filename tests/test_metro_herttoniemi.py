"""Reproduce the Herttoniemi obstructions against the northern city."""
import pytest
import shapely as sh

from qa.metro_herttoniemi import CACHE, ROOT, intervals, survey


def test_opening_splits_floor():
    axis = sh.LineString([(0, 0), (12, 0)])
    slab = sh.box(1, -3, 10, 3)
    opening = sh.box(3, -2, 7, 2)
    assert intervals(axis, slab) == [[1, 10]]
    assert intervals(axis, slab-opening) == [[1, 3], [7, 10]]
    assert intervals(axis, sh.box(3, 3, 7, 7)) == []


@pytest.fixture(scope='module')
def audit():
    if not (CACHE/'osm/Helsinki.osm.pbf').exists() or not (ROOT/'web/city/tiles/23_-14.rc').exists():
        pytest.skip('Requires the pinned Helsinki extract and northern city')
    return survey()


def test_portal_floors(audit):
    for direction, start in [('E', .35), ('W', .41)]:
        data = audit[direction]
        floors = data['floors']
        assert floors['b740114']['spans'][0][0] == start
        assert floors['b740114']['railMax'] == 2.52
        assert floors['b743328']['railMax'] == 1.36
        assert floors['b743764']['railMax'] == 1.75
        assert data['outside'][0][2] > 6.5
        assert data['mouths'][0][2] > 8


def test_underpasses_and_access(audit):
    for direction, bridge in [('E', 17434669), ('W', 35707582)]:
        data = audit[direction]
        (start, end), = data['bridges'][bridge]['deck']
        for way in (30528579, 351524040):
            crossing = data['crossings'][way]
            assert crossing['rail'] == bridge
            assert start < crossing['at'] < end
    assert 1444113089 in audit['W']['crossings']
    assert 1444113089 not in audit['E']['crossings']
    assert sorted(e['clear']['label'] for e in audit['entrances'].values()) == list('ABCC')
    assert len(audit['links']) == 8
    assert all(link['joined'] and link['platformGap'] == 0 for link in audit['links'])
