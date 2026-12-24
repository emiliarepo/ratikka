"""One level street with a pavement on each side, a track across it and a crossing."""
import base64
import gzip
import json
from math import cos, sin

import numpy as np
import pytest
import shapely as sh

from compiler import kerbside
from compiler.geo import ORIGIN, Feature, Layer, T, pack
from compiler.sources.kerbside.fetch import rows

ROAD_LINE = Feature('w1', sh.LineString([(4, 100), (188, 100)]), dict(highway='residential'))
FOOTWAY = Feature('w2', sh.LineString([(4, 108), (188, 108)]), dict(highway='footway'))


def encode(a):
    return base64.b64encode(np.ascontiguousarray(a).tobytes()).decode()


def bay(ident, x, z, length, depth=2.1, use='', setting='kadunsuuntainen'):
    ring = [(x, z), (x+length, z), (x+length, z+depth), (x, z+depth), (x, z)]
    return [ident, use, setting, [[[ORIGIN[0]+u, ORIGIN[1]-v] for u, v in ring]]]


def point(ident, material, x, z):
    return [ident, material, ORIGIN[0]+x, ORIGIN[1]-z]


def city(root, *, bays=(), points=(), props=(), ways=(ROAD_LINE, FOOTWAY), nodes=(), track=5., again=1):
    ground = np.full((T+2, T+2), 6, 'u1')
    ground[95:107] = 7                    # Carriageway from z=94 to z=106.
    pack(root/'tiles/0_0.rc', dict(
        version=1, i=0, k=0, factor=1, h=encode(np.full((T+1, T+1), 500, '<i2')), ground=encode(ground),
        blocked=encode(np.packbits(np.zeros((T+1, T+1), 'u1'), bitorder='little')), walls=[], buildings=[],
        props=list(props), plants=[], rails=[]))
    source = root/'kerbside.json'
    source.write_text(json.dumps(dict(bays=list(bays), points=list(points))))
    paths = dict(routes={'2-0': dict(length=100., points=[[track, 5., 50+i, 0., 1.] for i in range(101)])})
    for _ in range(again):
        report = kerbside.install(paths, ['0_0'], root, Layer(ways),
                                  Layer(nodes or [Feature('n0', sh.Point(-500, -500), {})]), source)
    with gzip.open(root/'tiles/0_0.rc') as stream:
        return report, json.load(stream)['props']


@pytest.fixture(autouse=True)
def no_free_bays(monkeypatch):
    monkeypatch.setattr(kerbside, 'FULL', 4)


def test_cars_line_the_kerb_in_their_bays_and_face_the_traffic(tmp_path):
    report, props = city(tmp_path, bays=[bay(1, 30, 103.7, 62), bay(2, 30, 94.2, 62)])
    assert report['parked_car'] == 20 and all(p[0] == 'parked_car' for p in props)
    south = [p for p in props if p[3] > 100]
    assert np.diff(sorted(p[1] for p in south)) == pytest.approx([6.2]*9, abs=.02)
    # Traffic keeps right: eastwards on the south side, where z is larger, and back on the other.
    assert all(cos(p[4]) == pytest.approx(1, abs=.01) for p in south)
    assert all(cos(p[4]) == pytest.approx(-1, abs=.01) for p in props if p[3] < 100)
    assert all(p[2] == 5. for p in props)


def test_a_bay_across_the_kerb_holds_cars_side_by_side(tmp_path):
    lane = Feature('w1', sh.LineString([(4, 92), (188, 92)]), dict(highway='residential', oneway='yes'))
    _, props = city(tmp_path, bays=[bay(1, 30, 99, 10, 5., setting='kohtisuoraan ajosuuntaan')], ways=(lane, FOOTWAY))
    assert len(props) == 4 and all(abs(sin(p[4])) == pytest.approx(1, abs=.01) for p in props)


def test_bans_scooters_and_slanting_bays_stay_empty(tmp_path):
    uses = ['Pysäköintikielto', 'Sähköpotkulauta', 'Moottoripyörä', 'Polkupyörä']
    bays = [bay(n, 20+n*20, 103.7, 10, use=use) for n, use in enumerate(uses)]
    report, props = city(tmp_path, bays=[*bays, bay(9, 120, 103.7, 12, setting='vinottain')])
    assert not props and report['bay for something else'] == 4


@pytest.mark.parametrize('case', ['rails', 'crossing', 'lane', 'route', 'post', 'pavement edge', 'stop', 'platform',
                                  'mapped crossing', 'cycle path', 'cyclists on the road'])
