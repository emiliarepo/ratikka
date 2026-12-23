"""The full map in squares, without a city."""
import base64
import gzip
import io
import json

from PIL import Image
import shapely as sh

from compiler import map_squares as squares, minimap
from tests.test_minimap import atlas, square, unpack


def city(tmp_path):
    whole, png = atlas(), io.BytesIO()
    Image.new('LA', (8, 8), (0, 90)).save(png, 'PNG')
    whole.update(platforms=[], relief=dict(bounds=[-1000, -1000, 2000, 2000], png=base64.b64encode(png.getvalue()).decode()))
    # A path crosses a corner of the squares, and a street has its longest stretch in the next one.
    whole['layers']['lane'] = [[8, [[1000, 500], [1100, 500]], None]]
    whole['layers']['street'] = [[9, [[1000, 40], [1010, 40], [1210, 40]], 'Pitkäkatu']]
    (tmp_path/'kartta.rc').write_bytes(gzip.compress(json.dumps(whole).encode()))
    (tmp_path/'city.json').write_text('{"cells":["0_0"],"extras":["piers.rc","minimap.rc"]}')
    squares.write(tmp_path)
    read = lambda name: json.loads(gzip.decompress((tmp_path/name).read_bytes()))
    return whole, json.loads((tmp_path/'city.json').read_text())['extras'], read


def test_every_shape_is_in_the_squares_that_it_touches(tmp_path):
    whole, extras, read = city(tmp_path)
    assert extras[:3] == ['piers.rc', 'minimap.rc', 'map-index.rc']
    here = {name: read(name) for name in extras[3:]}
    assert 'map-0-0.rc' in here and all(squares.FILE.fullmatch(name) for name in here)
    lanes = [unpack(p) for name in ('map-0-0.rc', 'map-1-0.rc') for p in here[name]['layers']['lane']]
    assert lanes == [[(1000, 500), (1032, 500)], [(1016, 500), (1100, 500)]]
    # Small houses stay, each whole and once.
    houses = [unpack(p) for one in here.values() for p in one['layers'].get('buildings', [])]
    assert sorted(houses) == sorted([tuple(p) for p in way[1]] for way in whole['layers']['buildings'])
    assert [one['names'] for one in here.values() if one['names'] and one['names'][0][0] == 'Pitkäkatu'] == [[['Pitkäkatu', 1110, 40, 0, 200]]]
    assert here['map-1-0.rc']['names']


def test_parks_keep_their_shape(tmp_path):
    whole, extras, read = city(tmp_path)
    shown = []
    for name in extras[3:]:
        area = sh.Polygon()
        for path in read(name)['layers'].get('green', []):
            area = area.symmetric_difference(sh.Polygon(unpack(path)))
        shown.append(area)
    source = sh.union_all([sh.Polygon(way[1]).buffer(0) for way in whole['layers']['green']])
    assert sh.union_all(shown).symmetric_difference(source).area < source.area*.002


def test_a_second_run_leaves_no_old_squares(tmp_path):
    _, extras, _ = city(tmp_path)
    (tmp_path/'map-9-9.rc').write_bytes(b'old')
    squares.write(tmp_path)
    assert json.loads((tmp_path/'city.json').read_text())['extras'] == extras
    assert not (tmp_path/'map-9-9.rc').exists()


def test_the_index_has_what_belongs_to_no_square(tmp_path):
    _, _, read = city(tmp_path)
    index = read(squares.INDEX)
    assert unpack(index['sea'][0]) == [tuple(p) for p in square(1000, -900, 300)]
    assert Image.open(io.BytesIO(base64.b64decode(index['relief']['webp']))).size == (4, 4)
    assert minimap.NAME != squares.INDEX
