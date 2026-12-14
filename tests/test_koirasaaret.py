"""Offline corridor check using the north OSM cache and unmodified survey."""
import json
from types import SimpleNamespace

import numpy as np
import pytest
import shapely as sh
from shapely.ops import substring

from compiler import koirasaaret, terrain
from compiler.geo import CACHE, ROOT, Feature, Layer, read, xz
from compiler.layout import CYCLE, ROAD, platform_geometry
from compiler.rail import Alignment


def test_parallel_hill_uses_one_grade_on_both_tracks():
    from compiler.north import paired_hill, on_axis
    # Unequal end controls and opposite travel used to introduce a large
    # crossfall at the crest, even though each profile passed on its own.
    from scipy.spatial import cKDTree
    class Strip:
        def __init__(self,x,z,h):
            self.station=np.arange(len(x),dtype=float)
            self.xy=np.column_stack([x,np.full_like(x,z)])
            self.tree=cKDTree(self.xy)
            self.tangent=np.gradient(self.xy,axis=0)
            self.h=h
            self.finish()
        def finish(self):
            self.xyz=np.column_stack([self.xy[:,0],self.h,self.xy[:,1]])
    x=np.arange(1024,dtype=float)
    y=4+np.maximum(0,(245-abs(x-620))*.044)
    a=Strip(x,0,y.copy())
    other=y+np.maximum(0,1-abs(x-625)/135)*.9
    b=Strip(x[::-1],4,other[::-1])
    paired_hill(a,b)
    _,_,paired=on_axis(b,a.xy)
    assert np.max(abs(a.h-paired))<.002
    for route in [a,b]:
        assert np.max(abs(np.diff(route.h)))<.05
        assert np.array_equal(route.h,route.xyz[:,1])
    assert np.array_equal(a.h[:345],y[:345])
    assert np.array_equal(a.h[845:],y[845:])


def test_line12_city_is_unchanged():
    koirasaaret.grade(SimpleNamespace(routes=[SimpleNamespace(key='12-0')]))


def test_loop(monkeypatch):
    ways = CACHE/'north/osm/features.jsonl'
    matched = CACHE/'rails/routes.json'
    if not ways.exists() or not matched.exists():
        pytest.skip('Requires the local north and rail caches')
    routes = read(matched)['routes']
    controls = read(ROOT/'compiler/overrides/11-south.json')['projected']
    a,b = [sh.LineString(xz(routes[key]['points'])) for key in ('11-0','11-1')]
    # Simulate the shared platform overrun at the cut in the matched loop.
    out = list(substring(b,b.length-65,b.length).coords)[:-1]+list(a.coords)
    back = list(b.coords)+list(substring(a,0,45).coords)[1:]
    land = terrain.Land.__new__(terrain.Land)
    land.routes = []
    for key,lead,coords in [('11-0',65,out),('11-1',0,back)]:
        stops = [s for s in routes[key]['stops'] if s['code'] in ('H0878','H0879','H0880','H0881')]
        route = Alignment(key,dict(stops=stops),coords,lead)
        s,h = np.array([(row[0],row[3]) for row in controls[key]]).T
        route.h = np.interp(route.chain,s,h)
        route.finish()
        land.routes.append(route)
    for module in (koirasaaret,terrain):
        monkeypatch.setattr(module,'X0',3780)
        monkeypatch.setattr(module,'Z0',142)
    land.h = np.full((753,460),1.5,dtype=np.float32)
    land.water = np.zeros_like(land.h,dtype=bool)
    land.water[670:,200:] = True
    land.h[land.water] = -1.6
    area = sh.box(3780,142,4240,895)
    with ways.open() as stream:
        roads = Layer(Feature(w,g,t) for w,t,c in map(json.loads,stream)
                      if w.startswith('w') and (t.get('railway')=='platform' or
                      t.get('name') in ('Haakoninlahdenkatu','Stansvikin rantakatu','Mirandankatu'))
                      and (g:=sh.LineString(xz(c))).intersects(area))
    tracks = Layer(Feature(r.key,r.line,{}) for r in land.routes)
    platforms = platform_geometry(land,roads,tracks)
    assert set(platforms.by_id)=={'H0878','H0879','H0880','H0881'}
    city = SimpleNamespace(land=land,routes=land.routes,ways=roads,
                           platforms=platforms,counts={},surfaces=Layer([]))
    adjacent = Alignment('12-0',dict(stops=[]),[(4198,142),(4210,147),(4240,153)],0)
    adjacent.h = np.full_like(adjacent.station,7.2)
    adjacent.finish()
    city.routes = [*land.routes,adjacent]
    koirasaaret.grade(city)
    assert np.all(land.height(adjacent.xy)==1.5)
    assert np.all(land.h[land.water]==np.float32(-1.6))
    assert np.all(land.h[0]==1.5)
    assert all(f.g.is_valid and not f.g.is_empty for f in city.surfaces)
    asphalt = sh.union_all([f.g for f in city.surfaces if f.get('material')==ROAD])
    islands = platforms.union(area)
    cycle = sh.union_all([f.g for f in city.surfaces if f.get('material')==CYCLE])
    assert not cycle.intersects(islands)
    for left,right in [('west','south'),('east','north'),('south','haakon'),('north','inside')]:
        for band in ('walk','cycle'):
            def strip(side):
                return city.surfaces.by_id[f'koirasaaret-{side}-{band}'].g
            assert strip(left).intersects(strip(right))
    assert city.surfaces.by_id['koirasaaret-islands'].g.buffer(.01).covers(islands)
    for route in land.routes:
        keep = sh.contains_xy(sh.box(3800,150,4210,855),*route.xy.T)
        points = route.xy[keep]
        assert len(points)>750
        assert np.all(sh.contains_xy(asphalt,*points.T))
        assert np.max(abs(route.h[keep]-land.height(points)-.035))<.01
