"""The sign must fit one identifiable ground-floor wall."""
import numpy as np
import shapely as sh

from compiler.sources.fronts.shops import locate


def test_a_mapped_shop_needs_a_full_unbroken_wall_and_an_open_pavement():
    p = np.array([4., 1.])
    wall = 'b1', (0., 0., 10., 0.), [sh.box(0, 0, 10, 7)]
    def ground(x, z):
        return 'pavement', 2., False
    assert locate(p, [wall], ground) == (1., 'b1', wall[1], 4., 2., 5.)
    assert locate(p, [wall], lambda x, z: ('pavement', 2., True)) is None
    assert locate(p, [wall], lambda x, z: ('grass', 2., False)) is None
    assert locate(p, [wall], lambda x, z: ('pavement', x, False)) is None
    assert locate(p, [('b1', wall[1], [sh.box(0, 4, 10, 8)])], ground) is None
    assert locate(p, [wall, ('b2', (0., 2., 10., 2.), wall[2])], ground) is None
    assert locate(np.array([5., 8.]), [wall], ground) is None


def test_packed_wall_uses_the_public_side_and_keeps_reviewed_shops():
    from base64 import b64encode
    from compiler.sources.fronts.shops import extend

    a, b, c, d = (0, 0, 0), (1000, 0, 0), (1000, 700, 0), (0, 700, 0)
    tri = b64encode(np.array([[a, b, c], [c, d, a]], dtype='<i2').tobytes()).decode()
    house = dict(id='b1', tri=tri, top=7, base=0, rings=[[[[10, 10], [20, 10], [20, 5], [10, 5]]]])

    class City:
        size = 20
        keys = {'0_0'}

        def load(self, key):
            return dict(buildings=[house]), None

        def at(self, x, z):
            return 'pavement', 1., z < 10

    records = {}
    nodes = [('n1', 'Kahvi', 'cafe', np.array([14., 9.])), ('n2', 'Kukat', 'florist', np.array([16., 9.]))]
    assert extend(City(), records, nodes) == 1
    assert records['b1'][0]['shops'][0]['name'] == 'Kahvi'
    assert extend(City(), records, nodes[::-1]) == 0
