"""Line 7 crossing regressions on small windows of the etelä cache."""
import json
from types import SimpleNamespace

import numpy as np
import pytest
import rasterio
import shapely as sh
from scipy.ndimage import map_coordinates

from compiler import korkeus, landings, rail, seiska, vitoset
from compiler.geo import CACHE, ORIGIN, SOUTH, Feature, Layer, read, xz
from compiler.height_owners import Ground
from compiler.terrain import project_rail

ROOT = CACHE/'etela'


def test_subset():
    seiska.prepare(SimpleNamespace(routes=[SimpleNamespace(key='13-0')]))


def _city(rails, monkeypatch):
    ids = {f'w{i}' for i in (696192175, 772942444, 772942447, 696192131, 696192133,
           696192163, 696192164, 696192167, 696192168, 696192172, 203860681,
           28563029, 26427987, 26427985, 26427986, 26427992, 28582275, 21486415,
           82888419, 25601475, 316358461, 19836000, 34140075)}
    with (ROOT/'osm/features.jsonl').open() as stream:
        ways = Layer(Feature(i, sh.LineString(xz(c)), p)
                     for i, p, c in map(json.loads, stream) if i in ids)
    streets = []
    for f in read(ROOT/'helsinki/normalized/streets.geojson')['features']:
        p = f['properties']
        if p.get('paatyyppi') == 'Silta':
            streets.append(Feature('s'+str(p['source_id']), sh.transform(
                sh.geometry.shape(f['geometry']), xz), p))
    water = sh.union_all([sh.transform(sh.geometry.shape(f['geometry']), xz)
                          for f in read(ROOT/'helsinki/normalized/water.geojson')['features']])
    sh.prepare(water)
    patches = []

    def patch(land, bounds):
        a, b, c, d = np.rint(bounds).astype(int)
        for k, v in zip(('X0','Z0','X1','Z1'), (a,b,c-1,d-1)):
            monkeypatch.setattr(landings, k, v)
        land.h = np.zeros((d-b, c-a))
        land.water = sh.contains_xy(water, np.arange(a, c), np.arange(b, d)[:, None])
        p = landings.Patch(land, bounds)
        with rasterio.open(ROOT/'helsinki/raw/terrain.tif') as src:
            p.h[:] = np.array(list(src.sample(ORIGIN+p.pts*[1,-1]))).reshape(p.h.shape)
        p.h[~p.dry] = -1.6
        patches.append(p)
        return p

    monkeypatch.setattr(seiska, 'Patch', patch)
    city = SimpleNamespace(land=Ground(canals=[]), routes=rails, ways=ways,
                           streets=Layer(streets), shore=SimpleNamespace(by_way={}),
                           crossings=Layer([ways.by_id['w696192175']]), kansi_blocks=[])
    seiska.prepare(city)
    return city, patches, water


def _height(p, xy):
    return map_coordinates(p.h, (xy-p.pts[0]).T[::-1], order=1, mode='nearest')


def _check(rails, city, patches, water):
    assert len(city.crossings) == 3
    atlantic, road, walk = city.crossings
    assert city.land.canals == [atlantic, road]
    for deck, p in zip(city.crossings, patches, strict=True):
        assert deck.get('faces')
        assert all(city.shore.by_way[m] is deck for m in deck.get('members'))
        axis = deck.get('axis')
        xy = sh.get_coordinates(deck.g.exterior.segmentize(.5))
        s = (xy-axis[:2])@axis[2:4]
        ends = xy[np.minimum(s, axis[4]-s)<1]
        assert np.max(abs(_height(p, ends)-seiska.grade(axis, ends))) < .12
        for r in rails:
            xy = sh.get_coordinates(deck.g.intersection(r.line).segmentize(.1))
            if not len(xy):
                continue
            h = project_rail(r, xy)[2]
            level = seiska.grade(axis, xy)
            if deck is walk:
                assert np.max(abs(h-_height(p, xy)-.035)) < .05
                assert np.min(level-deck.get('depth')-h) > 5.5
            else:
                assert np.max(abs(level+.035-h)) < .09
    assert np.all(patches[0].h[~patches[0].dry] == -1.6)
    # Changes to the bridge inventory need an explicit grade review.
    sources = {f.id for r in rails for f in city.streets.near(r.line)}
    assert sources == {f's{i}' for i in (
        616159, 43318, 43364, 43449, 43489, 113413, 113416, 413374, 570758,
        *range(572395, 572407), 636389, 570171, 654256, 654257, 654258)}
    for r in rails:
        wet = r.line.intersection(water)
        assert sh.get_num_geometries(wet) == (1 if r.key == '7-0' else 3)
        assert wet.difference(atlantic.g).difference(
            sh.Polygon(city.ways.by_id['w34140075'].g)).length < .1
    for ident in ('w25601475', 'w316358461', 'w19836000'):
        xy = sh.get_coordinates(road.g.intersection(city.ways.by_id[ident].g).segmentize(.25))
        h = _height(patches[1], xy)
        assert 12.9 < h.min() <= h.max() < 13.6
        assert np.min(seiska.grade(road.get('axis'), xy)-road.get('depth')-h) > 5.8
    for r in rails:
        for hz in (15, 60):
            poses = r.pose(np.arange(0, r.line.length, 12/hz))
            assert np.max(abs(np.diff(poses[:, 1])))*hz/12 < korkeus.STEEPEST+.002


