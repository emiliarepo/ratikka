"""Agreement between public source materials, shoreline furniture and rail geometry."""
import gzip
import json

import numpy as np
import pytest
import shapely as sh
from compiler.geo import Feature, OUT
from compiler.layout import (ASPHALT_CYCLE, ASPHALT_WALK, CAST_ROAD, CYCLE,
                             bridge_poly, municipal, MATERIALS)
from compiler.bake import PALETTE


def test_surface_role_and_finish_survive_the_merge():
    assert len(PALETTE) == len(MATERIALS)
    def surface(kind, finish, family='Kevyt liikenne'):
        f = Feature('s', sh.Point(0,0), dict(paatyyppi=family, alatyyppi=kind, materiaali=finish))
        return municipal(f)
    assert surface('Erotettu pyörätie','Asfalttibetoni') == ASPHALT_CYCLE
    assert surface('Erotettu pyörätie','Asfalttibetoni, väri') == CYCLE
    assert surface('Erotettu jalkakäytävä','Asfalttibetoni') == ASPHALT_WALK
    assert surface('Ajorata, muu','Betoni - valettu','Ajorata') == CAST_ROAD
    assert surface('Ajorata, muu','Betoni - valettu','Silta') is None


def load(path):
    with gzip.open(OUT/path, 'rt') as stream:
        return json.load(stream)


@pytest.mark.skipif(not (OUT/'paths.rc').exists(), reason='requires a city bake')
def test_waterfront_coping_cannot_enter_road_or_track_surfaces():
    checked = 0
    for b in load('paths.rc')['bridges']:
        poly = bridge_poly(b)
        xyz = np.asarray(b['points'])
        axis = sh.LineString(xyz[:, [0,2]])
        s = np.r_[0, np.cumsum(np.linalg.norm(np.diff(xyz[:, [0,2]],axis=0),axis=1))]
        for path in OUT.glob('tiles/*.rc'):
            i, j = map(int,path.stem.split('_'))
            if not sh.dwithin(poly,sh.box(i*192,j*192,i*192+192,j*192+192),4):
                continue
            for source, _, a, c, *_ in load(path).get('quays',[]):
                for v in (a,c):
                    x,y,z,nx,nz,_ = v
                    for shift in (-1.62,-.57,.42):
                        p = sh.Point(x+nx*shift,z+nz*shift)
                        if poly.covers(p):
                            checked += 1
                            level = np.interp(axis.project(p),s,xyz[:,1])
                            assert y<level-.08, (source,b['name'],v,level)
    assert checked>30
