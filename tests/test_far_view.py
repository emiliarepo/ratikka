"""The far view of a city in squares keeps every value of the one file it is cut from."""
import base64
import gzip
import hashlib
import json

import numpy as np
import pytest

from compiler import far_view
from compiler.geo import pack
from scripts import track_trees

BOUNDS = [-2112, -576, 2304, 1920]
SHAPE = (1920+576)//8+1, (2304+2112)//8+1


def city(path):
    rng = np.random.default_rng(3)
    heights, ground = rng.integers(-40, 1800, SHAPE).astype('<i2')*5, rng.integers(0, 26, SHAPE, 'uint8')
    house = [1, 8.5, 'office', [0, 0, 10, 0, 10, 10], 'Töölö', 1]
    horizon = dict(version=1, step=8, h=base64.b64encode(heights.tobytes()).decode(),
                   ground=base64.b64encode(ground.tobytes()).decode(),
                   skyline={'0_0': [house], '-1_0': [], '9_-3': [house, house]},
                   crowns={'0_0': base64.b64encode(np.arange(10, dtype='<i2').tobytes()).decode(), '3_3': 'AAA='})
    path.mkdir()
    pack(path/'horizon.rc', horizon)
    # The first and last quarter of the line run on a bridge. The end of the map has no ground to compare with.
    points = [[x, 200 if x < 200 or x > 600 else float(heights[72, 264+round(x/8)])*.01, 0] for x in range(0, 801, 8)]
    pack(path/'paths.rc', dict(routes={'12-0': dict(points=points), 'P-0': dict(points=points)}))
    (path/'city.json').write_text(json.dumps(dict(bounds=BOUNDS, cells=['0_0'], extras=['lamps.rc'])))
    return horizon


def test_every_value_returns(tmp_path):
    before = city(tmp_path/'city')
    names = far_view.cut(tmp_path/'city')
    assert sum(name.startswith('land') for name in names) == 4*3
    assert [name for name in names if name.startswith('skyline')] == ['skyline--1-0.rc', 'skyline-0-0.rc', 'skyline-1--1.rc']
    assert json.loads((tmp_path/'city/city.json').read_text())['extras'] == ['lamps.rc', *names]
    after = far_view.whole(tmp_path/'city')
    assert after == dict(before, skyline=after['skyline'], crowns=after['crowns'])
    assert after['skyline'] == before['skyline'] and after['crowns'] == before['crowns']
    # Heights in steps of five centimetres stay small.
    assert far_view.unpack(tmp_path/'city/land-0-0.rc')['unit'] == 5


def test_a_second_cut_changes_nothing_and_leaves_no_old_square(tmp_path):
    city(tmp_path/'city')
    far_view.cut(tmp_path/'city')
    files = {path.name: path.read_bytes() for path in (tmp_path/'city').iterdir()}
    (tmp_path/'city/skyline-7-7.rc').write_bytes(gzip.compress(b'RCS1\x02\0\0\0[]'))
    far_view.cut(tmp_path/'city')
    assert {path.name: path.read_bytes() for path in (tmp_path/'city').iterdir()} == files
    (tmp_path/'city/land-0-0.rc').unlink()
    with pytest.raises(ValueError, match='lacks squares'):
        far_view.whole(tmp_path/'city')


def test_lines_high_above_the_ground_are_listed(tmp_path):
    city(tmp_path/'city')
    far_view.cut(tmp_path/'city')
    index = far_view.unpack(tmp_path/'city/horizon.rc')
    # Every fourth point, so 32 m apart. Trains have no street of their own below them.
    assert index['raised'].keys() == {'12-0'}
    assert index['raised']['12-0'][0] == [0, 7] and index['raised']['12-0'][-1] == [19, 26]


def test_a_changed_house_is_written_in_the_form_of_the_city(tmp_path):
    horizon, files = city(tmp_path/'city'), {'skyline-9-9.rc': 'old'}
    horizon['skyline']['0_0'] = []
    far_view.save(tmp_path/'city', horizon, files)
    assert files.keys() == {'city.json', 'horizon.rc'}
    assert far_view.unpack(tmp_path/'city/horizon.rc') == horizon
    names = far_view.cut(tmp_path/'city')
    horizon['skyline']['-1_0'] = [[2, 3, 'shed', [0, 0, 1, 0, 1, 1], 'new']]
    far_view.save(tmp_path/'city', horizon, files)
    assert files.keys() == {'city.json', 'horizon.rc', *names}
    assert far_view.whole(tmp_path/'city')['skyline'] == horizon['skyline']
    assert files['horizon.rc'] == hashlib.sha256((tmp_path/'city/horizon.rc').read_bytes()).hexdigest()


@pytest.mark.parametrize('squares', [False, True])
def test_moved_trees_reach_the_far_view_in_either_form(tmp_path, monkeypatch, squares):
    horizon, trees = city(tmp_path/'city'), base64.b64encode(np.arange(5, dtype='<i2').tobytes()).decode()
    if squares:
        far_view.cut(tmp_path/'city')
    (tmp_path/'release.json').write_text(json.dumps(dict(files={})))
    (tmp_path/'city/tiles').mkdir()
    monkeypatch.setattr(track_trees, 'rooms', lambda *_: [
        ('0_0', [('moved',)], b'tile', trees), ('3_3', [('left out',)], b'tile', None)])
    assert track_trees.apply(tmp_path) == {'moved': 1, 'left out': 1}
    after = far_view.whole(tmp_path/'city')
    assert after['crowns'] == {'0_0': trees} and after['skyline'] == horizon['skyline']
    files = json.loads((tmp_path/'release.json').read_bytes())['files']
    assert files.keys() == {'city.json', 'horizon.rc', 'tiles/0_0.rc', 'tiles/3_3.rc', *far_view.squares(tmp_path/'city')}


def test_regional_relief_keeps_water_trees_roofs_and_release_hash(tmp_path):
    from compiler import region_relief

    root = tmp_path/'city'
    horizon = city(root)
    heights = np.full(SHAPE, 450, '<i2')
    ground = np.zeros(SHAPE, 'uint8')
    ground[72, 268] = 255
    horizon.update(h=base64.b64encode(heights.tobytes()).decode(),
                   ground=base64.b64encode(ground.tobytes()).decode(),
                   crowns={'0_0': base64.b64encode(np.array([6400, 0, 0, 1500, 0], '<i2').tobytes()).decode()})
    pack(root/'horizon.rc', horizon)
    far_view.cut(root)
    original = (root/'horizon.rc').read_bytes()
    (tmp_path/'release.json').write_text(json.dumps(dict(files={'city.json': 'keep'})))
    trial = region_relief.add(root, tmp_path/'trial')
    assert (root/'horizon.rc').read_bytes() == original
    index = far_view.unpack(trial)
    image = np.frombuffer(base64.b64decode(index.pop('relief')), 'uint8').reshape(79, 139, 2)
    assert image[18, 66:69].tolist() == [[25, 134], [0, 0], [25, 15]]
    assert index == far_view.unpack(root/'horizon.rc')
    first = region_relief.add(root).read_bytes()
    assert first == trial.read_bytes() == region_relief.add(root).read_bytes()
    files = json.loads((tmp_path/'release.json').read_bytes())['files']
    assert files == {'city.json': 'keep', 'horizon.rc': hashlib.sha256(first).hexdigest()}
