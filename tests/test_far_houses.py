"""The small list of all houses for the view from above."""
from concurrent.futures import ThreadPoolExecutor
import gzip
import json
import struct

from compiler import far_houses, far_view
from tests.test_far_view import city


def test_houses_come_out_of_the_squares(tmp_path, monkeypatch):
    city(tmp_path/'city')
    far_view.cut(tmp_path/'city')
    rows = {'0_0': [[1, 8.5, 'office', [0, 0, 10, 0, 10, 10], '', 1],
                    [2, 20, 'timber', [100, 100, 160, 100, 160, 130, 130, 130.2, 100, 130], '', 300],
                    # A shed, and a wall that is hardly higher than the ground.
                    [1, 5, 'small', [50, 50, 54, 50, 54, 54, 50, 54], '', 2],
                    [1, 2, 'small', [60, 60, 90, 60, 90, 90, 60, 90], '', 2]]}
    monkeypatch.setattr(far_houses, 'read_skyline', lambda _: (rows, {}))
    i, k, found = far_houses.houses(tmp_path/'city/skyline-0-0.rc')
    assert (i, k) == (0, 0)
    # The largest comes first, and a corner that nobody would miss is gone.
    assert [(base, height, kind, seed, len(points)) for base, height, kind, seed, _, _, points, _ in found] == [
        (8, 72, 'timber', 49, 4), (4, 30, 'office', 1, 3)]


def test_file_and_city_agree(tmp_path, monkeypatch):
    city(tmp_path/'city')
    far_view.cut(tmp_path/'city')
    # A process of its own would look for the sources of a real city.
    monkeypatch.setattr(far_houses, 'ProcessPoolExecutor', ThreadPoolExecutor)
    monkeypatch.setattr('sys.argv', ['far_houses', str(tmp_path/'city')])
    far_houses.main()
    data = gzip.decompress((tmp_path/'city/houses.rc').read_bytes())
    assert data[:4] == b'RCH1'
    size, = struct.unpack('<I', data[4:8])
    head = json.loads(data[8:8+size])
    assert head['kinds'] == ['office']
    # A square without houses is left out, and a second run changes nothing.
    assert [s[2:] for s in head['squares']] == [[1, 3], [2, 6]]
    before = [(tmp_path/'city'/n).read_bytes() for n in ('houses.rc', 'city.json')]
    assert json.loads(before[1])['extras'].count('houses.rc') == 1
    far_houses.main()
    assert before == [(tmp_path/'city'/n).read_bytes() for n in ('houses.rc', 'city.json')]
