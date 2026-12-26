"""Topology tests run offline. Set RATIKKA_POINTWORK_CITY for packed QA."""
from base64 import b64decode
from collections import Counter, defaultdict
import gzip
import json
import os
from pathlib import Path
from types import SimpleNamespace

import numpy as np
import pytest
import shapely as sh
from scipy.spatial import cKDTree

from compiler.geo import Feature, GRID, LINES, Layer, ORIGIN, T, X0, Z0, read
from compiler.height_owners import Ground, Heights
from compiler.pointwork import (Joint, branches, clear_chords, crossings, free_intervals,
                                occupation, protect_railheads, sample, shared_tangent, unit)


def test_only_high_ground_is_lowered():
    xy = np.array([[X0+4,Z0+5],[X0+5,Z0+5],[X0+6,Z0+5]])
    route = SimpleNamespace(xy=xy,tree=cKDTree(xy),tangent=np.tile([1.,0.],(3,1)),
                            station=np.arange(3),h=np.full(3,5.))
    land = Ground(routes=[route],h=np.full((12,12),5.2))
    land.h[5,5] = -1.6
    protect_railheads(land)
    assert land.h[6,5] == pytest.approx(4.965)
    assert land.h[5,5] == -1.6
    assert land.h[9,5] == 5.2
    assert np.all(route.h==5.)


def test_partial_walk_and_terminal_extension():
    route = SimpleNamespace(key='return', xy=np.array([[14.,0.],[2.,0.]]))
    network = {'ways':[dict(id=42,nodes=[1,2],xy=[ORIGIN,ORIGIN+[15,0]])]}
    walk = [[[42,0,2],None,0],[[42,0,1],42,1]]
    intervals = occupation([route],network,{'return':walk})
    assert list(free_intervals(15.,intervals['w42'])) == [(0.,2.),(14.,15.)]
    assert list(free_intervals(15.,[(3.,10.),(0.,6.),(10.,15.)])) == []


def test_shared_nodes_not_buffer_or_tag_decide_ownership():
    # A short bridge and an unconnected way both begin inside the old buffer.
    city = SimpleNamespace(tracks=Layer([
        Feature('w1',sh.LineString([(0,0),(1,0),(2,0)]),{}),
        Feature('w2',sh.LineString([(1,0),(2,.3)]),{'bridge':'yes'}),
        Feature('w3',sh.LineString([(1,0),(1,1)]),{})]))
    network = {'ways':[dict(id=1,nodes=[1,2,3]),dict(id=2,nodes=[2,4]),dict(id=3,nodes=[5,6])]}
    pieces = list(branches(city,{'w1':[(0.,2.)]},network))
    assert [w.id for w,*_ in pieces] == ['w2','w3']
    assert [a.running for _,_,a,b in pieces] == [True,False]
    assert len(pieces[0][2].arms) == 3


def test_turnout_tangents_and_reverse_diamond():
    stem = np.array([-1.,0.])
    arms = [stem,-stem,unit(np.array([1.,.12]))]
    for v in arms:
        assert np.allclose(abs(shared_tangent(v,arms)),[1,0])
    diamond = [stem,-stem,np.array([0.,1.]),np.array([0.,-1.])]
    for v in diamond:
        assert np.allclose(shared_tangent(v,diamond),v)
    xy = np.array([[0.,0.],[1.,0.],[2.,0.]])
    route = SimpleNamespace(xy=xy,tree=cKDTree(xy))
    city = SimpleNamespace(routes=[route],mainline=sh.LineString(xy))
    for reverse in [False,True]:
        coords = np.array([[.5,.07],[1.,.12],[3.,1.]])
        ends = [Joint(arms,True),Joint([],False)]
        if reverse:
            coords,ends = coords[::-1],ends[::-1]
        q,t,b = sample(city,coords,*ends)
        toe = -1 if reverse else 0
        assert np.allclose(q[toe],[.5,0.])
        assert np.allclose(t[toe],[-1 if reverse else 1,0.])
        assert b[toe] == 0


