"""CPU checks for the pinned full-length X54 service. No ground or city build."""
import hashlib

import numpy as np
import pytest
from shapely import LineString, Point

from compiler.geo import CACHE, compact
from compiler.jokeri import load


@pytest.fixture(scope='module')
def profile():
    for path in ('osm/Helsinki.osm.pbf', 'rails/network.json', 'rails/routes.json', 'hsl/schedule.json'):
        if not (CACHE/path).exists():
            pytest.skip(f'Needs {path}')
    return load()


def test_source_and_calls(profile):
    assert set(profile.routes) == set(profile.schedule) == {'15-1', '15-0'}
    assert profile.week == '2026-12-14'
    east, west = profile.routes['15-1'], profile.routes['15-0']
    assert [s['name'] for s in east.stops] == [s['name'] for s in reversed(west.stops)]
    for route, start, end, count, digest in (
        (east, 'E0776', 'H0710', 926, '50895843464a2f5f49004d561718ec3dd42f0cac8ff657a7a7d7ada7ba7ae2a3'),
        (west, 'H0711', 'E0777', 914, '08c43c1d939a70f309b91fb0da84779da0aadea4a5de014de60106719b1a7660'),
    ):
        trips = profile.schedule[route.key]
        assert hashlib.sha256(compact([route.props, trips])).hexdigest() == digest
        assert len(trips) == count
        assert len(route.stops) == 34
        assert (route.stops[0]['code'], route.stops[-1]['code']) == (start, end)
        assert np.all(np.diff([s['s'] for s in route.stops]) > 0)
        assert all(len(t['arrivals']) == len(t['departures']) == 34 for t in trips)
    assert max(t['arrivals'][-1] for t in profile.schedule['15-1']) == 95280


def test_edges_and_extent(profile):
    assert profile.bounds == pytest.approx((-7703.507, -7154.534, 7155.733, -789.783), abs=.001)
    assert len(profile.platforms) == 66
    assert {s['code'] for r in profile.routes.values() for s in r.stops if s['side'] == -1} == {
        'E0776', 'E0777'}
    for code in ('H0744', 'H0745'):
        assert code not in profile.platforms
        assert profile.issues[code]['tile'] == [-16, -29]
    assert profile.platforms['E0772']['way'] == ['w1135806025']
    assert profile.platforms['H0711']['length'] == pytest.approx(38.01, abs=.05)
    for edge in profile.platforms.values():
        assert edge['length']/2 - abs(edge['midOffset']) >= 15.108


def test_double_ended_turns(profile):
    for i, route in enumerate(profile.routes.values()):
        route.h = np.full(len(route.xy), 5. + i)
    for key, turn in profile.turns().items():
        assert turn['reverse'] and turn['to'] != key
        incoming = profile.routes[key]
        outgoing = profile.routes[turn['to']]
        via = np.array(turn['via'])
        assert np.max(np.linalg.norm(np.diff(via[:, [0, 2]], axis=0), axis=1)) < .55
        for route, index, stop in ((incoming, 0, incoming.stops[-1]), (outgoing, -1, outgoing.stops[0])):
            path = LineString(route.xy)
            joint = Point(via[index, 0], via[index, 2])
            assert path.distance(joint) < .001
            assert via[index, 1] == route.h[0]
            assert 24.5 < abs(path.project(joint)-stop['s']) < 200
        assert outgoing.stops[0]['s'] >= 20


def test_repeatable_horizontal_profile(profile):
    second = load()
    assert second.platforms == profile.platforms
    assert second.issues == profile.issues
    for key, route in profile.routes.items():
        assert second.routes[key].stops == route.stops
        np.testing.assert_array_equal(second.routes[key].xy, route.xy)
