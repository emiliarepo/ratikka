"""Ground-only placement and citywide burial screens on packed RC data."""
import numpy as np
import shapely as sh

from compiler.anchors import clear_walls, seat_anchors
from compiler.geo import T, compact, pack, write
from compiler.objects import building_data, encode, prism
from qa.burial import PackedCity, classify, context_kind, profile, scan


def test_ground_anchors_use_triangle_at_final_position_and_leave_decks_alone():
    terrain = np.full((T+1, T+1), 2.)
    terrain[0, 0] = 0.
    terrain[-1, -1] = 4.
    plants = [[-191.5, 1.5, .5, .3, 'grass', 1], [0., 4., 192., 8., 'pine', 2, 't1']]
    props = [['light', -191.75, .88, .25, 0., 1., 'n1'],
             ['zebra', -191.5, 9., .5, 0., 3., 'n2'],
             ['custom', -191.5, 12., .5, 0., 1., 'n3'],
             ['light', -191.5, 8., .5, 0., 1., 'n4']]
    seat_anchors(-1, 0, terrain, plants, props)
    assert [p[1] for p in plants] == [2., 4.]
    assert [p[2] for p in props] == [1., 9., 12., 8.]


def test_plants_leave_the_face_of_a_wall_and_stay_on_a_steep_bank():
    terrain = np.full((T+1, T+1), 2.)
    terrain[:, 51:] = 5.  # a wall in the cells of column 50
    terrain[:, :11] = 2.+1.4*np.arange(11)[::-1]  # a bank at 54 degrees
    foot, face, top, bank, beyond = plants = [
        [-T+x, 2., 20.5, .5, 'bush', n] for n, x in enumerate((49.9, 50.5, 51.1, 5.5, T+.5))]
    clear_walls(-1, 0, terrain, plants)
    assert plants == [foot, top, bank, beyond]


def test_neighbour_owned_coordinates_are_not_extrapolated_across_a_seam():
    terrain = np.full((T+1, T+1), 2.)
    terrain[:, 0] = 0.
    terrain[:, -1] = 0.
    plants = [[-.25, .5, 2., .3, 'grass', 1], [T+.25, .5, 3., .3, 'grass', 1]]
    props = [['rack', T, 0., 3., 0., 1., 'n1']]
    seat_anchors(0, 0, terrain, plants, props)
    assert [p[1] for p in plants] == [.5, .5]
    assert props[0][2] == 0.


def test_city_without_routes_keeps_shell_and_door_evidence_on_replay(tmp_path):
    h = np.full((T+1, T+1), 400, dtype='<i2')
    h[4, 4] = 500
    origin = np.array([96, 0, 96])
    shell = prism(sh.box(12, 12, 20, 20), .4, 8.)
    building = dict(id='b1', base=2., top=8., **building_data(shell, origin))
    write(tmp_path/'city.json', compact(dict(version=1, tileSize=T, cells=['0_0'], materials=['ground'])))
    front = dict(wall=[3, 3.766, 5, 3.766], doors=[dict(id='n1', x=1., y=4.)])
    write(tmp_path/'fronts.json', compact({'b1': [front]}))
    pack(tmp_path/'tiles/0_0.rc', dict(version=1, i=0, k=0, factor=1, h=encode(h),
         ground=encode(np.zeros((T+2, T+2), np.uint8)), buildings=[building],
         props=[['bin', 4., 4., 4., 0., 1., 'n2']], plants=[]))
    city = PackedCity(tmp_path)
    before = scan(city)
    assert [(r['kind'], r['high_cm']) for r in before['rows']] == [
        ('bin', 100), ('door', 100), ('uniform', 200)]
    assert scan(city, replay=True)['rows'] == before['rows']
    assert scan(city) == before


def test_slope_and_basement_screens_are_separate():
    row = dict(base=2., high_cm=350, low_cm=20)
    assert classify(row, 10.) == 'partial'
    assert classify(dict(row, low_cm=80), 10.) == 'varying grade'
    assert classify(dict(row, low_cm=300), 5.) == 'perimeter above roof'
    assert context_kind({'roof:material': 'grass'}) == 'planted roof'
    assert context_kind({'barrier': 'retaining_wall'}) == 'retaining wall'
    assert context_kind({'parking': 'underground'}) == 'underground'
    assert context_kind({'tunnel': 'yes', 'highway': 'service'}) == 'tunnel'
    assert context_kind({'location': 'underground', 'man_made': 'pipeline'}) is None
    assert context_kind({'tunnel': 'building_passage'}) == 'building passage'
    assert context_kind({'bridge': 'no', 'tunnel': 'no'}) is None


def test_independent_height_inside_vertical_range_is_preserved():
    terrain = np.full((T+1, T+1), 2.)
    terrain[0, 0] = 0.
    props = [['light', .25, 1.9, .25, 0., 1., 'deck'],
             ['light', .25, .88, .25, 0., 1., 'ground']]
    seat_anchors(0, 0, terrain, [], props)
    assert [p[2] for p in props] == [1.9, 1.]


def test_bilinear_source_can_round_across_a_steep_cell_boundary():
    terrain = np.zeros((T+1, T+1))
    terrain[:, 1] = 6.
    terrain[:, 2] = 5.
    props = [['seat', 1., 5.97, .25, 0., 1., 'ground'],
             ['seat', 1., 5.90, .25, 0., 1., 'deck']]
    seat_anchors(0, 0, terrain, [], props)
    assert [p[2] for p in props] == [6., 5.90]


def test_a_wall_in_the_sea_reports_water():
    class City:
        materials = ['ground', 'grass']

        def sample(self, points):
            return np.array([10., 40.]), np.array([1, 255])

    assert profile(City(), np.array([[0., 0.], [1., 0.]]), 0.)['material'] == 'water'
