import gzip
import json

import numpy as np

from scripts import ground_planes
from scripts.compact_tiles import fold, unpack_heights


def test_no_two_bands_of_a_round_touch_the_same_tile():
    cells = [(i, k) for i in range(-3, 4) for k in range(-20, 21)]
    rounds = ground_planes.bands(cells)
    assert sorted(cell for r in rounds for band in r for cell in band) == cells
    for bands in rounds:
        touched = [{(i+a, k+b) for i, k in band for a in (-1, 0, 1) for b in (-1, 0, 1)} for band in bands]
        assert sum(map(len, touched)) == len(set().union(*touched))


def test_new_ground_carries_what_stands_on_it(tmp_path, monkeypatch):
    before, after = np.full((193, 193), 1000, '<i2'), np.full((193, 193), 1000, '<i2')
    after[90:110, 90:110] = 960
    tile = dict(version=1, i=0, k=0, hPlanes=fold(before), props=[['parked_car', 100, 10, 100, 0, 1]], plants=[], buildings=[])
    (tmp_path/'city/tiles').mkdir(parents=True)
    path = tmp_path/'city/tiles/0_0.rc'
    path.write_bytes(gzip.compress(json.dumps(tile).encode()))
    (tmp_path/'release.json').write_text('{"files":{}}')
    monkeypatch.setattr(ground_planes, 'lay', lambda city, out, *_: after.tofile(out/'0_0.i2'))
    assert ground_planes.apply(tmp_path, ['0_0']) == (1, 400)
    done = json.loads(gzip.decompress(path.read_bytes()))
    assert (unpack_heights(done['hPlanes']) == after).all()
    assert done['props'][0][2] == 9.6
    assert 'tiles/0_0.rc' in json.loads((tmp_path/'release.json').read_text())['files']
