from types import SimpleNamespace

import numpy as np
import shapely as sh

from compiler import olympiaranta as quay
from compiler.geo import Feature
from qa.landings import profile


def measure(sample):
    sections = [(x, np.array([x, 0]), np.array([0, 1])) for x in np.arange(-3., 3., .25)]
    return profile(SimpleNamespace(at=lambda x, z: (sample(x, z), 8, False)), 'cycle', sections)


def test_finish_change_retains_width():
    def material(x, z):
        if abs(z) > 1:
            return 'pavement'
        return 'cycle' if x < 0 else 'asphalt cycleway'

    assert measure(material)['status'] == 'continuous'
    assert measure(lambda x, z: 'asphalt' if x == 0 else material(x, z))['status'] == 'interrupted'
    assert measure(lambda x, z: 'cycle' if x < 0 and abs(z) < 1.6 else material(x, z))['status'] == 'width-step'


def test_olympia_ties_share_surveyed_bank_and_retain_court():
    keys = ('w86573676', 'w86573674', 'w86573687', 'w26692568')
    vertices = [(-153,16.3),(-106.3,26.8),(-84,35.7),(-59,41.8),(45,31.3)]
    ways = {key: Feature(key, quay.line(vertices[i:i+2]), {}) for i, key in enumerate(keys)}
    paving, cycle = quay._ties(ways)
    for feature, expected in [(paving, [15.21, 19.85]), (cycle, [18.01, 19.85])]:
        assert feature.g.is_valid and feature.g.geom_type == 'Polygon'
        edge = feature.g.intersection(quay.line([(-139.999, 10), (-139.999, 30)]))
        np.testing.assert_allclose(quay.local(sh.get_coordinates(edge))[:, 1], expected, atol=.001)
    court = quay.area([(-106, 0), (-106, 45), (50, 45), (50, 0)])
    assert cycle.g.symmetric_difference(quay._cycle(ways)).intersection(court).area < 1e-8
