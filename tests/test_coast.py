import numpy as np
import pytest

from compiler.coast import REPAIRS, PLATFORM, heights, times
from compiler.ring_rail import join, present


def test_walk_stays_on_its_own_level_where_railways_cross():
    z = np.linspace(-6000, -6200, 101)
    upper = dict(points=[[0, 24, -6000], [0, 25, -6200]])
    lower = dict(points=[[-50, 16, -6100], [50, 16, -6100]])
    walk = np.column_stack((np.zeros(101), z))
    assert np.allclose(heights(walk, [lower, upper]), np.linspace(24, 25, 101), atol=.002)
    # A map can end before the walk does, but a hole in the track is an error.
    assert np.isnan(heights(walk, [dict(points=upper['points'][:1]+[[0, 24.5, -6100]])])[-40:]).all()
    with pytest.raises(ValueError, match='No track'):
        heights(walk, [dict(points=[[0, 24, -6000], [0, 24, -6050]]), dict(points=[[0, 25, -6150], [0, 25, -6200]])])


def test_relations_reach_the_leppavaara_platform_once():
    for key, whole in (('A-0', [1, PLATFORM]), ('A-1', [PLATFORM, 1])):
        assert REPAIRS[key]([1]) == whole
        assert REPAIRS[key](whole) == whole


def test_first_way_runs_towards_the_second():
    ways = {1: ([(1, 0, 0), (2, 0, 9)], 80, None), 2: ([(1, 0, 0), (3, 0, -9)], 80, None)}
    walk = join([1, 2], ways)
    assert len(walk['points']) == 3
    assert walk['segments'][1]['start'] == 1


def test_walk_that_leaves_the_extract_keeps_its_longest_part():
    ways = dict.fromkeys([1, 3, 4, 5, 7])
    assert present([1, 2, 3, 4, 5, 6, 7], ways) == [3, 4, 5]
    assert present([3, 4, 5], ways) == [3, 4, 5]


def test_train_gets_a_time_at_the_map_edge():
    track = dict(stops=[dict(id='a'), dict(id='b')])
    run = dict(arrivals=[100, 200], departures=[110, 210])
    a, b, speed = dict(id='a', s=1000), dict(id='b', s=3000), [90, 90]
    # 1,000 m at 25 m/s, and half a minute to speed up or brake.
    out = times(dict(stops=[a, b, dict(id='', s=4000, edge=True)], speed=speed), track, run)
    assert out == dict(arrivals=[100, 200, 280], departures=[110, 210, 280])
    into = times(dict(stops=[dict(id='', s=0, edge=True), a, b], speed=speed), track, run)
    assert into == dict(arrivals=[30, 100, 200], departures=[30, 110, 210])


def test_line_that_leaves_the_map_is_ridden_to_the_last_station():
    from compiler.coast import TAIL, onward

    def line(inbound):
        x = np.linspace(0, -3000, 1501)
        stops = [dict(name='Helsinki', s=42), dict(name='Kauklahti', s=2000), dict(name='Kirkkonummi', s=2962, edge=True)]
        if inbound:
            x, stops = x[::-1], [dict(s, s=3000-s['s']) for s in stops[::-1]]
        return dict(points=[[v, 5, 0] for v in x], speed=[80]*1501, length=3000, passing=True, stops=stops)
    for inbound in (False, True):
        ridden, rest = onward(line(inbound), inbound)
        assert [s['name'] for s in ridden['stops']][::-1 if inbound else 1] == ['Helsinki', 'Kauklahti']
        assert 'passing' not in ridden and rest['passing'] and not any(s.get('edge') for s in ridden['stops'])
        for part in (ridden, rest):
            stop, = [s for s in part['stops'] if s['name'] == 'Kauklahti']
            # Both parts have the train in the same place, and all of it on the track.
            assert np.interp(stop['s'], np.linspace(0, part['length'], len(part['points'])), [p[0] for p in part['points']]) == pytest.approx(-2000)
            assert TAIL <= stop['s'] <= part['length']-TAIL
            assert len(part['speed']) == len(part['points'])


def test_every_train_has_a_key_of_its_own():
    from compiler import coast, rail_berths
    keys = [*coast.RELATIONS.values(), *coast.PASSING.values(), *coast.ONWARD.values()]
    assert len(set(keys)) == len(keys)
    # H-0 to H-9 and the like are trams on their way to a depot.
    assert not any(key.startswith('H-') for key in keys)
    turned = {key for comes, goes, *_ in rail_berths.TURNS for key in (*comes, *goes)}
    assert turned == {*keys, 'I-0', 'P-0'}
