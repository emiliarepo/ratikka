"""Bridges leave room for the trains below them."""
import numpy as np
import pytest

from compiler.crossings import grade
from scripts.train_room import LIFT, ROOM, THIN, carry, fitted, mark


def slab(name, x, y, length=20., depth=1.):
    ring = [[x, -4], [x+length, -4], [x+length, 4], [x, 4]]
    corners = [v for a, b in (ring[0], ring[1], ring[2]) for v in (a, y, b)]
    return dict(way=name, source='road', ties=False, depth=depth, axis=[x, 0., 1., 0., length, y, y, 0.], outline=ring,
                rim=[[a, y, b, 1.] for a, b in ring], faces=[[7, 'w1', corners]], supports=[])


def city(top, **more):
    track = [[30., 0., float(z), 0, 1] for z in range(-40, 41)]
    return dict(routes={'E-0': dict(points=track, vehicle='sm5'), 'E-1': dict(of='E-0')},
                crossings=[slab(f'w1/{n}', 20.*n, top, **more) for n in range(3)])


def test_a_high_bridge_stays():
    assert fitted(city(6.)) == ({}, {})


def test_a_thick_deck_gets_thinner_before_it_moves():
    fresh, moved = fitted(city(5.))
    assert not moved and list(fresh) == ['w1/1']
    assert fresh['w1/1']['depth'] == pytest.approx(5-ROOM)


def test_a_low_bridge_rises_in_the_middle_and_carries_its_lanes():
    fresh, moved = fitted(city(4.4))
    assert fresh['w1/0']['axis'][5] == 4.4 == fresh['w1/2']['axis'][6]
    assert fresh['w1/0']['axis'][6] == fresh['w1/1']['axis'][5] and max(a for _, a, _ in moved.values()) <= LIFT
    middle = fresh['w1/1']
    y = grade(np.array(middle['axis']), np.array([[30., 0.]]))[0]
    assert y-middle['depth'] >= ROOM-.02 and middle['depth'] >= THIN
    assert middle['faces'][0][2][1] == pytest.approx(y, abs=.01) == middle['rim'][0][1]
    traffic = dict(modes=dict(car=[dict(p=[[-20., 4.4, 0.], [10., 4.4, 0.], [30., 4.4, 0.], [30., 0., 0.]])]))
    assert carry(traffic, moved) == 2
    assert [p[1] for p in traffic['modes']['car'][0]['p']] == pytest.approx([4.4, (4.4+y)/2, y, 0], abs=.011)


def test_both_halves_of_a_wide_road_move_together():
    low = city(4.4)
    # The track lies below the second half only.
    other = slab('w1/1+1', 20., 4.4)
    for p in other['outline']:
        p[1] += 10
    for p in low['routes']['E-0']['points']:
        p[2] += 100 if p[2] < 6 else 0
    low['crossings'].insert(0, other)
    fresh, _ = fitted(low)
    assert fresh['w1/1+1']['axis'] == fresh['w1/1']['axis'] and fresh['w1/1']['axis'][5] > 4.4
    assert fresh['w1/1+1']['depth'] == fresh['w1/1']['depth'] < 1


def test_tracks_on_the_bridge_itself_do_not_count():
    assert fitted(city(1.)) == ({}, {})


def test_a_bridge_that_goes_on_in_another_meets_it():
    paths = city(5.)
    paths['crossings'] = [slab(f'w1/{n}', 20.*n, 0) for n in range(3)]
    for deck, a, b in zip(paths['crossings'], (9., 7, 4), (7, 4, 1.)):
        deck['axis'][5:7] = a, b
    paths['crossings'].append(dict(slab('w2', 60., 9.6), source='outline', ties=True))
    fresh, moved = fitted(paths)
    assert [round(v, 2) for n in range(3) for v in fresh[f'w1/{n}']['axis'][5:7]] == [9, 9.2, 9.2, 9.4, 9.4, 9.6]
    assert fresh['w1/2']['rim'][0][1] == pytest.approx(9.4-4, abs=.01)  # The rim rises as much as the deck


def test_a_street_below_another_bridge_stays_on_its_level():
    paths = city(1.)
    paths['crossings'].append(dict(slab('w2', 60., 9.), source='outline', ties=True))
    assert fitted(paths) == ({}, {})


def test_a_slab_hidden_by_another_bridge_stays():
    paths = city(1.)
    paths['crossings'][-1]['axis'][5:7] = 1., 5.
    paths['crossings'].append(dict(slab('w2', 45., 9.), source='outline', ties=True))
    assert fitted(paths) == ({}, {})


def test_lane_lines_rise_with_their_bridge():
    paths = city(4.4)
    fresh, moved = fitted(paths)
    line = [0, 0, 300, 300, 1000, 0, 0, 0, 1000, 0, 0, 0, 1000, 0, 0, 0, 1000, 0, 0, 0]
    tile = dict(i=0, k=0, streets=[[7, 43, 3, 3, 50, 0, line, [], [], [], [440]*5], [7, 43, 3, 3, 50, 0, line],
                                   [7, 43, 3, 3, 50, 0, line, [], [], [], [0]*5]])
    assert mark(tile, moved) == 4  # The first one lies at the end that stays
    for x, y in zip((0, 10, 20, 30, 40), tile['streets'][0][10]):
        deck = np.array(fresh['w1/0' if x < 20 else 'w1/1']['axis'], float)
        assert y/100 == pytest.approx(grade(deck, np.array([[x, 0.]]))[0], abs=.011)
    assert tile['streets'][2][10] == [0]*5


def test_an_approach_over_a_lower_path_is_not_a_numbered_bridge_slab():
    paths = city(4.4)
    expected = fitted(paths)
    paths['crossings'].extend([slab('w1/0/bank-w2', -20., 4.4), slab('w3/bank-w4', 60., 4.4)])
    assert fitted(paths) == expected
