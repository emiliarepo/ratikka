import numpy as np
import pytest

from compiler.rail_berths import Yard, apart, carry_on, joined, lead, meets, opposed, plan, same_way, shared_calls, variants

DAY = '2026-12-15'


def run(trip, arrives, leaves):
    return dict(date=DAY, trip_id=trip, arrivals=[leaves, arrives], departures=[leaves, arrives])


def test_trains_turn_into_the_next_run_they_can_make():
    answer = plan({'K-1': [run('a', 30000, 28000), run('b', 30600, 28600)],
                   'I-0': [run('c', 33000, 30200), run('d', 33600, 30780), run('e', 34000, 31380)]})
    # 200 s is too short, so the first departure has a train of its own.
    assert answer[f'{DAY}/I-0/c']['ready'] == 300
    assert answer[f'{DAY}/K-1/a']['next'] == f'{DAY}/I-0/d'
    assert answer[f'{DAY}/K-1/b']['next'] == f'{DAY}/I-0/e'
    assert {answer[f'{DAY}/K-1/{t}']['end'] for t in 'ab'} == {3, 4}
    assert answer[f'{DAY}/I-0/d']['start'] == answer[f'{DAY}/K-1/a']['end']


def test_lines_that_need_more_tracks_than_they_have_are_an_error():
    with pytest.raises(ValueError, match='No free track'):
        plan({'K-1': [run(str(i), 30000+i*10, 28000) for i in range(3)]})


def yard():
    # Track 2 is 5 m beside the line and joins it 200 m out. Buffers stand at z 0.
    made = Yard.__new__(Yard)
    made.nodes = {1: np.array([5., 0]), 2: np.array([5., -100]), 3: np.array([0., -200]), 4: np.array([0., -300])}
    made.links = {1: [2], 2: [1, 3], 3: [2, 4], 4: [3]}
    return made


def line(key):
    out = key.endswith('0')
    z = np.linspace(0, -1000, 501)[::1 if out else -1]
    stops = [dict(name='Helsinki', platform='1', s=42, side=1), dict(name='Pasila', platform='1', s=900, side=1)]
    if not out:
        stops = [dict(s, s=1000-s['s']) for s in stops[::-1]]
    return dict(points=[[0, 3, v] for v in z], speed=[80]*501, length=1000, first=stops[0]['s'], last=stops[-1]['s'], stops=stops)


TRACK, PAD = dict(buffer='n1'), dict(side=1, ref='2')


@pytest.mark.parametrize('key', ['I-0', 'K-1'])
def test_another_track_leaves_the_rest_of_the_line_in_place(key):
    base, inbound = line(key), key == 'K-1'
    part = lead(base, yard(), TRACK, PAD, 58, inbound)
    whole, parts = joined(base, *((None, part) if inbound else (part, None)), mark=58)
    points = np.array(whole['points'])
    assert len(points) == len(whole['speed'])
    steps = np.linalg.norm(np.diff(points, axis=0), axis=1)
    assert np.allclose(steps, whole['length']/(len(points)-1), atol=.02)
    end = -1 if inbound else 0
    assert np.allclose(points[end], [5, 3, 0])
    helsinki, pasila = whole['stops'][::-1 if inbound else 1]
    assert helsinki['platform'] == '2'
    assert abs(helsinki['s']-(whole['length'] if inbound else 0)) == pytest.approx(58)
    assert np.allclose(points[round(pasila['s']/2)], [0, 3, -900], atol=1.1)
    assert ('end' if inbound else 'start') in parts and 'points' not in parts


def test_the_most_common_tracks_keep_the_key():
    base = line('I-0')
    runs = [run(t, 40000, 30000) for t in 'abc']
    # Track 1 is the one that the line itself uses.
    answer = {f'{DAY}/I-0/{t}': dict(start=n) for t, n in zip('abc', (1, 2, 1))}
    (one, whole, _, many), (two, _, parts, few) = variants(
        'I-0', base, runs, answer, yard(), {2: TRACK}, {2: PAD}, 42)
    assert (one, len(many)) == ('I-0', 2) and whole['points'] == base['points']
    assert (two, len(few)) == ('I-0b', 1) and parts['of'] == 'I-0'


