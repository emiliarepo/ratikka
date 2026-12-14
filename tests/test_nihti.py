"""Offline geometry contracts for the Nihti non-revenue turn."""
from copy import deepcopy

import numpy as np
import pytest
from shapely import LineString, Point
from shapely.ops import substring

from compiler import nihti
from compiler.geo import CACHE, points_at, read


def test_connector_contract(monkeypatch):
    # Straight test pieces make exact stationing independent of the smoother.
    tracks = {nihti.ENTRY: LineString([(0,0),(20,0)]),
              nihti.LOOP: LineString([(20,0),(100,0)]),
              nihti.EXIT: LineString([(100,0),(204,0),(240,0)])}
    monkeypatch.setattr(nihti, '_tracks', lambda: tracks)
    a = dict(points=[[0,0],[10,0]], fallback=False, stops=[dict(code='H0871',s=4)])
    b = dict(points=[[204,0],[210,0]], fallback=False,
             stops=[dict(code='H0870',s=0,x=180,y=4,offset=24)])
    original = deepcopy(b)
    bounds = nihti.connect(a,b)
    assert bounds == pytest.approx(dict(arrival=4,matched=10,entry=20,exit=100,
                                        departure=180,end=210))
    assert a['stops'][-1] == dict(b['stops'][0], s=180, offset=4)
    assert b == original
    assert a['points'][-1] == [210,0]
    assert nihti.loop_mask([10,50,180],bounds).tolist() == [False,True,False]
    with pytest.raises(ValueError,match='termini'):
        nihti.connect(a,b)


@pytest.fixture
def matched():
    root = CACHE/'rails'
    if not all((root/name).exists() for name in ('routes.json','tracks.geojson')):
        pytest.skip('Local OSM rail cache unavailable')
    routes = read(root/'routes.json')['routes']
    return routes['13-1'],routes['13-0']


def test_mapped_turn_and_departure(matched):
    a,b = matched
    before,other = deepcopy(matched)
    bounds = nihti.connect(a,b)
    assert b == other
    assert a['points'][:len(before['points'])] == before['points']
    assert a['stops'][:-1] == before['stops']
    assert len(a['stops']) == 14
    assert bounds == pytest.approx(dict(arrival=5870.454,matched=5891.663,entry=5901.599,
                                        exit=6181.966,departure=6309.820,end=6339.820),abs=.01)
    line = LineString(a['points'])
    assert line.is_simple
    assert a['length'] == pytest.approx(line.length,abs=1e-6)
    stop = a['stops'][-1]
    assert stop['code'] == 'H0870'
    assert stop['s'] == pytest.approx(line.length-30,abs=1e-6)
    assert stop['offset'] == pytest.approx(3.986,abs=.001)
    tracks = nihti._tracks()
    loop = substring(line,bounds['entry'],bounds['exit'])
    assert loop.hausdorff_distance(tracks[nihti.LOOP]) < .45
    assert nihti.loop_mask(stop['s']-np.array([219,274,345]),bounds).all()

    # Compare both halves of a 34 m car, even when stopping 6 m early.
    stock = tracks[nihti.EXIT]
    departure = stock.project(Point(stop['x'],stop['y']))
    offsets = np.arange(-23,30.1,.5)
    delta = points_at(line,stop['s']+offsets)-points_at(stock,departure+offsets)
    assert np.max(np.linalg.norm(delta,axis=1)) < .001
    out = LineString(b['points'])
    end = line.interpolate(line.length)
    assert end.distance(out) < .001
    last = np.array(line.coords[-1])-line.coords[-2]
    tangent = np.diff(points_at(out, out.project(end)+np.array([-2,2])),axis=0)[0]
    assert np.linalg.norm(last/np.linalg.norm(last)-tangent/np.linalg.norm(tangent)) < .001
    xy = points_at(line,np.arange(bounds['matched']-3,line.length,.5))
    heading = np.unwrap(np.arctan2(*np.diff(xy,axis=0).T))
    curvature = np.diff(heading)/.5
    assert np.max(abs(curvature)) < 1/20
    assert np.max(abs(np.diff(curvature))) < .004


def test_reject_detached_match_without_partial_edit(matched):
    a,b = matched
    a['points'][-1][1] += 2
    before = deepcopy(a)
    with pytest.raises(ValueError,match='switches'):
        nihti.connect(a,b)
    assert a == before
