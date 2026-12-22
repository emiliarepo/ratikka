import json
import os
from pathlib import Path

import pytest

from qa.metro_west_access import BANKS, endpoints, inventory, trace


def test_endpoint_pairs_opposite_boarding_edges():
    assert endpoints([[0, -20, 2], [6, -20, -1], [4, -20, -5], [-2, -20, -2]]) == {
        'west': [-1, -20, 0], 'east': [5, -20, -3]}


def test_shared_node_cannot_change_level_or_replace_missing_landing():
    lower, upper, (lift, _) = BANKS['URH west']
    graph = {(lift, lower): [(1, 10)], (lift, upper): [(2, 11)], (2, lower): [(3, 12)]}
    assert trace(graph, lift, ['URH west'], 2) == [f'n{lift}', 'w11']
    assert trace(graph, lift, ['URH west'], 3) is None
    del graph[lift, lower]
    assert trace(graph, lift, ['URH west'], 2) is None


def test_pinned_access():
    local = Path(os.environ.get('METRO_LOCAL', '.local'))
    supplement = Path(os.environ.get('METRO_SUPPLEMENT', '/tmp/matinkyla21.json'))
    pbf = local/'sources/extent/osm/Helsinki.osm.pbf'
    if 'METRO_LOCAL' not in os.environ and not (pbf.exists() and supplement.exists()):
        pytest.skip('See docs/metro-stations-west.md for the two local inputs')
    report = inventory(pbf, json.loads(supplement.read_text()))
    routes = {(r['station'], r['exit']): r for r in report['routes']}
    expected = {'2000106': [4104714521, 4104714522, 4104715568, 7896284964, 7883434396],
                '2000105': [4104677175, 10737974268, 5922413734],
                '2000104': [4104506147, 3995242872, 7249487158]}
    assert len(routes) == len(report['routes']) == 11
    for station, doors in expected.items():
        for ref, node in zip('ABCDE', doors):
            route = routes[station, ref]
            assert route['door'] == node
            paths = route['indoorPaths']
            assert len(paths) == 2 and all(paths.values())
            end = route['end']
            x, _, z = report['endpoints'][station][end]
            other = report['endpoints'][station]['east' if end == 'west' else 'west']
            for start, path in paths.items():
                lx, lz = report['nodes'][start]['xz']
                assert (lx-x)**2 + (lz-z)**2 < (lx-other[0])**2 + (lz-other[2])**2
                assert path[0] == f'n{start}'
                assert int(path[-1][1:]) in report['nodes'][node]['ways']
    assert routes['2000106', 'C']['end'] == 'east'
    assert routes['2000106', 'B']['hslLevels'][-1] == '1'
    assert routes['2000105', 'B']['hslLevels'] == ['-3', '-1']
    assert any(r['hslLevels'] == ['-3', '-2', '-1'] for r in report['alternatives'])
    assert 'Arvio' in report['nodes'][7249487158]['tags']['note']
    assert all('n13882641604' in p for p in routes['2000104', 'C']['indoorPaths'].values())