def test_a_car_keeps_clear(tmp_path, case):
    options = dict(bays=[bay(1, 60, 103.7, 6.2)])
    assert len(city(tmp_path, **options)[1]) == 1
    if case == 'rails':
        options['track'] = 66.5
    elif case == 'crossing':
        options['props'] = [['zebra', 69, 5., 100, 0., 4., 'z1']]
    elif case == 'lane':
        options['bays'] = [bay(1, 60, 101.9, 6.2)]
    elif case == 'route':
        options['ways'] = (ROAD_LINE, Feature('w2', sh.LineString([(63, 90), (63, 110)]), dict(highway='footway')))
    elif case == 'post':
        options['props'] = [['light', 63, 5., 106., 0., 1., 'n1']]
    elif case == 'stop':
        options['nodes'] = [Feature('n1', sh.Point(75, 107), dict(highway='bus_stop'))]
    elif case == 'mapped crossing':
        options['nodes'] = [Feature('n1', sh.Point(69, 100), dict(highway='crossing'))]
    elif case == 'platform':
        options['ways'] = (ROAD_LINE, Feature('w3', sh.box(58, 106.5, 70, 109), dict(public_transport='platform')))
    elif case == 'cycle path':
        options['ways'] = (ROAD_LINE, Feature('w3', sh.LineString([(4, 106), (188, 106)]), dict(highway='cycleway')))
    elif case == 'cyclists on the road':
        # Two lanes one way: cars keep left of the bay, and cyclists follow the right edge.
        lane = Feature('w1', sh.LineString([(4, 101), (188, 101)]), dict(highway='primary', oneway='yes', lanes='2'))
        options['ways'] = (lane,)
    else:
        options['bays'] = [bay(1, -3, 103.7, 6.2)]
    assert not [p for p in city(tmp_path, **options)[1] if p[0] == 'parked_car']


def test_a_guessed_car_gives_way_to_a_marked_bay(tmp_path):
    guessed = [['parked_car', x, 5., 104.5, 0., 1., f'offroute-car:w1:{x}'] for x in (70, 150)]
    _, props = city(tmp_path, bays=[bay(1, 60, 103.7, 6.2)], props=guessed)
    assert sorted(p[6] for p in props) == ['bay:1.0:0', 'offroute-car:w1:150']


def test_bins_and_bollards_leave_doors_and_routes_open(tmp_path):
    points = [point(1, 'HKR - roska-astia, 30 litraa', 40, 107), point(2, 'Metallipollari', 50, 107),
              point(3, 'HKR - roska-astia, 30 litraa', 60, 108.3), point(4, 'Tuhka-astia', 70, 107),
              point(5, 'HKI - B5, kivipollari, väliaikainen', 80, 107), point(6, 'Metallipollari', 90, 107),
              point(7, 'HKR - roska-astia, 30 litraa', 100, 102)]
    _, props = city(tmp_path, points=points, nodes=[Feature('n1', sh.Point(90.5, 107), dict(entrance='yes'))])
    assert [(p[0], p[6]) for p in props] == [('bin', 'ylre-bin:1'), ('bollard', 'ylre-bollard:2')]


def test_a_second_run_changes_nothing(tmp_path):
    options = dict(bays=[bay(1, 30, 103.7, 62)], points=[point(1, 'HKR - roska-astia, 30 litraa', 150, 107)],
                   props=[['bin', 20, 5., 107, 0., 1., 'n5']])
    once, twice = city(tmp_path, **options), city(tmp_path, again=2, **options)
    assert once == twice and once[0]['parked_car'] == 10 and once[0]['bin'] == 1


def test_registers_must_be_complete():
    feature = dict(geometry=dict(type='Point', coordinates=[1.00049, 2]), properties=dict(osan_id=4, materiaali=None))
    assert rows(dict(features=[feature], numberMatched=1), 'points') == [[4, '', 1., 2]]
    with pytest.raises(ValueError):
        rows(dict(features=[feature], numberMatched=2), 'points')
    with pytest.raises(ValueError):
        rows(dict(features=[feature, feature], numberMatched=2), 'points')


@pytest.mark.parametrize('oneway, width, stands', [('no', 6., None), ('no', 9., None), ('no', 10., 1), ('yes', 6., None),
                                                   ('yes', 6.5, -1)])
def test_an_estimated_car_stands_at_the_kerb_or_not_at_all(oneway, width, stands):
    # Cyclists keep right, so a one-way street has more room on its left.
    street = Feature('w1', ROAD_LINE.g, dict(highway='residential', oneway=oneway))
    lines = kerbside.Lines([street])
    got = kerbside.by_the_kerb(lines, (90, 100), (1, 0), width/2, 1)
    assert (got and got[1]) == stands
    if got:
        assert got[0] == pytest.approx((90, 100+stands*(width-kerbside.WIDTH)/2))


def test_an_estimated_car_takes_the_side_with_more_room():
    street = Feature('w1', ROAD_LINE.g, dict(highway='residential', oneway='yes'))
    beside = Feature('w2', sh.LineString([(4, 105), (188, 105)]), dict(highway='residential', oneway='yes'))
    lines = kerbside.Lines([street, beside])
    (_, z), side = kerbside.by_the_kerb(lines, (90, 100), (1, 0), 3.5, 1)
    assert side == -1 and z == pytest.approx(97.375)
