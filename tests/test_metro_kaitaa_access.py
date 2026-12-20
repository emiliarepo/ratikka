import json
import os
from collections import defaultdict
from itertools import pairwise
from pathlib import Path

import pytest

from compiler.metro_kaitaa_access import BANK, DOOR, LIFTS, connection, inventory


def test_bank_requires_conveying_and_two_landings():
    tags = dict(highway='steps', conveying='yes')
    assert connection(BANK[0], [1, 2], tags)['stops'] == [(1, '1'), (2, 'M')]
    with pytest.raises(ValueError):
        connection(BANK[0], [1, 2, 3], tags)
    with pytest.raises(ValueError, match='escalator'):
        connection(BANK[0], [1, 2], dict(highway='steps'))


def reachable(links, start, vertical):
    graph = defaultdict(set)
    for link in links:
        if link['mode'] != 'walk' and link.get('node', link.get('way')) != vertical:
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


def test_kaitaa_offline_inventory():
    pbf = Path(os.environ.get('METRO_LOCAL', '.local')) / 'sources/extent/osm/Helsinki.osm.pbf'
    data = Path(os.environ.get('METRO_SUPPLEMENT', '/tmp/kivenlahti21.json'))
    if 'METRO_LOCAL' not in os.environ and not (pbf.exists() and data.exists()):
        pytest.skip('Requires the extent OSM PBF and Kivenlahti supplement')
    plan = inventory(pbf, json.loads(data.read_text()))
    assert set(plan['doors']) == {'A'}
    door = plan['doors']['A']['stop']
    assert door == (DOOR, '1')
    links = plan['connections']
    sides = {(10130123176, 'M'), (10130123175, 'M')}
    assert sides.isdisjoint(reachable(links, door, None))
    for vertical in (*LIFTS, *BANK):
        assert sides <= reachable(links, door, vertical)
        for side in sides:
            assert door in reachable(links, side, vertical)
    x, z = plan['eastVestibule']['inferredIslandEntryXZ']
    for ref in LIFTS:
        lx, lz = plan['mappedXZ'][ref]
        assert x < lx and lz < z
