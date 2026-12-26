"""Small, source-backed sections with fixed engineering grades and the live walking mesh."""
import json
import subprocess
from types import SimpleNamespace

import numpy as np
import pytest
import rasterio
import shapely as sh
from scipy.ndimage import map_coordinates

from compiler import kanava, landings, vitoset
from compiler.geo import CACHE, ORIGIN, ROOT, Feature, Layer, compact, read, xz
from compiler.height_owners import Ground


def test_subset():
    kanava.prepare(SimpleNamespace(routes=[SimpleNamespace(key='7-0')]))


def test_water_crossings(monkeypatch):
    root = CACHE/'etela'
    if not (root/'helsinki/raw/terrain.tif').exists():
        pytest.skip('Requires the southern terrain and street cache')
    rails = vitoset.routes(read(CACHE/'rails/routes.json')['routes'])
    for k,r in rails.items():
        s = r.station if k=='5-0' else np.where(r.station>3000,5740.45,5729.05)-r.station
        r.h = np.where(s<3000,7.82-(s-1012)**2/2600,4.44+.01*(s-4685))
        r.finish()
    ids = {w for w,*_ in kanava.SPANS}
    ids.update('w'+str(i) for *_,group in kanava.SPANS for i in group)
    ids.update('w'+str(i) for i in (332398894,1385615959,1385615960,332398895,332398896))
    with (root/'osm/features.jsonl').open() as stream:
        ways = Layer(Feature(k,sh.LineString(xz(c)),p)
                     for k,p,c in map(json.loads,stream) if k in ids)

    def source(name):
        for f in read(root/f'helsinki/normalized/{name}.geojson')['features']:
            p = f['properties']
            if name=='water' or p.get('paatyyppi')=='Silta':
                g = sh.transform(sh.geometry.shape(f['geometry']),xz)
                yield Feature(name[0]+str(p['source_id']),g,p)

    patches = []
    def height(xy):
        p = patches[-1]
        return map_coordinates(p.h,(xy-p.pts[0]).T[::-1],order=1,mode='nearest')

    def patch(land,bounds):
        a,b,c,d = np.rint(bounds).astype(int)
        for k,v in zip(('X0','Z0','X1','Z1'),(a,b,c-1,d-1)):
            monkeypatch.setattr(landings,k,v)
        with rasterio.open(root/'helsinki/raw/terrain.tif') as src:
            i,j = src.index(*(ORIGIN+[a,-b]))
            land.h = src.read(1,window=((i,i+d-b),(j,j+c-a)))
        x,z = np.meshgrid(np.arange(a,c),np.arange(b,d))
        land.water = sh.contains_xy(land.sea.union(sh.box(*bounds)),x,z)
        land.h[land.water] = -1.6
        p = landings.Patch(land,bounds)
        patches.append(p)
        return p

    monkeypatch.setattr(kanava,'Patch',patch)
    keep = Feature('keep',sh.Point(0,0),dict(members=['unrelated']))
    old = Layer([keep,ways.by_id[kanava.CRUSELL],ways.by_id['w28592528']])
    land = Ground(canals=[],height=height,sea=Layer(source('water')))
    city = SimpleNamespace(routes=list(rails.values()),land=land,ways=ways,
                           streets=Layer(source('streets')),crossings=old,
                           shore=SimpleNamespace(layer=old,by_way={}))
    kanava.prepare(city)
    assert len(city.crossings)==len(city.shore.layer)==3
    assert city.crossings.by_id['keep'] is keep
    checks,walk,lower = [],[],[]
    for m,p in zip(land.canals,patches,strict=True):
        assert len(m.get('coping'))>=2
        assert np.allclose(p.h[~p.dry],-1.6)
        assert all(city.shore.by_way[k] is m for k in m.get('members'))
        def terrain(xy):
            return map_coordinates(p.h,(xy-p.pts[0]).T[::-1],order=1)
        for r in rails.values():
            centre = r.line.project(m.g.centroid)
            pose = r.pose(np.arange(centre-90,centre+90,.18))
            for offset in (-.57,.57):
                xy = pose[:,[0,2]]+offset*pose[:,[4,3]]*[-1,1]
                hit = sh.contains_xy(m.g,*xy.T)
                assert hit.sum()>100
                checks.extend(np.column_stack((xy[hit],pose[hit,1])).tolist())
                ends = ~hit&sh.dwithin(m.g,sh.points(xy),2)
                assert np.max(abs(pose[ends,1]-terrain(xy[ends])-.035))<.035
                assert np.min(pose[hit,1]-terrain(xy[hit]))>.015
        a,b,u,v,length,*_ = m.get('axis')
        for side in ((-10,10) if m.id==kanava.CRUSELL else (-9.1,7)):
            xy = [a,b]+np.arange(-1,length+1,.18)[:,None]*[u,v]+np.array([-v,u])*side
            hit = sh.contains_xy(m.g,*xy.T)
            walk.append(np.column_stack((xy,hit,terrain(xy))).tolist())
        if m.id==kanava.CRUSELL:
            assert len(m.get('towers'))==len(m.get('supports'))==2
            line = ways.by_id['w332398894'].g
            for offset in (-1.2,0,1.2):
                xy = sh.get_coordinates(line.segmentize(.2))+np.array([u,v])*offset
                assert np.max(abs(terrain(xy)-1.9))<.035
                lower.extend(xy[sh.contains_xy(m.g,*xy.T)].tolist())

    probe = """
    import {Levels} from './web/town/ground/spatial.js'
    import {readFileSync} from 'node:fs'
    import assert from 'node:assert/strict'
    const {crossings,checks,walk,lower}=JSON.parse(readFileSync(0,'utf8'))
    const levels=new Levels({bridges:[],platforms:[],crossings})
    for(const [x,z,y] of checks){
      const d=levels.secondary(x,z,y)
      assert(d&&!d.blocked&&Math.abs(y-d.y-.035)<.009)
    }
    for(const path of walk){
      let last
      for(const [x,z,hit,h] of path){
        const d=levels.secondary(x,z)
        if(hit)assert(d&&!d.blocked)
        const y=d?.y??h
        if(last!==undefined)assert(Math.abs(last-y)<.09)
        last=y
      }
    }
    for(const [x,z] of lower){
      assert(!levels.secondary(x,z,1.9))
      assert(levels.secondary(x,z).y-.93-1.9>2.6)
    }
    """
    payload = dict(crossings=[d.p for d in land.canals],checks=checks,walk=walk,lower=lower)
    subprocess.run(['node','--input-type=module','-e',probe],cwd=ROOT,input=compact(payload),check=True)
