from copy import deepcopy

import numpy as np
import pytest
from shapely import box

from compiler.regional_rail import extend


def test_parallel_formation_preserves_passenger_geometry_and_deduplicates_switch():
    original = dict(points=[[100,10,-5000],[100,10,-5200]])
    data = dict(lines=[deepcopy(original)],islands=[],spans=[],points=[])
    def way(key,x,ids):
        return key,{},ids,np.array([[x,-5000],[x,-5100],[x,-5200]],float)
    ways = [way('w1',100,[1,2,3]),way('w2',105,[4,5,6]),way('w3',110,[7,8,9]),
            way('w4',115,[10,11,12]),('w5',{'service':'siding'},[5,13],
                                      np.array([[105.,-5100],[110.,-5150]]))]
    assert extend(data,ways,{5},[('w6',box(116.4,-5190,118.6,-5010))],lambda x,z:9.68)==4
    assert data['lines'][0]==original
    assert len(data['points'])==1
    assert data['lines'][-1]['electrified'] is False
    assert data['islands'][0]['ids']==['w6']
    assert data['lines'][-1]['points'][0] in data['lines'][1]['points']
    with pytest.raises(ValueError):
        extend(data,ways,set(),[],lambda x,z:9.68)


def test_overpass_return_and_missing_tiles_do_not_create_cliffs_or_bridge_gaps():
    data=dict(lines=[dict(points=[[0,10,-5000],[0,10,-5200]])],islands=[],spans=[],points=[])
    def land(x,z):
        if -5120<z<-5100:
            return np.nan
        return 36 if -5060<z<-5050 else 10
    ways=[('w10',{},[1,2],np.array([[200.,-5000],[200.,-5200]]))]
    assert extend(data,ways,set(),[],land)==2
    for line in data['lines'][1:]:
        p=np.array(line['points'])
        assert np.max(np.abs(np.diff(p[:,1])/np.diff(p[:,2])))<.036
        assert np.all(p[:,2]>=-5100) or np.all(p[:,2]<=-5120)


def test_scenic_bed_matches_across_compact_boundary_and_leaves_running_line(tmp_path):
    import base64
    import gzip
    import json
    from compiler.regional_rail import T, fit_beds, pack
    from scripts.compact_tiles import planes, unpack_heights

    out = tmp_path / 'overlay'
    cells = ['0_0', '1_0']
    (tmp_path / 'city.json').write_text(json.dumps(dict(cells=cells)))
    flat = np.full((T+1,T+1),1000,dtype='<i2')
    raw = base64.b64encode(flat.tobytes()).decode()
    pack(tmp_path/'tiles/0_0.rc',dict(h=raw))
    pack(tmp_path/'tiles/1_0.rc',dict(hPlanes=planes(raw)))
    lines = [dict(points=[[T-12,10,50],[T+12,10,50]]),
             dict(points=[[T-12,10.885,53],[T+12,10.885,53]],scenic=True,bridge=False),
             dict(points=[[T-12,10.885,70],[T+12,10.885,70]],scenic=True,bridge=True)]
    fit_beds(tmp_path,out,dict(lines=lines))
    with gzip.open(out/'tiles/0_0.rc') as stream:
        left = np.frombuffer(base64.b64decode(json.load(stream)['h']),'<i2').reshape(flat.shape)
    with gzip.open(out/'tiles/1_0.rc') as stream:
        right = unpack_heights(json.load(stream)['hPlanes'])
    assert np.array_equal(left[:,-1],right[:,0])
    assert left[53,-1]>1000
    assert left[50,-1]==left[70,-1]==1000


def test_cut_ground_above_tracks_without_filling_underpass(tmp_path):
    import base64
    import gzip
    import json
    from compiler.regional_rail import T, fit_beds, pack

    (tmp_path/'city.json').write_text(json.dumps(dict(cells=['0_0'])))
    grid = np.full((T+1,T+1),1000,dtype='<i2')
    grid[40,50] += 154
    grid[60,50] += 34
    grid[80,50] -= 450
    grid[100,50] += 600
    grid[120,50] += 34
    pack(tmp_path/'tiles/0_0.rc',dict(h=base64.b64encode(grid.tobytes()).decode()))

    def track(z, **tags):
        return dict(points=[[10,10.385,z],[100,10.385,z]],**tags)

    lines = [track(40,scenic=True,bridge=False),track(60),track(80,id='w1'),
             track(100,scenic=True,bridge=False),track(120,bridge=True),
             track(150,scenic=True,bridge=False)]
    # A road deck read as ground, beside a hill that no deck crosses.
    grid[150:158,40:80] += 700
    pack(tmp_path/'tiles/0_0.rc',dict(h=base64.b64encode(grid.tobytes()).decode()))
    fit_beds(tmp_path,tmp_path/'out',dict(lines=lines,dixi=dict(hall=dict(center=[50,11,60]))),
             [dict(outline=[[30,140],[60,140],[60,170],[30,170]])])
    with gzip.open(tmp_path/'out/tiles/0_0.rc') as stream:
        result = np.frombuffer(base64.b64decode(json.load(stream)['h']),'<i2').reshape(grid.shape)
    assert result[40,50]==result[60,50]==1000
    assert np.array_equal(result[70:90],grid[70:90]) and np.array_equal(result[110:140],grid[110:140])
    assert result[100,50]==1000
    assert np.all(result[150:158,40:59]==1000)
    assert result[151,70]==1000 and np.all(result[155:158,62:80]==1700)


