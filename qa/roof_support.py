"""Measure exact roof contact for high wall feet without dismissing any finding."""
import json
from pathlib import Path
import sys

import numpy as np
import shapely as sh

sys.path.insert(0,str(Path(__file__).resolve().parents[1]))
from compiler.geo import OUT
from qa.perustus import PackedCity
from qa.stock_foundations import decode


def plane(b,o,level,up):
    t = decode(b)
    t = t[(t[:,:,1]==level).all(axis=1)]
    n = np.cross(t[:,1]-t[:,0],t[:,2]-t[:,0])[:,1]
    return sh.union_all(sh.polygons(t[n>0 if up else n<0][:,:,[0,2]]+o[[0,2]]*100))


def contact(packed,d):
    key = d['tile']
    i,k = map(int,key.split('_'))
    halo = {f'{u}_{v}' for u in range(i-1,i+2) for v in range(k-1,k+2)}
    _,b,o = next(row for row in packed.buildings([key]) if row[1]['id']==d['id'])
    level = d['baseCm']
    floor = plane(b,o,level,False)
    roofs = {}
    for _,other,origin in packed.buildings(sorted(halo & packed.cells)):
        if other['id']==b['id'] or not other['mesh'] or other['top']*100<level-.5:
            continue
        overlap = plane(other,origin,level,True).intersection(floor)
        if overlap.area:
            roofs[other['id']] = overlap
    return dict(id=b['id'],tile=key,gapCm=d['gapCm'],levelCm=level,
                floorM2=floor.area/10000,contactM2=sh.union_all(list(roofs.values())).area/10000,
                supports=sorted(roofs),missingTiles=sorted(halo-packed.cells))


if __name__=='__main__':
    packed = PackedCity(OUT)
    for d in json.loads(Path(sys.argv[1]).read_text())['findings']:
        if d['status']=='candidate' and d['gapCm']>165:
            print(json.dumps(contact(packed,d)))
