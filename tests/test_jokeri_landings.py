"""Upper roads must reach the slab without lifting the track or a lower path."""
from types import SimpleNamespace

import numpy as np
import pytest
import shapely as sh
from scipy.ndimage import map_coordinates

from compiler.geo import Feature, Layer
from compiler.jokeri_passages import landings


def road(key, start, end, **tags):
    return Feature(key, sh.LineString([start, end]), dict(highway='cycleway', **tags))


@pytest.mark.parametrize('reverse', [False, True])
def test_upper_approach(monkeypatch, reverse):
    for name, value in dict(X0=0, Z0=0, X1=120, Z1=60).items():
        monkeypatch.setattr('compiler.landings.'+name, value)
    h = np.full((61, 121), 10., dtype='f')
    water = np.zeros_like(h, dtype=bool)
    water[32, 65] = True
    land = SimpleNamespace(h=h, water=water, height=lambda xy: map_coordinates(h, xy.T[::-1], order=1))
    deck = road('deck', (5, 30), (60, 30), bridge='yes')
    model = Feature('span', deck.g.buffer(2), dict(axis=[5, 30, 1, 0, 55, 11.5, 11.5, 0],
                                                  members=['deck']))
    ends = [(60, 30), (115, 30)]
    link = road('path', *ends[::-1] if reverse else ends)
    area = sh.box(20, 0, 32, 60)

    def apply(links, corridor=area):
        landings(SimpleNamespace(land=land, ways=Layer([deck, *links])), model, corridor)

    apply([link, road('branch', (60, 30), (80, 55))])
    apply([road('other', *ends, bridge='yes')])
    apply([link], sh.box(50, 0, 59, 60))
    np.testing.assert_array_equal(h, 10.)
    h[30, 80] = 4
    apply([link])
    assert h[30, 60] == 10
    h[30, 80] = 10
    apply([link])
    np.testing.assert_array_equal(h[29:32, 60], 11.5)
    assert np.abs(np.diff(h[30, 60:])).max() < .06
    assert h[32, 65] == 10
    np.testing.assert_array_equal(h[:, :50], 10.)
    np.testing.assert_array_equal(h[:, 100:], 10.)
