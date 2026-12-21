import base64
import gzip
from io import BytesIO
import json

from PIL import Image

from qa.city_flicker import compare, views
from qa.packed_lanes import City


def fixture():
    keys = ['0_0', '-1_0', '0_1']
    paths = dict(routes={'12-0': dict(points=[[1, 0, 1]])},
                 bridges=[dict(name='Test', points=[[1, 7, 1, 0, 1]])])
    files = {'city.json': json.dumps(dict(cells=keys, materials=['soil'], tileSize=4)).encode(),
             'paths.rc': gzip.compress(json.dumps(paths).encode())}
    for key in keys:
        i, k = map(int, key.split('_'))
        raw = dict(i=i, k=k, factor=1, ground=base64.b64encode(bytes(36)).decode(),
                   blocked=base64.b64encode(bytes(4)).decode(),
                   h=base64.b64encode(b'\xc8\x00'*25).decode(),
                   roads=[[42, [[-3, 2, 1], [-1, 2, 1]]]], paths=[], buildings=[])
        if i < 0:
            raw['buildings'] = [dict(id='b7', base=2, top=20,
                                     rings=[[[[-4, 0], [-4, 3], [-1, 3], [-1, 0]]]])]
        files[f'tiles/{key}.rc'] = gzip.compress(json.dumps(raw).encode())
    return City(files.__getitem__)


def test_shards_cover_every_camera_once_and_replay_matches():
    city = fixture()
    all_views = list(views(city, 0, (0, 1), None))
    split = [row for i in range(2) for row in views(city, 0, (i, 2), None)]
    assert sorted(split, key=lambda row: row['tile']) == all_views
    assert len({row['name'] for row in split}) == len(split)
    assert list(views(city, 0, (0, 1), ['-1_0'])) == [row for row in all_views if row['tile'] == '-1_0']
    rows = {row['name']: row for row in all_views}
    assert {name for name in rows if name.endswith(('east', 'south'))} == {'-1_0-east', '0_0-south'}
    assert rows['-1_0-east']['camera'][1] == [0, 2, 2]
    assert not rows['-1_0-building']['onRoute']
    assert rows['-1_0-street']['feature'] == 42
    assert rows['0_0-bridge-0']['onRoute']
    assert rows['0_0-bridge-0']['camera'][1] == [1, 7, 1]


def test_depth_mask_separates_restoration_noise():
    def frame(values):
        image = Image.new('L', (len(values), 1))
        image.putdata(values)
        buf = BytesIO()
        image.save(buf, format='PNG')
        return base64.b64encode(buf.getvalue())

    mask, noise, image = compare([frame([0, 255, 50]), frame([4, 0, 53]), frame([0, 254, 50])])
    assert mask.tolist() == [[True, False, False]]
    assert noise == 1
    assert image.getpixel((0, 0)) == (255, 0, 170)
    assert image.getpixel((1, 0)) == (255, 180, 0)


def test_street_without_traffic_lines_uses_packed_pavement():
    size = 16
    grid = bytearray((size+2)**2)
    for z in range(1, size+1):
        grid[z*(size+2)+5] = 1
    raw = dict(i=-1, k=0, factor=1, ground=base64.b64encode(grid).decode(),
               blocked=base64.b64encode(bytes(37)).decode(),
               h=base64.b64encode(b'\xc8\x00'*289).decode(),
               roads=[], paths=[], buildings=[])
    files = {'city.json': json.dumps(dict(cells=['-1_0'], materials=['soil', 'asphalt'], tileSize=size)).encode(),
             'paths.rc': gzip.compress(b'{"routes":{},"bridges":[]}'),
             'tiles/-1_0.rc': gzip.compress(json.dumps(raw).encode())}
    terrain, street = views(City(files.__getitem__), 0, (0, 1), None)
    assert terrain['kind'] == 'terrain'
    assert street['kind'] == 'street'
    assert street['camera'] == [[-11.5, 3.7, 2.5], [-11.5, 3, 14.5], 66]
