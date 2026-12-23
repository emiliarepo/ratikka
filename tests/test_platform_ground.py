"""Ground beside and on railway platforms."""
from base64 import b64decode, b64encode
import gzip
import json

import numpy as np
import pytest

from compiler.geo import T, pack
from compiler.platform_ground import DEEP, clear
from compiler.regional_rail import paving
from scripts.compact_tiles import planes, unpack_heights

RAIL, PAVING = 10., 10.55
RIM = [[150, 52], [234, 52], [234, 60], [150, 60], [150, 52]]


def city(folder, grid, packed=()):
    """Two tiles side by side, from one lattice in metres."""
    for i in (0, 1):
        raw = b64encode(np.rint(grid[:, i*T:i*T+T+1]*100).astype('<i2').tobytes()).decode()
        pack(folder/f'tiles/{i}_0.rc', dict(i=i, k=0, plants=[[170, 14, 56, 1, 1], [170, 14, 60.5, 1, 1]] if i == 0 else [], props=[],
                                            **(dict(hPlanes=planes(raw)) if i in packed else dict(h=raw))))


def heights(folder, i):
    with gzip.open(folder/f'tiles/{i}_0.rc') as src:
        tile = json.load(src)
    if 'hPlanes' in tile:
        return unpack_heights(tile['hPlanes'])/100, tile
    return np.frombuffer(b64decode(tile['h']), '<i2').reshape(T+1, T+1)/100, tile


def rata(paved=PAVING):
    level = np.broadcast_to(paved, len(RIM))
    return dict(lines=[dict(points=[[100, RAIL, 50], [300, RAIL, 50]])],
                islands=[dict(points=[[x, y, z] for (x, z), y in zip(RIM, level)], faces=paving(np.array(RIM, float)))])


def cutting():
    """A track in a cutting. The survey shows the old bank on the platform, and real high ground behind it."""
    grid = np.full((T+1, 2*T+1), 14.)
    grid[46:55] = RAIL-.385
    return grid


@pytest.mark.parametrize('packed', [(), (1,), (0, 1)])
def test_an_old_bank_leaves_the_platform_and_the_cutting_keeps_its_high_ground(tmp_path, packed):
    old = cutting()
    city(tmp_path/'city', old, packed)
    assert clear(tmp_path/'city', tmp_path/'out', rata()) > 0
    (west, tile), (east, _) = (heights(tmp_path/'out', i) for i in (0, 1))
    assert np.array_equal(west[:, -1], east[:, 0])
    new = np.hstack((west, east[:, 1:]))
    assert np.all(new[52:61, 150:235] <= PAVING-DEEP+.01)
    # Level with the paving one point further out, and the bank as it was from there on.
    assert np.all(new[61, 150:235] <= PAVING) and np.all(new[61, 150:235] > PAVING-.1)
    away = np.ones(old.shape, bool)
    away[50:63, 148:237] = False
    assert np.allclose(new[away], old[away], atol=.006)
    assert np.all(new <= old+.006)
    # A bush on the paving goes, and the one beside it comes down with the bank.
    assert [p[2] for p in tile['plants']] == [60.5]
    assert tile['plants'][0][1] < PAVING


def test_low_ground_and_a_tunnel_station_stay(tmp_path):
    low = np.full((T+1, 2*T+1), RAIL-2)
    city(tmp_path/'low', low)
    assert clear(tmp_path/'low', tmp_path/'out', rata()) == 0
    city(tmp_path/'hill', np.full((T+1, 2*T+1), 30.))
    assert clear(tmp_path/'hill', tmp_path/'out', rata()) == 0
    assert not (tmp_path/'out').exists()


def test_the_hill_at_a_tunnel_mouth_stays_over_the_covered_end(tmp_path):
    grid = cutting()
    grid[:, :190] = 30
    city(tmp_path/'city', grid)
    clear(tmp_path/'city', tmp_path/'out', rata())
    assert not (tmp_path/'out/tiles/0_0.rc').exists()
    assert np.all(heights(tmp_path/'out', 1)[0][56, 14:40] < PAVING)


def test_a_platform_that_falls_to_one_side_has_ground_below_its_middle(tmp_path):
    city(tmp_path/'city', cutting())
    clear(tmp_path/'city', tmp_path/'out', rata([11.6, 11.6, 10.6, 10.6, 11.6]))
    west, _ = heights(tmp_path/'out', 0)
    for z in range(52, 61):
        assert west[z, 170] <= 11.6-(z-52)/8-DEEP+.01


def test_newer_tiles_in_the_output_are_read_first(tmp_path):
    city(tmp_path/'city', cutting())
    done = np.full((T+1, 2*T+1), RAIL-1)
    city(tmp_path/'out', done)
    assert clear(tmp_path/'city', tmp_path/'out', rata()) == 0
