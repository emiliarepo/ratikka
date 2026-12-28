"""Audit packed files independently of the compiler's live geometry."""
from array import array
from base64 import b64decode
import gzip
import json

import numpy as np
import shapely as sh
from shapely import LineString,Polygon

from .geo import OUT, read
from .korkeus import checked_grades

TREE_BATCH = 250_000


def decode(field,dtype):
    return np.frombuffer(b64decode(field,validate=True),dtype=dtype)


def unpack(name):
    with gzip.open(OUT/name) as source:
        return json.load(source)


def check():
    meta=read(OUT/'city.json')
    paths=unpack('paths.rc')
    service=unpack('timetable.rc')
    assert paths['version']==meta['version']==service['version']==1
    assert paths['routes'].keys()==service['routes'].keys()
    report={'cells':0,'joins':0,'triangles':0,'buildings':0,'trees':0,'stations':0,'runs':0}
    track=[]
    for key,route in paths['routes'].items():
        points=np.asarray(route['points'])
        assert np.isfinite(points).all()
        delta=np.diff(points,axis=0)
        lengths=np.linalg.norm(delta[:,[0,2]],axis=1)
        assert np.min(lengths)>.97 and np.max(lengths)<1.01
        tangent=delta[:,[0,2]]/lengths[:,None]
        assert np.min((tangent[:-1]*tangent[1:]).sum(axis=1))>.96
        mid = (points[:-1, [0, 2]] + points[1:, [0, 2]]) / 2
        assert checked_grades(mid, delta[:, 1]/lengths, .051), key
        assert len(route['speed'])==len(points)
        assert route['first']>=17 and route['last']<route['length']-17
        stations = route['stops']
        assert all(b['s']>a['s'] for a,b in zip(stations,stations[1:]))
        line=LineString(points[:,[0,2]])
        track.append(line)
        for stop in stations:
            assert abs(sh.Point(stop['x'],stop['z']).distance(line)-stop['offset'])<.08
            assert stop['side'] in (1,-1)
            assert stop['name_sv']
            report['stations']+=1
        n=len(stations)-int(paths['turns'][key].get('connector',False))
        for trip in service['routes'][key]:
            assert len(trip['arrivals'])==n==len(trip['departures'])
            times=np.column_stack((trip['arrivals'],trip['departures'])).ravel()
            assert np.min(np.diff(times))>=0
            report['runs']+=1
    for br in paths['bridges']:
        pts=np.asarray(br['points'])
        assert np.isfinite(pts).all()
        assert np.max(np.linalg.norm(np.diff(pts[:,[0,2]],axis=0),axis=1))<2.5
        assert br['left']+br['right']>13
        assert np.max(abs(np.linalg.norm(pts[:,3:],axis=1)-1))<.002
        for name,value in [('s','12-0'),('r','12-1')]:
            route=paths['routes'][value]
            stations=np.linspace(0,route['length'],len(route['points']))
            h=np.array(route['points'])[:,1]
            for i,j in [(0,0),(-1,1)]:
                if name=='r':
                    j=1-j
                rail=np.interp(br[f'{name}{j}'],stations,h)
                assert abs(rail-pts[i,1])<.13,(br['name'],rail,pts[i,1])
    ids=set()
    edges={}
    canopy=array('d')
    footprints=[]
    size=meta['tileSize']
    assert len(meta['cells'])==len(set(meta['cells']))
    for key in meta['cells']:
        d=unpack('tiles/'+key+'.rc')
        report['cells']+=1
        i,k=d['i'],d['k']
        assert key==f'{i}_{k}'
        h=decode(d['h'],'<i2').reshape((size+1,size+1))
        assert -500<h.min() and h.max()<20000
        assert len(decode(d['ground'],'u1'))==(size*d['factor']+2)**2
        assert len(decode(d['blocked'],'u1'))==((size+1)**2+7)//8
        edges[i,k]=[h[0].copy(),h[-1].copy(),h[:,0].copy(),h[:,-1].copy()]
        for building in d['buildings']:
            ident=building['id']
            assert ident not in ids
            ids.add(ident)
            triangles=decode(building['tri'],'<i4' if building.get('wide') else '<i2').reshape(-1,3,3)
            assert len(triangles)>=1
            assert building['top']>building['base']
            report['buildings']+=1
            report['triangles']+=len(triangles)
            for shell,*holes in building['rings']:
                footprints.append(Polygon(shell,holes))
        for plant in d['plants']:
            x,y,z,height,kind,_=plant[:6]
            assert height>0 and np.isfinite([x,y,z,height]).all()
            assert i*size-.011<=x<=(i+1)*size+.011 and k*size-.011<=z<=(k+1)*size+.011
            assert y>.25
            if kind.removeprefix('street ') in ('birch','pine','spruce','linden','maple','oak','rowan','willow','cherry'):
                canopy.extend((x,z))
                report['trees']+=1
    for (i,k),e in edges.items():
        for other,side,n in [((i+1,k),3,2),((i,k+1),1,0)]:
            if other in edges:
                assert np.array_equal(e[side],edges[other][n]),(i,k,other)
                report['joins']+=1
    occupied=sh.STRtree(footprints)
    assert occupied.query(track,predicate='dwithin',distance=1.86).size==0
    coords=np.frombuffer(canopy,dtype=np.float64).reshape(-1,2)
    for start in range(0,len(coords),TREE_BATCH):
        plants=sh.points(coords[start:start+TREE_BATCH])
        hits=occupied.query(plants,predicate='intersects')
        assert hits.size==0, ('Trees inside buildings',hits[1,:5],start+hits[0,:5])
        assert sh.STRtree(plants).query(track,predicate='dwithin',distance=3.0).size==0
    print(report)
    return report


if __name__=='__main__':
    check()
