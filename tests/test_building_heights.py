from collections import Counter, defaultdict
from types import SimpleNamespace

import numpy as np
import pytest
from shapely import box

from compiler import layout
from compiler.building_heights import LOWEST, building_height, estimates, fallback, hillside, mapped_heights, record, whole_storeys
from compiler.geo import Feature, Layer
from compiler.objects import Buildings, style
from compiler.register import Register


@pytest.mark.parametrize('wide',[False,True])
def test_packed_height_must_reach_the_estimate_in_both_metadata_and_geometry(wide):
    from base64 import b64encode
    from qa.building_heights import check_top
    xyz = np.array([[0,1401,0],[100,1401,0],[0,1401,100]],'<i4' if wide else '<i2')
    b = dict(id='sample',base=6.,top=14.01,mesh=False,wide=wide,tri=b64encode(xyz).decode())
    check_top(b,8.)
    with pytest.raises(ValueError,match='packed top'):
        check_top(b,9.)
    with pytest.raises(ValueError,match='triangle top'):
        check_top(dict(b,top=14.02),8.02)


def house(i, x=200, **props):
    p = dict(tyyppi='Asuinrakennus', year=1980, floors=1, mesh_count=0)
    p.update(props)
    return Feature(str(i), box(x, 0, x+20, 10), p)


def measured_roof(mean, high=None, part=False):
    return SimpleNamespace(heights=lambda outline: mean and (mean, high or mean, part))


def measured(heights, x=800, **props):
    return [house(i, x+i*21, height_m=h, mesh_count=12, **props)
            for i, h in enumerate(heights)]


def test_loader_changes_only_the_extrusion_top(monkeypatch):
    f = house('home')
    rows = [f, *measured([6, 6, 6.5, 7, 8])]
    monkeypatch.setattr(layout, 'registry', lambda name: rows)
    monkeypatch.setattr(layout, 'mapped_heights', dict)
    monkeypatch.setattr('compiler.register.shared', Register)
    city = SimpleNamespace(tracks=Layer([]), platforms=Layer([]), counts=Counter(),
                           land=SimpleNamespace(height=lambda coords: np.full(len(coords), 11.)))
    layer = layout.City.collect_buildings(city)
    model = Buildings.__new__(Buildings)
    model.city = city
    model.colour = {}
    model.by_tile = defaultdict(list)
    model.skyline = defaultdict(list)
    model.add(layer.by_id['home'], None)
    item, = model.by_tile[1, 0]
    assert (item['kind'], item['base'], item['top']) == ('small', 11., 17.5)
    assert model.skyline[1, 0][0][1] == 17.5
    assert [b.get('high') for b in rows[1:]] == [6, 6, 6.5, 7, 8]


@pytest.mark.parametrize('props', [
    dict(tyyppi='Varastorakennus'), dict(year=1940), dict(floors=2),
    dict(floors=True), dict(year='1980'), dict(mesh_count=1), dict(trimmed=True),
    dict(roof_z=11), dict(base_z=4), dict(height_m=5), dict(height_m=float('nan')),
    dict(height_m='4'), dict(ratu=324), dict(ratu=285), dict(mesh_count=None),
])
def test_ineligible_targets_keep_fallback_or_survey(props):
    assert not estimates([house('home', **props), *measured([6]*5)])


def test_sparse_distant_and_inconsistent_peers():
    home = house('home')
    assert not estimates([home, *measured([6, 6, 6, 6, 100])])
    assert not estimates([home, *measured([6]*5, x=2000)])
    assert not estimates([home, *measured([3, 3, 5, 8, 8])])
    assert building_height(house('bad', floors=-2, height_m='bad')) == 7


def test_holdout_excludes_entire_block_and_caps_large_corrections():
    rows = measured([4]*6, x=100)
    assert not estimates(rows, holdout=True)
    extra = measured([8]*5, x=900)
    for f in extra:
        f.id = 'other'+f.id
    assert estimates(rows+extra, holdout=True)['0'] == pytest.approx(7.73)
    assert estimates(reversed(rows+extra), holdout=True) == estimates(rows+extra, holdout=True)


