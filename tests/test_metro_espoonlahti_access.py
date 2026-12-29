import json
import os
from collections import defaultdict
from itertools import pairwise
from pathlib import Path

import pytest

from compiler.metro_espoonlahti_access import connection, inventory


def test_local_escalator_descends_only_to_hall():
    tags = dict(highway='steps', conveying='yes', level='1;0')
    assert connection(1, [12, 13], tags)['stops'] == [(12, '2'), (13, '1')]
    with pytest.raises(ValueError, match='landings'):
        connection(1, [12, 13], dict(tags, level='1;1'))


def reachable(links, start, vertical):
    graph = defaultdict(set)
    for link in links:
        if link['mode'] != 'walk' and link.get('node', link.get('way')) not in vertical:
            continue
        for a, b in pairwise(link['stops']):
            graph[a].add(b)
            if not link['oneWay']:
                graph[b].add(a)
    seen, pending = {start}, [start]
    while pending:
        for stop in graph[pending.pop()] - seen:
            seen.add(stop)
            pending.append(stop)
    return seen


def test_espoonlahti_offline_inventory():
    pbf = Path(os.environ.get('METRO_LOCAL', '.local')) / 'sources/extent/osm/Helsinki.osm.pbf'
    data = Path(os.environ.get('METRO_SUPPLEMENT', '/tmp/kivenlahti21.json'))
    if 'METRO_LOCAL' not in os.environ and not (pbf.exists() and data.exists()):
        pytest.skip('Requires the extent OSM PBF and Kivenlahti supplement')
    plan = inventory(pbf, json.loads(data.read_text()))
    doors = {key: door['stop'] for key, door in plan['doors'].items()}
    assert set(doors) == set('ABCDE')
    links = plan['connections']
    hall = reachable(links, doors['B'], set())
    assert doors['D'] in hall and (9624162313, '1') in hall
    assert doors['E'] == (10595932733, '1') and doors['E'] in hall
    assert (10595932734, '1') in hall and (10595932734, '1') not in doors.values()
    assert doors['A'] not in hall and doors['C'] not in hall
    assert all(floor == '1' for _, floor in hall)
    for street, upper, local, bank, sides in [
        ('B', 'A', [1052020193], [10173426027, 10173426038, *range(1112007771, 1112007774)],
         {(10173426046, 'M'), (10173426042, 'M')}),
        ('D', 'C', [10183443696, *range(1113045316, 1113045319)],
         [10183460317, 10183460322, *range(1113045326, 1113045329)],
         {(10173426045, 'M'), (10173426047, 'M')}),
    ]:
        for ride in bank:
            assert sides <= reachable(links, doors[street], {ride})
            assert sides.isdisjoint(reachable(links, doors[upper], {ride}))
            for transfer in local:
                available = {ride, transfer}
                assert sides <= reachable(links, doors[upper], available)
                for side in sides:
                    assert doors[upper] in reachable(links, side, available)
