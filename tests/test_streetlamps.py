"""One street between two packed facades, crossed by a tram and a row of trees."""
import base64
import gzip
import json

import numpy as np
import pytest
import shapely as sh

from compiler import streetlamps
from compiler.geo import ORIGIN, Feature, Layer, T, pack
from compiler.objects import prism
from compiler.sources.lamps.fetch import normalize

WAY = Feature('w1', sh.LineString([(4, 100), (188, 100)]), dict(highway='residential', name='Katu'))
STREET = Feature('s1', sh.box(0, 90, T, 110), dict(paatyyppi='Ajorata', alatyyppi='Ajorata'))


def encode(a):
    return base64.b64encode(np.ascontiguousarray(a).tobytes()).decode()


def city(root, *, south=20., props=(), plants=(), rails=(), ways=(WAY,), register=(), nodes=(), contact=(),
         track=5., parks=(), wide=0):
    """Facades stand at z=90 and z=110 over the whole tile, on level ground at 5 m, each `wide` metres farther out."""
    near, far = 90-wide, 110+wide
    shells = [prism(sh.box(0, z, T, z+12), 5., 5.+h) for z, h in ((near-12, 20.), (far, south))]
    centre = [T/2, 0, T/2]
    walls = [[f'b{n}', [list(sh.box(0, z, T, z+12).exterior.coords)[:-1]]] for n, z in enumerate((near-12, far))]
    ground = np.full((T+2, T+2), 7, 'u1')
    ground[103:112] = ground[91:97] = 6   # Pavements either side of the carriageway.
    if wide:
        ground[:91] = ground[112:] = 6
    blocked = np.zeros((T+1, T+1), 'u1')
    blocked[near-12:near+1] = blocked[far:far+13] = 1
    pack(root/'tiles/0_0.rc', dict(
        version=1, i=0, k=0, factor=1, h=encode(np.full((T+1, T+1), 500, '<i2')), ground=encode(ground),
        blocked=encode(np.packbits(blocked, bitorder='little')), walls=walls,
        buildings=[dict(id=f'b{n}', tri=encode(np.rint((s-centre)*100).astype('<i2')))
                   for n, s in enumerate(shells)],
        props=list(props), plants=list(plants), rails=list(rails)))
    source = root/'lamps.json'
    # Two far lamps make the register cover the tile without lighting it.
    register = [*register, (98, 'Valaisinpylväs', -5000, -5000), (99, 'Valaisinpylväs', 5000, 5000)]
    rows = [[i, m, ORIGIN[0]+x, ORIGIN[1]-z] for i, m, x, z in register]
    source.write_text(json.dumps(dict(lamps=rows, parks=[[i, m, ORIGIN[0]+x, ORIGIN[1]-z] for i, m, x, z in parks])))
    paths = dict(routes={'2-0': dict(length=100., points=[[100., track, 50+i, 0., 1.] for i in range(101)])},
                 contactNetwork=dict(rows=list(contact)))
    report = streetlamps.install(paths, ['0_0'], root, Layer(ways), Layer([STREET]), Layer(
        nodes or [Feature('n0', sh.Point(-500, -500), {})]), source)
    with gzip.open(root/'tiles/0_0.rc') as stream:
        tile = json.load(stream)
    return report, tile


def test_dark_street_gets_evenly_spaced_lamps_on_both_walls(tmp_path):
    _, tile = city(tmp_path)
    lamps = tile['lamps']
    assert len(lamps) == 7 and all(r[0].startswith('estimated-hanging:w1:') for r in lamps)
    xs = sorted(r[2] for r in lamps)
    assert 20 < min(np.diff(xs)) and max(np.diff(xs)) <= 31
    for _, mount, x, y, z, a, b in lamps:
        assert mount == 'span' and z == pytest.approx(100) and 7 <= y-.4-5 <= 11
        assert sorted((a[2], b[2])) == pytest.approx([90, 110], abs=.02)
        assert a[1] == b[1] > y and a[0] == b[0] == x


@pytest.mark.parametrize('case', ['bridge', 'square', 'lit'])
def test_unsupported_streets_stay_as_they_were(tmp_path, case, monkeypatch):
    options = {}
    if case == 'bridge':
        options['ways'] = [Feature('w1', WAY.g, dict(WAY.p, bridge='yes')),
                           Feature('w2', sh.LineString([(0, 300), (9, 300)]), dict(highway='residential'))]
    elif case == 'square':
        monkeypatch.setitem(STREET.p, 'alatyyppi', 'Aukiot')
    else:
        options['props'] = [['light', x, 5., 104., 0., 1., f'n{x}'] for x in range(5, 190, 20)]
    _, tile = city(tmp_path, **options)
    assert 'lamps' not in tile and tile['props'] == options.get('props', [])