def test_only_single_storey_garages_and_homes_use_the_estimate():
    for use, floors, height, enabled in [('Autotalli', 1, 4, True), ('Autotalli', 2, 7, False),
                                         ('Talousrakennus', 1, 4, False), ('Varastorakennus', 1, 4, False)]:
        props = dict(tyyppi=use, floors=floors)
        rows = [house('target', **props), *measured([height]*5, **props)]
        assert estimates(rows) == ({'target': height} if enabled else {})
    assert building_height(house('bad', floors=1000)) == 7


def empty_buildings():
    model = Buildings.__new__(Buildings)
    model.city = SimpleNamespace(buildings=Layer([]), counts=Counter(), land=SimpleNamespace(
        height=lambda coords: np.full(len(coords), 11.)))
    model.colour = {}
    model.by_tile = defaultdict(list)
    model.skyline = defaultdict(list)
    return model


@pytest.mark.parametrize('use,expected', [
    ('Asuinrakennus', 'postwar'),
    ('Paikoitustalo', 'garage'),
    ('Pienteollisuusrakennus', 'works'),
    ('Lämpökeskus', 'works'),
    ('Päiväkoti', 'campus'),
    ('Muu rakennus', 'apartment'),
    (None, 'apartment'),
])
def test_recorded_use_selects_the_same_finish_on_tile_and_skyline(use, expected):
    model = empty_buildings()
    for name, ratu in [('ordinary', 2038), ('landmark', 401), ('fitted', 66515)]:
        model.add(house(name, high=12, floors=3, tyyppi=use, ratu=ratu), None)
    ordinary, landmark, fitted = next(iter(model.by_tile.values()))
    assert ordinary['kind'] == ('apartment' if expected == 'postwar' else expected)
    assert ordinary.get('postwar', False) == (expected == 'postwar')
    assert 'postwar' not in landmark and 'postwar' not in fitted
    assert landmark['landmark'] == 'ateneum'
    assert landmark['kind'] == fitted['kind'] == 'apartment'
    assert ordinary['tri'] == landmark['tri'] == fitted['tri']
    assert [row[2] for row in next(iter(model.skyline.values()))] == [expected, 'apartment', 'apartment']


@pytest.mark.parametrize('props', [
    {'year': None}, {'year': 1949}, {'year': 1999}, {'floors': 2},
    {'floors': None}, {'high': 5}, {'facade': 'wood'},
])
def test_postwar_finish_requires_a_dated_multistorey_apartment(props):
    model = empty_buildings()
    model.add(house('control', **({'high': 12, 'floors': 3} | props)), None)
    item, = next(iter(model.by_tile.values()))
    assert 'postwar' not in item
    assert next(iter(model.skyline.values()))[0][2] == item['kind']


@pytest.mark.parametrize('uid,use,props,expected', [
    ('bw542372266', 'retail', {}, 'office'),
    ('br42', 'commercial', {'start_date': '2023-05'}, 'office'),
    ('bw713901959', 'apartments', {}, 'modern'),
    ('bw70', 'industrial', {}, 'works'),
    ('br71', 'school', {}, 'campus'),
    ('bw72', 'apartments', {'start_date':'1972'}, 'apartment'),
    ('bw73', 'apartments', {'start_date':'2019'}, 'modern'),
    ('bw1', 'yes', {}, 'apartment'),
    ('bw2', 'retail', {'year': 1905}, 'jugend'),
    ('bw3', 'retail', {'historic': 'yes'}, 'classic'),
    ('bw4', 'retail', {'start_date': '1889'}, 'classic'),
    ('bw5', 'retail', {'ratu': 401}, 'classic'),
    ('b345', 'retail', {}, 'classic'),
    ('bw6', 'retail', {'facade': 'wood'}, 'timber'),
])
def test_western_osm_finish_preserves_packed_shell(uid, use, props, expected):
    model = empty_buildings()
    footprint = box(-7900, -610, -7870, -590)
    tags = dict(high=15, floors=4, building=use, layer='1')
    model.add(Feature(uid, footprint, tags | props), None)
    model.add(Feature('control', footprint, tags), None)
    item, control = next(iter(model.by_tile.values()))
    assert item['kind'] == expected
    assert bool(item.get('postwar')) == (uid == 'bw72')
    assert next(iter(model.skyline.values()))[0][2] == ('postwar' if uid == 'bw72' else expected)
    assert item['tri'] == control['tri']


def test_inner_city_undated_osm_keeps_the_historic_fallback():
    model = empty_buildings()
    model.add(Feature('bw123', box(-300, 0, -280, 20), dict(high=15, building='retail')), None)
    item, = next(iter(model.by_tile.values()))
    assert item['kind'] == 'classic'


