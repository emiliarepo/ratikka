import math
from types import SimpleNamespace

from affine import Affine
import numpy as np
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
    city.city = SimpleNamespace(surfaces=Layer([wood, path]), buildings=Layer([]))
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


@pytest.mark.parametrize('factor', (1, 3))
def test_neighbour_guard_uses_the_same_repaired_paving(monkeypatch, factor):
    from compiler.layout import GRASS, PAVE

    monkeypatch.setattr(space, 'T', 4)
    city = space.Space.__new__(space.Space)
    grass = Feature('park', box(-8, -8, 8, 8), dict(material=GRASS, priority=1))
    paving = [Feature(str(x), box(x, 0, x+1/factor, 4), dict(material=PAVE, priority=2))
              for x in (-1/factor, 1/factor)]
    city.city = SimpleNamespace(surfaces=Layer([grass, *paving]), buildings=Layer([]))
    city.trackbeds = Layer([])
    west, east = [city.textures(i, 0, factor) for i in (-1, 0)]
    assert np.all(east[1:-1, 1] == PAVE)
    np.testing.assert_array_equal(west[:, -2:], east[:, :2])
    assert np.all(east[1:-1, -2] == GRASS)


@pytest.mark.parametrize('factor', (1, 3))
@pytest.mark.parametrize('tags, paved', [({}, True), (dict(location='underground'), False), (dict(layer='-1'), False)])
def test_the_ground_under_a_house_is_paved(monkeypatch, factor, tags, paved):
    from compiler.edges import _scan
    from compiler.layout import ASPHALT_WALK, GRASS, PAVE

    monkeypatch.setattr(space, 'T', 8)
    city = space.Space.__new__(space.Space)
    park = Feature('park', box(-20, -20, 20, 20), dict(material=GRASS, priority=1))
    walk = Feature('walk', box(4, -20, 6, 20), dict(material=ASPHALT_WALK, priority=2))
    city.city = SimpleNamespace(surfaces=Layer([park, walk]), buildings=Layer([Feature('house', box(-20, -20, 20, 4), tags)]))
    city.trackbeds = Layer([])
    ground = city.textures(0, 0, factor)
    assert read_texel(ground, (0, 0), factor, (2.5, 2.5)) == (PAVE if paved else GRASS)
    assert read_texel(ground, (0, 0), factor, (2.5, 6.5)) == GRASS
    # A path through the house keeps its own surface.
    assert read_texel(ground, (0, 0), factor, (5, 2.5)) == ASPHALT_WALK
    # The finer edges follow the same ground.
    monkeypatch.setattr('compiler.edges.T', 8)
    assert (PAVE in _scan(city, 0, 0, factor, 8*factor+3, False)) == paved