def test_wings_on_both_heads_only_at_grade():
    def span(h):
        rows = np.zeros((31,10))
        rows[:,2] = np.linspace(-3,3,len(rows))
        rows[:,4] = 1.
        rows[:,5:7] = h
        return rows
    route = SimpleNamespace(xy=np.array([[-3.,0.],[3.,0.]]),h=np.zeros(2))
    road,over = span(0.),span(5.)
    crossings([route],[(None,road),(None,over)])
    assert np.all(road[:,8:].max(axis=0)==1)
    assert not over[:,8:].any()


def test_the_cut_below_crossing_rails_is_booked_as_a_pass_of_its_own():
    # It runs after all other ground passes, and an unnamed write stops the bake.
    xy = np.array([[X0+2.,Z0+4.],[X0+7.,Z0+4.]])
    route = SimpleNamespace(xy=xy,h=np.full(2,4.7))
    land = Ground(h=np.full((T+1,T+1),4.,'f4'),x0=X0,z0=Z0)
    land.h[4,4] = 5.
    land.heights = Heights(land)
    crossings([route],[],SimpleNamespace(land=land,mainline=sh.LineString(xy)))
    row = land.heights.passes[-1]
    assert row['name'] == 'rail_crossings' and row['points'] and land.h[4,4] < 5


def terrain_gap(grid, xy, y, step):
    """Match the two indexed triangles of web/town/ground/terrain.js at either LOD."""
    x,z = ((xy-[X0,Z0])/step).T
    i,k = x.astype(int),z.astype(int)
    a,b = x-i,z-k
    def vertex(u,v):
        return grid[(k+u)*step,(i+v)*step]*.01
    ground = (vertex(0,0)*np.maximum(0,1-a-b)+vertex(1,1)*np.maximum(0,a+b-1)
              +vertex(0,1)*np.minimum(a,1-b)+vertex(1,0)*np.minimum(1-a,b))
    return y-ground


def test_triangle_peak_between_samples_at_both_lods():
    land = Ground(h=np.zeros((9,9)))
    land.h[4,4] = 5.
    xy = np.array([[X0+3.5,Z0+4],[X0+4.5,Z0+4]])
    clear_chords(land,xy,np.array([4.7,4.7]))
    assert 4.66 < land.h[4,4] < 4.69
    assert np.count_nonzero(land.h)==1


def expected_contacts():
    # Original 35 pairs on line 12. Count each switch end separately.
    pairs = Counter([1115650137,1115650138,1122867283,1144476444,1144476445,
                     122876630,1242064148,130273713,1307476766,28590358,
                     327387108,44949455,44949955,44949956,688888643,986960991,986960993])
    pairs.update([1295830783,1295830784,1354191065,1354191066,1354192350,
                  1354192351,1463997197,1463997198,987231683]*2)
    if '13' in LINES:
        # The two Sompasaari curves and Nihti loop now carry mainline steel.
        pairs.subtract([1307476766,986960993,987231683,987231683])
        pairs.update([1030605673,1030605675,1076844397,1076844398,1086391277,
                      1086391277,1098280661,1098280662,1208085032,1242064148,
                      22957489,327265016,327265199,327265249,369522522,369522527,
                      729373321,736859621,830220091,986960991,987231684,987231684])
    if '11' in LINES:
        # Two more through curves and the island junction become active.
        pairs.subtract([1144476444,1144476445,1242064148,1242064148,986960991,986960991])
        pairs.update([1194422854,1194422854])
    return Counter({'w'+str(k):2*v for k,v in pairs.items()})


