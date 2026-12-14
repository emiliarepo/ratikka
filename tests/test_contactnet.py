"""CPU checks for shared contact spans. CONTACT_RC selects a scratch bake."""
import gzip
import json
import os
from pathlib import Path
import subprocess

import numpy as np
import pytest
import shapely as sh

from compiler.contactnet import Track, network, partition
from compiler.geo import OUT, ROOT


def straight(x, z=0., y=4.):
    return dict(points=[[float(i),y,z] for i in x], length=abs(x[-1]-x[0]))


def test_spatial_ownership():
    tracks = {
        'base':Track(straight(range(101))),
        'reverse':Track(straight(np.arange(90.35,9,-1),.01)),
        'next':Track(straight(range(101),3.2)),
        'above':Track(straight(range(101),y=11)),
        'crossing':Track(dict(points=[[50,4,z+.5] for z in range(-50,51)],length=100)),
    }
    partition(tracks)
    (a,b,owner,c,d), = tracks['reverse'].shared
    assert (a,b,owner)==(0,81,'base')
    assert (c,d)==pytest.approx((90.35,9.35))
    assert all(not tracks[k].shared for k in ('next','above','crossing'))


def test_partial_union_and_grade_separation():
    class Empty:
        structures = sh.STRtree([sh.box(115,-20,150,20)])

        def check(self,s,x,z,y,key):
            assert key.startswith('13-')
            return None,4.

    routes = {'12-0':straight(range(101)), '12-1':straight(range(100,-1,-1),4.),
              '13-0':straight(range(201)), '13-1':straight(range(200,-1,-1),4.)}
    legacy = [dict(s=s,reverse=100-s,bases=[]) for s in (15,50,85)]
    plan = network(dict(routes=routes),Empty(),legacy)
    assert plan['shared']['13-0']==[[0,100,'12-0',0,100]]
    assert plan['shared']['13-1']==[[100,200,'12-1',0,100]]
    assert all(len(r['contacts'])==2 for r in plan['rows'])
    assert any(r.get('suspended') and not r['bases'] for r in plan['rows'])
    assert any(r.get('median') for r in plan['rows'])
    assert all(100<r['contacts'][0][1]<200 for r in plan['rows'])


def test_combined_city():
    source = Path(os.environ.get('CONTACT_RC',OUT/'paths.rc')).resolve()
    if not source.exists():
        pytest.skip('requires combined city or CONTACT_RC')
    with gzip.open(source) as stream:
        paths = json.load(stream)
    if len(paths['routes'])==2:
        pytest.skip('line 12 only')
    plan = paths['contactNetwork']
    rows = plan['rows']
    assert len({r['id'] for r in rows})==len(rows)
    tracks = {k:Track(paths['routes'][k]) for k in ('12-0','12-1','13-0','13-1','11-0','11-1')
              if k in paths['routes']}
    partition(tracks)
    for field,key in [('s','12-0'),('reverse','12-1')]:
        tracks[key].sites = [r[field] for r in paths['contact'] if r[field] is not None]
    for row in rows:
        for key,s in row['contacts']:
            assert tracks[key].owns(s), (row,key,s)
            tracks[key].sites.append(s)
    for key,track in tracks.items():
        assert track.shared==plan['shared'][key]
        shared = 0.
        for a,b,name,c,d in track.shared:
            shared += b-a
            owner = tracks[name]
            for s in np.arange(a+.5,b,3):
                u = c+(s-a)/(b-a)*(d-c)
                p,v = track.at(s)
                q,w = owner.at(u)
                assert np.linalg.norm((p-q)[[0,2]])<.2 and abs(p[1]-q[1])<.4 and abs(v@w)>.98
            if not key.startswith('12-'):
                track.sites.extend(a+(b-a)*(t-c)/(d-c) for t in owner.sites if min(c,d)<=t<=max(c,d))
        gap = max(np.diff(sorted([0,*track.sites,track.length])))
        print(key, 'shared metres',round(shared,2),'maximum span',round(gap,2))
        assert gap<=52
        if key.startswith('11-') and '13-0' in tracks:
            assert shared>8400
        if key.startswith('13-'):
            assert shared>60
    subprocess.run(['node','web/contact/test.js',str(source)],cwd=ROOT,check=True)


def test_compiler_uses_one_joint_for_three_loop_copies():
    from compiler.contactnet import connect_turns
    prior={'one':Track(straight(range(201))), 'two':Track(straight(range(201)))}
    prior['two'].shared=[[0,110.,'one',90.,200.]]
    for runs in ([[0,110,'one',90,199.996],[110,200,'two',110.003,200]],
                 [[0,90,'two',200,110.003],[90,200,'one',199.996,90]]):
        connect_turns(runs,prior)
        assert sorted((runs[0][4],runs[1][3]))==[110.,200.]
    split=[[0,110,'one',90,199.996],[110.05,200,'two',110.003,200]]
    connect_turns(split,prior)
    assert split[1][3]==110.003
