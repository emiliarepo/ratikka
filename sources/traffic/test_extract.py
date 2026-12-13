from sources.traffic.extract import graph, lanes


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
