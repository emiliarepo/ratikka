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
from compiler.roads import Roads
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


def city(root, *, bays=(), points=(), utilities=(), props=(), ways=(ROAD_LINE, FOOTWAY), nodes=(), track=5., again=1, tags=None, cycle=False, road_end=106):
    ground = np.full((T+2, T+2), 6, 'u1')
    ground[95:road_end+1] = 7
    if cycle:
        ground[106:108] = kerbside.ASPHALT_CYCLE  # Starts at z=105.
    pack(root/'tiles/0_0.rc', dict(
        version=1, i=0, k=0, factor=1, h=encode(np.full((T+1, T+1), 500, '<i2')), ground=encode(ground),
        blocked=encode(np.packbits(np.zeros((T+1, T+1), 'u1'), bitorder='little')), walls=[], buildings=[],
        props=list(props), plants=[], rails=[]))
    source = root/'kerbside.json'
    source.write_text(json.dumps(dict(bays=list(bays), points=list(points))))
    if utilities is not None:
        (root/'utilities.json').write_text(json.dumps(utilities))
    paths = dict(routes={'2-0': dict(length=100., points=[[track, 5., 50+i, 0., 1.] for i in range(101)])})
    for _ in range(again):
        report = kerbside.install(paths, ['0_0'], root, Layer(ways),
                                  Layer(nodes or [Feature('n0', sh.Point(-500, -500), {})]), source, tags=tags)
    with gzip.open(root/'tiles/0_0.rc') as stream:
        return report, json.load(stream)['props']


@pytest.fixture(autouse=True)
def no_free_bays(monkeypatch):
    monkeypatch.setattr(kerbside, 'FULL', 8)
    monkeypatch.setattr(kerbside, 'LOT_FULL', 4)


def test_cars_line_the_kerb_in_their_bays_and_face_the_traffic(tmp_path):
    report, props = city(tmp_path, bays=[bay(1, 30, 103.7, 62), bay(2, 30, 94.2, 62)])
    assert report['parked_car'] == 22 and all(p[0] == 'parked_car' for p in props)
    south = [p for p in props if p[3] > 100]
    assert np.diff(sorted(p[1] for p in south)) == pytest.approx([62/11]*10, abs=.02)
    # Traffic keeps right: eastwards on the south side, where z is larger, and back on the other.
    assert all(cos(p[4]) == pytest.approx(1, abs=.01) for p in south)
    assert all(cos(p[4]) == pytest.approx(-1, abs=.01) for p in props if p[3] < 100)
    assert all(p[2] == 5. for p in props)


def test_a_bay_across_the_kerb_holds_cars_side_by_side(tmp_path):
    lane = Feature('w1', sh.LineString([(4, 92), (188, 92)]), dict(highway='residential', oneway='yes'))
    _, props = city(tmp_path, bays=[bay(1, 30, 99, 10, 5., setting='kohtisuoraan ajosuuntaan')], ways=(lane, FOOTWAY))
    assert len(props) == 4 and all(abs(sin(p[4])) == pytest.approx(1, abs=.01) for p in props)


def test_bans_scooters_and_slanting_bays_stay_empty(tmp_path):
    uses = ['Pysäköintikielto', 'Sähköpotkulauta', 'Moottoripyörä', 'Polkupyörä', 'Taxi', 'Inva', 'Kuormauspaikka']
    bays = [bay(n, 20+n*20, 103.7, 10, use=use) for n, use in enumerate(uses)]
    report, props = city(tmp_path, bays=[*bays, bay(9, 120, 103.7, 12, setting='vinottain')])
    assert not props and report['bay for something else'] == len(uses)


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
    assert once == twice and once[0]['parked_car'] == 11 and once[0]['bin'] == 1


def test_registers_must_be_complete():
    feature = dict(geometry=dict(type='Point', coordinates=[1.00049, 2]), properties=dict(osan_id=4, materiaali=None))
    assert rows(dict(features=[feature], numberMatched=1), 'points') == [[4, '', 1., 2]]
    with pytest.raises(ValueError):
        rows(dict(features=[feature], numberMatched=2), 'points')
    with pytest.raises(ValueError):
        rows(dict(features=[feature, feature], numberMatched=2), 'points')


