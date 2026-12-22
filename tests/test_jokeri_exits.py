import numpy as np
import pytest
import shapely as sh

from compiler.geo import Feature, Layer
from compiler.jokeri_exits import HEAD, REACH, open_walls


def tunnel():
    """A lining at z = 0 and the outer wall at z = 5, both 24 m long and 8 m high."""
    walls = [[[x, 24., z], [x+3, 24., z], 15.] for z in (0., 5.) for x in range(0, 24, 3)]
    return dict(way='w1', walls=walls, members=['roof'],
                lining=[[[x, 23., 0.] for x in range(0, 27, 3)], [[x, 23., -8.] for x in range(0, 27, 3)]])


def path(ident, *points, **tags):
    return Feature(ident, sh.LineString(points), {'highway': 'footway', **tags})


def flat(points):
    return np.full(len(points), 17.)


def gap(deck, z, y=17.5):
    """Where a person can pass one wall."""
    closed = sh.union_all([sh.LineString([a[::2], b[::2]]) for a, b, base in deck['walls'] if a[2] == z and base < y+1.8])
    return sh.LineString([(0, z), (24, z)]).difference(closed)


def test_path_at_floor_level_gets_a_door_with_a_lintel():
    deck = tunnel()
    assert open_walls(deck, Layer([path('w2', (10.5, -3), (10.5, 9))]), flat) == 2
    for z in (0., 5.):
        assert gap(deck, z).length == pytest.approx(2*REACH, abs=.02)
        assert gap(deck, z).centroid.x == pytest.approx(10.5, abs=.01)
        above = [base for a, b, base in deck['walls'] if a[2] == z and base > 15]
        assert above and set(above) == {17+HEAD}
    assert deck['openings'] == [[0, 2], [0, 3], [0, 4]]


@pytest.mark.parametrize('ways,height', [
    ([path('w2', (10, -3), (10, 9))], lambda p: 17+5*(np.asarray(p)[:, 1] > .5)-5*(np.asarray(p)[:, 1] > 9)),
    ([path('roof', (10, -3), (10, 9))], flat),
    ([path('w2', (10, -3), (10, 9), bridge='yes')], flat),
    ([path('w2', (10, -3), (10, 9))], lambda p: np.full(len(p), 25.)),
    ([path('w2', (10, 1), (20, 4))], flat),
    ([path('w2', (10, -3), (10, 9), highway='primary')], flat),
])
def test_other_walls_stay_closed(ways, height):
    deck = tunnel()
    walls = [list(w) for w in deck['walls']]
    done = open_walls(deck, Layer(ways), height)
    assert deck['walls'][:8] == walls[:8] and (done == 0 or gap(deck, 0.).is_empty)
