from types import SimpleNamespace

import numpy as np
import pytest
from rasterio.transform import Affine
import shapely as sh

from compiler.geo import Feature, Layer
from compiler.layout import ASPHALT_WALK, GRASS, GRAVEL, PAVE, ROAD, SETT, City
from compiler.passage_floors import floors
from compiler.space import paint


def city(*ways):
    out = object.__new__(City)
    empty = Layer([])
    out.ways, out.streets, out.tracks, out.platforms = Layer(ways), empty, empty, empty
    out.land = SimpleNamespace(bridges=[], skerries=[], obsolete=set(), sea=empty, inland=empty, culverts=empty)
    return out


def way(key, points, **tags):
    return Feature(key, sh.LineString(points), tags)


def floor(*ways):
    found = floors(city(*ways))
    return found[0].get('material') if found else None


THROUGH = [(0, 0), (12, 0)]


@pytest.mark.parametrize('tags, beside, material', [
    (dict(highway='footway'), {}, PAVE),
    (dict(highway='service'), {}, ROAD),
    (dict(highway='footway', surface='sett'), dict(highway='service'), SETT),
    (dict(highway='footway'), dict(highway='footway', surface='paving_stones'), SETT),
    (dict(highway='footway'), dict(highway='service'), ASPHALT_WALK),
    (dict(highway='path'), dict(highway='footway'), PAVE),
    (dict(highway='footway'), dict(highway='path', surface='gravel'), GRAVEL),
])
def test_a_passage_has_the_floor_of_what_it_meets(tags, beside, material):
    ways = [way('a', THROUGH, tunnel='building_passage', **tags)]
    if beside:
        ways.append(way('b', [(12, 0), (30, 0)], **beside))
    assert floor(*ways) == material


def test_only_passages_at_street_level_get_a_floor():
    assert floor(way('a', THROUGH, highway='footway', tunnel='yes', layer='-1')) is None
    assert floor(way('a', THROUGH, highway='footway', tunnel='building_passage', layer='1')) is None
    assert floor(way('a', THROUGH, highway='footway', tunnel='building_passage', indoor='yes')) is None
    assert floor(way('a', THROUGH, highway='footway')) is None
    assert floor(way('a', THROUGH, highway='footway', tunnel='building_passage', railway='platform')) is None


def test_a_short_tunnel_from_wall_to_wall_gets_a_floor():
    ways = [way('a', THROUGH, highway='footway', tunnel='yes', layer='-1'), way('b', [(-9, 0), (0, 0)], highway='footway'),
            way('c', [(12, 0), (30, 0)], highway='footway')]
    world = city(*ways)
    assert not floors(world)
    world.buildings = Layer([Feature('house', sh.box(0, -9, 12, 9), {})])
    assert [f.id for f in floors(world)] == ['floor-a']
    # Below a street the house is missing.
    world.buildings = Layer([Feature('house', sh.box(6, -9, 12, 9), {})])
    assert not floors(world)


def test_the_floor_lies_on_the_grass_and_the_yard_beside_it_stays():
    lawn = Feature('lawn', sh.box(-20, -20, 40, 20), dict(material=GRASS, priority=2))
    world = city(way('a', THROUGH, highway='footway', tunnel='building_passage'))
    layers = sorted([lawn, *floors(world)], key=lambda f: f.get('priority'))
    seen = paint(layers, (40, 60), Affine.translation(-20, -20))
    assert seen[20, 26] == PAVE and np.all(seen[23:] == GRASS)


def test_the_city_lays_these_floors(monkeypatch):
    # These two look for places in Helsinki.
    monkeypatch.setattr('compiler.railcross.resolve', lambda city: [])
    monkeypatch.setattr('compiler.ajotie.throats', lambda city: [])
    world = city(way('a', THROUGH, highway='footway', tunnel='building_passage'),
                 way('b', [(12, 0), (30, 0)], highway='footway'), way('c', [(50, 0), (60, 0)], highway='footway', tunnel='yes'))
    world.road_details, world.underpass_slabs = None, []
    assert {f.id for f in world.collect_surfaces()} == {'floor-a', 'b'}