@pytest.mark.parametrize('oneway, left, right, side', [
    ('no', 3., 3., None), ('no', 4.5, 4.5, None), ('no', 5., 5., None), ('no', 5.25, 5.25, 1),
    ('yes', 3., 3., None), ('yes', 3.25, 3.25, None), ('yes', 3.5, 3.5, -1),
    ('no', 3., 5.25, 1), ('no', 5.25, 3., -1),
])
def test_estimated_cars_use_only_the_kerb_that_leaves_room(oneway, left, right, side):
    way = Feature('w1', ROAD_LINE.g, dict(highway='residential', oneway=oneway, width=str(left+right)))
    survey = Layer([Feature('s1', sh.box(0, 100-left, 192, 100+right), {})])
    street = Roads(Layer([way]), extra=({}, []), survey=survey).streets[0]
    lines = kerbside.Lines([way])
    got = kerbside.by_the_kerb(lines, street, (90, 100), survey)
    if side is None:
        assert got is None
        return
    centre, yaw = got
    assert centre == pytest.approx((90, 100+side*((right if side > 0 else left)-kerbside.WIDTH/2)), abs=.01)
    assert (cos(yaw) > 0) == (side > 0 or oneway == 'yes')
    assert lines.spare(kerbside.footprint(centre, yaw)) >= 0


def test_an_estimated_car_takes_the_side_with_more_room():
    way = Feature('w1', ROAD_LINE.g, dict(highway='residential', oneway='yes', width='7'))
    beside = Feature('w2', sh.LineString([(4, 105), (188, 105)]), dict(highway='residential', oneway='yes'))
    street = Roads(Layer([way]), extra=({}, [])).streets[0]
    (_, z), _ = kerbside.by_the_kerb(kerbside.Lines([way, beside]), street, (90, 100), Layer([]))
    assert z == pytest.approx(96.5+kerbside.WIDTH/2, abs=.01)


def test_missing_utility_register_stops_the_bake_before_terrain(tmp_path, monkeypatch):
    from compiler import bake
    with pytest.raises(FileNotFoundError, match=r'Run .venv/bin/python -m compiler.sources.kerbside.utilities'):
        city(tmp_path, utilities=None)
    monkeypatch.setattr(kerbside, 'SOURCE', tmp_path/'kerbside.json')
    monkeypatch.setattr(bake, 'City', lambda *_: pytest.fail('started terrain'))
    monkeypatch.setattr(bake, 'OUT', tmp_path/'out')
    with pytest.raises(FileNotFoundError, match='utilities.json'):
        bake.build()
    assert not bake.OUT.exists()
    report, _ = city(tmp_path)
    assert report['cover'] == report['gully'] == report['cabinet'] == 0


def test_street_drains_follow_the_road_and_cabinets_leave_the_footway_open(tmp_path):
    data = [point(1, 'cover', 49, 100), point(2, 'gully', 60, 105),
            point(3, 'cabinet', 72, 111), point(4, 'cabinet', 83, 100),
            point(5, 'cabinet', 91, 108), point(6, 'cover', 5, 100)]
    report, result = city(tmp_path, utilities=data, again=2)
    assert report['cover'] == report['gully'] == report['cabinet'] == 1
    assert sorted(p[6] for p in result) == ['ylre-cabinet:3', 'ylre-cover:1', 'ylre-gully:2']
    assert all(p[2] == 5 for p in result)


def test_the_register_does_not_turn_a_pumping_station_into_a_drain():
    from compiler.sources.kerbside.utilities import rows
    data = [dict(properties=dict(osan_id=i, alatyyppi='Kaivot', materiaali=m),
                 geometry=dict(coordinates=[2, 5])) for i, m in enumerate(['Siilikaivo', 'Kitakaivo', 'Muut pumppaamot'])]
    assert rows(dict(numberMatched=3, features=data)) == [[0, 'cover', 2, 5], [1, 'gully', 2, 5]]
    with pytest.raises(ValueError):
        rows(dict(numberMatched=4, features=data))


