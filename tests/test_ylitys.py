"""Directed crossing audit on six small patches of the southern source cache."""
import json
from types import SimpleNamespace

import numpy as np
import pytest
import rasterio
import shapely as sh
from scipy.ndimage import map_coordinates

from compiler import landings, north, pasilansilta, rata, ylitys
from compiler.geo import CACHE, ORIGIN, Feature, Layer, read, xz
from compiler.height_owners import Ground
from compiler.terrain import project_rail
from test_korkeus import circuit  # noqa: F401 - shared fitted routes fixture


def test_subset():
    ylitys.prepare(SimpleNamespace(routes=[SimpleNamespace(key='13-0')]))


def test_crossings(circuit, monkeypatch):
    routes, base = circuit
    expected = [r.h.copy() for r in [*base, *routes.values()]]
    root = CACHE/'etela'
    if not all((root/'helsinki/normalized'/name).is_file()
               for name in ('streets.geojson', 'water.geojson')):
        pytest.skip('Requires the southern street and water inventories')
    ids = {f'w{i}' for _, _, group, *_ in ylitys.SPANS for i in group}
    ids.update(('w4253744', 'w205152114', 'w581960522', 'w34140075', 'w155457229'))
    ids.update(('w1321510986', 'w745473014', 'w18377053', 'w23910087', 'w1108024535'))
    with (root/'osm/features.jsonl').open() as stream:
        ways = Layer(Feature(k, sh.LineString(xz(c)), p)
                     for k, p, c in map(json.loads, stream) if k in ids)
    # All four operate at street level above drains and public tunnels.
    for key, tag, value, crossings in (
        ('w745473014', 'waterway', 'drain', {'2-0', '2-1'}),
        ('w1321510986', 'highway', 'unclassified', {'3-0', '3-1'}),
        ('w18377053', 'highway', 'corridor', {'3-0', '3-1'}),
        ('w1108024535', 'highway', 'cycleway', {'2-0', '2-1'}),
    ):
        f = ways.by_id[key]
        assert f.get(tag) == value and f.get('tunnel') == 'yes' and int(f.get('layer')) < 0
        assert {k for k, r in routes.items() if f.g.intersects(r.line)} == crossings
    cycle = ways.by_id['w23910087']
    main = sh.Polygon(ways.by_id['w205152114'].g)
    for k in ('3-0', '3-1'):
        assert main.contains(cycle.g.intersection(routes[k].line))

    streets = []
    for f in read(root/'helsinki/normalized/streets.geojson')['features']:
        p = f['properties']
        if p['source_id'] in {row[0] for row in ylitys.SPANS}:
            streets.append(Feature('s'+str(p['source_id']), sh.transform(sh.geometry.shape(
                f['geometry']), xz), p))

    # Only allocate the small windows touched by the production Patch calls.
    patches = []

    def patch(land, bounds):
        a, b, c, d = np.rint(bounds).astype(int)
        for k, v in zip(('X0','Z0','X1','Z1'), (a,b,c-1,d-1)):
            monkeypatch.setattr(landings, k, v)
        land.h = np.zeros((d-b, c-a))
        land.water = np.zeros_like(land.h, dtype=bool)
        p = landings.Patch(land, bounds)
        with rasterio.open(root/'helsinki/raw/terrain.tif') as src:
            p.h[:] = np.array(list(src.sample(ORIGIN+p.pts*[1,-1]))).reshape(p.h.shape)
        if a == -763:
            p.h.fill(9.14)
        patches.append(p)
        return p

    def height(p, xy):
        return map_coordinates(p.h, (xy-p.pts[0]).T[::-1], order=1, mode='nearest')

    monkeypatch.setattr(ylitys, 'Patch', patch)
    land = Ground(canals=[])
    keep = ways.by_id['w155457229']
    city = SimpleNamespace(routes=[*base, *routes.values()], streets=Layer(streets),
                           ways=ways, land=land, kansi_blocks=[], shore=SimpleNamespace(by_way={}),
                           crossings=Layer([keep, ways.by_id['w52098517']]))
    ylitys.prepare(city)
    assert city.crossings.by_id[keep.id] is keep
    assert len(city.crossings) == 6
    for r, h in zip(city.routes, expected, strict=True):
        np.testing.assert_array_equal(r.h, h)
    for p, (_, key, ids, *_) in zip(patches[:4], ylitys.SPANS, strict=True):
        deck = city.crossings.by_id[key]
        axis = deck.get('axis')
        assert deck.get('faces') and len(deck.get('kansi')) >= 2
        assert all(city.shore.by_way[f'w{i}'] is deck for i in ids)
        assert not any(deck.g.intersects(r.line) for r in base)
        for r in routes.values():
            xy = sh.get_coordinates(deck.g.intersection(r.line).segmentize(.1))
            if len(xy):
                y = project_rail(r, xy)[2]
                assert np.max(abs(height(p, xy)-y)) < .09
                assert np.min(ylitys.grade(axis, xy)-deck.get('depth')-y) > 5.2
        # Both landing edges, including each separate lane of a paired walk.
        u = np.array(axis[2:4])
        xy = sh.get_coordinates(deck.g.exterior.segmentize(.5))
        s = (xy-axis[:2])@u
        ends = xy[np.minimum(s, axis[4]-s)<1.5]
        assert np.max(abs(height(p, ends)-ylitys.grade(axis, ends))) < .12

    for key, *_ in rata.SPANS[1:]:
        depot = key == 'w581960522'
        for r in (routes['3-0'], routes['3-1']):
            xy = sh.get_coordinates(sh.Polygon(ways.by_id[key].g).intersection(r.line).segmentize(.1))
            y = project_rail(r, xy)[2]
            assert np.max(abs(height(patches[-2], xy)-y)) < .08
            gap = rata.height(*xy.T, depot)-.36-(.65 if depot else 1.04)-y
            assert np.min(gap) > (5.05 if depot else 6.8)
            if depot:
                assert np.min(gap) < 5.5  # A full-height wire would pierce the slab.

    deck, = land.canals
    assert deck.id not in city.shore.by_way
    assert len(deck.get('walls')) == 2
    assert len(city.kansi_blocks) == 2 + sum(len(d.get('kansi', [])) for d in city.crossings)
    floor = sh.get_coordinates(ways.by_id[deck.id].g.segmentize(.1))
    assert np.max(abs(height(patches[-1], floor)-4.27)) < .02
    land.height = lambda xy: height(patches[-1], xy)
    land.in_water = lambda xy: np.zeros(len(xy), dtype=bool)
    for r in (routes['2-0'], routes['2-1']):
        y, _ = north.supported(land, r)
        inside = sh.contains_xy(deck.g.buffer(2), *r.xy.T)
        assert np.max(abs(y[inside]-r.h[inside])) < .1

    # Quantify the eastern turnout discrepancy separately from the shared tracks.
    ref = {r.key: r for r in base}
    land.pasila_rows = pasilansilta.sections([ref['13-0'], ref['13-1']])
    for key, limit in [('2-0', .04), ('2-1', .14), ('13-0', .04), ('13-1', .04),
                       ('11-0', .04), ('11-1', .04)]:
        r = (routes | ref)[key]
        y = pasilansilta.deck_heights(land, r, np.full_like(r.h, np.nan))
        assert np.nanmax(abs(y-r.h)) < limit

    sea = sh.union_all([sh.transform(sh.geometry.shape(f['geometry']), xz)
                        for f in read(root/'helsinki/normalized/water.geojson')['features']])
    pitka = sh.Polygon(ways.by_id['w34140075'].g)
    for k, r in routes.items():
        wet = r.line.intersection(sea)
        assert wet.is_empty == k.startswith('2')
        assert wet.difference(pitka.buffer(1)).is_empty
