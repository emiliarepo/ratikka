"""Protect the walkable court at the restored Hakaniemi Market Hall."""
import numpy as np
from compiler import market
from compiler.height_owners import Ground


def test_court_does_not_drag_down_the_edges(monkeypatch):
    monkeypatch.setattr(market, 'X0', 247)
    monkeypatch.setattr(market, 'Z0', -1178)
    h = np.full((126, 103), 2.85, np.float32)
    h[47:69, 33:53] = .34
    roof = h.copy()
    market.restore(Ground(h=h))
    assert h.min() > 2.48
    assert h.max() <= 2.85
    assert np.all(h >= roof)
    assert np.array_equal(h[0], roof[0])
    assert np.array_equal(h[-1], roof[-1])


def test_excavation_continues_beyond_the_south_wall(monkeypatch):
    monkeypatch.setattr(market, 'X0', 247)
    monkeypatch.setattr(market, 'Z0', -1178)
    h = np.full((126, 103), 2.85, np.float32)
    sites = [(283, -1116), (283, -1087), (322, -1099), (286, -1076)]
    for x, z in sites:
        h[z+1178, x-247] = .34
    market.restore(Ground(h=h))
    assert h.min() > 2.5