def test_bridges_that_the_client_draws_count_as_decks(tmp_path):
    import osmium
    from pyproj import Transformer
    from compiler.geo import ORIGIN
    from compiler.regional_rail import SMEAR, client_bridges
    from compiler.road_decks import DRAWN
    drawn = int(min(DRAWN)[1:])
    back = Transformer.from_crs(3879, 4326, always_xy=True)
    source = str(tmp_path/'map.osm.pbf')
    with osmium.SimpleWriter(source) as writer:
        for i, (x, z) in enumerate(((0, 0), (40, 0)), 1):
            writer.add_node(osmium.osm.mutable.Node(id=i, location=back.transform(ORIGIN[0]+x, ORIGIN[1]-z)))
        for way in (drawn, 1):
            writer.add_way(osmium.osm.mutable.Way(id=way, nodes=[1, 2], tags=dict(highway='footway', bridge='yes', width='4')))
    bridge, = client_bridges(source)
    assert bridge['way'] == f'w{drawn}'
    low, high = np.min(bridge['outline'], axis=0), np.max(bridge['outline'], axis=0)
    assert np.allclose([low, high], [[0, -2-SMEAR], [40, 2+SMEAR]], atol=.05)


def test_a_cut_for_a_track_leaves_no_plant_on_its_face(tmp_path):
    import base64
    import gzip
    import json
    from compiler.regional_rail import T, fit_beds, pack

    (tmp_path/'city.json').write_text(json.dumps(dict(cells=['0_0'])))
    hill = np.full((T+1,T+1),1800,dtype='<i2')
    face, beyond = [50.5,18,53.5,12,'spruce',1], [50.5,18,60.5,12,'spruce',2]
    pack(tmp_path/'tiles/0_0.rc',dict(h=base64.b64encode(hill.tobytes()).decode(),plants=[face,beyond]))
    fit_beds(tmp_path,tmp_path/'out',dict(lines=[
        dict(points=[[10,10.385,50],[100,10.385,50]],scenic=True,bridge=False)]))
    with gzip.open(tmp_path/'out/tiles/0_0.rc') as stream:
        assert json.load(stream)['plants']==[beyond]


def test_a_track_over_a_deeper_one_has_no_hole_and_its_own_copy_stays_out():
    # The covered line runs north. One track crosses above it, one map copy follows it in the cutting.
    deep=dict(points=[[0,10,z] for z in range(-5000,-5401,-5)])
    data=dict(lines=[deepcopy(deep)],islands=[],spans=[],points=[])
    ways=[('w1',{},[1,2],np.array([[-150.,-5200],[150.,-5200]])),
          ('w2',{},[3,4],np.array([[.2,-5000],[.2,-5400]]))]
    extend(data,ways,set(),[],lambda x,z:18)
    over,=[line for line in data['lines'] if line.get('id')=='w1']
    points=np.array(over['points'])
    assert points[0,0]==-150 and points[-1,0]==150
    assert np.all(points[:,1]>17)
    assert not any(line.get('id')=='w2' for line in data['lines'])


def test_known_track_goes_on_where_the_passenger_model_ends():
    from compiler.rata import LIMIT
    data=dict(lines=[dict(id='w1',points=[[0,10,LIMIT+100],[0,10,LIMIT]]),
                     dict(id='w2',points=[[9,10,LIMIT+100],[9,10,LIMIT+20]])],islands=[],spans=[],points=[])
    ways=[('w1',{},[1,2],np.array([[0.,LIMIT+100],[0,LIMIT-60]])),
          ('w2',{},[3,4],np.array([[9.,LIMIT+100],[9,LIMIT+20]]))]
    assert extend(data,ways,set(),[],lambda x,z:9.68)==1
    more=np.array(data['lines'][-1]['points'])
    assert more[0].tolist()==[0,10,LIMIT] and more[-1,2]==LIMIT-60


