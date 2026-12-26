"""Public seams, the fitted crossing and the lower street are independent."""
from types import SimpleNamespace

import numpy as np
import shapely as sh

from compiler import junatie as j
from compiler.geo import Feature, Layer, X0, Z0
from compiler.height_owners import Ground
from compiler.sornainen import east_grade


def test_seam_planes_and_grade():
    road = j.sections(j.CONTROLS)
    ramp = j.sections(j.RAMP)
    for u in (-38,222):
        np.testing.assert_array_equal(road[road[:,0]==u],
                                      [[u,12.8,-2,3.18,16.075,29,35]])
    for p,slope in [(road,.052),(ramp,.09)]:
        assert j.shape(p).is_valid
        assert np.all(np.abs(np.diff(p[:,1]))<slope*np.diff(p[:,0]))
    assert ramp[-2:,3].tolist()==[-1.2,-1.2]
    assert np.allclose(ramp[-2:,1],np.interp(ramp[-2:,0],road[:,0],road[:,1])+.06)


def test_dem_cut_and_water():
    h = np.full((-1600-Z0,2400-X0),12.8,dtype=np.float32)
    land = Ground(h=h,water=np.zeros_like(h,dtype=bool))
    x,z = np.rint(j.world([301,5])).astype(int)
    land.water[z-Z0,x-X0] = True
    east_grade(land)
    j.terrain(land,j.sections(j.CONTROLS))
    assert h[z-Z0,x-X0]==np.float32(12.8)
    p,u,v = j.window(land,(-60,-10,-40,34))
    mask = (np.abs(u+53)<1.5)&(np.abs(v+5)<1.5)
    assert mask.sum()>=7 and np.all(p.h[mask]==4)
    p,u,v = j.window(land,(-54,-25,-33,-3))
    mask = (u>=-53)&(u<=-35)&(v>=-23)&(v<=-5)
    assert mask.sum()>310 and np.all(p.h[mask]==4)
    p,u,v = j.window(land,(215,-26,227,40))
    joint = (u>219)&(u<225)&(v>=-24)&(v<=38)
    assert joint.sum()>350
    np.testing.assert_allclose(p.h[joint],3.15-.002*v[joint],atol=2e-6)


def test_east_forecourt_grade():
    h = np.full((-1600-Z0,2400-X0),12.8,dtype=np.float32)
    land = Ground(h=h,water=np.zeros_like(h,dtype=bool))
    east_grade(land)
    j.terrain(land,j.sections(j.CONTROLS))
    for bounds in [(207,-60,216,-24),(192,38,207,52)]:
        p,u,v = j.window(land,bounds)
        a,b,c,d = bounds
        inside = (u>a)&(u<c)&(v>b)&(v<d)
        assert np.all((p.h[inside]>3)&(p.h[inside]<3.65))
        assert np.max(np.hypot(*np.gradient(p.h))[inside]) < .06


def test_underpass_paths_and_ownership():
    road,ramp = j.sections(j.CONTROLS),j.sections(j.RAMP)
    occupied = sh.union_all(list(j.blocks(j.supports(road,ramp))))
    # Sidewalks and carriageway of Capellan puistotie, plus the cycle tie.
    for a,b,width in [((247.3,-60.1),(290.2,64.3),1.2),
                      ((268.2,-57.4),(309.8,65.2),1.2),
                      ((275.8,-4.7),(301.8,69.7),4),
                      ((220.1,-4.9),(292.65,-4.75),.7)]:
        assert occupied.distance(sh.LineString(j.world([a,b])))>width
    untouched = SimpleNamespace(routes=[])
    j.prepare(untouched)
    assert vars(untouched)==dict(routes=[])
    crossing = Feature('s468062',j.frame(278,-1,282,10),{})
    channel = Feature('s635027',j.frame(224,-22,224.3,-21),dict(alatyyppi='Pintavesikourut'))
    square = Feature('s468081',j.frame(209,-60,224,-21),{})
    bend = Feature('w1075866427',sh.LineString(j.world([[208,32],[201,44],[181,61]])),{})
    lanes = [Feature(key,sh.LineString(j.world([[230,-5],[255,-5]])),{})
             for key in ('w792635992','w835038221','w792635991','w989352626')]
    city = SimpleNamespace(streets=Layer([channel,square]),junatie=dict(columns=[]),
        surfaces=[Feature('s65209',j.frame(260,5,280,10),{}),crossing],
        ways=Layer([*lanes,bend]))
    result = Layer(j.surfaces(city)).by_id
    assert 's65209' not in result and result['s468062'] is crossing
    assert result[channel.id].g.covers(channel.g)
    assert result[channel.id].get('material') == j.CURB
    assert result['s635023-tie'].g.covers(sh.Point(j.world([226,-21])))
    assert result['s468081-return'].g.covers(sh.Point(j.world([209,-32])))
    assert result[bend.id+'-under'].g.covers(bend.g)
    assert all(f.g.is_valid and not f.g.is_empty for f in result.values())
