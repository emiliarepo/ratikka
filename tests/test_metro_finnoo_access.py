import json
import os
from collections import defaultdict, deque
from itertools import pairwise
from pathlib import Path

import pytest

from compiler.metro_finnoo_access import LONG_LIFT, connection, inventory


def test_local_escalator_keeps_upward_way_order_and_cannot_become_stairs():
    tags = dict(highway='steps', conveying='yes', level='0;1')
    assert connection(1563523062, [1, 2], tags)['stops'] == [(1, '0'), (2, '1')]
    del tags['conveying']
    with pytest.raises(ValueError, match='escalator'):
        connection(1563523062, [1, 2], tags)


def test_long_lift_cannot_skip_intermediate_floor():
    tags = dict(highway='elevator', level='0;-1')
    assert connection(LONG_LIFT, [3, 4], tags)['stops'] == [(3, '0'), (4, '-1')]
    with pytest.raises(ValueError, match='long lift'):
        connection(LONG_LIFT, [3, 4], dict(tags, level='0;-2'))
    with pytest.raises(ValueError, match='walk'):
        connection(1107365169, [3, 4], dict(highway='footway', level='0;-1'))


def route(plan, start, end, mode):
    graph = defaultdict(list)
    for link in plan['connections']:
        if link['mode'] not in ('walk', mode):
            continue
        for a, b in pairwise(link['stops']):
            graph[a].append(b)
            if not link['oneWay']:
                graph[b].append(a)
    queue = deque([[start]])
    seen = {start}
    while queue:
        path = queue.popleft()
        if path[-1] == end:
            return path
        for target in graph[path[-1]]:
            if target not in seen:
                seen.add(target)
                queue.append([*path, target])
    return []


def test_finnoo_offline_inventory():
    pbf = Path(os.environ.get('METRO_LOCAL', '.local')) / 'sources/extent/osm/Helsinki.osm.pbf'
    data = Path(os.environ.get('METRO_SUPPLEMENT', '/tmp/kivenlahti21.json'))
    if 'METRO_LOCAL' not in os.environ and not (pbf.exists() and data.exists()):
        pytest.skip('Requires the extent OSM PBF and Kivenlahti supplement')
    supplement = json.loads(data.read_text())
    plan = inventory(pbf, supplement)
    doors = plan['doors']
    assert doors['A']['building'] == doors['B']['building'] != doors['C']['building']
    assert doors['C']['xz'][1] < doors['A']['xz'][1] < doors['B']['xz'][1]
    assert all(len(p) == 2 for p in plan['mappedXZ'].values())
    assert plan['surveyed'] == {}
    assert plan['inferred'] == dict(changeLiftAtB=True, throughServiceAtB=None)
    assert plan['westVestibule']['inferredIslandEntryXZ'] == pytest.approx([-13044.0569, 1858.36015])
    landings = plan['landings']
    for letter, levels in [('A', '1 0 -1 -2'), ('B', '0 -1 -2'), ('C', '0 -1 -2')]:
        street = doors[letter]['stop']
        for edge in [(10132491436, '-2'), (10132491438, '-2')]:
            for mode in ('lift', 'escalator'):
                for start, end in [(street, edge), (edge, street)]:
                    path = route(plan, start, end, mode)
                    if letter == 'C' and mode == 'escalator':
                        assert not path
                        continue
                    if start == edge:
                        path.reverse()
                    assert [path[0][1], *(b[1] for a, b in pairwise(path) if a[1] != b[1])] == levels.split()
                    if mode == 'lift':
                        assert landings['commonLiftV'] in path and landings['commonLiftM'] in path
                        assert landings['cLiftLobby' if letter == 'C' else 'longLiftFoot'] in path
    station = next(s for s in supplement['stations'] if s['id'] == '2000107')
    for corner in station['platform']:
        corner[0] -= 90
    with pytest.raises(ValueError, match='western half'):
        inventory(pbf, supplement)
