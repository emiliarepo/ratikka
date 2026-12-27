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
