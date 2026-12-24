"""Checks that compare a new city with itself and with an older one."""
import numpy as np

from qa.bridge_room import tight
from qa.tile_edges import seams


def city(level, depth=1.):
    deck = dict(way='w1', axis=[10., 0., 1., 0., 20., level, level, 0.], depth=depth, outline=[[10, -5], [30, -5], [30, 5], [10, 5]])
    return dict(routes={'12-0': dict(points=[[0., 0., 100.], [40., 0., 100.]]), '12-1': dict(same='12-0')},
                rata=dict(lines=[dict(points=[[20., 1., -40.], [20., 1., 40.]])]), crossings=[deck])


def test_a_bridge_that_came_down_on_a_track_is_found():
    room, before, x, z = tight(city(6.4), city(7.5))['w1']
    assert (round(room, 1), round(before, 1)) == (4.4, 5.5) and (x, abs(z) <= 5) == (20, True)
    assert not tight(city(6.4), city(6.4))
    assert not tight(city(7.1), city(7.5))


def test_neighbours_share_their_edge():
    flat = [np.zeros(193, int)]*4
    east = [flat[0], flat[1]+np.r_[0, 30, np.zeros(191, int)], *flat[2:]]
    assert not seams({'0_0': flat, '1_0': flat})
    assert seams({'0_0': flat, '1_0': east, '0_1': flat}) == [(30, 1, '0_0', '1_0', 192, 1)]