@pytest.mark.skipif('RATIKKA_POINTWORK_CITY' not in os.environ,reason='requires rebaked tiles')
def test_packed_contacts():
    root = Path(os.environ['RATIKKA_POINTWORK_CITY'])
    def unpack(name):
        return json.loads(gzip.decompress((root/(name+'.rc')).read_bytes()))
    meta = read(root/'city.json')
    assert not meta['partial']
    mains = []
    paths = unpack('paths')
    routes = paths['routes']
    assert set(routes)=={f'{line}-{i}' for line in LINES for i in (0,1)}
    hidden = defaultdict(list)
    for span in paths.get('sharing',{}).get('spans',[]):
        knots = span['knots']
        hidden[span['other']].append((knots[0][1],knots[-1][1]))
    for route in routes.values():
        points = np.array(route['points'])
        q = points[:,[0,2]]
        i = np.arange(len(q))
        t = unit(q[np.minimum(i+2,len(q)-1)]-q[np.maximum(i-2,0)])
        for sign in (-1,1):
            xy = q+t[:,::-1]*[-sign*.534,sign*.534]
            s = np.r_[0,np.cumsum(np.linalg.norm(np.diff(xy,axis=0),axis=1))]
            mains.append((sh.LineString(xy),s,points[:,1]))
    tree = sh.STRtree([g for g,_,_ in mains])
    samples = []
    def probe(q,h):
        u = np.linspace(0,len(q)-1,8*(len(q)-1)+1)
        samples.append(np.column_stack([np.interp(u,np.arange(len(q)),a)
                                        for a in (*q.T,h)]))
    for g,_,y in mains:
        probe(np.array(g.coords),y)
    main = cKDTree(np.concatenate([np.array(g.coords) for g,_,_ in mains]))
    # The full bake omits all-water cells under offshore decks.
    grid = np.full(GRID,-160,dtype=np.int16)
    ends = defaultdict(list)
    upper = Counter()
    if '13' in LINES:
        from compiler.crossings import grade
        deck = next(d for d in paths['crossings'] if d['way']=='w30262108')
    for key in meta['cells']:
        tile = unpack('tiles/'+key)
        x,z = tile['i']*T-X0,tile['k']*T-Z0
        grid[z:z+T+1,x:x+T+1] = np.frombuffer(b64decode(tile['h']),dtype='<i2').reshape(T+1,T+1)
        for way,points in tile['rails']:
            p = np.array(points)
            assert p.shape[1]==10 and np.isfinite(p).all()
            assert np.allclose(np.linalg.norm(p[:,3:5],axis=1),1.,atol=.00001)
            cells = np.floor((p[1:,[0,2]]+p[:-1,[0,2]])/(2*T))
            assert np.all(cells==np.array(key.split('_'),int))
            for sign in (-1,1):
                xy = p[:,[0,2]]+p[:,[4,3]]*[-sign*.534,sign*.534]
                if '13' in LINES and way in ('w729373321','w1242064148','w986960991'):
                    run = np.linalg.norm(np.diff(xy,axis=0),axis=1)
                    rise = np.abs(np.diff(p[:,5 if sign<0 else 6]))
                    assert np.all(rise <= .05*run+.00002), way
                if '13' in LINES and way in deck['tramway']:
                    upper[way] += len(xy)-1
                    assert np.max(abs(p[:,5 if sign<0 else 6]-grade(deck['axis'],xy)-.035)) < .0001
                if main.query(xy,distance_upper_bound=13)[0].min()<13:
                    probe(xy,p[:,5 if sign<0 else 6])
                for i in [0,-1]:
                    ends[tuple(xy[i].round(5))].append((way,p[i,5 if sign<0 else 6]))
    if '13' in LINES:
        assert set(upper)=={'w17101260','w28557303'}
    hits = []
    observed = Counter()
    for xy,records in ends.items():
        assert np.ptp([h for _,h in records])<.001, records
        if len(records)>1:
            continue
        p = sh.Point(xy)
        if p.distance(mains[tree.nearest(p)][0])>25:
            continue
        candidates = []
        for index in tree.query(p,predicate='dwithin',distance=.001):
            g,s,y = mains[index]
            d = g.project(p)
            key = list(routes)[index//2]
            chain = np.interp(d,s,np.linspace(0,routes[key]['length'],len(s)))
            if any(lo <= chain <= hi for lo,hi in hidden[key]):
                continue
            candidates.append((p.distance(g),abs(np.interp(d,s,y)-records[0][1])))
        assert candidates, (xy,records)
        dx,dy = min(candidates)
        observed[records[0][0]] += 1
        assert dx < .001 and dy < .001, (xy,records,dx,dy)
        hits.append((dx,dy))
    assert observed == expected_contacts()
    print(LINES,'bonded rail ends',len(hits),'max errors (m)',np.max(hits,axis=0))
    rows = np.concatenate(samples)
    xy,y = rows[:,:2],rows[:,2]
    near = main.query(xy,distance_upper_bound=12)[0]<12
    for step in (1,2):
        gap = terrain_gap(grid,xy[near],y[near],step)
        print('Terrain step',step,'minimum rail clearance (m)',gap.min())
        assert gap.min() > 0, (step,xy[near][gap.argmin()],gap.min())
