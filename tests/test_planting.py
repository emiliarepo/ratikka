"""Invented trees and lamps keep off mapped paths, however narrow."""
from collections import Counter, defaultdict
from types import SimpleNamespace

import numpy as np
from shapely import LineString, Point, box

from compiler.geo import GRID, X0, Z0, Feature, Layer
from compiler.layout import GRASS, WOOD
from compiler.space import Space

# Crosses the metre grid at an angle, so most of it falls between the grid points.
PATH = LineString([(3, 20), (189, 143.4)])


def wood(*ways, ground=WOOD):
    space = object.__new__(Space)
    space.ground = np.full(GRID, 0, dtype=np.uint8)
    space.ground[-Z0:192-Z0, -X0:192-X0] = ground
    space.forbid = np.zeros(GRID, dtype=bool)
    space.canopy, space.plants, space.greens = None, {(0, 0): []}, Layer([])
    space.city = SimpleNamespace(
        land=SimpleNamespace(height=lambda p: np.full(len(p), 4., dtype=np.float32), sea=Layer([])),
        tracks=Layer([]), buildings=Layer([]), platforms=Layer([]), ways=Layer(ways))
    return space.understory(0, 0, box(0, 0, 192, 192), distance=100.)


def way(line, **tags):
    return Feature('w1', line, dict(highway='path') | tags)


def on(plants, line, reach, kinds=('pine', 'spruce', 'birch', 'linden', 'bush')):
    return [p for p in plants if p[4] in kinds and line.distance(Point(p[0], p[2])) < reach]


def test_a_forest_path_is_free_and_the_wood_beside_it_is_the_same():
    before, after = wood(), wood(way(PATH))
    assert len(on(before, PATH, 1)) > 5
    assert not on(after, PATH, 1)
    kept = [p for p in before if PATH.distance(Point(p[0], p[2])) > 1.3]
    assert [p for p in after if PATH.distance(Point(p[0], p[2])) > 1.3] == kept


def test_a_wide_path_clears_its_own_width_and_a_tunnel_nothing():
    assert not on(wood(way(PATH, width='5')), PATH, 2.8)
    assert wood(way(PATH, tunnel='yes')) == wood()


def test_grass_grows_up_to_the_edge():
    plants = wood(way(PATH), ground=GRASS)
    assert not on(plants, PATH, .6, ('grass', 'flower'))
    assert on(plants, PATH, 1., ('grass', 'flower'))


def lamps(*paths):
    street = Feature('w9', LineString([(10, 50), (110, 50)]), dict(highway='residential'))
    space = object.__new__(Space)
    space.props, space.forbid = defaultdict(list), np.zeros(GRID, dtype=bool)
    space.greens, space.furniture = Layer([]), Layer([])
    none = Layer([])
    space.city = SimpleNamespace(
        counts=Counter(), buildings=none, tracks=none, platforms=none, crossings=none, ways=Layer([street]), streets=none,
        roads=SimpleNamespace(of={'w9': 1}, width=lambda _: 5.),
        land=SimpleNamespace(at=lambda x, z: 4., water=np.zeros(GRID, dtype=bool)))
    space.fill_offroute_streetlife(Layer([street]), Layer(paths))
    return [p for rows in space.props.values() for p in rows if p[0] == 'light']


def test_a_lamp_moves_to_the_side_without_a_footway():
    free = lamps()
    north, south = (LineString([(0, z), (120, z)]) for z in (46.6, 53.4))
    assert {p[3] for p in free} == {46.65, 53.35}
    moved = lamps(Feature('w1', north, {}))
    assert len(moved) == len(free) and {p[3] for p in moved} == {53.35}
    assert not lamps(Feature('w1', north, {}), Feature('w2', south, {}))
