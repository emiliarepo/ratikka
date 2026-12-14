from base64 import b64encode
import gzip
import json

import numpy as np
import pytest
import shapely as sh

from compiler import steps


@pytest.mark.parametrize('bad', [
    {'highway':'footway'}, {'bridge':'yes'}, {'layer':'-1'}, {'indoor':'yes'},
    {'tunnel':'building_passage'}, {'covered':'yes'}, {'access':'private'},
    {'conveying':'forward'}, {'ramp':'yes'}, {'incline':'unknown'},
    {'foot':'no'}, {'access':'customers'}, {'level':'1'}, {'cutting':'yes'},
])
def test_keep_other_levels_and_ramps(bad):
    assert not steps.ground_way({'highway':'steps','incline':'up',**bad})


def test_orientation_and_partial_match():
    poly = sh.box(10,10,14,24)
    a,b,w = steps.footprint(poly,sh.LineString([(12,24),(12,10)]))
    assert tuple(a)==(12,24) and tuple(b)==(12,10) and w==4
    assert steps.footprint(poly,sh.LineString([(12,13),(12,20)])) is None


def tile(grade,material=6):
    h = np.indices((193,193))[0]*grade
    return dict(i=0,k=0,factor=1,h=b64encode(h.astype('<i2')),
                ground=b64encode(bytes([material])*194**2))


def test_missing_collision_data_and_protected_grade(monkeypatch):
    fit = np.array([12,10]),np.array([12,24]),4
    assert steps.flight(tile(0),fit) is None
    assert steps.flight(tile(5),fit) is None
    for protected in (7,13,16,20,22,25,255):
        assert steps.flight(tile(30,protected),fit) is None
    raw = tile(30)
    assert steps.flight(raw,fit)
    monkeypatch.setattr(steps,'inventory',lambda:{(0,0):{('other','underpass'):fit}})
    before = raw.copy()
    steps.attach(raw)
    assert raw==before


def test_packed_messukeskus():
    path = steps.OUT/'tiles/-3_-19.rc'
    if not path.exists() or not (steps.HEL/'streets.geojson').exists():
        pytest.skip('Requires the central city and matched YLRE inventory')
    raw = json.loads(gzip.decompress(path.read_bytes()))
    raw.pop('steps',None)
    before = raw.copy()
    steps.attach(raw)
    assert {tuple(row['source']) for row in raw['steps']} == steps.REVIEWED
    assert [row['axis'][-1] for row in raw['steps']]==[34,31]
    assert all(raw[k]==v for k,v in before.items())
    packed = steps.compact(raw)
    steps.attach(raw)
    assert steps.compact(raw)==packed
    # Only the existing Messukeskus pair uses the reviewed profile.
    assert {cell for cell,pairs in steps.inventory().items()
            if steps.REVIEWED.intersection(pairs)}=={(-3,-19)}


def test_authored_flight_protects_its_bed():
    rows = [[[1,3,5],[4,3,5]],[[1,4,8],[4,4,8]]]
    for deck in [{'kansiSteps':rows},{'bankSteps':[rows]}]:
        protected, = steps.authored({'crossings':[deck]})
        assert protected.contains(sh.Point(2,7))


def test_protected_texel_inside_changed_triangle():
    raw = tile(30)
    raw['factor'] = 3
    ground = np.full((578,578),6,dtype='u1')
    fit = np.array([12,10]),np.array([12,24]),4
    raw['ground'] = b64encode(ground)
    assert steps.flight(raw,fit)
    ground[46,38] = 13
    raw['ground'] = b64encode(ground)
    assert steps.flight(raw,fit) is None


