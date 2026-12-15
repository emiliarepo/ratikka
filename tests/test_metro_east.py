"""Read back the opt-in six-stop pack and compare it with the pinned through service."""
from base64 import b64decode
from collections import Counter
import gzip
import hashlib
import json
from math import ceil

import numpy as np
import pytest
from shapely import LineString, Polygon

from compiler.metro import EAST_OUTPUT, EXTENDED_OUTPUT, ROOT, compile_metro, validate


@pytest.fixture(scope='module')
def east():
    if not EAST_OUTPUT.exists():
        pytest.skip('Run python -m compiler.metro --east')
    data = json.loads(gzip.decompress(EAST_OUTPUT.read_bytes()))
    validate(data)
    return data


def test_rebuild_east(east):
    assert compile_metro(east=True) == EAST_OUTPUT.read_bytes()


def test_preserve_through_trips(east):
    if not EXTENDED_OUTPUT.exists():
        pytest.skip('Run python -m compiler.metro --extended')
    payload = EXTENDED_OUTPUT.read_bytes()
    assert hashlib.sha256(payload).hexdigest() == '8ec6f2047d46a87a87108c605c9403f5e4c989bf1b8c937c03b9c58cdbc34268'
    five = json.loads(gzip.decompress(payload))
    for i, direction in enumerate(east['directions']):
        section = slice(1, None) if i else slice(None, -1)
        previous = five['directions'][i]
        assert len(direction['trips']) == 1919
        intervals = Counter()
        for full, old in zip(direction['trips'], previous['trips'], strict=True):
            times = full['departures']
            assert dict(full, departures=times[section], arrivals=full['arrivals'][section]) == old
            intervals[times[1]-times[0] if i else times[-1]-times[-2]] += 1
        assert intervals == ({60: 1258, 120: 661}, {60: 503, 120: 1416})[i]


def test_sornainen_berths(east):
    station = east['stations'][-1]
    assert (station['id'], station['fi'], station['sv']) == ('1000106', 'Sörnäinen', 'Sörnäs')
    island = Polygon([(x, z) for x, _, z in station['platform']])
    for i, direction in enumerate(east['directions']):
        stops = direction['stops']
        call = stops[0 if i else -1]
        assert (call['code'], call['stopId']) == (('H0025', '1121601'), ('H0024', '1121602'))[i]
        start, end = stops[:2] if i else stops[-2:]
        limits = direction['limits']
        assert [v for s, v in limits if s <= start['s']][-1] == 70
        assert not any(start['s'] < s < end['s'] for s, _ in limits)
        speed = 70/3.6
        assert ceil((end['s']-start['s'])/speed + speed/1.2) + 12 == 76
        rail = LineString([(x, z) for _, x, _, z in direction['points']])
        for offset in east['train']['doors']:
            for jamb in (-.65, .65):
                centre = rail.interpolate(call['s']+offset+jamb)
                assert island.distance(centre) == pytest.approx(1.68, abs=.01)


def test_portals_and_cover(east):
    tiles = {}

    def tile_at(x, z):
        i, u = divmod(round(x), 192)
        k, v = divmod(round(z), 192)
        if (i, k) not in tiles:
            with gzip.open(ROOT/f'web/city/tiles/{i}_{k}.rc') as file:
                tile = json.load(file)
            heights = np.frombuffer(b64decode(tile['h']), dtype='<i2').reshape(193, 193)
            blocked = np.unpackbits(np.frombuffer(b64decode(tile['blocked']), dtype='u1'), bitorder='little')
            tiles[i, k] = heights, blocked
        heights, blocked = tiles[i, k]
        return heights[v, u]/100, blocked[v*193+u]

    station = east['stations'][-1]
    assert [entry['label'] for entry in station['entrances']] == list('ABCDE')
    for entry in station['entrances']:
        x, z = entry['x'], entry['z']
        assert tile_at(x, z) == (entry['y'], 0)
        assert entry['landing'] == [761.59, -6, -1919.779]
        for dx, dz in ((1, 0), (-1, 0), (0, 1), (0, -1)):
            assert not tile_at(x+dx, z+dz)[1]
    for direction in east['directions']:
        for _, x, rail, z in direction['points']:
            assert tile_at(x, z)[0]-rail > 20