def test_platform_over_a_crest_does_not_sag_and_gets_its_open_roof():
    from shapely import LineString, Point, Polygon
    from compiler.regional_rail import canopies
    z=np.arange(-5000,-5401,-5.)
    crest=11-((z+5200)/100)**2/2
    data=dict(lines=[dict(points=np.column_stack((x+0*z,crest,z)).tolist()) for x in (0,12)],islands=[],spans=[],points=[])
    extend(data,[],set(),[('w9',box(1.8,-5390,10.2,-5010))],lambda x,z:10)
    deck,=data['islands']
    rim=np.array(deck['points'][:-1])
    assert abs(sum(Polygon(rim[f][:,::2]).area for f in deck['faces'])-Polygon(rim[:,::2]).area)<.01
    for face in deck['faces']:
        middle=rim[face].mean(axis=0)
        assert abs(middle[1]-.55-np.interp(-middle[2],-z,crest))<.1
    canopies(data,{'w7':box(1,-5250,11,-5150),'w6':box(3,-5380,9,-5340),'w8':box(20,-5250,30,-5150)},[('Asema',np.array([0,-5200]))],lambda roof:'hsy1' if roof.area>500 else None)
    roof=deck['canopy']
    assert [r['id'] for r in deck['roofs']]==['w6']
    assert (roof['id'],roof['name'])==('hsy1','Asema')
    assert 5<roof['width']<=8.41
    assert LineString([p[::2] for p in roof['axis']]).length==pytest.approx(100,abs=1)


def test_building_over_passenger_tracks_stands_clear_of_them(tmp_path):
    import base64
    import gzip
    import json
    from compiler.regional_rail import pack, raise_halls

    def house(key,x0,x1):
        ring=[[x0,40],[x1,40],[x1,60],[x0,60]]
        corners=[[(x-96)*100,y,(z-96)*100] for y in (1000,1780) for x,z in ring[:3]]
        return dict(id=key,rings=[[ring]],base=10.,top=17.8,mesh=False,tri=base64.b64encode(np.array(corners,'<i2').tobytes()).decode(),cuts=[[0]])

    walls=[['b1',[]],['b2',[]]]
    pack(tmp_path/'tiles/0_0.rc',dict(buildings=[house('b1',40,60),house('b2',100,120)],walls=walls))
    lines=[dict(id='w1',points=[[50,10,10],[50,10,100]]),dict(id='w2',points=[[110,10,10],[110,10,100]])]
    assert raise_halls(tmp_path,tmp_path/'out',dict(lines=lines,islands=[]),{'w1'})==['b1']
    with gzip.open(tmp_path/'out/tiles/0_0.rc') as stream:
        tile=json.load(stream)
    hall,other=tile['buildings']
    assert (hall['base'],hall['top'])==(16.2,20.2) and other['base']==10
    assert 'cuts' not in hall and 'cuts' in other
    assert tile['walls']==walls[1:]
    faces=np.frombuffer(base64.b64decode(hall['tri']),'<i2').reshape(-1,3,3)
    assert faces[:,:,1].min()==1620 and len(faces)==4
    under=faces[2:].astype(float)
    assert np.all(np.cross(under[:,1]-under[:,0],under[:,2]-under[:,0])[:,1]<0)
    assert under[:,:,[0,2]].min(axis=(0,1)).tolist()==[-5600,-5600]


def test_stair_house_on_a_platform_becomes_a_way_down_to_the_street():
    from shapely import LineString
    from compiler.regional_rail import stairwells

    def island(**extra):
        return dict(ids=['w9'],points=[[x,27,z] for x,z in ((0,0),(10,0),(10,-100),(0,-100),(0,0))],**extra)
    decks=[island(scenic=True),island()]
    blocks={'w1':box(3.2,-60,6.8,-46),'w2':box(3,-30,7,-20),'w3':box(-9,-60,-5,-46)}
    flights={'w4':(LineString([(5,-40),(5,-60)]),33,True),'w5':(LineString([(5,-46),(5,-49)]),9,True),
             'w6':(LineString([(5,-20),(5,-30)]),None,True)}
    # The street runs under the platform at 21 m. The stairs of w6 lead nowhere lower.
    stairwells(dict(islands=decks),blocks,flights,lambda block:'hsy7' if block.bounds[1]==-60 else None,
               lambda x,z:21 if z>-45 else 27 if z<-55 else 24)
    well,=decks[0]['wells']
    assert well==dict(id='w4',house='hsy7',width=3.2,steps=33,open=14.,points=[[5.,27.,-60.],[5.,21.,-40.]])
    assert 'wells' not in decks[1]
    decks[0].pop('wells')
    stairwells(dict(islands=decks),blocks,{'w4':(flights['w4'][0],None,False)},lambda block:None,lambda x,z:21 if z>-45 else 27)
    ramp,=decks[0]['wells']
    assert (ramp['steps'],ramp['house'])==(0,'w1')


