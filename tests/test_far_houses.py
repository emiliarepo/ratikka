"""The list of far houses follows its city, and a list from another city is found."""
import base64
import gzip
import hashlib
import json

import numpy as np

from compiler import far_houses, far_view
from compiler.geo import pack
from qa import far_houses as check

BOUNDS = [-1536, -1536, 3072, 1536]


def city(path, slope=.02, foot=0):
    """A slope to the east with a street of houses, and a church whose spire is thin."""
    path.mkdir(parents=True)
    width, depth = (BOUNDS[2]-BOUNDS[0])//8+1, (BOUNDS[3]-BOUNDS[1])//8+1
    ground = lambda x: 10+(x-BOUNDS[0])*slope
    heights = np.tile(np.round(ground(BOUNDS[0]+8*np.arange(width))*100), (depth, 1)).astype('<i2')
    encode = lambda a: base64.b64encode(a.tobytes()).decode()
    rows = {}
    for x in range(-1400, 3000, 40):
        rows.setdefault(f'{x//192}_0', []).append([ground(x+10)+foot, ground(x+10)+foot+18, 'classic', [x, 20, x+20, 20, x+20, 40, x, 40], f'h{x}', 1])
    pack(path/'horizon.rc', dict(version=1, step=8, h=encode(heights), ground=encode(np.zeros((depth, width), 'uint8')), skyline=rows, crowns={}))
    pack(path/'paths.rc', dict(routes={}))
    (path/'city.json').write_text(json.dumps(dict(bounds=BOUNDS, cells=['0_0'], extras=['lamps.rc'])))
    far_view.cut(path)
    return path


def test_the_list_is_noted_and_stands_on_its_city(tmp_path):
    here, files = city(tmp_path/'city'), {}
    assert check.check(here)[0].startswith('The city has no houses.rc')
    far_houses.save(here, files)
    assert check.check(here) == []
    assert json.loads((here/'city.json').read_text())['extras'].count('houses.rc') == 1
    assert files == {name: hashlib.sha256((here/name).read_bytes()).hexdigest() for name in ('houses.rc', 'city.json')}


def test_a_list_of_another_city_or_a_cut_file_fails(tmp_path):
    here, other = city(tmp_path/'city'), city(tmp_path/'other', foot=9)
    far_houses.save(here)
    far_houses.save(other)
    good = (here/'houses.rc').read_bytes()
    (here/'houses.rc').write_bytes((other/'houses.rc').read_bytes())
    assert 'do not stand on the ground' in check.check(here)[0]
    (here/'houses.rc').write_bytes(gzip.compress(gzip.decompress(good)[:-4]))
    try:
        check.check(here)
    except ValueError as problem:
        assert 'cut or damaged' in str(problem)
    else:
        raise AssertionError('A cut file passed')


def test_changed_houses_change_the_list(tmp_path):
    here, files = city(tmp_path/'city'), {}
    far_houses.save(here, files)
    before, horizon = files['houses.rc'], far_view.whole(here)
    horizon['skyline'].pop('0_0')
    far_view.save(here, horizon, files)
    assert files['houses.rc'] != before
    assert files['houses.rc'] == hashlib.sha256((here/'houses.rc').read_bytes()).hexdigest()
    assert 'houses.rc' in json.loads((here/'city.json').read_text())['extras']


def test_a_spire_stands_on_its_church():
    base, height = np.array([3., 23., 40.]), np.array([20., 40., 5.])
    box = np.array([[0, 0, 30, 30], [10, 10, 18, 18], [200, 0, 220, 20]])
    assert check.loose(base, height, box, np.full(3, 3.)).tolist() == [2]