def test_street_with_houses_on_one_side_gets_one_row_of_poles(tmp_path):
    _, tile = city(tmp_path, south=8.)
    poles = [p for p in tile['props'] if p[0] == 'light']
    assert 'lamps' not in tile and 5 <= len(poles) <= 8
    assert all(p[6].startswith('estimated-row:w1:') and p[5] == 1 for p in poles)
    assert len({p[3] > 100 for p in poles}) == 1
    xs = sorted(p[1] for p in poles)
    assert 17 < min(np.diff(xs)) and max(np.diff([0, *xs, T])) < 40


def test_the_row_of_poles_stands_away_from_the_houses(tmp_path):
    _, tile = city(tmp_path, south=8.)
    poles = [p for p in tile['props'] if p[6].startswith('estimated-row:')]
    assert len(poles) > 4 and all(p[3] > 100 for p in poles)


@pytest.mark.parametrize('kind, room', [('footway', .6), ('cycleway', 1.325), ('service', 1.75)])
def test_guessed_posts_leave_the_way_clear(tmp_path, kind, room):
    _, plain = city(tmp_path/'plain', south=8.)
    posts = plain['props']
    x, _, z = posts[len(posts)//2][1:4]

    def crossing(offset, **tags):
        return Feature('w2', sh.LineString([(x+offset, z-2), (x+offset, z+2)]), dict(highway=kind, **tags))

    for name, way in [('in', crossing(room-.01)), ('out', crossing(room+.01)),
                      ('under', crossing(0, tunnel='yes')), ('square', crossing(0, area='yes'))]:
        report, tile = city(tmp_path/name, south=8., ways=[WAY, way])
        assert report['placed'] == len(posts)
        for before, after in zip(posts, tile['props'], strict=True):
            assert before[6] == after[6]
            if name == 'in' and before[1] == x:
                assert way.g.distance(sh.Point(after[1], after[3])) > room
            else:
                assert before[1:4] == after[1:4]


def test_no_guessed_post_when_both_edges_are_in_the_way(tmp_path):
    _, plain = city(tmp_path/'plain', south=8.)
    x, _, z = plain['props'][0][1:4]
    paths = [Feature(f'w{i+2}', sh.LineString([(x+d, z-3), (x+d, z+3)]), dict(highway='footway'))
             for i, d in enumerate((0, -.8, .8))]
    report, tile = city(tmp_path/'crossing', south=8., ways=[WAY, *paths])
    assert tile['props'] == plain['props'][1:]
    assert report['placed'] == len(tile['props'])


def test_the_row_of_poles_leaves_gateways_free(tmp_path):
    def wall(x0, x1, y0, y1, z=90.):
        a, b, c, d = (x0, y0, z), (x1, y0, z), (x1, y1, z), (x0, y1, z)
        return [[a, b, c], [a, c, d]]
    # A wall with a gateway 3.5 m wide and 4 m high at x=60.
    tri = np.array(wall(0, 58.25, 5, 25)+wall(61.75, T, 5, 25)+wall(58.25, 61.75, 9, 25)+wall(0, T, 5, 25, 78.))

    class Shell:
        def shell(self, p, reach):
            return tri
    town = streetlamps.City.__new__(streetlamps.City)
    town.around = lambda key: Shell()
    assert town.in_the_way(np.array([60., 95.]), 5.) and town.in_the_way(np.array([61., 95.]), 5.)
    assert not town.in_the_way(np.array([80., 95.]), 5.) and not town.in_the_way(np.array([60., 104.]), 5.)
    assert town.in_the_way(np.array([80., 91.]), 5.), 'right before a wall'


def test_a_park_lamp_beside_the_street_keeps_a_pole_away(tmp_path):
    def near(tile):
        return [p for p in tile['props'] if p[6].startswith('estimated-row:') and abs(p[1]-60) < 16]
    _, plain = city(tmp_path/'a', south=8.)
    _, lit = city(tmp_path/'b', south=8., parks=[(7, 'Valaisinpylväs', 60, 104)])
    assert near(plain) and not near(lit)


def test_merge_keeps_one_lamp_per_survey_position(tmp_path):
    props = [['light', 20., 5., 104., 0., 1., 'n1'],          # Same pole as register row 11.
             ['light', 60., 5., 103.5, 0., 1., 'n2'],         # The register says this one hangs.
             ['light', 150., 5., 104., 0., 1., 'offroute-light:w1:150']]
    register = [(11, 'Valaisinpylväs', 23., 104.), (12, 'Valaisin, riippuva', 61., 100.),
                (13, 'Valaisinpylväs', 140., 105.), (14, 'Ei tiedossa', 90., 100.),
                (15, 'Valaisin, pollarivalaisin', 100., 105.), (16, 'Valaisin, seinäkiinnitys', 115., 108.8)]
    report, tile = city(tmp_path, props=props, register=register)
    lights = {p[6]: p for p in tile['props']}
    assert set(lights) == {'n1', 'ylre:13'} and lights['ylre:13'][1:4] == [140., 5., 105.]
    known = {r[0]: r for r in tile['lamps'] if not r[0].startswith('estimated')}
    assert {k: r[1] for k, r in known.items()} == {'ylre:12': 'span', 'ylre:14': 'span', 'ylre:16': 'wall'}
    assert len(known['ylre:16']) == 6 and known['ylre:16'][5][2] == pytest.approx(110, abs=.02)
    assert report['skipped Valaisin, pollarivalaisin'] == 1 and report['estimated pole replaced'] == 1
    placed = [(r[2], r[4]) for r in tile['lamps']]+[(p[1], p[3]) for p in tile['props']]
    assert all(sh.Point(p).distance(sh.Point(q)) > 15 for i, p in enumerate(placed) for q in placed[:i])


@pytest.mark.parametrize('options', [{}, dict(south=8.), dict(wide=30, ways=[Feature('w1', WAY.g, dict(highway='primary'))])])
def test_install_is_repeatable(tmp_path, options):
    register = [(12, 'Valaisin, riippuva', 61., 100.), (13, 'Valaisinpylväs', 140., 105.)]
    _, first = city(tmp_path, register=register, **options)
    source = tmp_path/'lamps.json'
    streetlamps.install(dict(routes={}), ['0_0'], tmp_path, Layer(options.get('ways', [WAY])), Layer([STREET]),
                        Layer([Feature('n0', sh.Point(-500, -500), {})]), source)
    with gzip.open(tmp_path/'tiles/0_0.rc') as stream:
        assert json.load(stream) == first


@pytest.mark.parametrize('scheduled', [False, True])
def test_wires_clear_tram_wires_masts_and_trunks(tmp_path, scheduled):
    rail = ['r1', [[100., 7.4, 90+i*.5, 0., 1.] for i in range(41)]]   # Rails 2.4 m above the street.
    trunks = [[60., 5., z, 14., 'linden', 1] for z in (93., 107.)]
    mast = dict(contacts=[['2-0', 50.]], bases=[[30., 5., 104.]])
    _, tile = city(tmp_path, rails=[] if scheduled else [rail], track=7.4 if scheduled else 5.,
                   plants=trunks, contact=[mast],
                   register=[(1, 'Valaisin, riippuva', 100., 100.), (2, 'Valaisin, riippuva', 60., 100.),
                             (3, 'Valaisin, riippuva', 30.4, 100.)])
    lamps = {r[0]: r for r in tile['lamps']}
    assert lamps['ylre:1'][3] >= 7.4+streetlamps.RAIL_CLEARANCE
    for ident in ('ylre:2', 'ylre:3'):
        if ident in lamps:
            wire = sh.LineString([lamps[ident][5][::2], lamps[ident][6][::2]])
            assert min(wire.distance(sh.Point(60, z)) for z in (93, 107)) >= .8
            assert wire.distance(sh.Point(30, 104)) >= 1


MAIN_STREET = Feature('w1', WAY.g, dict(highway='primary', name='Leveä tie'))


def test_wide_main_street_gets_poles_at_its_kerbs(tmp_path):
    _, tile = city(tmp_path, wide=30, ways=[MAIN_STREET])
    poles = [p for p in tile['props'] if p[0] == 'light']
    assert 'lamps' not in tile and 5 <= len(poles) <= 9
    assert all(p[6].startswith('estimated-pole:w1:') and p[5] == streetlamps.KERB_SIZE for p in poles)
    assert {p[3] > 100 for p in poles} == {True, False}
    for p in poles:
        assert 90 <= p[3] <= 96 or 102 <= p[3] <= 111    # On either footway.
    xs = sorted(p[1] for p in poles)
    assert max(np.diff([0, *xs, T])) < 45
    # A crossing where a pole stood moves that pole aside.
    x = poles[2][1]
    _, tile = city(tmp_path, wide=30, ways=[MAIN_STREET], props=[['zebra', x, 5., 99., 0., 7., 'n9']])
    assert min(abs(p[1]-x) for p in tile['props'] if p[0] == 'light') >= 2.6
    _, side = city(tmp_path, wide=30, ways=[WAY])
    assert side['props'] == [] and 'lamps' not in side


def test_wide_main_street_uses_its_tram_masts_first(tmp_path):
    masts = [dict(contacts=[['2-0', s]], bases=[[x, 5., 92.]]) for s, x in ((20., 40.), (50., 120.))]
    _, tile = city(tmp_path, wide=30, ways=[MAIN_STREET], contact=masts)
    lamps = tile['lamps']
    assert {r[0] for r in lamps} == {'estimated-mast:400:920', 'estimated-mast:1200:920'}
    for _, mount, x, y, z, top in lamps:
        assert mount == 'mast' and top[1] == pytest.approx(5+7.46-.1) and y == pytest.approx(5+7.46+1.2)
        assert np.hypot(x-top[0], z-top[2]) == pytest.approx(streetlamps.MAST_ARM, abs=.02)
        assert z > top[2]                                # Over the carriageway, not the footway.
    poles = [p for p in tile['props'] if p[0] == 'light']
    assert all(np.hypot(p[1]-r[2], p[3]-r[4]) > 15 for p in poles for r in lamps)


def test_lit_main_street_is_left_alone(tmp_path):
    props = [['light', x, 5., 104., 0., 1., f'n{x}'] for x in range(5, 190, 20)]
    _, tile = city(tmp_path, wide=30, ways=[MAIN_STREET], props=props)
    assert tile['props'] == props and 'lamps' not in tile


def test_park_lamps_are_small_and_never_stand_in_for_street_lamps(tmp_path):
    parks = [(21, 'Valaisinpylväs', 96., 105.), (22, 'Valaisin, pollarivalaisin', 20., 105.)]
    _, bare = city(tmp_path)
    _, tile = city(tmp_path, parks=parks)
    assert tile['lamps'] == bare['lamps']
    small = [p for p in tile['props'] if p[0] == 'light']
    assert [(p[6], p[5]) for p in small] in ([], [('ylre:21', streetlamps.PARK_SIZE)])
    _, tile = city(tmp_path, wide=30, parks=parks)
    assert [(p[6], p[5]) for p in tile['props']] == [('ylre:21', streetlamps.PARK_SIZE)]


def test_register_is_checked_and_ordered():
    def feature(ident, e):
        return dict(properties=dict(osan_id=ident, materiaali='Valaisinpylväs'),
                    geometry=dict(coordinates=[e, 2.00049]))
    rows = normalize(dict(features=[feature(2, 1.), feature(1, 3.)], numberMatched=2))
    assert rows == [[1, 'Valaisinpylväs', 3., 2.], [2, 'Valaisinpylväs', 1., 2.]]
    with pytest.raises(ValueError, match='truncated'):
        normalize(dict(features=[feature(2, 1.)], numberMatched=2))


@pytest.mark.parametrize('side', [-1, 1])
def test_move_a_pole_out_of_a_stop_roof_but_keep_the_next_pole(tmp_path, side):
    city(tmp_path, ways=())
    points = [[100., 5., 50+i, 0., 1.] for i in range(101)]
    paths = dict(routes={'2-0': dict(length=100., points=points)},
                 platforms=[dict(track='2-0', s=55., width=3.66, side=side, points=points)])
    street = streetlamps.City(tmp_path, ['0_0'], paths)
    p, _ = street.pole(100-side*4.1, 105.)
    assert (100-p[0])*side > 1.35+3.66+.15
    q, _ = street.pole(100-side*7, 105.)
    np.testing.assert_array_equal(q, [100-side*7, 105.])


@pytest.mark.parametrize('x,z,paths,stands', [
    (60, 100.6, (), True),      # In our carriageway, 1.4 m from the pavement.
    (98, 100.6, (), True),      # The same beside the tram track at x=100.
    (60, 141.6, (), True),      # Inside the wall behind the pavement.
    (60, 100.6, (102.9,), False),  # The free strip is where people walk.
    (60, 99., (), False),       # In the middle of the road.
])
def test_a_post_that_has_no_place_moves_to_the_nearest_free_pavement(tmp_path, x, z, paths, stands):
    ways = WAY, *(Feature(f'p{n}', sh.LineString([(4, at), (188, at)]), dict(highway='footway')) for n, at in enumerate(paths))
    _, tile = city(tmp_path, wide=30, ways=ways, register=[(31, 'Valaisinpylväs', x, z)])
    posts = [p for p in tile['props'] if p[0] == 'light' and p[6] == 'ylre:31']
    assert len(posts) == stands
    for _, u, _, w, *_ in posts:
        assert np.hypot(u-x, w-z) <= streetlamps.ASIDE
        assert 102+streetlamps.BEHIND <= w <= 140-.55, 'behind the kerb and clear of the wall'
        assert abs(u-100) >= 2.4, 'clear of the tram'