def test_marked_lane_uses_only_the_permitted_side_and_stops_before_a_drive(tmp_path):
    tags = {'w1': {'parking:right': 'lane', 'parking:left': 'no'}}
    drive = Feature('d', sh.LineString([(64, 100), (64, 120)]), dict(highway='service'))
    door = Feature('n', sh.Point(95, 106), dict(entrance='yes'))
    _, props = city(tmp_path, tags=tags, ways=(ROAD_LINE, FOOTWAY, drive), nodes=(door,), again=2,
                    bays=[bay(1, 120, 104, 20, use='Pysäköintikielto')])
    assert len(props) > 10
    for _, x, _, z, yaw, _, key in props:
        assert z == pytest.approx(106-kerbside.WIDTH/2-.25, abs=.01) and key.startswith('bay:w1:right:')
        shape = kerbside.footprint((x, z), yaw)
        assert shape.distance(drive.g) >= 1.5 and shape.distance(door.g) > 1
        assert shape.disjoint(sh.box(120, 104, 140, 106))
    tags['w1']['parking:right:restriction'] = 'no_stopping'
    assert city(tmp_path, tags=tags)[1] == []


def test_a_mapped_lot_leaves_a_manoeuvring_aisle_and_private_lots_alone(tmp_path):
    lot = Feature('w3', sh.LineString(sh.box(30, 94, 65, 106).exterior.coords), dict(amenity='parking'))
    street = Feature('w4', sh.LineString([(0, 80), (180, 80)]), dict(highway='residential'))
    tags = {'w3': {'parking': 'surface'}}
    _, cars = city(tmp_path, ways=(street, lot), tags=tags)
    assert len(cars) >= 8
    for _, x, _, z, yaw, _, _ in cars:
        shape = kerbside.footprint((x, z), yaw)
        assert sh.Polygon(lot.g).covers(shape)
        assert all(shape.distance(kerbside.footprint((u, v), a)) >= .44
                   for _, u, _, v, a, _, _ in cars if (x, z) != (u, v))
    tags['w3']['access'] = 'private'
    assert not city(tmp_path, ways=(street, lot), tags=tags)[1]


def test_a_wide_bay_uses_its_spare_width_without_moving_a_car_out_of_a_narrow_one(tmp_path):
    _, cars = city(tmp_path, bays=[bay(1, 50, 102.5, 6.2, 3.0), bay(2, 70, 102.1, 6.2), bay(3, 90, 103.7, 6.2)])
    assert [p[6] for p in cars] == ['bay:1.0:0', 'bay:3.0:0']
    moved, unchanged = cars
    assert 103.8 < moved[3] <= 105.5-kerbside.WIDTH/2
    assert unchanged[3] == pytest.approx(104.75)
    for _, x, _, z, yaw, *_ in cars:
        assert kerbside.Lines([ROAD_LINE]).spare(kerbside.footprint((x, z), yaw)) >= 0


def test_cycleway_edge_leaves_only_the_room_inside_the_marked_bay(tmp_path):
    broad = bay(1, 50, 102.8, 6.2, 2.6)
    narrow = bay(2, 80, 103.4, 6.2, 2.1)
    road = Feature('w1', ROAD_LINE.g, dict(highway='residential', oneway='yes'))
    _, cars = city(tmp_path, bays=[broad, narrow], cycle=True, ways=(road,))
    assert [p[6] for p in cars] == ['bay:1.0:0']
    _, x, _, z, yaw, *_ = cars[0]
    shape = kerbside.footprint((x, z), yaw)
    assert sh.box(50, 102.8, 56.2, 105.4).covers(shape)
    assert shape.bounds[3] < 105.


def strip(ident, x, z, length, depth=2.1):
    return [ident, "Asfalttibetoni", bay(ident, x, z, length, depth)[3][0]]


