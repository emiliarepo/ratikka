"""Topology tests run offline. Set RATIKKA_POINTWORK_CITY for packed QA."""
from base64 import b64decode
from collections import defaultdict
import gzip
import json
import os
from pathlib import Path
from types import SimpleNamespace

import numpy as np
import pytest
import shapely as sh
from scipy.spatial import cKDTree

from compiler.geo import Feature, GRID, Layer, ORIGIN, T, X0, Z0, read
from compiler.pointwork import (Joint, branches, crossings, free_intervals,
                                occupation, protect_railheads, sample, shared_tangent, unit)


def test_only_high_ground_is_lowered():
    xy = np.array([[X0+4,Z0+5],[X0+5,Z0+5],[X0+6,Z0+5]])
    route = SimpleNamespace(xy=xy,tree=cKDTree(xy),tangent=np.tile([1.,0.],(3,1)),
                            station=np.arange(3),h=np.full(3,5.))
    land = SimpleNamespace(routes=[route],h=np.full((12,12),5.2))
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


def terrain_gap(grid, xy, y, step):
    """Match the two indexed triangles of web/view/terrain.js at either LOD."""
    x,z = ((xy-[X0,Z0])/step).T
    i,k = x.astype(int),z.astype(int)
    a,b = x-i,z-k
    def vertex(u,v):
        return grid[(k+u)*step,(i+v)*step]*.01
    ground = (vertex(0,0)*np.maximum(0,1-a-b)+vertex(1,1)*np.maximum(0,a+b-1)
              +vertex(0,1)*np.minimum(a,1-b)+vertex(1,0)*np.minimum(1-a,b))
    return y-ground


@pytest.mark.skipif('RATIKKA_POINTWORK_CITY' not in os.environ,reason='requires rebaked tiles')
def test_line12_packed_contacts():
    root = Path(os.environ['RATIKKA_POINTWORK_CITY'])
    def unpack(name):
        return json.loads(gzip.decompress((root/(name+'.rc')).read_bytes()))
    meta = read(root/'city.json')
    assert not meta['partial']
    mains = []
    for route in unpack('paths')['routes'].values():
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
                if main.query(xy,distance_upper_bound=13)[0].min()<13:
                    probe(xy,p[:,5 if sign<0 else 6])
                for i in [0,-1]:
                    ends[tuple(xy[i].round(5))].append((way,p[i,5 if sign<0 else 6]))
    hits = []
    for xy,records in ends.items():
        assert np.ptp([h for _,h in records])<.001, records
        if len(records)>1:
            continue
        p = sh.Point(xy)
        g,s,y = mains[tree.nearest(p)]
        if p.distance(g)>25:
            continue
        dx = p.distance(g)
        dy = abs(np.interp(g.project(p),s,y)-records[0][1])
        assert dx < .001 and dy < .001, (xy,records,dx,dy)
        hits.append((dx,dy))
    assert len(hits)==70
    print('Line 12 bonded rail ends',len(hits),'max errors (m)',np.max(hits,axis=0))
    rows = np.concatenate(samples)
    xy,y = rows[:,:2],rows[:,2]
    near = main.query(xy,distance_upper_bound=12)[0]<12
    for step in (1,2):
        gap = terrain_gap(grid,xy[near],y[near],step)
        print('Terrain step',step,'minimum rail clearance (m)',gap.min())
        assert gap.min() > 0, (step,xy[near][gap.argmin()],gap.min())