@pytest.fixture
def hillside(monkeypatch):
    raw = dict(tile(30),walls=[],blocked=b64encode(bytes((193**2+7)//8)))
    fit = np.array([12,10]),np.array([12,24]),4
    pairs = {('s1','w2'):fit}
    monkeypatch.setattr(steps,'inventory',lambda:{(0,0):pairs})
    monkeypatch.setattr(steps,'obstacles',lambda:(sh.STRtree([]),[]))
    return raw,pairs


def test_refresh_drops_entire_removed_source_tile(hillside,tmp_path,monkeypatch):
    raw,_ = hillside
    monkeypatch.setattr(steps,'OUT',tmp_path)
    steps.write(tmp_path/'city.json',steps.compact(dict(cells=['0_0'])))
    steps.write(tmp_path/'audit.json',steps.compact(dict(bytes=0)))
    steps.pack(tmp_path/'paths.rc',dict(crossings=[]))
    path = tmp_path/'tiles/0_0.rc'
    steps.pack(path,{k:v.decode() if isinstance(v,bytes) else v for k,v in raw.items()})
    pristine = path.read_bytes()
    steps.update(True)
    assert json.loads(gzip.decompress(path.read_bytes()))['steps']
    monkeypatch.setattr(steps,'inventory',lambda:{})
    steps.update(False)
    assert path.read_bytes()!=pristine
    steps.update(True)
    assert path.read_bytes()==pristine
    assert steps.read(tmp_path/'audit.json')['bytes']==len(pristine)
    steps.update(True)
    assert path.read_bytes()==pristine


def test_new_source_owns_supported_treads_and_landings(hillside):
    raw,pairs = hillside
    before = raw.copy()
    steps.attach(raw)
    section, = raw['steps']
    assert section['source']==['s1','w2']
    assert section['axis']==[12,10,12,24,4,3,7.2,25]
    assert section['landing']==.6 and steps.supported(raw,section)
    assert all(raw[k]==v for k,v in before.items())
    steps.attach(raw)
    assert raw['steps']==[section]
    # The way now points downhill. A local refresh must also remove stale rows.
    a,b,w = pairs['s1','w2']
    pairs['s1','w2'] = b,a,w
    steps.attach(raw)
    assert raw==before


@pytest.mark.parametrize('other',[('s1','w3'),('s2','w2'),('s2','w3')])
def test_no_arbitrary_winner_for_duplicate_source_or_bed(hillside,other):
    raw,pairs = hillside
    pairs[other] = pairs['s1','w2']
    steps.attach(raw)
    assert 'steps' not in raw
    assert [status for _,status,_,_ in steps.decisions(raw)]==['uncertain']*2


@pytest.mark.parametrize('tags',[
    {'entrance':'main'}, {'door':'yes'}, {'barrier':'wall'}, {'layer':'-1'},
    {'bridge':'yes'}, {'tunnel':'yes'}, {'railway':'tram'}, {'public_transport':'platform'},
    {'highway':'residential'}, {'highway':'footway'}, {'highway':'steps','access':'private'},
])
def test_keep_intersecting_features(hillside,monkeypatch,tags):
    raw,_ = hillside
    line = sh.LineString([(0,15),(25,15)])
    reason = steps.obstacle(tags)
    assert reason
    monkeypatch.setattr(steps,'obstacles',lambda:(sh.STRtree([line]),[(reason,'w3')]))
    steps.attach(raw)
    assert 'steps' not in raw


def test_keep_approach_walls_and_existing_crossings(hillside):
    raw,_ = hillside
    raw['walls'] = [['b3',[[[11,24.2],[11,25],[13,25],[13,24.2]]]]]
    steps.attach(raw)
    assert 'steps' not in raw
    raw['walls'] = []
    existing = sh.STRtree([sh.box(13.5,17,16,19)])
    assert list(steps.decisions(raw,existing))==[(('s1','w2'),'authored','crossing',None)]


def test_real_source_owners_and_repeated_packing(tmp_path):
    if not (steps.OUT/'paths.rc').exists() or not (steps.HEL/'streets.geojson').exists():
        pytest.skip('Requires the central city and matched YLRE inventory')
    paths = json.loads(gzip.decompress((steps.OUT/'paths.rc').read_bytes()))
    existing = sh.STRtree(list(steps.authored(paths)))
    owners = set()
    for (i,k),pairs in steps.inventory().items():
        path = steps.OUT/'tiles'/f'{i}_{k}.rc'
        if not path.exists():
            continue
        raw = json.loads(gzip.decompress(path.read_bytes()))
        raw.pop('steps',None)
        decisions = list(steps.decisions(raw,existing))
        assert len(decisions)==len(pairs)
        steps.attach(raw)
        assert {tuple(row['source']) for row in raw.get('steps',[])}=={
            pair for pair,_,_,section in decisions if section}
        for row in raw.get('steps',[]):
            pair = tuple(row['source'])
            assert owners.isdisjoint(pair)
            owners.update(pair)
            a,b,_ = pairs[pair]
            assert np.allclose(row['axis'][:4],[*a,*b],atol=.000051,rtol=0)
            if pair not in steps.REVIEWED:
                assert steps.supported(raw,row)
        out = tmp_path/path.name
        steps.pack(out,raw)
        first = out.read_bytes()
        steps.attach(raw)
        steps.pack(out,raw)
        assert first==out.read_bytes()


def test_crosswise_and_invalid_footprints():
    poly = sh.box(10,10,14.8,15.2)
    assert steps.footprint(poly,sh.LineString([(10,12),(14.8,12)])) is None
    bow = sh.Polygon([(10,10),(14,24),(10,24),(14,10)])
    assert steps.footprint(bow,sh.LineString([(12,10),(12,24)])) is None


def test_blocked_ground_and_off_site_paving(hillside):
    raw,pairs = hillside
    raw['blocked'] = b64encode(bytes([255])*((193**2+7)//8))
    steps.attach(raw)
    assert 'steps' not in raw
    raw['blocked'] = b64encode(bytes((193**2+7)//8))
    steps.attach(raw)
    section, = raw['steps']
    # Preserve the paved path beside the west edge of this north-south run.
    assert all(index%193>=10 for index,_ in section['bed'])
