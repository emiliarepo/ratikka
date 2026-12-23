"""Walls written into a small stage."""
from base64 import b64encode
import gzip
import hashlib
import json

import numpy as np
import pytest

from compiler.layout import PAVE, ROAD
from scripts import retaining_walls as rw
from scripts.compact_tiles import fold, unpack_heights


@pytest.fixture
def stage(tmp_path):
    """Two tiles with one four metre drop from north to south across both."""
    city = tmp_path/'city'
    (city/'tiles').mkdir(parents=True)
    h = np.full((193, 193), 1000, '<i2')
    h[:, 101:] = 600
    ground = np.full((194, 194), PAVE, 'u1')
    ground[:, 102:] = ROAD
    files = {}

    def put(name, data):
        data = gzip.compress(json.dumps(data).encode(), mtime=0)
        (city/name).write_bytes(data)
        files[name] = hashlib.sha256(data).hexdigest()
    for k in (0, 1):
        put(f'tiles/0_{k}.rc', dict(i=0, k=k, factor=1, ground=b64encode(ground.tobytes()).decode(), hPlanes=fold(h),
                                    buildings=[], walls=[['w', [[[0, 0], [1, 0], [1, 1]]]]], plants=[], props=[]))
    track = [[-500., 0., float(z), 0, 1] for z in range(3)]
    put('paths.rc', dict(routes={'12-0': dict(points=track), 'P-0b': dict(of='P-0')}, crossings=[]))
    (tmp_path/'release.json').write_text(json.dumps(dict(format=3, files=files)))
    return tmp_path


def tiles(stage):
    return [rw.read(stage/f'city/tiles/0_{k}.rc') for k in (0, 1)]


def test_a_stage_gets_walls_that_meet_at_the_border(stage):
    length, _ = rw.apply(stage, ['0_0', '0_1'], jobs=1)
    assert length == pytest.approx(384, abs=10)
    a, b = tiles(stage)
    for tile in (a, b):
        (kind, points, guard), = tile['retaining']
        p = np.reshape(points, (-1, 4))
        # The far ends lie on the edge of the world.
        p = p[(p[:, 1] > 8) & (p[:, 1] < 376)]
        assert len(p) and kind == 0 and guard == rw.PARAPET
        assert np.abs(p[:, 0]-100.5).max() < .3
        assert p[:, 3] == pytest.approx(10.12, abs=.05) and p[:, 2] == pytest.approx(5.6, abs=.05)
        assert [w[0][:2] for w in tile['walls']] == ['w', 'rw']
    files = json.loads((stage/'release.json').read_bytes())['files']
    assert files['tiles/0_0.rc'] == hashlib.sha256((stage/'city/tiles/0_0.rc').read_bytes()).hexdigest()
    # A second run finds the same walls.
    before = [(stage/f'city/tiles/0_{k}.rc').read_bytes() for k in (0, 1)]
    rw.apply(stage, ['0_0', '0_1'], jobs=1)
    assert before == [(stage/f'city/tiles/0_{k}.rc').read_bytes() for k in (0, 1)]


def test_a_kept_tile_stays_as_it_is(stage):
    before = (stage/'city/tiles/0_1.rc').read_bytes()
    old = unpack_heights(tiles(stage)[0]['hPlanes'])
    rw.apply(stage, ['0_0', '0_1'], jobs=1, keep={(0, 1)})
    assert (stage/'city/tiles/0_1.rc').read_bytes() == before
    tile = tiles(stage)[0]
    ends = np.concatenate([np.reshape(r[1], (-1, 4))[:, 1] for r in tile['retaining']])
    assert 180 < ends.max() < 190
    assert np.array_equal(unpack_heights(tile['hPlanes'])[-1], old[-1])


def test_the_ground_of_a_stair_stays(stage):
    path = stage/'city/tiles/0_0.rc'
    tile = rw.read(path)
    # A stair climbs through a gap in the wall.
    tile['steps'] = [dict(source=['s1', 'w1'], axis=[107., 60., 97., 60., 3., 6., 10., 24.], bed=[])]
    h = unpack_heights(tile['hPlanes']).copy()
    h[58:63, 97:108] = np.linspace(1000, 600, 11)
    tile['hPlanes'] = fold(h)
    path.write_bytes(rw.packed(tile))
    rw.apply(stage, ['0_0'], jobs=1)
    tile = rw.read(path)
    assert np.array_equal(unpack_heights(tile['hPlanes'])[57:64, 95:110], h[57:64, 95:110])
    ends = sorted(z for r in tile['retaining'] for z in np.reshape(r[1], (-1, 4))[[0, -1], 1])
    assert ends[1] < 60 < ends[2] and ends[2]-ends[1] < 14


def test_a_wall_ends_below_the_deck_of_a_bridge(stage):
    deck = dict(outline=[[90, 50], [110, 50], [110, 54], [90, 54]], axis=[90., 52., 1., 0., 20., 10., 10., 0.])
    paths = rw.read(stage/'city/paths.rc')
    (stage/'city/paths.rc').write_bytes(rw.packed(dict(paths, crossings=[deck])))
    rw.apply(stage, ['0_0'], jobs=1)
    points = np.concatenate([np.reshape(r[1], (-1, 4)) for r in tiles(stage)[0]['retaining']])
    top = np.interp([40, 51, 52, 53, 64], *points[np.argsort(points[:, 1])][:, [1, 3]].T)
    assert top[1:4].max() < 10 and top[[0, 4]].min() > 10.05
