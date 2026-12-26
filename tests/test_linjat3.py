"""Small, source-independent Kallio lattice and collision regressions."""
from types import SimpleNamespace

import numpy as np
import pytest
from scipy.spatial import cKDTree
from shapely import LineString, Point, Polygon

from compiler import linjat3
from compiler.geo import Feature, Layer, X0, Z0
from compiler.height_owners import Ground


def _city():
    # Keep the fixture local even if the global extent changes.
    h = np.full((1-Z0, 400-X0), .34, dtype=np.float32)
    routes = [SimpleNamespace(key='3-'+side, tree=cKDTree([[259, -1326]]))
              for side in ('0', '1')]
    land = Ground(h=h, water=np.zeros_like(h, dtype=bool), routes=routes)
    streets = Layer(Feature(key, Point(x,z), dict(alatyyppi='Tukimuuri'))
                    for key,x,z in [('s67122',242.5,-1340.5), ('s67110',176.5,-1286.5),
                                    ('s163674',299,-1714), ('s489760',298.4,-1727),
                                    ('s76877',314,-1881)])
    buildings = Layer([
        Feature('b878828', Polygon([(179,-1337),(194,-1337),(197,-1271),(154,-1305)]), {}),
        Feature('b879253', Polygon([(211,-1364),(260,-1326),(215,-1270)]), {}),
    ])
    ways = Layer([
        Feature('w754303561', LineString([(-98.09,-2324.53),(-93,-2332),(-87,-2331)]), {}),
        Feature('w1502195150', Point(213,-1335.5), {}),
        Feature('w37101057', Point(293.8,-1674.8), {}),
        Feature('w957547850', Point(347.1,-1473.7), {}),
        Feature('w137082075', Point(130.5,-1802.1), {}),
        Feature('w178119050', Point(174.5,-1784.1), {}),
    ])
    return SimpleNamespace(land=land, routes=routes, streets=streets, buildings=buildings,
                           ways=ways, kansi_blocks=[])


def test_excavations_and_steps():
    city = _city()
    h = city.land.h
    def y(x,z):
        return h[z-Z0, x-X0]
    city.land.water[-1322-Z0, 215-X0] = True
    linjat3.prepare(city)
    assert 10.8 < y(242,-1340) < 11.4
    assert 9.4 < y(195,-1318) < 10
    assert 1 < y(211,-1337)-y(216,-1333) < 1.6
    assert 5 < y(210,-1359)-y(212,-1294) < 7
    assert y(215,-1322) == np.float32(.34)
    assert y(259,-1326) == np.float32(.34)
    assert y(215,-1614) == np.float32(.34)


def test_wall_and_driveway_grades():
    city = _city()
    h = city.land.h
    h[-1496-Z0:-1465-Z0, 340-X0:366-X0] = 18.3
    h[-2338-Z0:-2310-Z0, -104-X0:-71-X0] = 26.7
    h[-1892-Z0:-1882-Z0, 273-X0:282-X0] = 17.2
    h[-1886-Z0, 278-X0] = 15.6
    h[-1886-Z0, 276-X0] = 17.4
    linjat3.prepare(city)
    wall, = city.kansi_blocks
    assert wall.is_valid and wall.contains(Point(300,-1685))
    assert not wall.intersects(LineString([(301,-1712),(305.6,-1621)]))
    assert not wall.intersects(LineString([(297.3,-1669.6),(299.3,-1618)]))
    assert 25.5 < h[-1680-Z0,293-X0] < 26
    assert h[-1680-Z0,303-X0] == np.float32(.34)
    assert 2 < h[-1488-Z0,359-X0]-h[-1469-Z0,352-X0] < 3
    assert h[-1785-Z0,135-X0] == np.float32(.34)
    assert h[-1886-Z0,278-X0] == np.float32(17.2)
    assert h[-1886-Z0,276-X0] == np.float32(17.4)
    assert h[-2331-Z0,-90-X0] < 24
    assert h[-2321-Z0,-89-X0] == np.float32(26.7)


def test_guards_run_before_writes():
    linjat3.prepare(SimpleNamespace(routes=[]))
    city = _city()
    del city.ways.by_id['w37101057']
    with pytest.raises(ValueError,match='w37101057'):
        linjat3.prepare(city)
    assert not city.kansi_blocks
    assert np.all(city.land.h == np.float32(.34))
