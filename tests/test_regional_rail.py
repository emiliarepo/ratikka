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
    from compiler.regional_rail import T, fit_beds, pack, planes, unpack_heights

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
