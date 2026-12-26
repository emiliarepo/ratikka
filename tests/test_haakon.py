"""Small offline terrain fixture independent of the private city cache."""
from types import SimpleNamespace

import numpy as np
from shapely import LineString

from compiler import haakon
from compiler.geo import Feature, Layer
from compiler.height_owners import Ground
from compiler.rail import Alignment


def test_subset_build_and_untouched_tile():
    city = SimpleNamespace(routes=[SimpleNamespace(key='12-0')])
    haakon.prepare(city)
    raw = {'i':21, 'k':1, 'walls':[]}
    haakon.attach(raw,city)
    assert raw == {'i':21, 'k':1, 'walls':[]}


def test_ground_pass_leaves_rails_water_and_tie_ins_intact(monkeypatch):
    x0,z0 = 3839,154
    monkeypatch.setattr(haakon,'X0',x0)
    monkeypatch.setattr(haakon,'Z0',z0)
    z,x = np.mgrid[z0:555,x0:4252]
    h = np.full(x.shape,19.,dtype='float32')
    wet = (x>4048)&(x<4056)&(z<223)
    h[wet] = -2
    old = h.copy()
    routes = []
    for key,points in [('11-0',[(4030,563),(4030,220),(4192,161),(4192,137)]),
                       ('11-1',[(4196,137),(4196,164),(4034,223),(4034,563)]),
                       ('12-0',[(4000,162),(4260,162)])]:
        rail = Alignment(key,dict(stops=[]),points,0)
        rail.h = 14.-.015*rail.xy[:,1]
        rail.finish()
        routes.append(rail)
    # Isolate the corridor blend with all side streets west of the fixture.
    ways = Layer(Feature(f'w{ref}',LineString([(3730,300),(3740,300)]),{}) for ref in
                 [haakon.PARK,haakon.PLAY,haakon.TURUMA,haakon.POJAMA,haakon.DISA,
                  haakon.VARIS,haakon.PITKA,haakon.STANSVIK])
    city = SimpleNamespace(routes=routes,ways=ways,land=Ground(h=h,water=wet))
    xyz = [r.xyz.copy() for r in routes]
    haakon.grade(city,routes[:2])
    protect = wet|(x<=3840)|(x>=4250)|(z<=155)|(z>=553)|((x>=4024)&(x<=4040)&(z>=226))|((x>4150)&(abs(z-162)<=4))
    assert np.array_equal(h[protect],old[protect])
    assert np.max(abs(h[(x==4047)&(z==256)]-(14.-.015*256-.035)))<.005
    for initial,rail in zip(xyz,routes):
        assert np.array_equal(initial,rail.xyz)
        assert np.array_equal(initial[:,1],rail.h)
