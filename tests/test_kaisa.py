"""Street, pavement and sublevel regression checks around Helsingin yliopisto."""
from types import SimpleNamespace

import numpy as np
from compiler import kaisa
from compiler.geo import Layer, X0, Z0
from compiler.height_owners import Ground


def test_fill_preserves_the_public_path_and_north_steps():
    h = np.full((1-Z0, 192-X0), 2., dtype='float32')
    h[-148-Z0:-125-Z0, 85-X0] = 10.5
    h[-148-Z0:-125-Z0, 91-X0] = 10.7
    h[-388-Z0, 43-X0] = 10.85
    city = SimpleNamespace(land=Ground(h=h), surfaces=Layer([]), counts={})
    kaisa.prepare(city)
    assert h[-388-Z0, 43-X0] == np.float32(10.85)
    for z in (-393, -384, -357, -349):
        row = h[z-Z0, 32-X0:72-X0]
        assert row.min() >= 8.95
        assert np.max(abs(np.diff(row))) < .05
    assert 10.5 < h[-143-Z0, 88-X0] < 10.7
    assert h[-151-Z0, 88-X0] == 2.
    assert city.surfaces.by_id['w23556211-court'].g.area > 400


def test_kluuvitunneli_has_two_independent_grades():
    h = np.full((1-Z0, 192-X0), 5., dtype='float32')
    kaisa.grade(Ground(h=h))
    blocks = np.zeros_like(h, dtype=bool)
    kaisa.exclude(blocks)
    for x in (164, 169, 174):
        y = h[-300-Z0:-271-Z0, x-X0]
        assert np.max(abs(np.diff(y))) < .1
        assert blocks[-280-Z0, x-X0] == (x == 169)
    assert h[-275-Z0, 164-X0] - h[-275-Z0, 169-X0] > 3
    assert blocks[-136-Z0, 88-X0]
    assert not blocks[-136-Z0, 84-X0] and not blocks[-136-Z0, 93-X0]
    for x, r, a, b, lo, hi, height, colour in kaisa.structures():
        assert x < r and a < b and height > 0 and np.isfinite([lo, hi]).all()


def test_new_walls_stay_inside_their_own_tile():
    from collections import defaultdict
    from compiler.geo import T

    walls = defaultdict(list)
    kaisa.add_walls(walls)
    assert set(walls) == {(0, -1), (0, -2)}
    for (i, k), records in walls.items():
        for key, rings in records:
            assert key in ('w303856353', 'w1549413247')
            local = np.array(rings[0]) - [i*T, k*T]
            assert local.min() > 1 and local.max() < T-1
