"""CPU checks for both Arabianranta services, without a city build."""
import numpy as np
import pytest
import shapely as sh
from shapely.ops import substring

from compiler import arabia, korkeus, laiturit, layout, rail, viikonloppu
from compiler.geo import CACHE, read, xz
from compiler.height_owners import Ground
from compiler.terrain import Land
from test_kolmonen import jambs


def test_hietalahdentori_crossing():
    # The usable edge ends 10 m ahead of the uncorrected HSL projection.
    for family, key in ((viikonloppu, '1T-0'), (arabia, '6-0')):
        assert family.correct(key, 'H0807', 1, 100., 0.) == (1, 92.)
        assert family.PLATFORMS['H0807']['length'] == 36
    assert arabia.correct('6-1', 'H0808', 1, 100., 0.) == (1, 95.)


@pytest.fixture(scope='module')
def services():
    if not all((CACHE/'rails'/f).exists() for f in ('routes.json', 'tracks.geojson')):
        pytest.skip('Needs matched rails')
    return read(CACHE/'rails/routes.json')['routes']


@pytest.fixture(scope='module')
def circuit(services):
    with pytest.MonkeyPatch.context() as patch:
        if not rail.FULL:
            patch.setattr(rail, 'correct', arabia.correct)
        routes = arabia.routes(services)
    for r in routes.values():
        r.h = np.zeros_like(r.station)
        r.finish()
    return routes


def test_moves_and_levels(circuit, services):
    links = arabia.turns({})
    assert links.keys() == circuit.keys() == arabia.CONTROLS.keys()
    for k, r in circuit.items():
        next_route = circuit[links[k]['to']]
        stop = r.stops[-1]
        assert stop['code'] == next_route.stops[0]['code']
        assert not links[k]['reverse']
        assert len(r.stops) == len(services[k]['stops']) + int(k.endswith('1'))
        assert np.all(np.diff([t['s'] for t in r.stops]) > 0)
        delta = np.arange(-25, 26)
        a = r.pose(stop['s']+delta)
        b = next_route.pose(next_route.stops[0]['s']+delta)
        assert np.max(np.linalg.norm((a-b)[:, [0,2]], axis=1)) < .03
        y = korkeus._surface(r, lambda xy: np.zeros(len(xy)), arabia.CONTROLS[k])
        for low in ('11-0', '11-1', '13-0', '13-1'):
            crossing = r.line.intersection(sh.LineString(xz(services[low]['points'])))
            assert crossing.distance(sh.Point(923, -3456)) < 4
            assert np.interp(r.line.project(crossing), r.station, y) > 10.7


@pytest.mark.parametrize('shared', [False, True])
def test_doors(circuit, services, monkeypatch, shared):
    land = Land.__new__(Land)
    land.routes = list(circuit.values())
    monkeypatch.setattr(layout, 'BOUND', sh.box(-4608, -5568, 7104, 2496))
    monkeypatch.setattr(laiturit, 'PLATFORMS', arabia.PLATFORMS)
    if shared:
        # The first route at a stop owns its platform in the full city.
        with monkeypatch.context() as patch:
            if not rail.FULL:
                patch.setattr(rail, 'correct', viikonloppu.correct)
            weekend = viikonloppu.routes(services, include1=True)
        for key in ('1T-0', '1T-1'):
            route = weekend[key]
            route.h = np.zeros_like(route.station)
            route.finish()
            land.routes.insert(0, route)
        monkeypatch.setattr(laiturit, 'PLATFORMS', arabia.PLATFORMS | viikonloppu.PLATFORMS)
    tracks = layout.City.collect_tracks(land)
    spans = layout.platform_geometry(land, [], tracks)
    found = set()
    for key in arabia.CALLS:
        r = circuit[key]
        for t in r.stops:
            c, s = t['code'], t['s']
            found.add(c)
            assert t['side'] == 1 and 30 < s < r.line.length-30
            f = spans.by_id[c]
            assert f.g.is_valid and not f.g.is_empty
            owner = next(route for route in land.routes if route.key == f.get('track'))
            marker = f.get('s')
            path = substring(owner.line, marker-20, marker+20)
            doors = list(jambs(r, s, f.g))
            assert len(doors) == 10
            for point in doors:
                d = path.project(point)-20
                assert f.get('start') <= marker+d <= f.get('end'), (c, d)
                assert point.distance(f.g) < .41, c
    assert found == arabia.PLATFORMS.keys()


