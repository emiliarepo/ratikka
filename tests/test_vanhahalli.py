"""Small compiler probes, independent of the downloaded city."""
import numpy as np
import pytest
import shapely as sh
from compiler import vanhahalli as vh
from compiler.geo import Feature, Layer


def strips(shift=0):
    a,b=vh.A,vh.B
    offset=vh.INLAND*shift
    sea=sh.Polygon([a+offset,b+offset,b-10*vh.INLAND,a-10*vh.INLAND])
    stone=sh.Polygon([a,b,b+1.38*vh.INLAND,a+1.38*vh.INLAND])
    edge=sh.Polygon([a+1.38*vh.INLAND,b+1.38*vh.INLAND,b+1.57*vh.INLAND,a+1.57*vh.INLAND])
    return (Layer([Feature('s481180',stone,{'alatyyppi':'Portaat'}),
                   Feature('s481152',edge,{'alatyyppi':'Portaat'})]),
            Layer([Feature('w0',sea,{})]))


def test_portaat():
    d=vh.steps(*strips())
    assert d['way']=='s481180' and d['meshLevels'] and d['supports']==[]
    assert [face[1] for face in d['faces']]==['s481152']+['s481180']*4
    assert sum(len(face[2])//9 for face in d['faces'])==42
    decks=[np.array(f[2][:18]).reshape(-1,3) for f in d['faces']]
    for high,low in zip(decks,decks[1:]):
        assert np.allclose(high[[5,2]]-low[[0,1]],[0,.158,0])
    assert np.allclose(decks[-1][[5,2]][:,[0,2]],[vh.A,vh.B])
    with pytest.raises(ValueError,match='municipal shoreline'):
        vh.steps(*strips(.25))


def test_excavation_only_lowers_under_the_steps():
    x,z=np.meshgrid(np.arange(390,412),np.arange(410,470))
    h=np.full(x.shape,2.1,dtype=float)
    h[x>=406]=-1.6
    before=h.copy()
    h=vh.lower_bed(x,z,h)
    assert np.all(h<=before) and np.all(h[x>=406]==-1.6)
    area=sh.LineString([vh.A,vh.B]).buffer(2.02)
    assert 73<np.count_nonzero(before!=h)<110
    assert np.all(sh.contains_xy(area,x[before!=h],z[before!=h]))


def test_collision_and_elevation_follow_the_source_features():
    footprint=sh.box(368,371,388,456)
    cells={(i,k):[[vh.HALL,[]],['b831827',[]]] for i in [1,2] for k in [1,2]}
    props=vh.street(lambda x,z:1.75+.01*(x-370))
    assert len({p[4] for p in props})==len(props)==7
    vh.index_walls(cells,Layer([Feature(vh.HALL,footprint,{})]),props)
    for rows in cells.values():
        assert sh.Polygon(rows[0][1][0]).equals(footprint)
        assert rows[1]==['b831827',[]]
    for kind,x,y,z,key in props:
        assert abs(y-(1.75+.01*(x-370)))<.001
        ring,=dict(cells[int(x//192),int(z//192)])[key]
        assert sh.Polygon(ring).contains(sh.Point(x,z))
        assert np.allclose(np.linalg.norm(np.array(ring)-[x,z],axis=1),vh.RADII[kind],atol=.008)
