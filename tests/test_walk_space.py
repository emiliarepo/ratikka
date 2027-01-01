"""Entrances stay free at walking height. The roof and the street above keep their plants."""
from base64 import b64encode

import numpy as np
import shapely as sh

from compiler.geo import T
from compiler.layout import GRASS, GROUND, PAVE, ROAD, SHRUB
from scripts.compact_tiles import heights
from scripts.walk_space import Openings, join_paving, landing, split_roads


def tile():
    return dict(i=0, k=0, factor=3, h=b64encode(np.full((T+1, T+1), 500, '<i2')).decode())


def entrance():
    return Openings([dict(p=dict(x=40, z=20, tx=0, tz=1), s=[0, 12], r=[-2, 2], below=7)])


def test_lamp_and_hanging_shrub_leave_the_path_but_not_the_roof():
    post = ['light', 40, 5, 23]
    roof = ['light', 40, 8, 23]
    bush = [42.35, 5, 22, 1.5, 'bush', 1]
    bank = [46, 5, 22, 1.5, 'bush', 1]
    tree = [42.35, 5, 22, 10, 'pine', 2]
    t = dict(tile(), plants=[bush, bank, tree], props=[post, roof])
    assert entrance().clear(t) == {'bush': 1, 'light': 1}
    assert t['plants'] == [bank, tree] and t['props'] == [roof]


def test_bed_on_a_sloping_mouth_and_above_a_ceiling():
    t = tile()
    ground = np.full((3*T+2, 3*T+2), GRASS, 'u1')
    ground[70, 120] = ground[91, 120] = SHRUB
    h = heights(t).copy()
    h[29:] = 900
    t['h'] = b64encode(h).decode()
    assert entrance().beds(t, ground) == 1
    assert ground[70, 120] == GRASS and ground[91, 120] == SHRUB


def test_stair_meets_paving_without_moving_another_level():
    ground = np.full((3*T+2, 3*T+2), PAVE, 'u1')
    ground[61, 122:124] = GRASS, ROAD
    t = tile()
    for y in (5, 4, 9):
        assert not landing(t, ground, dict(points=[[24, 10, 20], [40, y, 20]], width=3))
    assert landing(t, ground, dict(points=[[24, 10, 20], [40, 5.34, 20]], width=3))
    assert heights(t)[20, 40] == 534 and heights(t)[20, 45] == 500
    assert list(ground[61, 122:124]) == [PAVE, ROAD]


def test_paving_between_opposing_slabs_leaves_ordinary_street_alone():
    def deck(x, direction):
        return dict(source='road', outline=list(sh.box(x, 10, x+5, 30).exterior.coords),
                    axis=[x, 10, 0, direction, 20, 12, 12])
    ground = np.full((3*T+2, 3*T+2), GROUND, 'u1')
    ground[40:70, 46] = PAVE
    ground[40:70, 45] = ROAD
    assert not join_paving(tile(), ground, split_roads([deck(10, 1), deck(15.5, 1)]))
    assert join_paving(tile(), ground, split_roads([deck(10, 1), deck(15.5, -1)]))
    assert list(ground[50, 45:48]) == [ROAD, PAVE, PAVE]


def test_both_tiles_read_the_same_hedge_height_at_a_sloping_boundary():
    mask = Openings([dict(p=dict(x=T, z=20, tx=0, tz=1), s=[0, 12], r=[-2, 2], below=7)])
    for i, col in [(0, -2), (1, 0)]:
        t = dict(tile(), i=i)
        h = heights(t).copy()
        h[:, :1 if i else -1] = 900
        h[:, 0 if i else -1] = 800
        t['h'] = b64encode(h).decode()
        ground = np.full((3*T+2, 3*T+2), GRASS, 'u1')
        ground[70, col] = SHRUB
        assert mask.beds(t, ground) == 0


def test_last_shoot_above_tunnel_can_hang_over_its_sloping_lip():
    t = tile()
    ground = np.full((3*T+2, 3*T+2), GRASS, 'u1')
    ground[70, 121] = SHRUB
    h = heights(t).copy()
    h[:, 40:] = 900
    t['h'] = b64encode(h).decode()
    assert entrance().beds(t, ground) == 1
    assert ground[70, 121] == GROUND