def test_local_brick_character_crosses_tile_edges_without_overwriting_evidence():
    peers = [house(i, x=210+25*i, floors=4, year=1974, facade='brick') for i in range(4)]

    def packed(neighbours, **props):
        model = empty_buildings()
        target = house('target', x=165, floors=4, high=14, **props)
        model.city.buildings = Layer([target, *neighbours])
        model.add(target, None)
        item, = next(iter(model.by_tile.values()))
        assert next(iter(model.skyline.values()))[0][6] == item['facade']
        return item

    plain = packed([])
    brick = packed(peers)
    assert brick['facade'] == 'brick'
    assert brick == plain | {'facade': 'brick'}
    assert packed(peers[::-1]) == brick
    assert packed(peers, facade='plaster')['facade'] == 'plaster'
    assert packed(peers, year=2015)['facade'] is None
    assert packed(peers[:2]) == plain
    assert packed(peers[:2]+[house(8, floors=4, facade='plaster')]) == plain


def test_regional_material_and_paint_survive_packing():
    from compiler.sources.extent.build import osm_properties
    model = empty_buildings()
    props = osm_properties({'building':'retail','building:material':'brick','building:colour':'#a84032'})
    model.add(Feature('bw128',box(5010,-11700,5040,-11680),dict(high=9,**props)),None)
    item, = next(iter(model.by_tile.values()))
    assert item['facade']=='brick' and item['colour']==[0xa84032,1,None,0]
    assert osm_properties({'building':'yes','building:material':'brick;glass','building:colour':'#zzzzzz'}) == {
        'building':'yes','floors':None}


def test_register_facts_change_only_their_own_field():
    from compiler.geo import ORIGIN
    from compiler.register import Register
    from shapely.geometry import mapping
    shape = box(5010,-11700,5040,-11680)
    outline = box(ORIGIN[0]+5010,ORIGIN[1]+11680,ORIGIN[0]+5040,ORIGIN[1]+11700)
    facts = dict(geometry=mapping(outline),properties=dict(kavu=1974,julkisivu_s='Tiili'))
    packed = []
    for rows in ([],[facts]):
        model = empty_buildings()
        model.register = Register(rows)
        for i,props in enumerate((dict(floors=3),dict(floors=3,year=1950))):
            model.add(Feature(f'bw{i}',shape,dict(high=9,building='yes',**props)),None)
        packed.append((next(iter(model.by_tile.values())),next(iter(model.skyline.values()))))
    (plain,sky),(known,far) = packed
    assert known[0].pop('register')==[1974,'brick'] and known==plain
    assert far[0][10:]==[False,None,[1974,'brick']] and far[0][:10]==sky[0] and far[1]==sky[1]


def test_harbour_design_does_not_follow_the_same_easting_to_the_airport():
    from compiler.objects import style
    def at(z):
        return style(Feature('b123',box(1600,z,1640,z+25),dict(high=18,year=2010)))
    assert at(-1300)=='waterfront'
    assert at(-16000)=='modern'


def registered(*rows):
    """A register that knows (storeys, floor area) of the houses at x = 200, 400 and so on."""
    register = Register()
    register.find = lambda g: next((n for n in range(len(rows)) if abs(g.bounds[0]-200*(n+1)) < 1), None)
    register.sizes, register.facts = list(rows), [(1960, None)]*len(rows)
    return register


def unmeasured(ident='bw1', x=200, width=20, **props):
    return Feature(ident, box(x, 0, x+width, 10), dict(mesh_count=0, floors=None) | props)


def test_a_block_that_the_map_only_outlines_gets_its_registered_storeys():
    block, unknown = unmeasured(), unmeasured('bw2', x=900)
    assert building_height(block) == 6.35
    record([block, unknown], registered((7, 1400)), {})
    assert block.get('floors') == 7 and building_height(block) == pytest.approx(1.65+7*3.08)
    assert unknown.get('floors') is None and building_height(unknown) == 6.35


