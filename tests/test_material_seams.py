import math
from types import SimpleNamespace

from affine import Affine
import pytest
from shapely import box

from compiler import space
from compiler.geo import Feature, Layer
from compiler.layout import GRAVEL, WOOD


def read_texel(array, origin, factor, point):
    """Same floor and one-pixel guard address used by the game and collision query."""
    x, z = (math.floor((p - o) * factor) + 1 for p, o in zip(point, origin))
    return array[z, x]


@pytest.mark.parametrize('axis', ('x', 'z'))
@pytest.mark.parametrize('factors', ((1, 3), (3, 1)))
def test_generated_forest_path_stays_registered_across_mixed_tiles(monkeypatch, axis, factors):
    # Use small adjacent tiles with negative coordinates and a narrow, mapped
    # connector that crosses the seam away from the metre vertices.
    monkeypatch.setattr(space, 'T', 4)
    monkeypatch.setattr(space, 'X0', -8)
    monkeypatch.setattr(space, 'Z0', -8)
    wood = Feature('wood', box(-8, -8, 8, 8), dict(material=WOOD, priority=2))
    bounds = (-4, -1.78, 4, -.62)
    if axis == 'z':
        a, b, c, d = bounds
        bounds = (b, a, d, c)
    path = Feature('mapped-path', box(*bounds), dict(material=GRAVEL, priority=7))
    city = space.Space.__new__(space.Space)
    city.city = SimpleNamespace(surfaces=Layer([wood, path]))
    city.trackbeds = Layer([])
    city.ground = space.paint([wood, path], (17,17), Affine.translation(-8.5,-8.5))

    tiles = ((-1,-1), (0,-1)) if axis == 'x' else ((-1,-1), (-1,0))
    left, right = (city.textures(*tile, factor) for tile, factor in zip(tiles, factors))
    origins = tuple((i*4,k*4) for i,k in tiles)
    # Interior and guard strip should agree at the intended centre in the
    # neighbour. The adjacent forest should not turn into a second path.
    for u in (-.5, -.16, .16, .5):
        centre, forest = (u, -1.5), (u, -.5)
        if axis == 'z':
            centre, forest = centre[::-1], forest[::-1]
        for array, origin, factor in zip((left, right), origins, factors):
            if all(-1/factor <= p-q < 4+1/factor for p, q in zip(centre, origin)):
                assert read_texel(array, origin, factor, centre) == GRAVEL
                assert read_texel(array, origin, factor, forest) == WOOD
