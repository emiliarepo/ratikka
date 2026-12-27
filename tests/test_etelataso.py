"""Small crossing fixtures using real directed shapes, before the combined fit."""
import json
from types import SimpleNamespace

import numpy as np
import pytest
import shapely as sh

from compiler import etelataso as e, korkeus, landings, rail, rata, viikonloppu, ysi
from compiler.geo import CACHE, Feature, Layer, read, xz
from compiler.height_owners import Ground


@pytest.fixture(scope='module')
def routes():
    if not (CACHE/'rails/routes.json').exists():
        pytest.skip('requires matched rail sources')
    service = read(CACHE/'rails/routes.json')['routes']
    routes = {**ysi.routes(service), **viikonloppu.routes(service, include1=True)}
    for k, rows in e.CONTROLS.items():
        r = routes[k]
        r.h = korkeus._surface(r, lambda xy: np.full(len(xy), 4.), rows)
        r.finish()
    return routes


def test_pitka(routes):
    service = read(CACHE/'rails/routes.json')['routes']
    base = []
    for key in ('12-0', '12-1'):
        r = rail.Alignment(key, dict(service[key], stops=[]), xz(service[key]['points']), 0)
        r.h = np.zeros_like(r.station)
        r.finish()
        base.append(r)
    bridges = rail.bridge_sections(*base)
    e.register(bridges, routes, base)
    assert set(bridges[0]['ranges']) == {'9-0', '9-1'}
    for a, b in bridges[0]['ranges'].values():
        assert abs(b-a-75) < .1
    assert all('ranges' not in b for b in bridges[1:])


@pytest.fixture(scope="module")
def inventory():
    root = CACHE/'kaari'
    ids = {f'w{i}' for row in e.UPPER for i in row[1]}
    ids.update(('w26345590', 'w26829967', 'w26829981', 'w205152112'))
    ids |= {f'w{i}' for i in (696192175, 772942444, 772942447, 696192131, 696192133,
           696192163, 696192164, 696192167, 696192168, 696192172, 203860681,
           28563029, 26427987, 26427985, 26427986, 26427992, 28582275, 21486415,
           82888419, 4253744)}
    with (root/'osm/features.jsonl').open() as stream:
        ways = Layer(Feature(k, sh.LineString(xz(g)), t)
                     for k, t, g in map(json.loads, stream) if k in ids)
    parts = {i for row in e.UPPER for i in row[2]} | {413245, 413374}
    streets = []
    for f in read(root/'helsinki/normalized/streets.geojson')['features']:
        p = f['properties']
        if p['source_id'] in parts:
            streets.append(Feature(f"s{p['source_id']}", sh.transform(
                sh.geometry.shape(f['geometry']), xz), p))
    return ways, Layer(streets)


@pytest.fixture
def city(monkeypatch, inventory):
    from compiler import seiska, ylitys
    ways, streets = inventory
    patch = landings.Patch

    def window(land, bounds):
        a,b,c,d = np.rint(bounds).astype(int)
        for k,v in zip(('X0','Z0','X1','Z1'), (a,b,c-1,d-1)):
            monkeypatch.setattr(landings, k, v)
        land.h = np.zeros((d-b, c-a))
        land.water = np.zeros_like(land.h, dtype=bool)
        return patch(land, bounds)

    monkeypatch.setattr(landings, 'Patch', window)
    monkeypatch.setattr(seiska, 'Patch', window)
    monkeypatch.setattr(ylitys, 'Patch', window)
    return SimpleNamespace(ways=ways, streets=streets, land=Ground(),
                           kansi_blocks=[])


def test_underpasses(routes, city):
    ways = city.ways
    rim = sh.get_coordinates(ways.by_id['w205152112'].g)
    points = np.column_stack((rim[:,0], rata.height(*rim.T)-.36, rim[:,1]))
    city.rata = dict(spans=[dict(id='w205152112', points=points, thickness=1.04)])
    e._railway(city, [r for k,r in routes.items() if k.startswith('1')])
    for key,r in routes.items():
        if key.startswith(('1T-', '9-')):
            e._canal(city, r)
    for prefix,*args in e.UPPER:
        rails = [r for k,r in routes.items() if k.startswith(prefix)]
        deck = e._upper(city, rails, *args)
        assert deck.get('faces') and deck.get('kansi') == []
        if deck.id == 'w24552631':
            link = ways.by_id['w26345590']
            faces = [sh.polygons(np.reshape(v, (-1, 3, 3))[:, :, [0, 2]]) for _, _, v in deck.get('faces')]
            assert link.g.difference(sh.union_all(np.concatenate(faces))).length < .01
            assert len(deck.get('flanks')) == len(deck.g.interiors) == 3
            for hole, rim in zip(deck.g.interiors, deck.get('flanks')):
                assert all(a[3] for a in rim[:-1])
                edge = sh.LineString([(x, z) for x, _, z, _ in rim])
                assert edge.hausdorff_distance(hole) < .001
                assert edge.distance(link.g) > 1.3
        high = SimpleNamespace(**vars(rails[0]))
        high.h = high.h+4
        with pytest.raises(ValueError, match='soffit'):
            e._check(deck, high, below=True)


def test_reused_decks(routes, city):
    from compiler import seiska, ylitys
    ones = [r for k,r in routes.items() if k.startswith('1')]
    baana = ylitys._baana(city, ones)
    velo = seiska._velodromi(city, ones)
    junatie = seiska._junatie(city)
    atlantic = seiska._atlantti(city)
    for r in ones:
        e._check(baana, r)
        e._check(velo, r, below=True)
        e._check(junatie, r)
    for key,r in routes.items():
        if key.startswith(('9-', '5T-')):
            e._check(atlantic, r)


def test_only_a_mapped_link_between_the_two_paths_crosses_a_deck_opening():
    def path(key, points, layer='1'):
        return Feature(key, sh.LineString(points), dict(highway='cycleway', bridge='yes', layer=layer))

    deck = sh.box(0, 0, 20, 10).difference(sh.box(2, 3, 18, 7))
    paths = [path(str(z), [(0, z), (5, z), (10, z), (15, z), (20, z)]) for z in (2, 8)]
    link = path('link', [(5, 2), (5, 8)])
    below = path('below', [(10, 2), (10, 8)], '0')
    loose = path('loose', [(15, 2), (15, 7.5)])
    result, carried = e.cross_paths(deck, paths, Layer([*paths, link, below, loose]))
    assert result.covers(link.g.buffer(1, cap_style='flat'))
    assert not result.covers(sh.Point(10, 5))
    assert not result.covers(sh.Point(15, 5))
    assert carried == [*paths, link]


def test_inner_rail_opens_only_where_a_path_meets_it():
    from compiler.layout import PAVE
    from compiler.vallila import span

    shape = sh.box(0, 0, 20, 10).difference(sh.box(2, 3, 18, 7))
    path = Feature('path', sh.LineString([(10, 1), (10, 3)]), dict(highway='footway'))
    deck = span('deck', '', shape, [0, 0, 1, 0, 20, 8, 8, 0], .4, [(PAVE, 'path', shape)], [path], True)
    rim, = deck.get('flanks')
    rails = sh.union_all([sh.LineString([a[:3:2], b[:3:2]]) for a, b in zip(rim, rim[1:]) if a[3]])
    assert rails.distance(path.g) > .5
    assert rails.covers(sh.Point(10, 7))
