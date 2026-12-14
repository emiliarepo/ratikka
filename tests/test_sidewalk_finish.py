import pytest
from affine import Affine
from shapely import LineString, box

from compiler.geo import Feature
from compiler.layout import (ASPHALT_CYCLE, ASPHALT_WALK, CURB, GRASS, GRAVEL, PAVE,
                             ROAD, SETT, osm_surface)
from compiler.space import paint


def sidewalk(**tags):
    properties = dict(highway='footway', footway='sidewalk', surface='asphalt')
    properties.update(tags)
    return osm_surface(Feature('w1', LineString([(0, 0), (10, 0)]), properties))


def test_sidewalk_finish_preserves_strip_and_higher_priority_surfaces():
    path = sidewalk()
    assert path.g.equals(sidewalk(surface=None).g)
    assert path.get('path') and not path.get('road') and path.get('source') == 'w1'
    layers = [path, osm_surface(Feature('w2', LineString([(2, -3), (2, 3)]),
                                        dict(highway='residential', width='2')))]
    for x, material, priority in [(4, GRASS, 12), (5, ASPHALT_CYCLE, 13), (6, CURB, 18),
                                  (7, SETT, 16), (8, PAVE, 7.4)]:
        layers.append(Feature(str(x), box(x, -1, x+1, 1), dict(material=material, priority=priority)))
    ground = paint(sorted(layers, key=lambda f: f.get('priority')), (1, 10), Affine.translation(0, -.5))
    assert ground.tolist() == [[ASPHALT_WALK, ROAD, ROAD, ASPHALT_WALK, GRASS, ASPHALT_CYCLE,
                                 CURB, SETT, PAVE, ASPHALT_WALK]]


@pytest.mark.parametrize('tags,expected', [
    ({'surface': None}, PAVE), ({'surface': 'gravel'}, GRAVEL), ({'surface': 'sett'}, SETT),
    ({'footway': 'crossing'}, PAVE), ({'footway': None}, PAVE), ({'highway': 'cycleway'}, ASPHALT_CYCLE),
    ({'level': '1'}, PAVE), ({'layer': '1'}, PAVE), ({'indoor': 'yes'}, PAVE),
    ({'covered': 'yes'}, PAVE), ({'bridge': 'yes'}, None), ({'tunnel': 'yes'}, None),
])
def test_other_finishes_and_levels(tags, expected):
    surface = sidewalk(**tags)
    assert (surface.get('material') if surface else None) == expected
