"""Offline circuit grading, without a terrain bake or renderer."""
import json
from types import SimpleNamespace

import numpy as np
import pytest
import rasterio
from scipy.ndimage import map_coordinates
from shapely import LineString, get_coordinates

from compiler import kierros, korkeus, rail
from compiler.geo import CACHE, ORIGIN, Feature, Layer, read, xz
from compiler.terrain import project_rail


def test_reject_missing_coverage_and_drift():
    r = SimpleNamespace(key='3-0', station=np.arange(9000), xy=np.zeros((9000, 2)))
    with pytest.raises(ValueError, match='coverage'):
        korkeus._surface(r, lambda xy: np.full(len(xy), np.nan), [])
    with pytest.raises(ValueError, match='coverage'):
        korkeus._surface(r, lambda xy: np.full(len(xy), 25.), [])
    r.key = '2-0'
    with pytest.raises(ValueError, match='Reproject'):
        korkeus._surface(r, lambda xy: np.ones(len(xy)), [[20, 5, 6, 8, 3, 0, 'w1']])


@pytest.mark.parametrize('ordinary', [.0502, .051])
def test_check_every_grade_even_on_a_route_that_climbs_helsinginkatu(ordinary):
    xy = np.array([[-300., -1800.], [-500., -1737.]])
    assert korkeus.checked_grades(xy, np.array([.07081, -.049]), ordinary)
    assert not korkeus.checked_grades(xy, np.array([.07081, -.052]), ordinary)
    assert not korkeus.checked_grades(xy, np.array([-.073, .049]), ordinary)


def test_only_helsinginkatu_may_climb_more_than_five_percent():
    # From the end of the railway bridge up the hill, the same distance north of it, and in Ilmala.
    away = np.arange(0., 250.)
    hill = SimpleNamespace(xy=np.column_stack((korkeus.FOOT[0]+away, korkeus.FOOT[1]-.2*away)))
    limit = korkeus.limits(hill)
    assert limit[0] < .02 and np.diff(limit).max() <= 1.1/korkeus.ROUND and limit[20:].min() == limit.max() == korkeus.STEEPEST
    for x, z in ((0, 400), (-950, -2450), (400, 0)):
        assert (korkeus.limits(SimpleNamespace(xy=hill.xy+(x, z))) == korkeus.EASY).all()


@pytest.fixture(scope='module')
def circuit():
    north = pytest.importorskip('compiler.north')
    if '11' not in north.LINES:
        pytest.skip('Use RATIKKA_LINES=12,13,11 for the finished reference tracks')
    city = CACHE/'etela/helsinki/raw/terrain.tif'
    osm = CACHE/'etela/osm/features.jsonl'
    if not all(p.is_file() for p in (city, osm, CACHE/'rails/routes.json')):
        pytest.skip('Requires the local etelä and rail caches')
    ways = []
    with osm.open() as stream:
        for record in stream:
            if record.startswith(('["w1115650137",', '["w1115650138",')):
                key, tags, coords = json.loads(record)
                ways.append(Feature(key, LineString(xz(coords)), tags))
    with rasterio.open(city) as src:
        assert src.crs.to_epsg() == 3879
        transform = ~src.transform
        grid = src.read(1)

    def height(xy):
        col, row = transform @ (ORIGIN[0]+xy[:,0], ORIGIN[1]-xy[:,1])
        return map_coordinates(grid, [row-.5, col-.5], order=1, cval=-9999)

    # Etelä is the five-line reference and ends before the Käpylä loop.
    with pytest.MonkeyPatch.context() as patch:
        patch.setattr(rail, 'FULL', False)
        base = [r for r in rail.alignments(height, Layer(ways)) if r.key.split('-')[0] in ('11','12','13')]
    routes = kierros.routes(read(CACHE/'rails/routes.json')['routes'])
    expected = {r.key:r.h.copy() for r in base}
    routes['2-0'].limit = np.full(len(routes['2-0'].station), 25)
    korkeus.profiles(routes, base, height)
    assert np.all(routes['2-0'].limit == 25)
    for r in base:
        np.testing.assert_array_equal(r.h, expected[r.key])
    return routes, base


def test_grade_and_through_stops(circuit):
    routes, _ = circuit
    for key, turn in kierros.turns({}).items():
        r, b = routes[key], routes[turn['to']]
        delta = np.diff(np.asarray(r.export()['points']), axis=0)
        assert np.max(abs(delta[:,1])/np.linalg.norm(delta[:,[0,2]], axis=1)) < .051
        assert np.max(abs(np.diff(r.h, 2))) < .005
        u = np.arange(-30, 30.01, .25)
        diff = r.pose(r.stops[-1]['s']+u)[:,1]-b.pose(b.stops[0]['s']+u)[:,1]
        assert np.max(abs(diff)) < .001
        assert np.max(abs(diff[16:]-diff[:-16]))/4 < .0001


def test_common_rail_and_crossings(circuit):
    routes, base = circuit
    for r in routes.values():
        hits = {}
        for ref in [*base, *routes.values()]:
            if r is ref:
                continue
            d, _, h = project_rail(ref, r.xy)
            crossings = get_coordinates(r.line.intersection(ref.line))
            if len(crossings):
                first = project_rail(r, crossings)[2]
                second = project_rail(ref, crossings)[2]
                assert np.max(abs(first-second)) < .002
            hits[ref.key] = np.count_nonzero(d < .25)
            assert np.max(abs(h-r.h)[d < .5], initial=0) < .004
        if r.key.startswith('2'):
            for line in ('11', '13'):
                assert hits[line+'-'+str(1-int(r.key[-1]))] > 300
        else:
            assert hits['12-'+r.key[-1]] > 690
        assert sum(hits[k] for k in routes if k[0] != r.key[0]) > 500


def test_structures_and_survey(circuit):
    routes, base = circuit
    bridges = rail.bridge_sections(*base[:2])
    korkeus.register(bridges, routes, base)
    ranges = next(b for b in bridges if b['way'] == 'w34140075')['ranges']
    assert ranges['3-0'] == pytest.approx([3839.41, 3914.41], abs=.03)
    assert ranges['3-1'] == pytest.approx([4693.267, 4768.257], abs=.03)
    for key, points in {
        '2-0': [(524, 2.5), (2256, 9.43), (4762, 6.65), (5918, 31.36),
                (6521, 17.78), (6746, 16.4)],
        '2-1': [(90, 16.4), (555, 30.15), (576, 30.85), (1762, 6.65), (4275, 9.43)],
        '3-0': [(618, 12.68), (3876, 5.3), (6546, 9.75), (7066, 6.65), (8570, 20.28)],
        '3-1': [(58, 20.68), (1549, 6.65), (2076, 9.75), (4730, 5.3), (8013, 12.99)]
    }.items():
        r = routes[key]
        for station, level in points:
            assert r.pose(station)[1] == pytest.approx(level, abs=.2)
