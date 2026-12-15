"""One skew road approach over the shoreline diagonal in a negative tile."""
import base64

import numpy as np
import pytest
import shapely as sh

from compiler.geo import Feature, Layer, T, pack
from compiler.road_joins import repair


def fixture(tmp_path):
    deck = sh.box(-1.65, 1, 6, 9)
    outline = Feature('w1', deck.exterior, dict(man_made='bridge', layer='1'))
    bridge = Feature('w2', sh.LineString([(0, 5), (5, 5)]), dict(highway='secondary', bridge='yes'))
    bank = Feature('w3', sh.LineString([(-7, 5), (0, 5)]), dict(highway='secondary'))
    street = Feature('s1', sh.box(-6, 2, -1.5, 8),
                     dict(paatyyppi='Ajorata', alatyyppi='Ajorata', materiaali='Asfalttibetoni'))
    sea = Feature('sea', sh.box(-1.5, 0, 10, 10), {})
    paths = dict(crossings=[dict(way='w1', name='', source='outline', members=['w2'],
                                 axis=[-1.65, 5, 1, 0, 7.65, 3, 3, 0],
                                 outline=list(deck.exterior.coords)[:-1], rim=[], faces=[])],
                 platforms=[], bridges=[])
    h = np.full((T+1, T+1), 300, dtype='<i2')
    h[5, -2] = -160
    ground = np.zeros((T+2, T+2), dtype='u1')
    ground[6, T-1] = 7
    blocked = np.zeros_like(h, dtype='u1')
    ways, streets = [outline, bridge, bank], [street]

    def run(*, walls=(), walks=(), audit=False):
        def encode(a):
            return base64.b64encode(a.tobytes()).decode()
        pack(tmp_path/'tiles/-1_0.rc', dict(i=-1, k=0, factor=1, h=encode(h), ground=encode(ground),
             blocked=encode(np.packbits(blocked, bitorder='little')), walls=walls, paths=walks))
        repair(paths, ['-1_0'], tmp_path, Layer(ways), Layer(streets), Layer([sea]), audit=audit)
        return paths['crossings']

    return run, ways, streets, h, ground, blocked


def test_mesh_joins_only_dry_road(tmp_path):
    run, *_ = fixture(tmp_path)
    deck, join = run()
    assert join['meshLevels'] and join['faces'][0][:2] == [7, 's1']
    triangles = np.array(join['faces'][0][2]).reshape(-1, 3, 3)
    assert np.all(triangles[:, :, 1] == 3)
    area = sh.union_all([sh.Polygon(t[:, [0, 2]]) for t in triangles])
    assert area.contains(sh.Point(-1.8, 5.2))
    assert area.intersection(sh.Polygon(deck['outline'])).area == 0
    assert sh.box(-2, 5, -1.65, 6).covers(area)
    assert run(audit=True) == [deck, join]
    assert run() == [deck, join]


@pytest.mark.parametrize('reason', ['path', 'tunnel', 'footway', 'blocked', 'surface', 'grade', 'invalid', 'dry'])
def test_protected_approaches(tmp_path, reason):
    run, ways, streets, h, ground, blocked = fixture(tmp_path)
    if reason == 'path':
        ways.append(Feature('w4', sh.LineString([(-1.8, 3), (-1.8, 7)]), dict(highway='footway')))
    if reason == 'tunnel':
        ways[-1].p['tunnel'] = 'yes'
    if reason == 'footway':
        streets.append(Feature('s2', sh.box(-2, 5, -1, 6), dict(paatyyppi='Kevyt liikenne')))
    if reason == 'blocked':
        blocked[5, -3] = 1
    if reason == 'surface':
        ground[6, T-1] = 6
    if reason == 'grade':
        h[5, -3] = 45
    if reason == 'invalid':
        streets[0].g = sh.Polygon([(-3, 4), (0, 6), (0, 4), (-3, 6)])
    if reason == 'dry':
        h[5, -2] = 300
    assert len(run()) == 1


def test_other_levels_and_barriers_remain_clear(tmp_path):
    run, ways, *_ = fixture(tmp_path)
    deck, _ = run()
    assert run(walks=[['walk', [[-1.8, 0, 3], [-1.8, 0, 7]]]]) == [deck]
    assert run(walls=[['wall', [[[-2, 5], [-1, 5], [-1, 6]]]]]) == [deck]
    deck['rim'] = [[-1.65, 3, 5, 1], [-1.65, 3, 6, 0]]
    assert run() == [deck]
    deck['rim'] = []
    ways.append(Feature('w4', sh.LineString([(-2, 3), (-2, 7)]),
                        dict(highway='service', layer='-1', tunnel='yes')))
    assert run() == [deck]


def test_requires_connected_approach(tmp_path):
    run, ways, *_ = fixture(tmp_path)
    ways[-1].g = sh.LineString([(-7, 5), (-.1, 5)])
    assert len(run()) == 1
