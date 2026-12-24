import numpy as np
import shapely as sh

from compiler.rail_tunnels import EARTH, covered, keep_cover, tunnels


def track(x, tunnel=(40, 110)):
    points = [[x, float(z)] for z in range(0, 151, 10)]
    rows = [dict(start=0, tunnel=None), dict(start=tunnel[0]//10, tunnel='yes'), dict(start=tunnel[1]//10, tunnel=None)]
    return dict(points=points, segments=[*rows, dict(start=15, tunnel=None)])


def city(**rata):
    route = dict(vehicle='sm5', points=[[0., 10., float(z)] for z in range(0, 151, 2)])
    return dict(rata=rata, routes={'P-0': route, '15-0': dict(points=[[0., 3., 0.], [0., 3., 150.]])})


def bores(tracks, place, land):
    return tunnels(list(covered(tracks, place, land)), place)


def test_two_tracks_under_a_hill_share_one_bore():
    tracks = {'I': track(-2.2), 'P': track(2.2)}
    [bore] = bores(tracks, city(), lambda x, z: 19.)
    p = np.array(bore['points'])
    assert abs(p[:, 0]).max() < .1 and set(p[:, 1]) == {10.} and {p[0, 2], p[-1, 2]} == {40., 110.}
    assert 5 < bore['width'] < 7


def test_halls_and_stations_with_their_own_model_get_no_bore():
    tracks = {'P': track(0.)}
    assert bores(tracks, city(), lambda x, z: 10.5) == []
    assert bores(tracks, city(rockStation=[[0., 10., 20.], [0., 10., 130.]]), lambda x, z: 19.) == []


def test_ground_stays_over_the_tunnel_and_only_there():
    x, z = [a.astype(float) for a in np.meshgrid(np.arange(-30, 31), np.arange(0, 151))]
    h, weight = np.full(x.shape, 14.), np.ones(x.shape)
    keep_cover([dict(points=[[0, 10, 40], [0, 10, 110]], width=6)], x, z, h, weight)
    over = (abs(x) < 6) & (z > 42) & (z < 108)
    assert (h[over] == 10+EARTH).all() and not weight[over].any()
    away = (abs(x) > 12) | (z < 41) | (z > 109)
    assert (h[away] == 14).all() and weight[away].all()


def test_the_bed_ends_where_the_track_goes_under_earth(tmp_path):
    """Two tracks 16 m apart, as at Kivistö. The bed of the outer sides used to dig a trench along the bore."""
    import base64
    import gzip
    import json

    from compiler import ring_north
    from compiler.geo import pack

    (tmp_path/'tiles').mkdir()
    hill = np.full((193, 193), 2000, '<i2')
    pack(tmp_path/'tiles/0_-25.rc', dict(h=base64.b64encode(hill.tobytes()).decode()))
    along = np.arange(10., 181., 2.)
    rails = [np.column_stack((along, np.full(len(along), 12.), np.full(len(along), z))) for z in (-4708., -4692.)]
    axes = [sh.LineString([(100, z), (200, z)]) for z in (-4708, -4692)]
    ring_north.grade(tmp_path, rails, [], [], bores=axes)
    with gzip.open(tmp_path/'tiles/0_-25.rc') as f:
        h = np.frombuffer(base64.b64decode(json.load(f)['h']), '<i2').reshape(193, 193)/100
    assert (h[:, 105:] == 20).all()
    # The cut keeps its floor all the way through the mouth.
    for row in (92, 108):
        assert np.allclose(h[row, 20:101], 11.62, atol=.01)