def test_a_parking_strip_fills_an_unmarked_kerb_without_taking_a_marked_bay(tmp_path):
    marked = [bay(1, 30, 103.7, 12), bay(2, 60, 103.7, 12, use='Taxi')]
    _, before = city(tmp_path, bays=marked)
    (tmp_path/'parking.json').write_text(json.dumps([strip(18, 30, 103.7, 84)]))
    _, after = city(tmp_path, bays=marked, again=2)
    assert [p for p in after if not p[6].startswith('bay:ylre-')] == before
    added = [p for p in after if p[6].startswith('bay:ylre-18:')]
    assert added and all(45 < p[1] < 57 or p[1] > 75 for p in added)
    assert len({p[6] for p in added}) == len(added)


def test_a_parking_strip_keeps_a_hydrant_clear_and_does_not_fill_a_wide_lot():
    areas = [strip(77, 30, 103.7, 48), strip(81, 80, 103.7, 48, 12)]
    hydrant = sh.Point(54, 105)
    cars = list(kerbside.parking_strips(areas, [], [hydrant.coords[0]]))
    assert cars and all(key.startswith('bay:ylre-77:') for _, _, key, _ in cars)
    assert all(kerbside.footprint(p, yaw).distance(hydrant) > 3 for p, yaw, *_ in cars)


def test_a_parking_strip_cannot_block_a_driveway_or_a_crossing(tmp_path):
    driveway = Feature('w34', sh.LineString([(55, 100), (55, 111)]), dict(highway='service'))
    crossing = Feature('n42', sh.Point(82, 100), dict(highway='crossing'))
    (tmp_path/'parking.json').write_text(json.dumps([strip(18, 30, 103.7, 84)]))
    _, cars = city(tmp_path, ways=(ROAD_LINE, FOOTWAY, driveway), nodes=[crossing])
    assert cars
    for _, x, _, z, yaw, *_ in cars:
        shape = kerbside.footprint((x, z), yaw)
        assert shape.distance(driveway.g) > 1.5
        assert shape.distance(crossing.g) > kerbside.CROSSING


def test_parking_areas_respect_the_side_of_a_ban_and_the_direction_of_the_street():
    roads = Layer([ROAD_LINE])
    tags = {'w1': {'parking:right': 'no'}}
    assert not kerbside.along_street(roads, tags, [55., 105.], 0.)
    assert kerbside.along_street(roads, tags, [55., 95.], 0.)
    assert not kerbside.along_street(roads, tags, [55., 95.], np.pi/2)


def test_parking_register_requires_complete_simple_polygons():
    from compiler.sources.kerbside.parking import rows
    ring = strip(81, 80, 103.7, 48)[2]
    plain = dict(properties=dict(osan_id=81), geometry=dict(type='Polygon', coordinates=[ring]))
    island = dict(properties=dict(osan_id=82), geometry=dict(type='Polygon', coordinates=[ring, ring]))
    assert rows(dict(numberMatched=2, features=[plain, island])) == [[81, None, ring]]
    with pytest.raises(ValueError, match='truncated'):
        rows(dict(numberMatched=2, features=[plain]))


@pytest.mark.parametrize('material,expected', [('Asfalttibetoni', kerbside.ROAD), ('Noppakivi', kerbside.ROADSETTS)])
def test_a_parking_strip_joins_the_road_and_keeps_stone_beyond_the_mirrors(tmp_path, material, expected):
    area = strip(18, 30, 106, 28)
    area[1] = material
    (tmp_path/'parking.json').write_text(json.dumps([area]))
    _, cars = city(tmp_path, ways=(ROAD_LINE,))
    tile = kerbside.read_packed(tmp_path/'tiles/0_0.rc')
    ground = np.frombuffer(base64.b64decode(tile['ground']), 'u1').reshape(T+2, T+2)
    assert cars
    for _, x, _, z, yaw, *_ in cars:
        assert np.all(ground[107:109, 1+int(x)] == expected)
        assert ground[109, 1+int(x)] == 6
        shape = kerbside.footprint((x, z), yaw, width=kerbside.MIRRORS)
        for run in tile['kerbRuns']:
            points = np.cumsum(np.reshape(run, (-1, 3)), axis=0)*.01
            if np.ptp(points[:, 0]) > 0:
                assert np.all(points[:, 1] > z)
            else:
                assert min(points[:, 1]) < z and min(points[:, 2]) == .01
            assert sh.LineString(points[:, :2]).distance(shape) > .08


