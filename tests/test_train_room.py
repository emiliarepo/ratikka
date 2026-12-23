"""Bridges leave room for the trains below them."""
import numpy as np
import pytest

from compiler.crossings import grade
from scripts.train_room import LIFT, ROOM, THIN, carry, fitted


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


def test_tracks_on_the_bridge_itself_do_not_count():
    assert fitted(city(1.)) == ({}, {})
