"""Koirasaaret local geometry and optional RC records, without a full city bake."""
from types import SimpleNamespace
import json

import numpy as np
import pytest
import shapely as sh

from compiler import niemi, terrain
from compiler.geo import CACHE, Feature, Layer, ROOT, compact, read, xz
from compiler.rail import Alignment


def test_unserved_subset():
    city=SimpleNamespace(routes=[SimpleNamespace(key='12-0')])
    niemi.prepare(city)
    raw={'i':20,'k':3}
    niemi.detail(city,raw)
    assert raw=={'i':20,'k':3}
    city.routes.append(SimpleNamespace(key='11-1'))
    with pytest.raises(ValueError,match='both directions'):
        niemi.prepare(city)


def test_fill_and_works(monkeypatch):
    north=CACHE/'north/osm/features.jsonl'
    matched=CACHE/'rails/routes.json'
    if not north.exists() or not matched.exists():
        pytest.skip('Requires the north and rail caches')
    for module in (niemi,terrain):
        monkeypatch.setattr(module,'X0',3700)
        monkeypatch.setattr(module,'Z0',540)
    land=terrain.Land.__new__(terrain.Land)
    land.h=np.full((421,385),1.2,dtype=np.float32)
    z,x=np.mgrid[540:961,3700:4085]
    sea=sh.Polygon([(4020,734),(3971,814),(3997,949),(4084,949),(4084,734)])
    land.sea=Layer([Feature('sea',sea,{})])
    land.water=sh.contains_xy(sea,x,z)
    land.h[land.water]=-1.6
    old=land.h.copy()
    routes=read(matched)['routes']
    controls=read(ROOT/'compiler/overrides/11-south.json')['projected']
    rails=[]
    for key in ('11-0','11-1'):
        r=Alignment(key,dict(stops=[]),xz(routes[key]['points']),0)
        s,h=np.array([(row[0],row[3]) for row in controls[key]]).T
        r.h=np.interp(r.station,s,h)
        r.finish()
        rails.append(r)
    window=sh.box(3700,540,4084,960)
    with north.open() as stream:
        ways=Layer(Feature(key,g,p) for key,p,c in map(json.loads,stream)
                   if key.startswith('w') and p.get('highway') and len(c)>=2 and
                   (g:=sh.LineString(xz(c))).intersects(window))
    city=SimpleNamespace(routes=rails,land=land,ways=ways,trees=Layer([]),buildings=Layer([]),
        tracks=Layer(Feature(r.key,r.line,{}) for r in rails),platforms=Layer([]),
        counts={},surfaces=Layer([]))
    niemi.prepare(city)
    assert np.array_equal(old[land.water],land.h[land.water])
    assert np.array_equal(old[:14],land.h[:14])
    assert land.at(3887,758)>5.5 and land.at(3900,780)>3.4
    for route in rails:
        keep=sh.contains_xy(window,*route.xy.T)
        assert np.allclose(land.height(route.xy[keep]),1.2)
    assert all(f.g.is_valid and not f.g.is_empty for f in city.surfaces)
    assert all(sh.box(3730,553,4031,948).covers(f.g) for f in city.surfaces)
    assert not any(city.tracks.touches(g,3) for g in city.niemi_blocks)
    assert not any(ways.by_id[f'w{i}'].g.intersects(g) for g in city.niemi_blocks
                   for i in [1078172057,1574124897,1133540805,1556615013,1022871920])
    cells={}
    for i in (19,20):
        for k in (2,3,4):
            raw=dict(i=i,k=k,walls=[],props=[],plants=[])
            niemi.detail(city,raw)
            compact(raw)
            cells[i,k]=raw
    items=[item for c in cells.values() for item in c.get('niemi',[])]
    assert len({row[7] for row in items})==len(items)
    assert not any(row[0]=='stake' for row in items)  # No trees survived in this fixture.
    assert sum(row[0]=='rock' for row in items)>300
    assert len(cells[20,4]['crosswalks']['niemi-saaristolaivastonkuja'][3])>=8
    walls=lambda k:{key for key,ring in cells[20,k]['walls']}
    assert 'niemi-shore-1' in walls(3)&walls(4)