@pytest.mark.parametrize('floors, area, footprint, expected', [
    (4, 1000, 250, 4),       # A plain block fills its storeys
    (13, 52778, 14558, 5),   # A tower on a mall
    (8, 87464, 46952, 3),
    (6, None, 5000, 6),      # No floor area to compare
    (26, 11550, 590, 26),    # Cirrus, a slim tower that fills three quarters
    (14, 14000, 7859, 3),    # A shopping centre with one tower, such as Espoontori
    (20, 11058, 1115, 20),   # A tower in Leppävaara on a slightly wider base
    (14, 19961, 2937, 14),   # Capellanranta 3
    (None, 900, 300, None),
])
def test_one_tower_does_not_raise_a_whole_mall(floors, area, footprint, expected):
    assert whole_storeys(floors, area, footprint) == expected


def test_the_height_on_the_map_comes_first_unless_it_is_a_slip():
    tower, slip = unmeasured(floors=5), unmeasured('bw2', x=900, floors=10)
    record([tower, slip], Register(), dict(bw1=40., bw2=2.))
    assert building_height(tower) == 40
    assert building_height(slip) == pytest.approx(1.65+10*3.08)


def test_a_car_park_keeps_its_storeys_without_floor_area():
    # The airport's P1/P2 has eight decks on the map and 5,983 square metres of floor area in the register.
    airport = unmeasured(floors=8, building='parking', amenity='parking')
    airport.g = box(200, 0, 300, 79)
    office = unmeasured('bw2', x=400, floors=8, building='office')
    office.g = box(400, 0, 500, 79)
    # Nobody mapped the decks of the third. The fourth lies on the roof of a shopping centre with a tower.
    decks, roof = (unmeasured(f'bw{n}', x=200*n, building='parking') for n in (3, 4))
    decks.g, roof.g = box(600, 0, 700, 15), box(800, 0, 900, 69)
    record([airport, office, decks, roof], registered((7, 5983), (7, 5983), (7, 298), (14, 15338)), {})
    assert airport.get('floors') == 8 and building_height(airport) == pytest.approx(1.65+8*3.08)
    assert (office.get('floors'), decks.get('floors'), roof.get('floors')) == (2, 7, 4)


def test_a_car_park_that_is_only_an_amenity_keeps_its_storeys():
    from compiler.sources.extent.build import osm_properties
    # Ruusuparkki beside Kivistö station: six decks on the map, 570 square metres of floor area in the register.
    tags = {'building': 'yes', 'building:levels': '6', 'parking': 'multi-storey'}
    ground = box(200, 0, 286, 32)
    parks = [Feature('bw354909230', ground, osm_properties({**tags, 'amenity': 'parking'})),
             Feature('bw1', ground, osm_properties({'building': 'yes', 'building:levels': '6'}))]
    for f in parks:
        record([f], registered((6, 570)), {})
    assert [f.get('floors') for f in parks] == [6, 2]


@pytest.mark.parametrize('use, floors, height, kept', [
    ('apartments', 5, 5., False),      # bw399030876 has five storeys in the register
    ('sports_centre', 3, 5., False),   # Vantaan Energia Areena
    ('house', 2, 2., False),
    ('detached', None, 2., False),
    ('house', 1, 2.5, True),
    ('block', 2, 4., False),           # Kaari, a mall
    ('retail', 3, 6., False),          # Isomyyri
    ('house', 2, 4.8, True),           # An upper floor under the roof
    ('apartments', 5, 12., True),
    ('parking', 3, 6., True),
    ('residential', 3, 23., False),    # bw1185553304
    ('detached', 1, 8.5, True),        # A steep roof
    ('hangar', 3, 25., True),          # Leko7
    ('church', 1, 19., True),
    ('shed', None, 2., True),
    ('shed', 1, 2., True),
])
def test_a_height_on_the_map_must_fit_the_registered_storeys_and_the_use(use, floors, height, kept):
    f = unmeasured(building=use)
    record([f], registered((floors, None)), dict(bw1=height))
    assert (f.get('height_m') == height) == kept
    assert (building_height(f) == height) == kept


def test_a_raised_home_keeps_the_height_of_its_top():
    f = unmeasured(building='apartments', min_height='12.5')
    record([f], registered((1, None)), dict(bw1=15.85))
    assert building_height(f) == 15.85


def test_a_broad_home_keeps_the_height_of_its_highest_part():
    # bw638603120 has seven storeys, but floor area for three.
    f = unmeasured(building='apartments', floors=7)
    record([f], registered((7, 500)), dict(bw1=28.))
    assert (f.get('floors'), building_height(f)) == (4, 28.)


