"""Independent rim evidence never authorises a missing wall or an upper gallery."""
from base64 import b64encode

import numpy as np
import shapely as sh

from compiler.geo import Feature, Layer, X0, Z0
from compiler.perustus import fit
from compiler.slab_rim import surveyed_rim
from compiler.walls import footprint
from test_perustus import decode, fixture


def gallery(wide=False):
    city,f,b,o = fixture(wide=wide)
    t = decode(b)
    # A canopy extending two metres beyond the south wall, away from corners.
    canopy = np.array([[[7,7,12],[11,7,12],[11,7,14]],[[7,7,12],[11,7,14],[7,7,14]]])
    canopy = (canopy+[X0,0,Z0]-o)*100
    b['tri'] = b64encode(np.concatenate((t,canopy)).astype('<i4' if wide else '<i2')).decode()
    return city,f,b,o


def test_gallery_and_lower_floor_are_independent():
    for wide in (False,True):
        city,f,b,o = gallery(wide)
        old = b.copy()
        assert fit(city,f,b,o)==6
        t = decode(b)
        assert np.array_equal(t[:-6],decode(old))
        assert not np.any((t[-6:,:,2]==(Z0+12-o[2])*100).all(axis=1))
        args = (X0//192,Z0//192,city.land.height)
        assert footprint(old,*args)==footprint(b,*args)
        assert fit(city,f,b,o)==0


def test_unconfirmed_slab_and_duplicate_floors():
    _,_,b,_ = gallery()
    t = decode(b)
    assert surveyed_rim(np.concatenate((t,t[-3:-2]))) is None
    assert surveyed_rim(np.concatenate((t,t+[1400,0,0]))) is None
    assert surveyed_rim(t[:-4]) is None


def test_guarded_ground_and_buried_datum():
    for layer in ('tracks','platforms','crossings','bridges','ways'):
        city,f,b,o = gallery()
        setattr(city,layer,Layer([Feature('w',f.g.boundary,{'tunnel':'yes'})]))
        old = b.copy()
        assert fit(city,f,b,o)==0 and b==old
    city,f,b,o = gallery()
    city.land.h.fill(5.)
    old = b.copy()
    assert fit(city,f,b,o)==0 and b==old
    city.land.h.fill(3.5)
    city.nodes = Layer([Feature('d',sh.Point(X0+9,Z0+4),{'entrance':'main'})])
    assert fit(city,f,b,o)==4


def test_missing_or_reversed_wall_vetoes_irregular_floor():
    _,_,b,_ = gallery()
    t = decode(b)
    assert surveyed_rim(np.delete(t,6,axis=0)) is None
    t[6] = t[6,::-1]
    assert surveyed_rim(t) is None


def test_roof_support_requires_same_plane_across_negative_tile_boundary(tmp_path):
    from qa.perustus import PackedCity
    from qa.roof_support import contact
    from test_perustus_audit import manifest, tile

    manifest(tmp_path,['-1_0','0_0'])
    _,_,b,_ = fixture()
    t = decode(b)
    t[:,:,0] -= 900
    floor = dict(b,tri=b64encode(t.astype('<i2')).decode())
    t[:,:,0] += 19200
    t[:,:,1] -= 1500
    roof = dict(b,id='podium',top=4.,tri=b64encode(t.astype('<i2')).decode())
    h = np.zeros((193,193))
    tile(tmp_path,0,0,h,[floor])
    tile(tmp_path,-1,0,h,[roof])
    d = dict(tile='0_0',id='b1',gapCm=400,baseCm=400)
    result = contact(PackedCity(tmp_path),d)
    assert result['contactM2']==result['floorM2']==80
    assert result['supports']==['podium'] and result['missingTiles']
    t[:,:,1] -= 1
    roof['tri'] = b64encode(t.astype('<i2')).decode()
    tile(tmp_path,-1,0,h,[roof])
    assert contact(PackedCity(tmp_path),d)['contactM2']==0
