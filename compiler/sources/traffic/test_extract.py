from compiler.sources.traffic.extract import (BACKWARD, BRIDGE, BUS, BUS_BACKWARD, BUS_FORWARD, CAR, DEMAND_MAX, DEMAND_MIN,
                                     FORWARD, HOURS, ONEWAY, RING, TAXI, TUNNEL, bus_lanes, graph, hours,
                                     kerbed_tracks, lanes, load_hri_stations, may_drive, other_road, region_roads, road)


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
    rows, others, _ = region_roads(ways)
    assert not others
    assert [r[1] for r in rows] == ['primary', 'residential']
    assert rows[0][-1] == [(0, 0), (1000, 0), (2000, 0)]
    assert rows[1][-1] == [(1000, 600), (1000, 0)]
    assert region_roads(dict(reversed(ways.items())))[0] == rows


def tagged(highway='primary', **tags):
    return {'highway': highway, **{k.replace('__', ':'): v for k, v in tags.items()}}


def test_who_may_drive():
    def who(**tags):
        return may_drive(tagged(**tags), ':forward'), may_drive(tagged(**tags), ':backward')
    everyone = CAR | BUS | TAXI
    assert who() == (everyone, everyone)
    # The street below Huopalahti station: trams, buses and taxis, no cars.
    assert who(vehicle='no', bus='yes', taxi='yes') == (BUS | TAXI,)*2
    assert who(motor_vehicle='no', psv='yes') == (BUS | TAXI,)*2
    assert who(access='no', bus='yes') == (BUS, BUS)
    assert who(bus='no') == (CAR | TAXI,)*2
    assert who(oneway='yes') == (everyone, 0)
    assert who(oneway='-1') == (0, everyone)
    assert who(oneway='yes', oneway__bus='no') == (everyone, BUS | TAXI)
    assert who(motor_vehicle__backward='no', bus__backward='yes') == (everyone, BUS)
    # Studded tyres and dates of building works say nothing about who drives here.
    assert who(motor_vehicle__conditional='destination @ studded_tyres') == (everyone, everyone)
    assert who(motor_vehicle='no', motor_vehicle__conditional='designated @ (bus)') == (BUS, BUS)


def test_bus_lanes_and_their_hours():
    peak = ((31, 360, 540), (31, 900, 1080))
    assert hours('(Mo-Fr 06:00-09:00,15:00-18:00)') == peak
    assert hours('(Mo-Fr 07:00-18:00; Sa 09:00-15:00)') == ((31, 420, 1080), (32, 540, 900))
    assert hours('studded_tyres') is None and hours('2026 Feb 20-2026 Nov 01') is None

    def count(suffix=':forward', single=True, **tags):
        return bus_lanes(tagged(**tags), suffix, single)
    assert count() == (0, None)
    assert count(psv__lanes='yes|yes|designated') == (1, None)
    assert count(lanes__psv='1') == (1, None)
    assert count(lanes__psv='1', single=False) == (0, None), 'nothing says which way'
    assert count(':backward', False, lanes__bus__backward='1') == (1, None)
    assert count(psv__lanes__conditional='yes|yes|designated @ (Mo-Fr 06:00-09:00,15:00-18:00)') == (1, peak)
    assert count(lanes__psv='1', lanes__psv__conditional='1 @ (Mo-Fr 06:00-09:00,15:00-18:00)') == (1, peak)
    assert count(busway='right_lane') == (1, None)


def test_streets_that_cars_may_not_use_are_rows_of_their_own():
    line = [(1, 0., 0.), (2, 50., .1), (3, 100., 0.)]
    ways = {1: (tagged(), line),
            2: (tagged('unclassified', vehicle='no', bus='yes', taxi='yes', tunnel='yes'), [(2, 50., .1), (4, 50., 60.)]),
            3: (tagged('primary', oneway='-1', lanes='3', psv__lanes='designated||', motor_vehicle__conditional='destination @ studded_tyres'),
                [(3, 100., 0.), (5, 200., 0.)]),
            4: (tagged('service'), [(3, 100., 0.), (6, 100., 50.)]),
            5: (tagged('service', bus='yes', access='no', name='Terminaali'), [(3, 100., 0.), (7, 100., -50.)]),
            6: (tagged('tertiary', psv__lanes__conditional='|designated @ (Mo-Fr 07:00-09:00)', oneway='yes', lanes='2'), [(3, 100., 0.), (8, 150., 50.)]),
            7: (tagged('residential', access='private'), [(3, 100., 0.), (9, 150., -50.)])}
    rows, others, times = region_roads(ways)
    everyone, public = CAR | BUS | TAXI, BUS | TAXI
    assert [r[1] for r in rows] == ['primary', 'tertiary']
    assert rows[0][2] == everyone << FORWARD | everyone << BACKWARD
    assert rows[0][-1] == [(0, 0), (500, 1), (1000, 0)], 'the tunnel street begins at a corner of the road'
    assert rows[1][2] == ONEWAY | everyone << FORWARD | 1 << BUS_FORWARD | 1 << HOURS and times == [((31, 420, 540),)]
    assert [r[0] for r in others] == [None, None, 'Terminaali']
    assert others[0][2] == TUNNEL | public << FORWARD | public << BACKWARD
    assert others[1][2] == ONEWAY | everyone << FORWARD | 1 << BUS_FORWARD
    assert others[1][3:5] == [2, 0] and others[1][-1] == [(2000, 0), (1000, 0)]
    assert others[2][2] == BUS << FORWARD | BUS << BACKWARD
    assert not rows[0][2] >> BUS_BACKWARD & 3


def test_other_roads_leave_out_private_yards():
    assert other_road(tagged('residential', access='private')) is None
    assert other_road(tagged('service', bus='yes', access='no')) is None
    assert other_road(tagged('unclassified', vehicle='no', bus='yes', construction='yes')) is None
    assert other_road(tagged('busway'))[0] == 'busway'


def test_tracks_behind_a_kerb():
    line = [(1, 0., 0.), (2, 50., .01), (3, 100., 0.)]
    kerb = {'railway': 'tram', 'tram:segregation:physical': 'curb_low'}
    ways = {1: (kerb, line), 2: (kerb | {'tram:segregation:physical': 'in_lane'}, line), 3: ({'railway': 'tram'}, line),
            4: (kerb | {'service': 'yard'}, line), 830220091: (kerb | {'tram:segregation:physical': 'separate'}, line)}
    assert kerbed_tracks(ways) == [[(0, 0), (1000, 0)]]
