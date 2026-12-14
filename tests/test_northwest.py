"""Independent ground tests without a city build or source downloads."""
from types import SimpleNamespace

import numpy as np
import pytest
import shapely as sh

from compiler import landings, nelonen, ysi
from compiler.geo import Feature, Layer
from compiler.objects import building_data, prism
from compiler.walls import footprint


def test_terminal_level_precedes_rail_fitting(monkeypatch):
    x, z = -1520, -4230
    monkeypatch.setattr(landings, 'X0', x)
    monkeypatch.setattr(landings, 'Z0', z)
    monkeypatch.setattr(landings, 'X1', -1320)
    monkeypatch.setattr(landings, 'Z1', -4030)
    ground = SimpleNamespace(h=np.full((201, 201), 27.8), water=np.zeros((201, 201), bool))
    outline = sh.box(-1480, -4200, -1395, -4135).exterior
    ways = Layer([Feature('w457493348', outline, {'name': 'Ilmalantori'})])
    at = lambda a, b: (b-z, a-x)
    ground.water[at(-1450, -4180)] = True
    ysi.square(ground, ways)
    for xy in [(-1428, -4187), (-1443, -4150), (-1424, -4110), (-1444, -4072)]:
        assert 40 < ground.h[at(*xy)] < 40.55
    # Keep lower streets, wet vertices and the outer lattice unchanged.
    for xy in [(-1430, -4225), (-1450, -4180), (-1495, -4163), (-1420, -4050)]:
        assert ground.h[at(*xy)] == 27.8
    original = ground.h.copy()
    ways.by_id['w457493348'].g = sh.LineString([(-1460, -4135), (-1424, -4110)])
    with pytest.raises(ValueError, match='Ilmalantori'):
        ysi.square(ground, ways)
    assert np.array_equal(ground.h, original)


def test_tilkanvierto_soffit_is_never_a_footprint():
    whole = sh.box(3, 5, 6, 51)
    piers = sh.union_all([sh.box(3, z, 6, z+1) for z in [5, 31, 50]])
    mesh = prism(whole, 7.99, 18.70)
    floor = mesh[:2, ::-1].copy()
    floor[:, :, 1] = 7.99
    mesh = np.concatenate((mesh, floor))
    original = mesh.copy()
    changed = nelonen.tilkka_mesh(mesh, piers)
    assert np.array_equal(mesh, original)
    assert np.allclose(changed[:2], original[:2])
    assert np.allclose(changed[len(original)-2:len(original), :, 1], 14.85)
    packed = dict(mesh=True, **building_data(changed, np.array([96, 0, 96])))
    walls = footprint(packed, 0, 0, lambda pts: np.full(len(pts), 8.15))
    assert sh.union_all([sh.Polygon(a, b) for a, *b in walls]).equals(piers)
    mesh[-1, 0, 1] = 11
    with pytest.raises(ValueError, match='shell levels'):
        nelonen.tilkka_mesh(mesh, piers)
