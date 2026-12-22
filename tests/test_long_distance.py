import pytest

from compiler.long_distance import ROOM, TRACKS, come_early, coupled, cross_over, patterns, plan, runs, turned
from compiler.sources.rails.long_distance import carriages

DAY = '2026-12-15'
OUT = 'Sr3 Ed Edo'


def row(trip, leaves, arrives, cars=OUT, length=178):
    return dict(date=DAY, trip_id=trip, arrivals=[leaves, arrives], departures=[leaves, arrives], cars=cars, length=length)


def test_a_train_goes_on_as_the_first_run_with_the_same_carriages():
    answer = plan({'N51-1': [row('8', 28000, 30000, turned(OUT))],
                   'N32-0': [row('9', 30200, 32000), row('11', 31000, 33000, 'Sm3'), row('13', 32000, 34000)]})
    # 200 s is too short to turn, and a Pendolino is another train.
    into = answer[f'{DAY}/N51-1/8']
    assert into['next'] == f'{DAY}/N32-0/13'
    assert into['end'] == answer[f'{DAY}/N32-0/13']['start']
    assert answer[f'{DAY}/N32-0/9']['ready'] >= 300
    assert {a.get('start', a.get('end')) for a in answer.values()} <= set(TRACKS)


def test_a_long_train_never_gets_the_short_track():
    rows = [row(str(i), 40000+i, 42000, length=355) for i in range(5)]
    assert all(a['start'] not in ROOM for a in plan({'M51-0': rows}).values())
    with pytest.raises(ValueError, match='No free track'):
        plan({'M51-0': [*rows, row('9', 40009, 42000, length=355)]})


def test_trains_come_early_but_not_close_behind_another():
    timetable = {'N51-1': [row('4', 28000, 30000), row('5', 29000, 33000)], 'R-1': [row('r', 28500, 32900)]}
    come_early(timetable, ['N51-1'], ['R-1'])
    assert [r['arrivals'][-1] for r in timetable['N51-1']] == [29940, 33000]


def call(track, at):
    return dict(track=track, arrival=at, departure=at+60)


def test_trains_are_sorted_by_their_tracks():
    train = dict(date=DAY, number=1, kind='IC', inbound=False, town='JNS', cars=OUT, length=178,
                 calls=dict(HKI=dict(track=7, departure=24840), PSL=call(3, 25140), TKL=call(2, 25740)))
    out = patterns([train])
    assert list(out) == ['N32-0']
    made, = runs(out['N32-0'])
    assert (made['name'], made['town'], made['departures']) == ('IC 1', ['Joensuu', 'Joensuu'], [24840, 25200, 25800])
    with pytest.raises(ValueError, match='unknown tracks'):
        patterns([dict(train, calls=dict(train['calls'], PSL=call(1, 25140)))])


def test_the_locomotive_pushes_a_train_that_starts_with_its_driving_trailer():
    def section(*kinds):
        return dict(wagons=[dict(wagonType=kind, length=2640) for kind in kinds], locomotives=[dict(locomotiveType='Sr3')], totalLength=72.2)
    assert [kind for kind, _ in carriages(section('Edo', 'Ed'))] == ['Edo', 'Ed', 'Sr3']
    assert carriages(section('Ed', 'Edo'))[0] == ('Sr3', 19.4)


def test_trains_that_leave_as_one_are_one():
    one, two = (dict(date=DAY, number=n, inbound=False, cars='Sm3 Sm3', length=54., calls=dict(HKI=dict(track=8, departure=58440)))
                for n in (9, 1009))
    other = dict(one, number=11, calls=dict(HKI=dict(track=8, departure=60000)))
    assert [(t['number'], t['cars'], t['length']) for t in coupled([one, two, other])] == \
        [(9, 'Sm3 Sm3 Sm3 Sm3', 108.), (11, 'Sm3 Sm3', 54.)]


def test_a_night_train_leaves_pasila_after_the_trains_that_come_in():
    def night():
        return dict(date=DAY, arrivals=[0, 300, 720, 3000], departures=[0, 480, 2800, 3060])
    timetable = {'M62-0': [night()], 'N51-1': [dict(date=DAY, arrivals=[0, 600, 900]), dict(date=DAY, arrivals=[0, 760, 1000])]}
    cross_over(timetable, ['M62-0'], ['N51-1'])
    run, = timetable['M62-0']
    assert (run['departures'][1], run['arrivals'][2]) == (700, 940)
