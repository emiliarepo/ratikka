"""The minimap's small file, without a city."""
import gzip
import json

import shapely as sh

from compiler import minimap


def square(x, z, size):
    return [[x, z], [x+size, z], [x+size, z+size], [x, z+size], [x, z]]


def atlas():
    layers = {k: [] for k in ('main', 'street', 'bridge', 'rail', 'lane', 'water', 'green', 'buildings')}
    layers['main'] = [[1, [[-5, 7], [100, 8], [200, 7]], 'Katu']]
    # Two houses with a 4 m gap, a shed, and a park of 1000 m with a clearing.
    layers['buildings'] = [[2, square(20, 20, 30), None], [3, square(54, 20, 30), None], [4, square(400, 400, 5), None]]
    layers['green'] = [[5, square(-500, 100, 200), None], [6, square(-400, 100, 200), None],
                       [7, [[600, 600], [1500, 600], [1500, 1500], [600, 1500], [600, 610], [700, 700], [700, 900],
                            [900, 900], [900, 700], [700, 700], [600, 610], [600, 600]], None]]
    return dict(version=1, bounds=[-1000, -1000, 2000, 2000], sea=[square(1000, -900, 300)], names=[], layers=layers)


def unpack(steps):
    x = z = 0
    return [(x := x+a, z := z+b) for a, b in steps]


def test_shapes_survive_in_squares():
    result = minimap.small(atlas())
    paths = {k: [unpack(w[1]) for w in ways] for k, ways in result['layers'].items()}
    assert paths['main'] == [[(-5, 7), (200, 7)]]
    assert 'lane' not in paths
    house, = paths['buildings']
    assert sh.Polygon(house).bounds == (20, 20, 84, 50)
    # Even-odd in each square, as the client fills them.
    squares = {}
    for path in paths['green']:
        x, z = path[0]
        key = x//512, z//512
        assert path[0] == path[-1]
        assert sh.box(*[v*512-8 for v in key], *[(v+1)*512+8 for v in key]).covers(sh.LineString(path))
        squares[key] = squares.get(key, sh.Polygon()).symmetric_difference(sh.Polygon(path))
    shown = sh.union_all(list(squares.values()))
    source = sh.union_all([sh.Polygon(w[1]).buffer(0) for w in atlas()['layers']['green']])
    assert shown.symmetric_difference(source).area < source.area*.03
    assert unpack(result['sea'][0]) == [tuple(p) for p in square(1000, -900, 300)]


def test_a_finished_city_gets_the_file_once(tmp_path):
    (tmp_path/'kartta.rc').write_bytes(gzip.compress(json.dumps(atlas()).encode()))
    (tmp_path/'city.json').write_text('{"cells":["0_0"],"extras":["piers.rc"]}')
    minimap.write(tmp_path)
    first = (tmp_path/'minimap.rc').read_bytes()
    minimap.write(tmp_path)
    assert (tmp_path/'minimap.rc').read_bytes() == first
    assert json.loads((tmp_path/'city.json').read_text()) == {'cells': ['0_0'], 'extras': ['piers.rc', 'minimap.rc']}