def test_ways_out_and_in_meet_only_where_they_are_close():
    routes = {'I-0': line('I-0'), 'K-1': line('K-1')}
    routes['K-1']['points'] = [[x if z > -400 else 0, y, z] for (x, y, z), x in zip(routes['K-1']['points'], [6]*501)]
    (out, into, start, end, theirs, last), turning = meets(routes)
    assert (out, into) == ('I-0', 'K-1')
    # K starts at Pasila here, where I comes in on the same track.
    assert turning[:2] == ['K-1', 'I-0']
    routes['K-1']['stops'][0]['edge'] = True
    assert len(list(meets(routes))) == 1
    assert (start, end) == (398, 1000)
    assert (theirs, last) == (0, 600)


def test_long_distance_trains_share_track_with_the_lines_that_go_the_same_way():
    # Their keys name tracks before the direction.
    assert same_way('N32-0', 'R-0') and same_way('N52-1b', 'Z-1') and same_way('M62-0', 'N33-0')
    assert not same_way('N32-0', 'R-1') and not same_way('M62-0', 'N51-1')
    assert same_way('P-0', 'K-1')


def test_trains_that_run_towards_each_other_on_one_track_are_listed_once():
    def way(x, step):
        return dict(points=[[x(z), 3, z] for z in range(0, -4001, -2)][::step], length=4000, stops=[])
    # For 400 m in the middle, the one coming in uses the track of the one going out.
    routes = {'N51-1': way(lambda z: 0 if -2000 < z < -1600 else 6, -1), 'M62-0e': way(lambda z: 0, 1),
              'R-0': way(lambda z: 0, 1)}
    found = list(opposed(routes))
    assert [(a, b) for a, b, *_ in found] == [('N51-1', 'M62-0e'), ('N51-1', 'R-0')]
    start, end, theirs, last = found[0][2:]
    assert (start, end, theirs, last) == (2002, 2398, 1602, 1998)
    known = [('M62-0e', 'N51-1', 1500, 1700, 2300, 2500)]
    assert apart(found, known) == [found[1]]


def test_trains_that_go_the_same_way_are_listed_where_their_tracks_cross():
    def way(x):
        return dict(points=[[x(z), 3, z] for z in range(0, -4001, -2)], length=4000, stops=[])
    routes = {'E-0': way(lambda z: 0), 'N32-0f': way(lambda z: np.clip((-z-1000)/10, 0, 20)-10),
              # One that joins the first line and follows it, one that stays beside it, and one mapped a little off its track.
              'U-0': way(lambda z: max(0, 20+z/20)), 'R-0': way(lambda z: 3.1),
              'Y-0': way(lambda z: .6*np.sin(z/300))}
    found = [p for p in opposed(routes) if 'E-0' in p[:2]]
    assert [(a, b) for a, b, *_ in found] == [('E-0', 'N32-0f')]
    start, end, theirs, last = found[0][2:]
    assert start == theirs and end == last and 1060 <= start < 1100 < end <= 1140


def test_train_that_goes_on_past_the_map_keeps_one_run_after_the_other():
    answer = {f'{DAY}/U-0/a': dict(start=14)}
    carry_on(answer, 'U-0', 'U-0x', [run('a', 30000, 28000)])
    carry_on(answer, 'U-1x', 'U-1', [run('b', 30000, 28000)])
    assert answer == {f'{DAY}/U-0/a': dict(start=14, next=f'{DAY}/U-0x/a', through=True),
                      f'{DAY}/U-1x/b': dict(next=f'{DAY}/U-1/b', through=True)}


def test_train_from_the_depot_waits_for_one_that_only_calls_at_its_platform():
    def coast(*stops):
        return dict(points=[[0, 3, z] for z in range(0, -1001, -2)], length=1000,
                    stops=[dict(name=name, s=s) for name, s in stops])
    routes = {'A-1': coast(('Leppävaara', 500), ('Helsinki', 950)), 'E-0': coast(('Helsinki', 50), ('Leppävaara', 500), ('Kilo', 900)),
              'A-0': coast(('Helsinki', 50), ('Leppävaara', 500))}
    call = dict(date=DAY, trip_id='e', arrivals=[29000, 29690, 30000], departures=[29000, 29710, 30000])
    calls = list(shared_calls(routes, {'E-0': [call]}))
    assert calls == [(DAY, 'Leppävaara', 29690, 29710)]
    starts = {'A-1': [run('a', 30500, 30000)]}
    assert plan(starts)[f'{DAY}/A-1/a']['ready'] == 300
    assert plan(starts, calls)[f'{DAY}/A-1/a']['ready'] == 180
