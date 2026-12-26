"""Upper roads must reach the slab without lifting the track or a lower path."""
from types import SimpleNamespace

import numpy as np
import pytest
import shapely as sh
from scipy.ndimage import map_coordinates

from compiler.geo import Feature, Layer
from compiler.height_owners import Ground
from compiler.jokeri_passages import front, landings


def road(key, start, end, **tags):
    return Feature(key, sh.LineString([start, end]), dict(highway='cycleway', **tags))


@pytest.mark.parametrize('reverse', [False, True])
def test_upper_approach(monkeypatch, reverse):
    for name, value in dict(X0=0, Z0=0, X1=120, Z1=60).items():
        monkeypatch.setattr('compiler.landings.'+name, value)
    h = np.full((61, 121), 10., dtype='f')
    water = np.zeros_like(h, dtype=bool)
    water[32, 65] = True
    land = Ground(h=h, water=water, x0=0, z0=0, height=lambda xy: map_coordinates(h, xy.T[::-1], order=1))
    deck = road('deck', (5, 30), (60, 30), bridge='yes')
    model = Feature('span', deck.g.buffer(2), dict(axis=[5, 30, 1, 0, 55, 11.5, 11.5, 0],
                                                  members=['deck']))
    ends = [(60, 30), (115, 30)]
    link = road('path', *ends[::-1] if reverse else ends)
    area = sh.box(20, 0, 32, 60)

    def apply(links, corridor=area):
        landings(SimpleNamespace(land=land, ways=Layer([deck, *links])), model, corridor)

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
    # A street in short pieces, or with a branch at the bridge, climbs to the deck as well.
    for links in ([link, road('branch', (60, 30), (62, 55))],
                  [road('near', (60, 30), (68, 30)), road('far', (68, 30), (115, 30))]):
        h[:] = 10
        apply(links)
        np.testing.assert_allclose(h[30, 60:90:5], np.maximum(11.5-.08*np.arange(0, 30, 5), 10), atol=.01)
        np.testing.assert_array_equal(h[:, :50], 10.)


def test_no_hillside_comes_through_the_front_of_a_tunnel(monkeypatch):
    for name, value in dict(X0=0, Z0=0, X1=80, Z1=60).items():
        monkeypatch.setattr('compiler.landings.'+name, value)
    # The tunnel runs from x = 20 to 60 below a hill. The survey smears the hill over the first metres outside.
    x = np.arange(81)
    h = np.repeat(np.interp(x, [16, 23, 57, 64], [10, 16, 16, 10])[None], 61, axis=0).astype('f')
    before = h.copy()
    sides = [np.array([[20., 10, z], [40, 10, z], [60, 10, z]]) for z in (34, 26)]
    land = Ground(h=h, water=np.zeros(h.shape, bool), routes=[])
    front(land, sides)
    front(land, [side[::-1] for side in sides])
    assert (h <= before).all()
    # Across the whole front wall the ground is low in front of it, and free to rise further out.
    assert h[23:38, 19:22].max() < 10.1 and h[23:38, 59:62].max() < 10.1
    # The hill behind the walls and beside them stays.
    np.testing.assert_array_equal(h[:, 23:58], before[:, 23:58])
    np.testing.assert_array_equal(h[:21], before[:21])
    np.testing.assert_array_equal(h[40:], before[40:])
