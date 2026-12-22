import numpy as np

from compiler.rail_tunnels import EARTH, keep_cover, tunnels


def track(x, tunnel=(40, 110)):
    points = [[x, float(z)] for z in range(0, 151, 10)]
    rows = [dict(start=0, tunnel=None), dict(start=tunnel[0]//10, tunnel='yes'), dict(start=tunnel[1]//10, tunnel=None)]
    return dict(points=points, segments=[*rows, dict(start=15, tunnel=None)])


def city(**rata):
    route = dict(vehicle='sm5', points=[[0., 10., float(z)] for z in range(0, 151, 2)])
    return dict(rata=rata, routes={'P-0': route, '15-0': dict(points=[[0., 3., 0.], [0., 3., 150.]])})


def test_two_tracks_under_a_hill_share_one_bore():
    tracks = {'I': track(-2.2), 'P': track(2.2)}
    [bore] = tunnels(tracks, city(), lambda x, z: 19.)
    p = np.array(bore['points'])
    assert abs(p[:, 0]).max() < .1 and set(p[:, 1]) == {10.} and {p[0, 2], p[-1, 2]} == {40., 110.}
    assert 5 < bore['width'] < 7


def test_halls_and_stations_with_their_own_model_get_no_bore():
    tracks = {'P': track(0.)}
    assert tunnels(tracks, city(), lambda x, z: 10.5) == []
    assert tunnels(tracks, city(rockStation=[[0., 10., 20.], [0., 10., 130.]]), lambda x, z: 19.) == []


def test_ground_stays_over_the_tunnel_and_only_there():
    x, z = [a.astype(float) for a in np.meshgrid(np.arange(-30, 31), np.arange(0, 151))]
    h, weight = np.full(x.shape, 14.), np.ones(x.shape)
    keep_cover([dict(points=[[0, 10, 40], [0, 10, 110]], width=6)], x, z, h, weight)
    over = (abs(x) < 6) & (z > 42) & (z < 108)
    assert (h[over] == 10+EARTH).all() and not weight[over].any()
    away = (abs(x) > 12) | (z < 41) | (z > 109)
    assert (h[away] == 14).all() and weight[away].all()
