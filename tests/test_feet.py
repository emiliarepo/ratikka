"""Houses that hang above the finished ground."""
import json

import numpy as np
import pytest
import shapely as sh

from compiler import feet
from scripts.house_feet import TRACK, named, paths_below

H = np.full((41, 41), 1000, '<i2')


def house(x0, z0, x1, z1, low, high=2000):
    """Four walls, in centimetres."""
    ring = [(x0, z0), (x1, z0), (x1, z1), (x0, z1), (x0, z0)]
    out = []
    for (a, b), (c, d) in zip(ring, ring[1:]):
        a, b, c, d = (v*100 for v in (a, b, c, d))
        out += [[(a, low, b), (c, low, d), (c, high, d)], [(a, low, b), (c, high, d), (a, high, b)]]
    return np.array(out)


BOX = 10, 10, 20, 24
PLAN = sh.box(*BOX)


def lowest(faces):
    return faces[:, :, 1].min()


def test_a_house_on_a_slope_reaches_the_ground_on_every_side():
    h = H.copy()
    h[:] = 1000+20*np.arange(41)
    faces = feet.build(house(*BOX, 1250), h, np.zeros(2), PLAN)
    # The west wall hangs 0.5 m, the east wall stands in the hill.
    x = faces[:, :, 0]/100
    assert lowest(faces) == 1200-8 and faces[:, :, 1].max() == 1250
    assert x.max() <= 20 and not ((x == 20).all(axis=1)).any()


@pytest.mark.parametrize('gap, found', [(3, False), (40, True), (500, True)])
def test_the_size_of_the_gap(gap, found):
    faces = feet.build(house(*BOX, 1000+gap), H, np.zeros(2), PLAN)
    assert (faces is not None) == found
    if found:
        assert len(faces) == 8 and lowest(faces) == 992


def test_a_passage_stays_open_and_a_doorstep_does_not():
    path = sh.LineString([(15, 0), (15, 40)])
    assert feet.build(house(*BOX, 1300), H, np.zeros(2), PLAN, [path]) is None
    # Too low to walk below: only the two walls that the path meets stay as they are.
    assert len(feet.build(house(*BOX, 1100), H, np.zeros(2), PLAN, [path])) == 4
    assert len(feet.build(house(*BOX, 1040), H, np.zeros(2), PLAN, [path])) == 8


def test_an_arch_in_a_wall_stays_open():
    # The upper half of the south wall hangs over a gateway, while the rest stands on the ground.
    arch = np.array([[(1000, 1400, 2400), (2000, 1400, 2400), (2000, 2000, 2400)]])
    assert feet.build(np.concatenate((house(*BOX, 1000), arch)), H, np.zeros(2), PLAN) is None


def test_a_house_over_water_stays():
    assert feet.build(house(*BOX, 200), np.full_like(H, -160), np.zeros(2), PLAN) is None


def test_a_deep_cellar_does_not_hide_the_floor_beside_it():
    tri = np.concatenate((house(*BOX, 1300), house(20, 10, 24, 14, 950)))
    plan = sh.box(10, 10, 24, 24)
    assert feet.build(tri, H, np.zeros(2), plan) is None
    assert len(feet.build(tri, H, np.zeros(2), plan, floor=1300)) == 8


def test_storeys_do_not_hang():
    tri = np.concatenate((house(*BOX, 1000, 1500), house(*BOX, 1500, 2000)))
    assert (feet.hanging(tri)[1] == 1000).all()


def test_a_base_faces_the_same_way_as_its_wall():
    def outward(tri):
        n = np.cross(tri[:, 1]-tri[:, 0], tri[:, 2]-tri[:, 0]).astype(float)
        return {tuple(row) for row in (n/np.linalg.norm(n, axis=1)[:, None]).round(3)+0.}
    walls = house(*BOX, 1100)
    assert outward(feet.build(walls, H, np.zeros(2), PLAN)) == outward(walls)


def test_a_second_run_finds_nothing_more():
    walls = house(*BOX, 1100)
    walls[walls[:, :, 1] == 1100] += (0, 1, 0)
    walls[(walls[:, :, 1] == 1101) & (walls[:, :, 0] == 2000)] -= (0, 1, 0)
    first = feet.build(walls, H, np.zeros(2), PLAN)
    assert feet.build(np.concatenate((walls, first)), H, np.zeros(2), PLAN) is None


def test_houses_the_client_knows_by_id_keep_their_faces():
    # The Metro entrance at Lasipalatsi checks every face of this shell before it opens a doorway.
    assert 'b832738' in named()


def test_no_base_stands_beside_a_track_below_a_house(tmp_path):
    rows = [['w1', {'railway': 'rail'}, [[25497000, 6673000], [25497050, 6673000]]],
            ['w2', {'highway': 'footway'}, [[25497000, 6673020], [25497050, 6673020]]]]
    source = tmp_path/'features.jsonl'
    source.write_text(''.join(json.dumps(r)+'\n' for r in rows))
    track, path = sorted(paths_below(source).geometries, key=lambda g: -g.area)
    assert track.bounds[1] == -TRACK and path.length == 50
    # The cutting is ten metres deep and its track runs one metre in front of the north wall.
    h = H.copy()
    h[:12] = 100
    near = sh.affinity.translate(track, 0, 9)
    assert lowest(feet.build(house(*BOX, 1050), h, np.zeros(2), PLAN)) < 100
    faces = feet.build(house(*BOX, 1050), h, np.zeros(2), PLAN, [near])
    assert faces is None or not ((faces[:, :, 2] == 1000).all(axis=1)).any()