@pytest.mark.skipif(not SOUTH, reason='Use RATIKKA_LINES=12,13,11,2,3')
def test_seven(monkeypatch):
    if not (ROOT/'helsinki/raw/terrain.tif').is_file():
        pytest.skip('Requires the local etelä and rail caches')
    routes = vitoset.routes(read(CACHE/'rails/routes.json')['routes'], True)
    rails = [routes[k] for k in seiska.CONTROLS]
    with rasterio.open(ROOT/'helsinki/raw/terrain.tif') as src:
        grid, transform = src.read(1), ~src.transform

    def height(xy):
        col, row = transform @ (ORIGIN[0]+xy[:,0], ORIGIN[1]-xy[:,1])
        return map_coordinates(grid, [row-.5, col-.5], order=1, cval=-9999)

    with (ROOT/'osm/features.jsonl').open() as stream:
        ways = Layer(Feature(k, sh.LineString(xz(c)), p) for k, p, c in map(json.loads, stream)
                     if k in ('w1115650137', 'w1115650138'))
    with pytest.MonkeyPatch.context() as patch:
        patch.setattr(rail,'FULL',False)  # This control uses the smaller Etelä DEM.
        base = rail.alignments(height, ways)
    # Exercise the controls independently of which optional services are enabled.
    weights = []
    for r in rails:
        r.h = korkeus._surface(r, height, seiska.CONTROLS[r.key])
        best = np.full_like(r.h, .65)
        for ref in base:
            if ref.key in seiska.CONTROLS:
                continue
            d, _, h = project_rail(ref, r.xy)
            use = d < best
            best[use], r.h[use] = d[use], h[use]
        weights.append(np.where(best < .65, 1e5, 1.))
        r.finish()
    fitted = korkeus._fit(rails, np.concatenate(weights), np.concatenate([r.h for r in rails]))
    for r, h in zip(rails, fitted, strict=True):
        r.h = h
        r.finish()
    bridges = rail.bridge_sections(*base[:2])
    seiska.register(bridges, routes, base)
    ranges = next(b['ranges'] for b in bridges if b['way'] == 'w34140075')
    assert ranges['7-0'] == pytest.approx([4760.11, 4835.11], abs=.03)
    assert ranges['7-1'] == pytest.approx([6437.26, 6512.25], abs=.03)
    for r in rails:
        for ref in base:
            if ref.key in seiska.CONTROLS:
                continue
            d, _, h = project_rail(ref, r.xy)
            # The 2-0 junction diverges by 25 cm near 8543 on 7-0.
            # Compare actual intersections separately from offset crossfall.
            assert np.max(abs(r.h-h)[d < .2], initial=0) < .002
            assert np.max(abs(r.h-h)[d < .5], initial=0) < .01
            xy = sh.get_coordinates(ref.line.intersection(r.line))
            if len(xy):
                delta = project_rail(r, xy)[2]-project_rail(ref, xy)[2]
                assert np.max(abs(delta)) < .004
    _check(rails, *_city(rails, monkeypatch))
