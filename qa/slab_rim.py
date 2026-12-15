"""Replay only newly supported irregular slabs against packed city heights."""
import json
from pathlib import Path
import sys

import numpy as np

sys.path.insert(0,str(Path(__file__).resolve().parents[1]))
from compiler.perustus import FITTED, ORDINARY, SPECIAL, floor_edges, trace
from compiler.slab_rim import surveyed_rim
from compiler.walls import footprint
from qa.perustus import PackedCity, bottom
from compiler.geo import OUT, T
from qa.stock_foundations import decode, replay


def candidates(packed,buildings,counts):
    for key,b,o in packed.buildings(packed.keys):
        f = buildings.get(b['id'])
        if (not f or not b['mesh'] or b.get('landmark') or f.id in SPECIAL or b['ratu'] in FITTED
                or f.get('tyyppi') not in ORDINARY or f.g.geom_type!='Polygon'
                or not f.g.is_valid or f.g.interiors or f.g.area<25):
            counts['outside scope'] += 1
            continue
        t = decode(b)
        if floor_edges(t) is not None:
            counts['previous path'] += 1
            continue
        rim = surveyed_rim(t)
        if rim is None:
            counts['no independent rim'] += 1
            continue
        points,_ = trace(rim[0]*.01+o[[0,2]])
        h = packed.sample(points)[0]
        base = t[:,:,1].min()
        if not (h.min()>=35 and 2<=base-h.min()<=165 and base-h.max()>=-360):
            counts['grade or missing tile'] += 1
            continue
        yield key,f,b,o


def verify(packed,city,key,b,first,o):
    i,k = map(int,key.split('_'))
    assert footprint(b,i,k,city.land.height)==footprint(first,i,k,city.land.height)
    assert {**first,'tri':b['tri']}==b
    gaps = []
    for record in (b,first):
        e,y = bottom(record,o)
        p,owner = trace(e)
        gaps.append(round(float((y[owner]-packed.sample(p)[0]).max()),2))
    panels = decode(first)[len(decode(b))::2,:2,:][:,:,[0,2]]*.01+o[[0,2]]
    cross = np.any(np.floor(panels/T)!=[i,k])
    print('gap',key,b['id'],*gaps,'cross' if cross else 'local',flush=True)


if __name__=='__main__':
    changes = replay(candidates,verify)
    checked,differences = PackedCity(OUT).seams(changes)
    print(checked,'borders',differences)
    assert not differences
    Path(sys.argv[1]).write_text(json.dumps(changes))
