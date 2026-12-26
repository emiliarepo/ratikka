"""The list of all street lamps, without a city."""
import gzip
import json
import math

import pytest

from compiler import lamp_places


def city(tmp_path, tiles, extras=('piers.rc',)):
    (tmp_path/'tiles').mkdir(exist_ok=True)
    for key, tile in tiles.items():
        (tmp_path/f'tiles/{key}.rc').write_bytes(gzip.compress(json.dumps(tile).encode()))
    (tmp_path/'city.json').write_text(json.dumps(dict(cells=[*tiles], extras=[*extras])))
    lamp_places.write(tmp_path)
    return json.loads(gzip.decompress((tmp_path/'lamps.rc').read_bytes()))


def unpack(data):
    """What a reader makes of the file: (mount, size, x, y, z, yaw) for each lamp."""
    for key, flat in data['tiles'].items():
        i, k = map(int, key.split('_'))
        x = y = 0
        for n in range(0, len(flat), 5):
            kind, dx, dy, z, turn = flat[n:n+5]
            x, y = x+dx, y+dy
            yield (*data['kinds'][kind], i*data['tile']+x*data['step'], y*data['step'], k*data['tile']+z*data['step'], turn/data['turns']*math.tau)


POST = ['light', -190.13, 7.58, 200.04, -.91, 1.15, 'offroute-light:w1:2']
TILES = {
    '-1_1': dict(props=[['zebra', -100, 3, 250, 0, 4, 'n1'], ['light', -20.4, -1.2, 383.9, 3.1, 1, 'l1'], POST]),
    '0_0': dict(props=[], lamps=[['span:1', 'span', 50, 9, 61.7, [40, 9, 60], [60, 9, 63]], ['mast:1', 'mast', 50, 8.7, 20, [50, 7.4, 21]]]),
    '1_0': dict(props=[]),
}


def test_every_lamp_comes_back_where_it_stands(tmp_path):
    data = city(tmp_path, TILES)
    found = sorted(unpack(data))
    wanted = sorted([('post', 1, -20.4, -1.2, 383.9, 3.1), ('post', 1.15, -190.13, 7.58, 200.04, -.91), ('span', 1, 50, 9, 61.7, 0), ('mast', 1, 50, 8.7, 20, 0)])
    assert len(found) == len(wanted)
    for (mount, size, *place, yaw), (own, its, *spot, turned) in zip(found, wanted):
        assert (mount, size) == (own, its)
        assert place == pytest.approx(spot, abs=.101)
        assert abs(math.remainder(yaw-turned, math.tau)) <= math.pi/32+1e-9


def test_a_tile_without_lamps_takes_no_room(tmp_path):
    assert set(city(tmp_path, TILES)['tiles']) == {'-1_1', '0_0'}


def test_a_second_run_changes_nothing(tmp_path):
    city(tmp_path, TILES)
    before = (tmp_path/'lamps.rc').read_bytes(), (tmp_path/'city.json').read_bytes()
    assert json.loads(before[1])['extras'] == ['piers.rc', 'lamps.rc']
    lamp_places.write(tmp_path)
    assert ((tmp_path/'lamps.rc').read_bytes(), (tmp_path/'city.json').read_bytes()) == before


def test_a_moved_lamp_is_listed_again_without_touching_a_linked_city(tmp_path):
    city(tmp_path, TILES)
    before = (tmp_path/'lamps.rc').read_bytes()
    (tmp_path/'linked.rc').hardlink_to(tmp_path/'lamps.rc')
    lifted = [*POST[:2], 8.58, *POST[3:]]
    (tmp_path/'tiles/-1_1.rc').write_bytes(gzip.compress(json.dumps(dict(props=[lifted])).encode()))
    lamp_places.gather(tmp_path, [*TILES])
    found = unpack(json.loads(gzip.decompress((tmp_path/'lamps.rc').read_bytes())))
    assert 8.6 in [round(y, 2) for _, _, _, y, *_ in found]
    assert (tmp_path/'linked.rc').read_bytes() == before
