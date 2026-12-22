"""Probe the rendered terrain triangles, deck faces and walking collisions."""
import gzip
import json
import subprocess

import numpy as np
import pytest
import shapely as sh

from compiler.geo import GEODATA, OUT, ROOT, T, xz
from compiler.vallila import HAME, KUMPU, PURO

WAYS = ('w1100919439','w1100919440','w1416333515','w1100919448',
        'w1133823517','w1133823518','w27285106','w27285107',
        'w117122659','w117122651','w1228630188','w1416333521')


def test_baked_valley_walks():
    source = GEODATA/'osm/features.jsonl'
    if not source.exists() or not (OUT/'paths.rc').exists():
        pytest.skip('requires north OSM and a city bake')
    with gzip.open(OUT/'paths.rc') as bundle:
        data = json.load(bundle)
    if '13-0' not in data['routes']:
        pytest.skip('requires the north routes')
    decks = {f['way']:f for f in data['crossings']}
    assert {'s61256','s61258'} <= {k for kind,k,_ in decks[HAME]['faces'] if kind == 24}
    assert {'s645440','s645441'} <= {k for _,k,_ in decks[KUMPU]['faces']}
    wings = decks[KUMPU]['wings']
    assert len(wings) == 4
    for route in ('13-0','13-1'):
        line = sh.LineString(np.array(data['routes'][route]['points'])[:,[0,2]])
        for a,b,_ in wings:
            assert a[1] > b[1] > 9
            assert sh.LineString([a[::2],b[::2]]).distance(line) > 1.8
    assert 'b790336' in {row[0] for row in decks[PURO]['cottages']}
    assert decks[PURO]['hedges'] and decks[PURO]['stone']
    lines = {}
    with source.open() as records:
        for record in records:
            if not record.startswith('["w'):
                continue
            key,_,coords = json.loads(record)
            if key in WAYS:
                lines[key] = sh.LineString(xz(coords))
    assert set(lines) == set(WAYS)
    available = set(json.loads((OUT/'city.json').read_text())['cells'])
    rows = []
    for key,line in lines.items():
        for offset in (-.7,0,.7):
            for step in (.05,.2):
                points = sh.get_coordinates(line.offset_curve(offset).segmentize(step))
                cells = np.unique(np.floor(points/T).astype(int),axis=0)
                if any(f'{i}_{k}' not in available for i,k in cells):
                    pytest.skip('partial city omits one or more valley tiles')
                rows.append([key,offset,np.round(points,4).tolist()])
    subprocess.run(['node','--input-type=module','-e',"""
        import assert from 'node:assert/strict'
        import {readFileSync as read} from 'node:fs'
        import {gunzipSync as unpack} from 'node:zlib'
        import {Ground,hydrate,cellKey} from './web/town/ground/spatial.js'
        const load=k=>JSON.parse(unpack(read('web/city/'+k+'.rc')))
        const ground=new Ground(JSON.parse(read('web/city/city.json')),load('paths'))
        for(const [way,offset,row] of JSON.parse(read(0,'utf8'))){
          for(const direction of [row,row.toReversed()]){
            let last
            for(const [x,z] of direction){
              const key=cellKey(x,z)
              if(!ground.tiles.has(key))ground.tiles.set(key,hydrate(load('tiles/'+key)))
              const hit=ground.surface(x,z,last)
              const where=way+' '+offset+' at '+[x,z]
              assert(!hit.blocked && hit.y>6,where)
              if(last!==undefined)assert(Math.abs(last-hit.y)<.075,where)
              last=hit.y
            }
          }
        }
    """],input=json.dumps(rows),text=True,cwd=ROOT,check=True)
