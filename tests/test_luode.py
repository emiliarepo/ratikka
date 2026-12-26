"""Source-independent checks for the northwestern pavement repairs."""
from types import SimpleNamespace

import numpy as np
import pytest
from scipy.spatial import cKDTree
from shapely import LineString, Point, box

from compiler import landings, luode
from compiler.geo import Feature, Layer, pack
from compiler.height_owners import Ground
from compiler.layout import ASPHALT_WALK, GRASS, SETT
from compiler.objects import encode
from qa import luode as audit


def _city(monkeypatch):
    # Touch only the small windows used by the pass, even on a prefix build.
    monkeypatch.setattr(landings, 'X0', -3800)
    monkeypatch.setattr(landings, 'Z0', -5100)
    h = np.zeros((3800, 4000), dtype=np.float32)
    land = Ground(h=h, water=np.zeros(h.shape, bool))
    routes = []
    for key, x, z, s, dx, dz in (('1-0', -120, -4740, 9138, 0, -1),
                                 ('1-1', -120, -4722, 985, 0, 1),
                                 ('4-1', -2748, -2533, 1895, 1, 0)):
        xy = [x, z] + np.arange(-100, 101)[:, None]*[dx, dz]
        routes.append(SimpleNamespace(key=key, xy=xy, tangent=np.tile([dx, dz], (201, 1)),
                                      station=np.arange(s-100, s+101), h=np.full(201, 12.035),
                                      tree=cKDTree(xy)))
    routes.extend(SimpleNamespace(key=k) for k in ('1T-0', '1T-1', '4-0', '8-0', '8-1', '10-0', '10-1'))
    streets = [Feature(key, Point(x, z).buffer(2), {}) for key, x, z in (
        ('s24841', -140, -4722), ('s87864', -100, -4740), ('s120995', -2748, -2516),
        ('s52410', -812, -1450), ('s29272', -2976, -4244))]
    ways = [Feature('w23815392', Point(-814.1, -1447.9), {}),
            Feature('w88146886', Point(-2977.6, -4245.5), {})]
    surfaces = [Feature('w1229897180', box(-3731, -3142, -3725, -3131), {})]
    for j, (lawn, key) in enumerate(zip((25345, 88241, 25500, 25498, 25502),
                                       (542136652, 542136653, 542136654, 542136655, 875414794))):
        x = 136+10*j
        streets.append(Feature(f's{lawn}', box(x-3, -5042, x+3, -5038),
                               dict(alueen_nimi='Pohjolankatu', material=GRASS)))
        line = LineString([(x, -5045), (x, -5035)])
        tags = dict(highway='footway', surface='paving_stones' if j < 4 else 'asphalt')
        ways.append(Feature(f'w{key}', line, tags))
        surfaces.append(Feature(f'w{key}', line.buffer(.9), {}))
    return SimpleNamespace(
        land=land, routes=routes, counts={}, streets=Layer(streets), ways=Layer(ways),
        surfaces=Layer(surfaces), bridges=Layer([]), crossings=Layer([]),
        tracks=Layer([Feature('siding', Point(-2971, -4245), {})]),
        platforms=Layer([Feature('island', Point(-812, -1446), {})]),
        trees=Layer([Feature('tree', Point(136.8, -5040), {})]),
        buildings=Layer([Feature('b750276', Point(-3725, -3136), {})]))


def test_walks_and_exclusions(monkeypatch):
    city = _city(monkeypatch)
    def at(x, z):
        return z-landings.Z0, x-landings.X0

    h = city.land.h
    h[at(-140, -4722)] = h[at(-100, -4740)] = 15
    h[at(-2976, -4245)] = h[at(-2979, -4245)] = 8
    city.land.water[at(-812, -1451)] = True
    luode.prepare(city)
    assert 12 < h[at(-140, -4722)] < 12.1
    assert 11.9 < h[at(-100, -4740)] < 12
    assert 11.8 < h[at(-2748, -2516)] < 12
    assert h[at(-812, -1450)] > 4.7
    assert h[at(-3727, -3137)] > 4.1
    assert h[at(-2979, -4245)] < 7
    assert h[at(-2976, -4245)] == 8  # siding
    assert h[at(-812, -1446)] == h[at(-812, -1451)] == 0  # island and water
    assert h[at(-120, -4740)] == h[at(-825, -1450)] == 0
    assert city.counts['surfaces'] == 11
    links = city.surfaces.features[-5:]
    assert [f.get('material') for f in links] == [SETT]*4+[ASPHALT_WALK]
    for f in links:
        lawn = city.streets.by_id[f.id.split('-')[0]].g
        assert lawn.covers(f.g) and f.get('priority') == 12.5
        assert not city.trees.touches(f.g, .35)
        assert f.g.covers(city.ways.by_id[f.get('source')].g.centroid)


def test_guards_before_writes(monkeypatch):
    luode.prepare(SimpleNamespace(routes=[]))
    city = _city(monkeypatch)
    original = city.surfaces
    city.ways.by_id['w875414794'].p['layer'] = '1'
    with pytest.raises(ValueError, match='w875414794'):
        luode.prepare(city)
    assert city.surfaces is original and not city.counts
    assert city.land.h[-1450-landings.Z0, -812-landings.X0] == 0
    del city.streets.by_id['s24841']
    with pytest.raises(ValueError, match='s24841'):
        luode.prepare(city)


def test_staged_cells_and_base_neighbours(monkeypatch, tmp_path):
    monkeypatch.setattr(audit, 'T', 4)
    monkeypatch.setattr(audit, 'CELLS', {(0, 0), (1, 0)})
    base, staged = tmp_path/'base', tmp_path/'staged'

    def write(root, i, k, bad=None):
        h = np.zeros((5, 5), '<i2')
        g = np.full((14, 14), SETT, 'u1')
        if root == base and (i, k) == (0, 0):
            h[2, 2] = 60
        if bad == 'height':
            h[2, 0] = 1
        if bad == 'guard':
            g[-2, 4] = GRASS
        pack(root/'tiles'/f'{i}_{k}.rc', dict(i=i, k=k, factor=3, h=encode(h), ground=encode(g),
                                             rails=[], walls=[], blocked=''))

    for i, k in audit.CELLS:
        write(staged, i, k)
        for di, dk in ((0, 0), (1, 0), (0, 1), (-1, 0), (0, -1)):
            write(base, i+di, k+dk)
    assert audit.check(base, staged) == dict(seams=7, steepRemoved=4, steepAdded=0)
    write(staged, 1, 0, 'height')
    with pytest.raises(ValueError, match='Height seam'):
        audit.check(base, staged)
    write(staged, 1, 0)
    write(base, 0, -1, 'guard')
    with pytest.raises(ValueError, match='Surface seam'):
        audit.check(base, staged)