def test_a_roof_that_makes_up_most_of_the_height_counts_by_half(tmp_path):
    pytest.importorskip('osmium')
    houses = [(56, 56), (25, 23), (43, 2.35), (4.7, 3), (25, None)]
    ways = ''.join(f'<way id="{n}"><tag k="building" v="yes"/><tag k="height" v="{h}"/>'
                   + (f'<tag k="roof:height" v="{r} m"/>' if r else '') + '</way>'
                   for n, (h, r) in enumerate(houses, 1))
    source = tmp_path/'map.osm'
    source.write_text(f'<osm version="0.6">{ways}</osm>')
    # Keilaniemen Portti slopes to the ground and Myyrmäki-halli is an arch. The others stay.
    assert mapped_heights(source) == dict(bw1=28., bw2=13.5, bw3=43., bw4=4.7, bw5=25.)


def test_surveyed_and_client_fitted_buildings_keep_their_height():
    surveyed, entrance = house('b1', height_m=9., mesh_count=12, floors=3), unmeasured('bw320317131', floors=8)
    record([surveyed, entrance], registered((9, 1800)), dict(b1=50., bw320317131=50.), measured_roof(20.))
    assert surveyed.get('floors') == 3 and building_height(surveyed) == 9
    assert entrance.get('floors') == 8 and entrance.get('height_m') is None


def test_a_measured_roof_comes_before_the_map_and_the_storeys():
    block = unmeasured('bw1', floors=8)
    counts = record([block], registered((8, None)), dict(bw1=26.), measured_roof(18.4))
    assert building_height(block) == 18.4 and counts['measuredRoof'] == 1


def test_a_tower_on_a_wide_base_keeps_its_top():
    # bw8057416 in Keilaniemi has 20 registered storeys.
    tower = unmeasured('bw8057416')
    record([tower], registered((20, None)), {}, measured_roof(36.8, 62.))
    assert building_height(tower) == 62.
    # A higher top does not raise the wide base with it.
    base = unmeasured('bw8057416')
    record([base], registered((20, None)), {}, measured_roof(36.8, 88.9))
    assert building_height(base) == pytest.approx(63.25)
    mapped = unmeasured('bw1')
    record([mapped], registered((None, None)), dict(bw1=66.), measured_roof(52., 60.3))
    assert building_height(mapped) == 60.3


def test_a_tower_between_the_mean_and_the_top_keeps_its_storeys():
    tower = unmeasured('bw1', floors=16)
    record([tower], registered((None, None)), {}, measured_roof(34.1, 75.))
    assert building_height(tower) == pytest.approx(50.93)


def unmeasured_of(size, **props):
    return Feature('bw1', box(200, 0, 200+size, size), dict(mesh_count=0, **props))


@pytest.mark.parametrize('size, props', [
    (2, dict(building='yes', floors=1)),   # bw1099644295, a box of 4 m2 with one storey
    (5, dict(building='shed')),
    (9, dict(building='garage')),
    (7, dict(building='yes')),
])
def test_a_small_house_inside_a_block_does_not_take_its_roof(size, props):
    box_house = unmeasured_of(size, **props)
    record([box_house], registered((None, None)), {}, measured_roof(18.1, part=True))
    assert building_height(box_house) == fallback(box_house) < 5


@pytest.mark.parametrize('size, props, height', [
    (12, dict(building='apartments'), 18.1),           # A stair of a block, without storeys on the map
    (12, dict(building='apartments', floors=6), 18.1),
    (19, dict(building='apartments', floors=2), 12.5),  # bw165537722, where the register knows two storeys
    (7, dict(building='terrace', floors=2), 6.4),      # A home in a row
    (7, dict(building='terrace'), 6.4),
])
def test_a_part_of_a_split_house_takes_the_roof_of_the_house(size, props, height):
    home = unmeasured_of(size, **props)
    record([home], registered((None, None)), {}, measured_roof(height, part=True))
    assert building_height(home) == height


def test_a_small_tower_of_its_own_keeps_its_measured_height():
    # bw322090191 has 6 m2 in the map and in the model.
    tower = unmeasured_of(2.4, building='yes')
    record([tower], registered((None, None)), {}, measured_roof(19.7))
    assert building_height(tower) == 19.7


def test_a_model_of_the_foundations_does_not_lend_its_top():
    hall = unmeasured('bw1', floors=2)
    record([hall], registered((None, None)), dict(bw1=19.5), measured_roof(2.4, 7.6))
    assert building_height(hall) == 19.5


