import numpy as np
import pytest

from compiler.geo import CACHE
from compiler.jokeri import load
from compiler.jokeri_speeds import apply, limits
from compiler.speeds import Span


def test_cells_and_extensions():
    parts = [Span(1, 0, 1.1, 70, None), Span(2, 1.1, 1.2, 15, None),
             Span(3, 1.2, 3, 40, None)]
    assert limits(np.arange(-1, 5), parts).tolist() == [70, 70, 15, 40, 40, 40]
    with pytest.raises(ValueError):
        limits([0, 1, 1], parts)
    with pytest.raises(ValueError):
        limits([0, 1], parts[1:])
    with pytest.raises(ValueError):
        limits([0, 1], [Span(1, 0, 1, None, None)])


def test_pinned_limits():
    if not (CACHE/'rails/walks.json').exists():
        pytest.skip('Needs line 15 source cache')
    profile = load()
    evidence = apply(profile)
    for key, route in profile.routes.items():
        parts = evidence[key]
        assert len(parts) == (135 if key == '15-0' else 143)
        assert [p.way for p in parts if p.mapped is None] == ([] if key == '15-0' else [1303065069])
        assert route.limit.shape == route.station.shape
        assert (route.limit.min(), route.limit.max()) == (15, 70)
        for part in parts:
            inside = (route.chain >= part.start) & (route.chain < part.end)
            assert np.all(route.limit[inside] <= (part.mapped or 45))
