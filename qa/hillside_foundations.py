"""Replay deep hillside exceptions from municipal LoD2 against packed terrain."""
import json
from pathlib import Path
import sys

import numpy as np

sys.path.insert(0,str(Path(__file__).resolve().parents[1]))
from compiler.geo import HEL, ORIGIN, OUT, osm, registry
from compiler.objects import building_data
from compiler.perustus import floor_edges, trace
from qa.approach_foundations import clone
from qa.perustus import PackedCity
from qa.slab_rim import verify
from qa.stock_foundations import decode, replay
from qa.support_audit import assess, nearest, routes


def candidates(packed,buildings,counts):
    data = np.load(HEL/'buildings_lod2.npz')
    mesh = data['triangles']
    for key,b,o in packed.buildings(packed.keys):
        f = buildings.get(b['id'])
        if not (b['mesh'] and f and f.get('tyyppi')=='Asuinrakennus' and f.get('mesh_count')):
            continue
        a = f.get('mesh_start')
        tri = mesh[a:a+f.get('mesh_count')].astype(float)
        tri += data['origin']-[*ORIGIN,0.]
        source = building_data(tri[:,:,[0,2,1]]*[1,1,-1],o)
        if bool(source.get('wide'))!=bool(b.get('wide')):
            counts['changed packing width'] += 1
            continue
        record = dict(b,**source)
        t = decode(record)
        edges = floor_edges(t)
        if edges is None:
            continue
        points,_ = trace(edges*.01+o[[0,2]])
        gap = t[:,:,1].min()-packed.sample(points)[0]
        if gap.min() < -360 and 2<=gap.max()<=105:
            counts['screened'] += 1
            yield key,f,record,o


def check(packed,city,key,b,first,o):
    original = next(row for row in packed.tile(key)[0] if row['id']==b['id'])
    assert original==b, b['id']
    verify(packed,city,key,b,first,o)
    before,after = (assess(packed,r,o,5) for r in (b,first))
    assert after.get('gapCm',0)<=before.get('gapCm',0)
    if before['status']=='candidate':
        print(b['id'],before,nearest(network,before['point']),after,flush=True)


def verify_clone(changes,destination):
    """Check every packed tile against the prediction and real access controls."""
    old,new = PackedCity(OUT),PackedCity(destination)
    assert old.keys==new.keys
    for key in old.keys:
        path = Path('tiles')/(key+'.rc')
        if key not in changes:
            assert (OUT/path).read_bytes()==(destination/path).read_bytes(), key
            continue
        before = {b['id']:b for b in old.tile(key)[0]}
        for ident,tri in changes[key].items():
            before[ident] = dict(before[ident],tri=tri)
        assert before=={b['id']:b for b in new.tile(key)[0]}, key

    buildings = registry('buildings').by_id
    ways,nodes = osm()
    changed = {ident for tile in changes.values() for ident in tile}
    for ident,feature,tag,value in (
            ('b741297','w4554128','tunnel','building_passage'),
            ('b742171','w27088343','barrier','retaining_wall'),
            ('bw8041360','w189661374','access','delivery'),
            ('b743217','n7230539526','amenity','parking_entrance')):
        item = (nodes if feature.startswith('n') else ways).by_id[feature]
        assert item.get(tag)==value and item.g.intersects(buildings[ident].g)
        assert ident not in changed
    for key,b,o in new.buildings(['29_-4','20_0']):
        if b['id'] in ('b880510','b877865'):
            assert b['id'] not in changed
            print(key,b['id'],assess(new,b,o,5))


if __name__=='__main__':
    network = routes(OUT)
    changes = replay(candidates,check)
    borders,differences = PackedCity(OUT).seams(changes)
    print(borders,'borders',differences)
    assert not differences
    Path(sys.argv[1]).write_text(json.dumps(changes))
    clone(changes,Path(sys.argv[2]))
    verify_clone(changes,Path(sys.argv[2]))