def test_a_cycleway_between_road_and_bay_is_not_parking(tmp_path):
    (tmp_path/'parking.json').write_text(json.dumps([strip(18, 30, 107, 28)]))
    _, cars = city(tmp_path, ways=(ROAD_LINE,), cycle=True)
    assert not cars
    tile = kerbside.read_packed(tmp_path/'tiles/0_0.rc')
    assert 'kerbRuns' not in tile
    ground = np.frombuffer(base64.b64decode(tile['ground']), 'u1').reshape(T+2, T+2)
    assert np.all(ground[106:108] == kerbside.ASPHALT_CYCLE)


def test_a_parking_area_does_not_assign_a_space_to_a_bridge_level(tmp_path):
    (tmp_path/'parking.json').write_text(json.dumps([strip(18, 30, 106, 28)]))
    bridge = Feature('w34', sh.LineString([(44, 90), (44, 115)]), dict(highway='trunk', bridge='yes'))
    _, cars = city(tmp_path, ways=(ROAD_LINE, bridge))
    assert cars
    assert all(abs(p[1]-44) > kerbside.LENGTH/2 for p in cars)


def test_a_row_returns_only_at_the_two_outer_ends_and_tapers_without_a_verge(tmp_path):
    (tmp_path/'parking.json').write_text(json.dumps([strip(18, 30, 106, 28)]))
    _, cars = city(tmp_path, ways=(ROAD_LINE,))
    tile = kerbside.read_packed(tmp_path/'tiles/0_0.rc')
    runs = [np.cumsum(np.reshape(run, (-1, 3)), axis=0) for run in tile['kerbRuns']]
    assert len(cars) == 5
    returns = [r for r in runs if np.ptp(r[:, 0]) == 0]
    assert len(returns) == 2
    front = max(r[0, 1] for r in runs if np.ptp(r[:, 0]) > 0)
    assert all(max(r[:, 1]) == front+20 for r in returns)
    assert sorted(min(r[:, 2]) for r in runs) == [1, 1, 11, 11, 11, 11, 11]
    (tmp_path/'parking.json').write_text(json.dumps([strip(18, 30, 103.7, 28)]))
    city(tmp_path, ways=(ROAD_LINE,))
    tile = kerbside.read_packed(tmp_path/'tiles/0_0.rc')
    runs = [np.cumsum(np.reshape(run, (-1, 3)), axis=0) for run in tile['kerbRuns']]
    assert len(runs) == 5
    assert sorted(min(r[:, 2]) for r in runs) == [1, 1, 11, 11, 11]


def test_adjoining_register_rows_share_one_edge_and_leave_a_real_gap_open(tmp_path):
    for gap, expected in ((.5, 2), (3., 4)):
        rows = [strip(18, 30, 106, 28), strip(19, 58+gap, 106, 28)]
        (tmp_path/'parking.json').write_text(json.dumps(rows))
        _, cars = city(tmp_path, ways=(ROAD_LINE,))
        tile = kerbside.read_packed(tmp_path/'tiles/0_0.rc')
        runs = [np.cumsum(np.reshape(run, (-1, 3)), axis=0) for run in tile['kerbRuns']]
        assert len(cars) == 10
        assert sum(np.ptp(r[:, 0]) == 0 for r in runs) == expected


def test_parking_inside_the_road_does_not_raise_a_kerb_across_asphalt(tmp_path):
    (tmp_path/'parking.json').write_text(json.dumps([strip(18, 30, 106, 28)]))
    _, cars = city(tmp_path, ways=(ROAD_LINE,), road_end=112)
    tile = kerbside.read_packed(tmp_path/'tiles/0_0.rc')
    assert cars and 'kerbRuns' not in tile
