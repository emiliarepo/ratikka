from collections import Counter

import shapely as sh

from qa.crossing_paths import Way, arms, inspect, mask


class Ground:
    size = 4

    def at(self, x, z):
        if z < 0:
            return None
        material = 'crossing' if z < 2 else 'asphalt cycleway'
        if -1 <= x < 1 and z >= 2:
            material = 'meadow'
        return material, 5., False


def network(**tags):
    crossing = Way('w1', dict(highway='footway', footway='crossing'), [1, 2], [(0, 0), (0, 2)])
    through = Way('w2', dict({'highway': 'footway', 'surface': 'asphalt'}, **tags),
                  [3, 2, 4], [(-4, 2), (0, 2), (4, 2)])
    return crossing, through


def scan(city=Ground(), structures=sh.STRtree([]), **tags):
    return [inspect(city, arm, structures) for arm in arms(network(**tags), Counter())]


def test_both_arms_of_through_path_and_negative_neighbour():
    left, right = scan()
    assert left['tiles'] == ['-1_0', '0_0']
    assert [left['id'], right['id']] == ['w1:-1:n2:w2:n3', 'w1:-1:n2:w2:n4']
    for row in (left, right):
        assert row['status'] == 'surface'
        gap, = row['gaps']
        assert gap['lengthM'] >= 1 and gap['bracketed']
        assert gap['materials'] == ['meadow']
        assert not gap['bareAcross1m']


def test_gap_between_zebra_and_pavement_and_intact_opposite_arm():
    class Torn(Ground):
        def at(self, x, z):
            return ('meadow' if -2 <= x < -1 else 'pavement' if z >= 2 else 'crossing', 5., False)

    left, right = scan(Torn())
    assert left['gaps'][0]['bareAcross1m']
    assert right['status'] == 'clear'
    assert right['gaps'] == []


def test_separate_levels_missing_coverage_and_access():
    deck = mask(dict(crossings=[dict(outline=[(-3, 1), (-2, 1), (-2, 3), (-3, 3)])],
                     bridges=[], platforms=[]))
    assert [r['status'] for r in scan(structures=deck)] == ['unknown-level', 'surface']
    assert scan(tunnel='yes')[0]['status'] == 'unknown-level'
    assert scan(access='private')[0]['status'] == 'excluded'
    assert scan(surface='ground')[0]['status'] == 'unconfirmed-finish'

    class Missing(Ground):
        def at(self, x, z):
            return None if x < 0 else super().at(x, z)

    assert scan(Missing())[0]['status'] == 'outside'


def test_dead_end_at_same_coordinates_is_not_connected():
    crossing, path = network()
    path.nodes[1] = 5
    counts = Counter()
    assert not list(arms([crossing, path], counts))
    assert counts['ends'] == counts['noConnectingPath'] == 2


def test_packed_zebra_and_retained_lane_do_not_hide_missing_pavement(tmp_path, monkeypatch):
    from base64 import b64encode
    import gzip
    import json
    from qa import crossing_paths

    zebra = Way('w8', dict(highway='footway', footway='crossing'), [1, 2], [(0, 2), (2, 2)])
    walk = Way('w9', dict(highway='footway', surface='asphalt'), [2, 3], [(2, 2), (7, 2)])
    monkeypatch.setattr(crossing_paths, 'source', lambda *_: [zebra, walk])
    (tmp_path/'tiles').mkdir()
    (tmp_path/'city.json').write_text(json.dumps(dict(tileSize=8, cells=['0_0'],
                                                      materials=['crossing', 'meadow', 'pavement'])))
    routes = {'12-0': dict(points=[[0, 0, 0], [8, 0, 0]])}
    (tmp_path/'paths.rc').write_bytes(gzip.compress(json.dumps(
        dict(crossings=[], platforms=[], bridges=[], routes=routes)).encode()))
    pbf = tmp_path/'source.pbf'
    pbf.touch()

    def run(fill):
        raster = bytes(0 if x < 2 else fill if x < 4 else 2 for z in range(10) for x in range(-1, 9))
        raw = dict(i=0, k=0, factor=1, h=b64encode(bytes(162)).decode(),
                   blocked=b64encode(bytes(11)).decode(), ground=b64encode(raster).decode(),
                   paths=[[19, [[2, 0, 2], [7, 0, 2]]]], crosswalks={'n22': ['w8', 'w10', False, []]})
        (tmp_path/'tiles/0_0.rc').write_bytes(gzip.compress(json.dumps(raw).encode()))
        row, = crossing_paths.audit(tmp_path, pbf)['rows']
        return row

    row = run(1)
    assert row['status'] == 'surface' and row['zebrasOnWay'] == ['n22']
    assert row['gaps'][0]['nearbyPaths'] == [['0_0', 19]]
    assert row['gaps'][0]['lengthM'] == 2
    assert run(2)['status'] == 'clear'
