"""Metro scenery, the closed railway and the streets open below it."""
import base64
from functools import lru_cache
import gzip
import json
from types import SimpleNamespace

import numpy as np
import pytest
import shapely as sh

from compiler import metrosilta as metro
from compiler.geo import GEODATA, OUT, T, osm
from compiler.sornainen import world


def test_line_12_is_untouched():
    city = SimpleNamespace(routes=[SimpleNamespace(key='12-0')])
    assert metro.prepare(city) is None
    assert set(vars(city))=={'routes'}


@pytest.fixture(scope='module')
def north_city():
    if not (OUT/'paths.rc').exists() or not (GEODATA/'osm/features.jsonl').exists():
        pytest.skip('requires local northern tiles and their source cache')
    paths = json.load(gzip.open(OUT/'paths.rc'))
    if not paths.get('pasila'):
        pytest.skip('line 12 city')
    return paths['metrosilta'],osm()[0]


@lru_cache(maxsize=32)
def tile(i,k):
    obj = json.load(gzip.open(OUT/f'tiles/{i}_{k}.rc'))
    h = np.frombuffer(base64.b64decode(obj['h']),'<i2').reshape(T+1,T+1)*.01
    walls = [sh.Polygon(rings[0]) for key,rings in obj['walls'] if key.startswith('metrosilta-')]
    return h,sh.union_all(walls)


def height(x,z):
    i,k = int(x//T),int(z//T)
    grid,_ = tile(i,k)
    x,z = x-i*T,z-k*T
    a,b = int(x),int(z)
    u,v = x-a,z-b
    nw,ne,sw,se = grid[b:b+2,a:a+2].ravel()
    if u+v<=1:
        return nw+u*(ne-nw)+v*(sw-nw)
    return se+(1-u)*(sw-se)+(1-v)*(ne-se)


def test_seams_curves_and_ground(north_city):
    spans,ways = north_city
    for span in spans:
        rows = np.array(span['rows'])
        west = span['way']==metro.WEST
        xy = rows[:,:2]
        n = rows[:,[3,2]]*[-1,1]
        dist = np.linalg.norm(np.diff(xy,axis=0),axis=1)
        assert np.all((dist>3)&(dist<4.51))
        assert np.all(np.abs(np.diff(rows[:,5:7],axis=0))<.04*dist[:,None])
        assert rows[:,4].min()>1.65 and np.isfinite(rows).all()
        join = rows[-1 if west else 0]
        u = -78 if west else 207
        np.testing.assert_allclose(join[2:4],metro.BASIS[0],atol=1e-6)
        np.testing.assert_allclose(join[4:7],[1.925,12.2,12.2])
        for r,v in zip([join[7],-join[4],join[4],join[8]],[-22.6,-15.95,-12.1,-3.1]):
            np.testing.assert_allclose(join[:2]+r*metro.BASIS[1],world([u,v]),atol=1e-5,rtol=0)
        if west:
            np.testing.assert_allclose(rows[0,5:7],[3.03,7.28])
            np.testing.assert_allclose(rows[span['landing'],5:7],9.52,atol=.001)
        else:
            edge = (xy+n*rows[:,8,None]-metro.ORIGIN)@metro.BASIS.T
            assert np.all(edge[edge[:,0]>=292,1]<-7.3)
            assert rows[-1,3]<-.08 and rows[-1,5]<4.1
        for sign,pair in zip((-1,1),metro.TRACKS[span['way']]):
            source = sh.line_merge(sh.MultiLineString([ways.by_id[q].g for q in pair]))
            axis = sh.LineString(xy+n*sign*rows[:,4,None])
            assert sh.hausdorff_distance(source.segmentize(.5),axis.segmentize(.5))<.85
            # Probe both railheads and both edges of the ballast on the
            # actual packed terrain, including the two different bore levels.
            for a,b in zip(rows,rows[1:]):
                for row in np.linspace(a,b,11):
                    x,z,tx,tz,sep = row[:5]
                    for r in sep*sign+np.array([-1.4,-.76,.76,1.4]):
                        assert row[5 if sign<0 else 6]-height(x-tz*r,z+tx*r)>.35


def test_columns_and_street_envelopes(north_city):
    spans,ways = north_city
    for span in spans:
        rows = np.array(span['rows'])
        xy = rows[:,:2]
        n = rows[:,[3,2]]*[-1,1]
        line = sh.LineString(xy)
        assert len(span['piers'])==(11 if span['way']==metro.WEST else 9)
        for key,i,offset,radius,foot in span['piers']:
            x,z = xy[i]+n[i]*offset
            _,walls = tile(int(x//T),int(z//T))
            point = sh.Point(x,z)
            assert walls.contains(point),key
            for way in ways.near(point,4):
                if way.get('highway') not in (None,'proposed','construction') and way.get('tunnel')!='yes':
                    assert way.g.distance(point)>radius+.95,(key,way.id)
        streets = ('w23229101','w30690522') if span['way']==metro.WEST else ('w1228248169',)
        for key in streets:
            cut = ways.by_id[key].g.intersection(line.buffer(4.5))
            pts = sh.get_coordinates(cut.segmentize(.5))
            assert len(pts)>15
            s = sh.line_locate_point(line,sh.points(pts))
            chain = np.r_[0,np.cumsum(np.linalg.norm(np.diff(xy,axis=0),axis=1))]
            underside = np.interp(s,chain,rows[:,5])-1.7
            assert np.min(underside-[height(*p) for p in pts])>4.5
            for x,z in pts:
                _,walls = tile(int(x//T),int(z//T))
                assert walls.distance(sh.Point(x,z))>1.5


def test_west_lower_grade(north_city):
    if not json.load(gzip.open(OUT/'paths.rc')).get('junatie'):
        pytest.skip('requires the adjacent Junatie terrain correction')
    for u in (-54,-53,-52):
        for v in (-5,-9,-14,-19):
            assert height(*world([u,v]))==pytest.approx(4.,abs=.02)


def test_junatie_steps_keep_their_own_grade(north_city):
    road = json.load(gzip.open(OUT/'paths.rc')).get('junatie',{})
    if not road.get('stairs'):
        pytest.skip('requires the western Junatie stairs')
    # The north flight runs parallel to the metro abutment. Its concrete
    # steps sit on a recessed base, clear of the lower road correction.
    a,base,v,b,top,end = min(road['stairs'],key=lambda step:step[2])
    for t in np.linspace(.2,.8,13):
        point = world([a+(b-a)*t,v+(end-v)*t])
        gap = base+(top-base)*t-height(*point)
        assert .27<gap<.65
