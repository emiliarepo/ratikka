"""Small municipal window. No bake or landmark renderer required."""
from collections import defaultdict
import json
from types import SimpleNamespace

import numpy as np
import pytest
import rasterio
from scipy.ndimage import map_coordinates
import shapely as sh

from compiler import landings, olympiaranta as quay
from compiler.geo import CACHE, ORIGIN, Feature, Layer, xz
from compiler.height_owners import Ground
from compiler.kansi import index_walls
from test_korkeus import circuit  # noqa: F401


def test_subset():
    quay.prepare(SimpleNamespace(routes=[SimpleNamespace(key='13-0')]))


def test_court(circuit, monkeypatch):
    south, base = circuit
    routes = [*base, *south.values()]
    profiles = [route.h.copy() for route in routes]
    ids = {quay.COURT, *quay.KEYS, *('w'+str(k) for k in (
        39465623, 128397983, 327321390, 327321385, 1585895307, 31243936, 31243938,
        86573674, 86573687, 86573676, 86573683, 86573682, 26692568, 80326996, 155133654, 128604557,
        1109235195, 128398077, 28588837, 1408527173))}
    root = CACHE/'etela'
    with (root/'osm/features.jsonl').open() as stream:
        ways = Layer(Feature(k, sh.LineString(xz(c)), p)
                     for k, p, c in map(json.loads, stream) if k in ids)
    assert ids == set(ways.by_id)
    corner = np.array([561, 856])
    monkeypatch.setattr(landings, 'X0', corner[0])
    monkeypatch.setattr(landings, 'Z0', corner[1])
    monkeypatch.setattr(landings, 'Z1', 1111)
    z, x = np.mgrid[856:1112, 561:798]
    xy = np.column_stack((x.ravel(), z.ravel()))
    with rasterio.open(root/'helsinki/raw/terrain.tif') as src:
        h = np.array(list(src.sample(ORIGIN+xy*[1,-1]))).reshape(x.shape)
    # A sentinel water cell inside the window tests the exclusion separately.
    water = h < .34
    water[105,120] = True
    land = Ground(h=h, water=water, routes=routes)
    city = SimpleNamespace(land=land, routes=routes, ways=ways, crossings=Layer([]),
                           surfaces=Layer([]), kansi_blocks=[], counts={})
    initial = h.copy()
    quay.prepare(city)
    for route, profile in zip(routes, profiles, strict=True):
        np.testing.assert_array_equal(route.h, profile)
    np.testing.assert_array_equal(h[water], initial[water])
    changed = xy[(h != initial).ravel()]
    assert len(changed)>15000
    for route in routes:
        assert route.tree.query(changed, distance_upper_bound=6)[0].min() >= 6

    # At the outer blend the raw raster still contains the original
    # retaining wall. No new dry cliffs there, and none inside the works.
    u, v = quay.local(xy).T
    core = ((abs(u)<110) & (v>-41) & (v<30)).reshape(h.shape)
    for axis in (0, 1):
        def adjacent(mask):
            a = np.swapaxes(mask, 0, axis)
            return np.swapaxes(a[:-1] & a[1:], 0, axis)

        delta = np.diff(h, axis=axis)
        old = np.diff(initial, axis=axis)
        changed_dry = adjacent(~water) & (delta != old)
        assert np.max(abs(delta[changed_dry & adjacent(core)])) < 1
        assert not np.any(changed_dry & (abs(old)<=1) & (abs(delta)>1))

    def height(uv):
        return map_coordinates(h, (quay.world(uv)-corner).T[::-1], order=1)

    ribbon=city.surfaces.by_id[quay.COURT+'-cycling'].g
    assert ribbon.geom_type=='Polygon' and ribbon.is_valid
    for key in ('w86573676','w86573674','w86573687','w26692568'):
        xy=sh.get_coordinates(ways.by_id[key].g.segmentize(.25))
        u,v=quay.local(xy).T
        assert sh.contains_xy(ribbon,*xy[(u>-132)&(u<113)].T).all(),key
    court, stair, cycleway = city.crossings
    assert {court.id, stair.id, cycleway.id} == {quay.COURT, 'w128397983', 'w128397984'}
    for d in city.crossings:
        assert d.g.is_valid and d.get('meshLevels')
        assert all(r.line.distance(d.g)>7 for r in routes)
        tri = np.vstack([np.reshape(q, (-1,3,3)) for _,_,q in d.get('faces')])
        area = sh.area(sh.polygons(tri[:,:,[0,2]])).sum()
        assert abs(area-d.g.area)<.15
    assert {'n3340614834', 'n1006156557'} <= {key for _,key,_ in court.get('faces')}
    assert len(stair.get('bankSteps')[0]) == 16
    for p, surface in [(quay.HEAD, quay.upper), (quay.FOOT, quay.middle)]:
        point = quay.world([p])
        np.testing.assert_allclose(quay.steps(point), surface(point), atol=.001)
    # No release of the lower lane through a wall or into the stair footing.
    walls = defaultdict(list)
    index_walls(walls, city)
    assert walls[3,4] and walls[3,5]
    for key in quay.KEYS:
        lane = ways.by_id[key].g
        assert min(lane.distance(s) for s in city.kansi_blocks)>2.9
        floor = height(quay.local(sh.get_coordinates(lane.segmentize(.2))))
        assert 1.8 < floor.min() and floor.max() < 2.65
        assert abs(np.diff(floor)).max()<.01

    # Lower loading bays at the quay and both gables. Keep the portico
    # approaches on top with a continuous route to the southern landing.
    u = np.linspace(0,81,163)
    edge = height(np.column_stack((u, np.full_like(u,-32.3))))
    assert 2.3 < edge.min() and edge.max()<2.6
    for end in (-1, 81.6):
        assert height([[end,v] for v in (-14,-18.5,-25)]).max()<2.65
    for key in ('w28588837','w1408527173'):
        xy = sh.get_coordinates(ways.by_id[key].g.segmentize(.2))
        assert court.g.buffer(.1).covers(ways.by_id[key].g)
        assert quay.upper(xy).max()<8.85
        assert quay.upper(xy).min()>8.35

    ways.by_id[quay.KEYS[0]].p.pop('tunnel')
    with pytest.raises(ValueError, match='Recheck Olympiaranta'):
        quay.prepare(city)