def test_a_passenger_platform_keeps_the_same_gap_along_its_whole_length():
    from shapely import LineString, Point, Polygon
    from compiler.regional_rail import EDGE, fit_edges
    s = np.arange(0,241.,8)
    # The track bends and rises. The mapped edge is straight, so it cuts into the bend.
    track = np.column_stack((.00003*(s-120)**2,10+.004*s,s))
    def deck(x,X,**extra):
        rim = np.array([[x,20],[x,220],[X,220],[X,20],[x,20]],float)
        return dict(ids=['w1'],points=np.column_stack((rim[:,0],10.55+.004*rim[:,1],rim[:,1])).tolist(),**extra)
    data = dict(lines=[dict(points=track.tolist())],islands=[
        deck(1.4,5,faces=[[0,1,2],[0,2,3]],seams=[2]),deck(5,9),deck(-9,-5),deck(1.4,5,scenic=True)])
    before = deepcopy(data['islands'])
    fit_edges(data)
    near,half,away,scenic = data['islands']
    assert [half,away,scenic]==before[1:]
    p = np.array(near['points'])
    rail = LineString(track[:,::2])
    gaps = np.array([rail.distance(Point(x,z)) for x,_,z in p if x<4 and 25<z<215])
    assert abs(gaps-EDGE).max()<.02
    # Heights stay on the grade, and both halves still meet on one line.
    assert abs(p[:,1]-10.55-.004*p[:,2]).max()<.005
    assert near['seams'] and all(abs(p[k:k+2,0]-5).max()<.002 for k in near['seams'])
    area = sum(Polygon(p[f][:,::2]).area for f in near['faces'])
    assert area==pytest.approx(Polygon(p[:,::2]).area,rel=1e-3)


def test_tracks_with_other_passenger_trains_count_too():
    from shapely import LineString, Polygon
    from compiler.regional_rail import EDGE, fit_edges
    def city():
        rim = [[2.4,10.55,20],[2.4,10.55,220],[7,10.55,220],[7,10.55,20],[2.4,10.55,20]]
        return dict(lines=[dict(id='w7',points=[[0,10,0],[0,10,240]])],islands=[dict(ids=['w1'],points=rim)])
    freight, passengers = city(), city()
    fit_edges(freight,{'w8'})
    fit_edges(passengers,{'w7'})
    assert freight==city()
    deck = Polygon(np.array(passengers['islands'][0]['points'])[:,::2])
    assert deck.distance(LineString([[0,30],[0,210]]))==pytest.approx(EDGE,abs=.002)


def test_platforms_of_the_bridge_model_follow_its_own_tracks():
    from shapely import LineString, Polygon
    from compiler.regional_rail import EDGE, fit_edges
    # The bridge model has its own frame. The mapped sides lie 3.4 m and 1.5 m from the tracks.
    track = lambda u,key: dict(ids=[key],kind='rail',points=[[u,23,-98],[u,22.8,48]])
    outline = [[3.4,-90],[3.4,35],[8.5,36],[8.5,-90],[3.4,-90]]
    def model():
        return dict(lines=[track(0,'w7'),track(10,'w8'),dict(ids=['w9'],kind='tunnel',points=[[6,11,-98],[6,11,48]])],
                    islands=[dict(ids=['w1'],plane=[23.56,-.003],outline=outline)])
    data, unused = model(), model()
    fit_edges(dict(lines=[],islands=[]),{'w7'},data)
    fit_edges(dict(lines=[],islands=[]),{'w9'},unused)
    assert unused==model()
    island, = data['islands']
    deck = Polygon(island['outline'])
    assert deck.is_valid and island['plane']==[23.56,-.003]
    for u in (0,10):
        for v in range(-88,34,4):
            assert deck.intersection(LineString([[-20,v],[30,v]])).distance(LineString([[u,-98],[u,48]]))==pytest.approx(EDGE,abs=.003)
    # The ends stay where the platforms beyond the bridge begin.
    assert deck.bounds[1]==pytest.approx(-90,abs=.002) and deck.bounds[3]==pytest.approx(36,abs=.002)