def test_crossing_meshes(circuit, monkeypatch):
    from types import SimpleNamespace
    import json
    from compiler import landings, vallila
    from compiler.geo import Feature, Layer

    source = CACHE/'kaari/osm/features.jsonl'
    if not source.exists():
        pytest.skip('Needs Kaari OSM features')
    ids = {203860681, 203856080, 26427987, 28563029, 26427985, 26427986,
           26427992, 28582275, 5236092, 189765350, 31340848, 31340852, 30262108}
    ways = []
    with source.open() as rows:
        for row in rows:
            if row.startswith('["w') and int(row.split('"', 2)[1][1:]) in ids:
                key, tags, coords = json.loads(row)
                ways.append(Feature(key, sh.LineString(xz(coords)), tags))
    ways = Layer(ways)
    poly = sh.Polygon(ways.by_id[vallila.HAME].g)
    a, u, _, length = vallila.frame(poly, [-.307, .952])
    hame = Feature(vallila.HAME, poly, dict(axis=[*a, *u, length, 9.94, 9.76, 1.15]))
    monkeypatch.setattr(landings, 'X0', -600)
    monkeypatch.setattr(landings, 'Z0', -2220)
    h = np.zeros((600, 1700))
    land = Ground(h=h, water=np.zeros_like(h, dtype=bool))
    city = SimpleNamespace(land=land, routes=list(circuit.values()), ways=ways,
                           crossings=Layer([hame]), streets=Layer([]),
                           shore=SimpleNamespace(by_way={}), vallila_blocks=[])
    # Fit the synthetic zero-height tracks to the survey controls before
    # checking the physical deck. Preserve the independent door fixture.
    import copy
    city.routes = [copy.copy(r) for r in city.routes]
    for r in city.routes:
        r.h = np.zeros_like(r.station)
        for s, x, z, radius, elevation, slope, key in arabia.CONTROLS[r.key]:
            if key=='w203860681':
                r.h[:] = elevation+slope*(r.station-s)
    arabia.prepare(city)
    for key in ('w203860681', 'w203856080'):
        deck = city.crossings.by_id[key]
        assert deck.get('faces') and len(deck.get('walls')) == 2
        assert all(city.shore.by_way[m] is deck for m in deck.get('members'))
        if key == 'w203860681':
            # The wearing course projects beyond both bearings, or the
            # first sloping triangle on each bank can expose the rail.
            axis = np.asarray(deck.get('axis'))
            verts = np.concatenate([np.reshape(q, (-1, 3)) for _, _, q in deck.get('faces')])
            station = (verts[:, (0, 2)]-axis[:2])@axis[2:4]
            assert station.min() <= -2.49 and station.max() >= axis[4]+2.49
    for r in circuit.values():
        level = arabia.supported(land, r, np.zeros(len(r.xy)))
        assert np.count_nonzero(level) > 210
        target = korkeus._surface(r, lambda xy: level.copy(), arabia.CONTROLS[r.key])
        assert np.max(abs(target[level > 0] - level[level > 0] - .035)) < .07


def test_railway_soffit(circuit):
    """Run the isolated western pair against the municipal survey."""
    import rasterio
    from compiler.geo import ORIGIN
    from compiler.rata import height
    path = CACHE/'kaari/helsinki/raw/terrain.tif'
    if not path.exists():
        pytest.skip('Needs Kaari ground model')
    legs = [circuit[k] for k in ('8-0', '8-1')]
    with rasterio.open(path) as src:
        def terrain(xy):
            return np.array(list(src.sample(ORIGIN+xy*[1, -1])))[:, 0]
        target = np.concatenate([korkeus._surface(r, terrain, arabia.CONTROLS[r.key])
                                 for r in legs])
    for r, y in zip(legs, korkeus._fit(legs, np.ones_like(target), target)):
        x, z = r.xy.T
        hit = (abs(x+519) < 31) & (abs(z+1729) < 18)
        assert hit.sum() > 55
        assert np.min((height(x, z)-1.4-y)[hit]) > 5.6
