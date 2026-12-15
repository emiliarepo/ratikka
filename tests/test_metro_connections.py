"""Access traces for the pinned Helsinki metro."""
import gzip
import json

import numpy as np
import pytest

from compiler.metro_connections import PBF, ROOT, connections, local, read_ways, trace

PACK = ROOT/'web/city/metro.rc'
WEST = ROOT/'.local/metro-koivusaari/metro.rc'


def test_frame_extends_past_the_platform_and_keeps_side():
    deck = np.array([[0, 4], [100, 6], [100, -6], [0, -4]])
    assert local(deck, [-12, -3]) == [-12, -3]
    assert local(deck, [110, 2]) == [110, 2]


def test_walk_backwards_to_shared_junction():
    ways = {11: ([1, 2, 3, 4], {'incline': 'up'}), 12: ([1, 5], {})}
    xy = {i: [i, 0] for i in range(1, 6)}
    a, b = trace(3, [(11, 1), (12, 5)], ways, xy, {1: {}, 5: {}})
    assert a['points'] == [[3, 0], [2, 0], [1, 0]]
    assert a['reversed'] and a['tags']['incline'] == 'up'
    assert b['points'] == [[1, 0], [5, 0]]


@pytest.fixture(scope='module')
def inventory():
    if not PBF.exists():
        pytest.skip('Requires the pinned Helsinki extract')
    return read_ways()


def routes(pack, inventory):
    if not pack.exists():
        pytest.skip(f'Missing {pack}')
    with gzip.open(pack) as f:
        stations = json.load(f)['stations']
    result = {}
    for route in connections(stations, inventory):
        segments = route['segments']
        assert route['entranceTags']['railway'] == 'subway_entrance'
        for a, b in zip(segments, segments[1:]):
            assert a['points'][-1] == b['points'][0]
        assert route['edgeDistance'] >= 2.45
        result[route['entranceId'], route['deck']] = route
    return result


def test_banks_and_direction_specific_doors(inventory):
    r = routes(PACK, inventory)
    if ('n733672112', 0) not in r:
        pytest.skip('Requires the Kulosaari extension')
    assert len(r) >= 20
    assert r['n2399857026', 0]['axis'] == r['n4734044267', 0]['axis']
    assert r['n14258325022', 0]['axis'][1][0] < 0
    assert r['n256267084', 0]['axis'][1][0] > 120
    assert r['n12045265841', 0]['segments'][0]['endTags']['highway'] == 'elevator'
    assert r['n189415882', 0]['segments'][-1]['tags']['construction'] == 'steps'
    for door in ('n1110673069', 'n1721173720'):
        for i, node in enumerate([12618371533, 12618371547]):
            assert r[door, i]['segments'][-1]['endNode'] == node
            assert len(r[door, i]['axis']) == 4
        assert r[door, 0]['landing'][2] > r[door, 1]['landing'][2] + 11


def test_west_keeps_the_eight_station_routes(inventory):
    west = routes(WEST, inventory)
    assert len(west) == 23
    assert routes(PACK, inventory).items() <= west.items()
    assert west['n4169114696', 0]['axis'][0][0] < 0
    assert west['n4709018766', 0]['axis'][0][0] > 96
