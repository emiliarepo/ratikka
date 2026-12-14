"""Small median fixture for clipped and unsplit YLRE inputs."""
from types import SimpleNamespace

import pytest
from shapely import LineString, Point, box

from compiler import meilahti
from compiler.geo import Feature, Layer
from compiler.layout import ASPHALT_CYCLE, GRASS, PAVE, SETT, TRAM


def test_no_line_three():
    city = SimpleNamespace(routes=[])
    meilahti.prepare(city)
    raw = {'i': -13, 'k': -15}
    meilahti.detail(city, raw)
    assert raw == {'i': -13, 'k': -15}


@pytest.mark.parametrize('upstream', [None, 's48812', 's48812-pavers'])
def test_local_beds_keep_crossings_and_rails(upstream):
    def strip(key, a, b, material='Nurmikivi'):
        return Feature(key, box(a, -4, b, 4), dict(materiaali=material))

    turf = strip('s48812', 0, 60)
    city = SimpleNamespace(
        streets=Layer([turf, strip('s512414', 60, 90, 'Betonikivi'), strip('s48811', 90, 130)]),
        tracks=Layer([Feature('north', LineString([(-5, 1.5), (135, 1.5)]), {}),
                      Feature('south', LineString([(-5, -1.5), (135, -1.5)]), {}),
                      Feature('extra', LineString([(-5, .5), (135, .5)]), dict(operating=True))]),
        ways=Layer([Feature('across', LineString([(20, -8), (20, 8)]), dict(highway='cycleway')),
                    Feature('bridge', LineString([(32, -8), (32, 8)]), dict(highway='footway', bridge='yes')),
                    Feature('stone', LineString([(110, -8), (110, 8)]),
                            dict(highway='cycleway', surface='paving_stones'))]),
        platforms=Layer([Feature('stop', box(53, 3, 70, 5), {})]),
        grass_beds=Layer([strip(upstream, 0, 60)] if upstream else []), counts={})
    surfaces = []

    def add(key, g, material, priority):
        surfaces.append((priority, g, material))

    meilahti._trackway(city, add)

    def at(x, z):
        return max((p, m) for p, g, m in surfaces if g.covers(Point(x, z)))[1]

    assert at(32, 0) == at(102, 0) == GRASS
    assert at(32, 3.9) == SETT
    assert at(32, 1.5) == GRASS
    for z in (-2.03, -.97, .97, 2.03):
        assert at(32, z) == TRAM
        assert at(20, z) == ASPHALT_CYCLE
        assert at(110, z) == PAVE
    assert at(55, 3.2) == at(74, 0) == PAVE
    assert city.grass_beds.touches(Point(12, 0))
    assert not city.grass_beds.touches(Point(20, 0))
    assert len(city.grass_beds) == city.counts['grass_beds'] == 2
