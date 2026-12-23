import numpy as np
import pytest
from rasterio.features import rasterize
from rasterio.transform import Affine
import shapely as sh

from compiler.burn import burn, shapes

N = 60
WINDOWS = [Affine.translation(-.5, -.5), Affine.translation(4-1/3, 6-1/3) @ Affine.scale(1/3),
           Affine.translation(-20, 13) @ Affine.scale(1/33, 1)]


def star(rng, at, size, corners):
    angle = np.sort(rng.uniform(0, 2*np.pi, corners))
    reach = size*rng.uniform(.2, 1, corners)
    return sh.make_valid(sh.Polygon(np.column_stack((np.cos(angle), np.sin(angle)))*reach[:, None]+at))


def scene(seed):
    """Overlapping shapes of all kinds. Some are whole metres, so their edges meet cell centres."""
    rng = np.random.default_rng(seed)
    out = []
    for value in range(1, 90):
        g = star(rng, rng.uniform(-40, 100, 2), rng.choice([3, 25, 400]), int(rng.integers(3, 200)))
        if value % 3 == 0:
            g = g.difference(sh.union_all([star(rng, rng.uniform(-40, 100, 2), 9, 12) for _ in range(6)]))
        if value % 4 == 0:
            g = sh.set_precision(g, 1)
        if value % 5 == 0:
            g = sh.MultiPolygon([p for p in sh.get_parts(sh.union(g, star(rng, rng.uniform(-40, 100, 2), 9, 7)))
                                 if p.geom_type == 'Polygon'])
        if value % 11 == 0:
            g = sh.LineString(rng.uniform(-40, 100, (5, 2)))
        if not g.is_empty:
            out.append((g, value))
    return out


@pytest.mark.parametrize('transform', WINDOWS)
@pytest.mark.parametrize('seed', range(12))
def test_every_cell_matches_the_whole_shapes(seed, transform):
    entries = scene(seed)
    whole = rasterize(entries, out=np.zeros((N, N), 'u1'), transform=transform)
    assert np.array_equal(burn(entries, np.zeros((N, N), 'u1'), transform), whole)


def test_distant_rings_and_corners_are_left_out():
    circle = sh.Point(0, 0).buffer(1000, quad_segs=500)
    yard = circle.difference(sh.box(500, 500, 510, 510))
    [(found, value)] = shapes([(yard, 7), (sh.box(300, 300, 310, 310), 8)], (N, N), WINDOWS[0])
    assert value == 7 and len(found['coordinates']) == 1 and len(found['coordinates'][0]) == 1
    assert len(found['coordinates'][0][0]) < 12
