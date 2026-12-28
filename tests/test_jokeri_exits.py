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


STOP = [dict(points=[[2., 17., -3., 1., 0.], [20., 17., -3., 1., 0.]])]
TRACK = Layer([Feature('t', sh.LineString([(0, -5), (24, -5)]), {})])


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
    assert open_walls(deck, Layer([path('w2', (10.5, -3), (10.5, 9))]), flat, STOP, TRACK) == 2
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
    done = open_walls(deck, Layer(ways), height, STOP, TRACK)
    assert deck['walls'][:8] == walls[:8] and (done == 0 or gap(deck, 0.).is_empty)


def test_tunnel_without_a_stop_stays_closed():
    deck = tunnel()
    far = [dict(points=[[200., 17., -3., 1., 0.], [240., 17., -3., 1., 0.]])]
    assert open_walls(deck, Layer([path('w2', (10, -3), (10, 9))]), flat, far, TRACK) == 0
    assert deck == tunnel()


def test_no_door_opens_beside_the_track():
    deck = tunnel()
    close = Layer([Feature('t', sh.LineString([(0, -3), (24, -3)]), {})])
    assert open_walls(deck, Layer([path('w2', (10, -3), (10, 9))]), flat, STOP, close) == 1
    assert gap(deck, 0.).is_empty and not gap(deck, 5.).is_empty


@pytest.mark.parametrize('points', [
    [(10, -3), (10, 0)],
    [(10, -3), (10, .09)],
    [(1, -.15), (22, .15)],
])
def test_path_ending_at_or_grazing_a_wall_does_not_open_it(points):
    deck = tunnel()
    assert open_walls(deck, Layer([path('w2', *points)]), flat, STOP, TRACK) == 0
    assert deck == tunnel()


def test_path_turning_into_a_stair_opens_the_wall():
    deck = tunnel()
    way = path('w2', (2, -.1), (12.5, -.1), (12.5, 3))
    assert open_walls(deck, Layer([way]), flat, STOP, TRACK) == 1
    assert gap(deck, 0).length == pytest.approx(2*REACH, abs=.02)


def test_a_shallow_stair_crossing_the_wall_keeps_its_way_out():
    deck = tunnel()
    stair = path('w2', (7, -.16), (13, .08), highway='steps')
    assert open_walls(deck, Layer([stair]), flat, STOP, TRACK) == 1
    assert not gap(deck, 0).is_empty
