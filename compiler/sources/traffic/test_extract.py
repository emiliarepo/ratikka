from compiler.sources.traffic.extract import (BRIDGE, DEMAND_MAX, DEMAND_MIN, ONEWAY, RING, graph, lanes, load_hri_stations,
                                     region_roads, road)


def directions(mode='car',**tags):
    return [s for s,*_ in lanes({'highway':'residential',**tags},mode)]


def test_access():
    assert directions(oneway='-1')==[-1]
    assert directions(junction='roundabout')==[1]
    assert directions(highway='construction')==[]
    assert directions(construction='minor')==[]
    assert directions(highway='pedestrian',railway='tram')==[]
    assert directions(highway='footway',bicycle='designated')==[]
    assert directions('cycle',highway='footway',bicycle='designated')==[1,-1]
    assert directions('bus',highway='primary',access='no',psv='yes')==[1,-1]
    assert directions(access='private')==[]
    assert directions(**{'motor_vehicle:forward':'no'})==[-1]
    assert directions(**{'bus:lanes':'designated','oneway':'yes'})==[]


def test_restrictions():
    tags={'highway':'primary','oneway':'yes'}
    ways={11:(tags,[(1,-20,0),(2,0,0)]),
          12:(tags,[(2,0,0),(3,20,0)]),
          13:(tags,[(2,0,0),(4,0,20)]),
          14:(tags,[(5,0,0),(6,0,-20)])}
    def exits(rule,mode='car'):
        edges=graph(mode,ways,[(10,{'restriction':rule,'except':'bus'},
                                [('from','w',11),('via','n',2),('to','w',13)])],{})
        return [edges[i]['w'] for i in edges[0]['next']]
    assert exits('no_right_turn')==[12]
    assert exits('only_right_turn')==[13]
    assert exits('no_right_turn','bus')==[12,13]
    ways[11]=({**tags,'turn:lanes':'through'},ways[11][1])
    assert exits('no_right_turn','bus')==[12]


def test_hri_demand_calibration_and_bounds(tmp_path):
    ways = {
        1: ({'highway': 'primary', 'oneway': 'yes'}, [(1, 0, 0), (2, 100, 0)]),
        2: ({'highway': 'residential', 'oneway': 'yes'}, [(3, 0, 200), (4, 100, 200)]),
        3: ({'highway': 'cycleway', 'oneway': 'yes'}, [(5, 0, 0), (6, 100, 0)]),
    }
    cars = graph('car', ways, [], {})
    by_way = {e['w']: e['d'] for e in cars}
    assert DEMAND_MIN <= by_way[2] < by_way[1] <= DEMAND_MAX

    # Nearby HRI count station nudges demand while staying within gridlock-safe bounds.
    heavy = [{'kind': 'motor', 'x': 50.0, 'z': 0.0, 'daily': 45000.0}]
    quiet = [{'kind': 'motor', 'x': 50.0, 'z': 0.0, 'daily': 400.0}]
    d_heavy = {e['w']: e['d'] for e in graph('car', ways, [], {}, stations=heavy)}[1]
    d_quiet = {e['w']: e['d'] for e in graph('car', ways, [], {}, stations=quiet)}[1]
    assert DEMAND_MIN <= d_quiet < d_heavy <= DEMAND_MAX

    # Cyclist count station calibrates cycleways independently of motor stations.
    bike_hi = [{'kind': 'cycle', 'x': 50.0, 'z': 0.0, 'daily': 8000.0}]
    bike_lo = [{'kind': 'cycle', 'x': 50.0, 'z': 0.0, 'daily': 100.0}]
    c_hi = {e['w']: e['d'] for e in graph('cycle', ways, [], {}, stations=bike_hi)}[3]
    c_lo = {e['w']: e['d'] for e in graph('cycle', ways, [], {}, stations=bike_lo)}[3]
    assert DEMAND_MIN <= c_lo < c_hi <= DEMAND_MAX

    # load_hri_stations gracefully handles missing dirs and origin offsets.
    assert load_hri_stations([25496500, 6673000], directory=tmp_path / 'missing') == []
    (tmp_path / 'motor.json').write_text(
        '{"origin":[25496510,6673005],"stations":[{"id":"m1","kind":"motor","x":10,"z":20,"daily":18000}]}'
    )
    loaded = load_hri_stations([25496500, 6673000], directory=tmp_path)
    assert len(loaded) == 1
    assert loaded[0]['x'] == 20.0 and loaded[0]['z'] == 15.0


def test_region_road_facts():
    def fact(highway='primary', **tags):
        return road({'highway': highway, **{k.replace('__', ':'): v for k, v in tags.items()}})
    assert fact() == ('primary', 0, 1, 1, 0, False)
    assert fact('motorway', lanes='3', maxspeed='100') == ('motorway', ONEWAY, 3, 0, 100, False)
    assert fact(oneway='-1', lanes='2', bridge='yes') == ('primary', ONEWAY | BRIDGE, 2, 0, 0, True)
    assert fact('tertiary', junction='roundabout')[1] == ONEWAY | RING
    # Turning and bus lanes carry nobody straight on.
    assert fact(oneway='yes', lanes='4', turn__lanes='left|through|through;right|right')[2] == 2
    assert fact(oneway='yes', lanes='3', psv__lanes='||designated')[2] == 2
    assert fact(oneway='yes', lanes='3', lanes__psv='1')[2] == 2
    assert fact(oneway='yes', lanes='2', turn__lanes='left|right')[2] == 1
    assert fact(lanes='3', lanes__forward='2', lanes__backward='1')[2:4] == (2, 1)
    assert fact(motor_vehicle__forward='no')[1:] == (ONEWAY, 1, 0, 0, True)
    for closed in (dict(access='private'), dict(motor_vehicle='no'), dict(tunnel='yes'), dict(area='yes')):
        assert fact(**closed) is None
    assert fact('pedestrian') is None and fact('service') is None


def test_region_roads_keep_shared_vertices():
    main = [(1, 0., 0.), (2, 50., .1), (3, 100., 0.), (4, 150., .2), (5, 200., 0.)]
    ways = {9: ({'highway': 'residential', 'oneway': '-1'}, [(3, 100., 0.), (6, 100., 60.)]),
            4: ({'highway': 'primary', 'name': 'Tie'}, main),
            7: ({'highway': 'footway'}, [(2, 50., .1), (8, 50., 9.)])}
    rows = region_roads(ways)
    assert [r[1] for r in rows] == ['primary', 'residential']
    assert rows[0][-1] == [(0, 0), (1000, 0), (2000, 0)]
    assert rows[1][-1] == [(1000, 600), (1000, 0)]
    assert region_roads(dict(reversed(ways.items()))) == rows