def test_a_mall_with_parking_levels_takes_the_mean_of_its_roofs():
    # Iso Omena has eight mapped levels, but floor area for two.
    mall = unmeasured('bw8034765', floors=8)
    record([mall], registered((4, 380)), {}, measured_roof(19.7, 27.))
    assert mall.get('floors') == 3 and building_height(mall) == 19.7


def test_a_level_roof_or_unknown_storeys_give_the_mean():
    for f, roofs in ((unmeasured('bw1', floors=9), measured_roof(24., 27.)), (unmeasured('bw2'), measured_roof(20., 40.))):
        record([f], registered((None, None)), {}, roofs)
        assert building_height(f) in (24., 20.)


@pytest.mark.parametrize('props', [dict(min_height='5'), {'building:min_level': '2'}, dict(building='roof')])
def test_a_house_above_the_ground_does_not_take_the_measured_roof(props):
    raised = unmeasured('bw1', **props)
    record([raised], registered((1, None)), {}, measured_roof(18.4))
    assert raised.get('height_m') is None


def test_no_model_and_a_silly_height_leave_the_other_sources():
    # At 2.6 m the model still has the foundations of the house.
    for roofs in (measured_roof(None), measured_roof(.4), measured_roof(2.6)):
        f = unmeasured('bw1', floors=2)
        record([f], registered((2, None)), dict(bw1=7.), roofs)
        assert building_height(f) == 7.


@pytest.mark.parametrize('roof', [1.51, 1.6, 1.61])
def test_a_measured_roof_is_never_too_low_to_draw(roof):
    # The city leaves out a house below LOWEST. 41 in Espoo went missing with roofs from 1.51 to 1.60 m.
    shed = unmeasured('bw1', building='shed')
    record([shed], registered((None, None)), {}, measured_roof(roof))
    assert building_height(shed) > LOWEST
    assert (building_height(shed) == roof) == (roof > LOWEST)


def test_a_chimney_has_no_windows_and_a_tower_block_has():
    chimney = Feature('bw1', box(200, 0, 206, 6), dict(mesh_count=0, high=100., building='chimney'))
    tower = Feature('bw2', box(400, 0, 420, 20), dict(mesh_count=0, high=60., building='apartments'))
    assert (style(chimney), style(tower)) == ('station', 'apartment')


@pytest.mark.parametrize('raised, plain', [('36', True), ('20', True), ('12.5', False)])
def test_a_water_tower_has_no_windows_and_a_house_on_pillars_has(raised, plain):
    f = Feature('bw1', box(200, 0, 236, 36), dict(mesh_count=0, high=46., building='yes', min_height=raised))
    assert (style(f) == 'station') == plain


def test_a_house_that_a_station_names_by_number_keeps_its_height():
    entrance = unmeasured('bw320317131', floors=1)
    record([entrance], registered((9, 1800)), dict(bw320317131=10.8))
    assert entrance.get('floors') == 1 and entrance.get('height_m') is None


SLOPE = np.array([10., 10., 14., 14.])


def test_a_low_house_on_a_steep_slope_gets_a_storey_on_the_low_side():
    # Counted from the low corner, 1.35 m of it would stand over the middle of the slope.
    height, floors = hillside(unmeasured(floors=1), 10., 3.35, np.array([10., 12., 12., 14.]))
    assert 10+height == pytest.approx(12+3.35*2/3)
    height, floors = hillside(unmeasured(floors=1), 10., 4.73, np.array([10., 14., 14., 15.]))
    assert height == pytest.approx(4+4.73*2/3) and floors == 2


@pytest.mark.parametrize('house_,height,ground', [
    (unmeasured(floors=5), 17.05, SLOPE),                                 # Tall enough already
    (unmeasured(floors=1), 4.73, np.array([10., 10.4, 10.6, 11.])),       # A gentle slope
    (unmeasured(floors=1, building='garage'), 3.8, np.array([10., 14., 14., 14.])),
    (unmeasured(floors=1, layer='-1'), 3.8, np.array([10., 14., 14., 14.])),
    (unmeasured('bw320317131', floors=1), 4.73, np.array([10., 14., 14., 14.])),  # A station names it
])
def test_other_houses_on_a_slope_keep_their_height(house_, height, ground):
    assert hillside(house_, 10., height, ground) == (height, house_.get('floors'))
