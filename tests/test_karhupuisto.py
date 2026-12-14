"""Small geometry checks and optional source-backed Karhupuisto patch regression."""
from collections import Counter
import gzip
import json
import os
from pathlib import Path
from types import SimpleNamespace

import numpy as np
import pytest
from shapely import LineString, Point, Polygon, box

from compiler import karhupuisto as park


def test_seeds_stay_in_the_lawn_and_out_of_holes():
    lawn = box(324, -1589, 349, -1570).difference(box(342, -1576, 345, -1574))
    a = park._plants(lawn, 's349807', 1.14, .52)
    assert np.array_equal(a, park._plants(lawn, 's349807', 1.14, .52))
    assert len(a) > 250
    assert all(lawn.buffer(-.52).contains(Point(p)) for p in a)


def test_seams_and_collision_halo(monkeypatch):
    empty = SimpleNamespace(routes=[])
    city = SimpleNamespace(routes=[SimpleNamespace(key=r) for r in ('3-0', '3-1')])
    untouched = dict(i=1, k=-9)
    park.attach(untouched, empty)
    assert untouched == dict(i=1, k=-9)
    park.attach(dict(i=0, k=-9), city)

    fence = LineString([(381, -1550), (386, -1550)])
    solid = fence.buffer(.052, cap_style='square')
    monkeypatch.setattr(park, '_survey', lambda _: [('fence', 'w1', fence, solid)])
    tiles = []
    for i in [1, 2]:
        original = ['old', [[[381, -1560], [382, -1561], [382, -1560]]]]
        raw = dict(i=i, k=-9, walls=[original])
        park.attach(raw, city)
        once = json.dumps(raw)
        park.attach(raw, city)
        assert json.dumps(raw) == once
        assert raw['walls'][0] == original
        assert Polygon(raw['walls'][1][1][0]).equals_exact(solid, .001)
        tiles.append(raw['karhupuisto'][0][2])
    assert tiles[0][-1] == tiles[1][0] == [384, -1550]


@pytest.mark.skipif(not os.getenv('RATIKKA_PARK_CITY'), reason='requires a ten-direction RC city and etela cache')
def test_four_cells_keep_public_ground(tmp_path):
    city = Path(os.environ['RATIKKA_PARK_CITY'])
    sources = Path(os.getenv('RATIKKA_PARK_SOURCES', park.GEODATA))
    park.patch(city, sources, tmp_path)
    kinds = Counter()
    for i, k in park.CELLS:
        name = f'tiles/{i}_{k}.rc'
        base = json.loads(gzip.decompress((city/name).read_bytes()))
        changed = json.loads(gzip.decompress((tmp_path/name).read_bytes()))
        kinds.update(kind for kind, _, _ in changed.pop('karhupuisto'))
        for data in [base, changed]:
            data.pop('karhupuisto', None)
            data['walls'] = [row for row in data['walls'] if not row[0].startswith(park.PREFIX)]
        assert changed == base
    assert kinds['bench'] == 5 and kinds['bear'] == 1 and kinds['post'] == 9
    assert kinds['wall'] == 5 and kinds['seatbox'] == 4
