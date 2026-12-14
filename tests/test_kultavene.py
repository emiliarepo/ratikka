"""A verified closed exterior wall, not a bypass for arbitrary steep shells."""
from base64 import b64decode, b64encode
from collections import Counter
import gzip
import json
import os
from pathlib import Path
from types import SimpleNamespace

import numpy as np
import pytest
import shapely as sh

from compiler.geo import Feature, Layer
from compiler.perustus import fit
from compiler.walls import footprint
from qa.perustus import PackedCity, audit


def test_kultavene_west_wall_extends_only_the_pinned_base(monkeypatch):
    import compiler.perustus as perustus
    monkeypatch.setattr(perustus,'X0',3840)
    monkeypatch.setattr(perustus,'Z0',48)
    origin = np.array([3840,0,48])
    g = sh.Polygon([(3844.34,64.34),(3843.73,50.82),(3892,50),(3890.51,65.84)])
    tri = np.array([[[434,641,1634],[373,1100,282],[373,641,282]],
                    [[5051,641,1784],[434,1100,1634],[434,641,1634]]],dtype='<i2')
    b = dict(id='b877865',ratu=71004,mesh=True,base=6.41,top=11,
             tri=b64encode(tri).decode('ascii'))
    f = Feature(b['id'],g,{'tyyppi':'Asuinrakennus'})
    land = SimpleNamespace(h=np.full((24,54),4.6),in_water=lambda p:np.zeros(len(p),bool))
    city = SimpleNamespace(land=land,bridges=Layer([]),crossings=Layer([]),ways=Layer([]),
                           nodes=Layer([]),counts=Counter())
    # Survey moved one centimetre or wrong identity: no exception.
    changed = tri.copy()
    changed[0,0,0] += 1
    assert fit(city,f,{**b,'tri':b64encode(changed).decode('ascii')},origin)==0
    assert fit(city,f,{**b,'ratu':71005},origin)==0
    midpoint = sh.LineString([(3844.34,64.34),(3843.73,50.82)]).interpolate(.5,normalized=True)
    for way in ({'highway':'steps'},{'tunnel':'building_passage'}):
        city.ways = Layer([Feature('w1',midpoint.buffer(.15).boundary,way)])
        assert fit(city,f,b.copy(),origin)==0
    city.ways=Layer([])
    land.h[:,3]=3.8  # Steep excavation alongside the wall.
    assert fit(city,f,b.copy(),origin)==0
    land.h[:]=4.6
    original = b.copy()
    assert fit(city,f,b,origin)==4
    new = np.frombuffer(b64decode(b['tri']),'<i2').reshape(-1,3,3)
    np.testing.assert_array_equal(new[:2],tri)
    assert set(new[2:,:,1].flat)=={452,641}
    assert set(map(tuple,new[2:,:,[0,2]].reshape(-1,2)))=={(434,1634),(373,282),(5051,1784)}
    assert b | {'tri':original['tri']} == original
    assert fit(city,f,b.copy(),origin)==0  # No duplicate support on replay.


def test_kultavene_against_the_packed_surface_and_unchanged_walk_mask(monkeypatch):
    fixture=os.environ.get('RATIKKA_KULTAVENE_CITY')
    if not fixture:
        pytest.skip('Specify the packed city with tile 20_0')
    import compiler.perustus as perustus
    key='20_0'
    room=PackedCity(Path(fixture))
    _,b,origin = next(t for t in room.buildings([key]) if t[1]['id']=='b877865')
    _rows,height,_,_factor=room.tile(key)
    raw=json.loads(gzip.decompress((Path(fixture)/'tiles'/f'{key}.rc').read_bytes()))
    f=Feature(b['id'],sh.Polygon(b['rings'][0][0]),{'tyyppi':'Asuinrakennus'})
    land = SimpleNamespace(h=height*.01,in_water=lambda p:np.zeros(len(p),bool),
                           height=lambda p:room.sample(p)[0]*.01)
    ways=Layer([Feature(str(i),sh.LineString(np.asarray(p)[:,[0,2]]),{'highway':'footway'})
                for i,p in raw['paths'] if len(p)>1])
    city = SimpleNamespace(land=land,bridges=Layer([]),crossings=Layer([]),ways=ways,
                           nodes=Layer([]),counts=Counter())
    monkeypatch.setattr(perustus,'X0',3840)
    monkeypatch.setattr(perustus,'Z0',0)
    before=b.copy()
    assert fit(city,f,b,origin)==4
    args=(20,0,land.height)
    assert footprint(b,*args)==footprint(before,*args)
    assert b | {'tri':before['tri']} == before
    def target_gap(item,target):
        points,_,values=audit(item,origin,room)
        near=np.linalg.norm(points-target,axis=1)<.25
        assert near.any()
        return values['gap'][near].max()
    west=[3844.14,59.86]
    south=[3852.0,64.59]
    assert 180<target_gap(before,west)<190
    assert target_gap(before,south)>100
    assert target_gap(b,west)<0
    assert target_gap(b,south)<0
