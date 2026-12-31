import numpy as np
from shapely import LineString, Point, box

from scripts import city_bikes


def test_row_follows_kerb_and_leaves_the_path_clear(monkeypatch):
    x, z = np.meshgrid(*(np.arange(-36, 36, 1/3),)*2)
    heights = np.zeros_like(x)
    pavement = abs(z) < 2
    road = LineString([(-32, -5), (32, -5)])
    crossing = box(-3, -5, 3, 5)
    monkeypatch.setattr(city_bikes, 'survey', lambda *_: (x, z, pavement, heights, [road], [crossing]))
    footprints = []
    rack, reason = city_bikes.fit(None, 0, 0, 12, footprints)
    assert reason is None
    assert rack['yaw'] == 0
    assert abs(rack['x']) - rack['docks']*city_bikes.PITCH/2 > 3
    assert Point(rack['x'], rack['z']).distance(Point(0, 0)) <= 25
    assert rack['docks'] <= 12
    heights[:, ::2] = .6
    assert city_bikes.fit(None, 0, 0, 12, [])[1] == 'uneven ground'
    pavement[:] = False
    assert city_bikes.fit(None, 0, 0, 12, [])[0] is None


def test_square_keeps_a_through_walk_and_avoids_the_entrance(monkeypatch):
    x, z = np.meshgrid(*(np.arange(-36, 36, 1/3),)*2)
    heights = np.zeros_like(x)
    pavement = (z > -2) & (z < 5)
    entrance = box(-4, -2, 4, 5)
    monkeypatch.setattr(city_bikes, 'survey', lambda *_: (x, z, pavement, heights, [], [entrance]))
    rack, reason = city_bikes.fit(None, 0, 0, 24, [])
    assert reason is None
    assert abs(rack['x']) > 4 + rack['docks']*city_bikes.PITCH/2
    pavement[z > 1.5] = False
    assert city_bikes.fit(None, 0, 0, 4, [])[0] is None


def test_client_station_buildings_and_covered_walks_stay_clear(tmp_path):
    import gzip
    import json

    paths = dict(crossings=[], platforms=[], bridges=[], rata=dict(access=[]))
    (tmp_path/'paths.rc').write_bytes(gzip.compress(json.dumps(paths).encode()))
    (tmp_path/'trunk').mkdir()
    (tmp_path/'trunk/metro.rc').write_bytes(gzip.compress(b'{"stations":[]}'))
    door = dict(entrances=[dict(x=8061.44, z=-5011.17)])
    (tmp_path/'vuosaari.json').write_text(json.dumps(dict(stations=[door])))
    access = city_bikes.station_access(tmp_path)

    for x, z in [(1720.24, -1964.74), (1248.7, -15997.25), (8054.32, -5010.5)]:
        assert len(access.query(Point(x, z), predicate='intersects'))
    for x, z in [(1730.58, -1969.08), (1255.48, -15989.03), (8048.09, -5007.26)]:
        assert not len(access.query(Point(x, z), predicate='intersects'))


def test_no_rack_stands_in_a_fence_or_on_grass(tmp_path):
    from base64 import b64encode
    import gzip
    import json

    (tmp_path/'tiles').mkdir()
    # A gate stands open. The fence starts in the tile to the west of the second rack.
    rows = [[11, 140, 0, [4000, 4000, 0, 3000]], [5, 110, 0, [19000, 9000, 200, 0]], [5, 110, 0, [9000, 1000, 0, 2000]]]
    ground = np.full((194, 194), 6, 'u1')
    ground[151:, :] = 1
    paved = dict(factor=1, ground=b64encode(ground.tobytes()).decode())
    (tmp_path/'tiles/0_0.rc').write_bytes(gzip.compress(json.dumps(paved | dict(enclosures=rows)).encode()))
    (tmp_path/'tiles/1_0.rc').write_bytes(gzip.compress(json.dumps(paved).encode()))
    racks = [dict(id=key, x=x, z=z, yaw=yaw, docks=8)
             for key, x, z, yaw in [('gate', 40, 55, 0), ('seam', 193, 90, 0), ('across', 90, 20, 0), ('beside', 92, 20, np.pi/2), ('grass', 40, 149.5, 0)]]
    assert [r['id'] for r in city_bikes.standing(tmp_path, racks)] == ['gate', 'beside']
