"""Find and replay fallback trackbed spill over mapped grass verges."""
from base64 import b64decode, b64encode
from collections import Counter
import gzip
import json
from types import SimpleNamespace

import numpy as np
from rasterio.transform import Affine
import shapely as sh

from compiler.geo import Feature, Layer, OUT, ROOT, T, osm, registry
from compiler.layout import City, GRASS, TRAM, municipal
from compiler.railcross import resolve
from compiler.space import Space, burned


def _platform(p):
    a=np.asarray(p['points'])
    n=np.column_stack((-a[:,4],a[:,3]))*p['side']
    inner=a[:,[0,2]]+n*1.35
    outer=inner+n*p['width']
    return Feature(p['code'],sh.Polygon(np.vstack([inner,outer[::-1]])).buffer(0),p)


def survey():
    with gzip.open(OUT/'paths.rc') as stream:
        paths=json.load(stream)
    routes=paths['routes']
    lines=[sh.LineString(np.array(r['points'])[:,[0,2]]) for r in routes.values()]
    streets=registry('streets')
    for f in streets:
        f.p['material']=municipal(f)
    city=SimpleNamespace(streets=streets,ways=osm()[0],tracks=City.collect_tracks(SimpleNamespace(routes=[])),
                         mainline=sh.MultiLineString(lines),counts={},land=SimpleNamespace(obsolete=set()),
                         platforms=Layer(map(_platform,paths['platforms'])),issue=lambda *_:None)
    resolve(city)
    space=Space.__new__(Space)
    space.city=city
    current=space.make_beds()
    changes=[]
    for track in city.tracks:
        if track.get('bridge') or track.get('tunnel') or track.get('operating'):
            continue
        if not city.grass_beds.touches(track.g,1.47):
            continue
        shape=track.g.simplify(.035).buffer(1.47,quad_segs=3)
        old=shape.difference(city.grass_beds.union(shape))
        spill=old.difference(current.union(old))
        if spill.area>.001:
            changes.append(Feature(track.id,spill,{}))
    return Layer(changes)


def replay(changes,out):
    out.mkdir(parents=True,exist_ok=True)
    total=Counter()
    files=[]
    for path in sorted((OUT/'tiles').glob('*.rc')):
        i,k=map(int,path.stem.split('_'))
        x,z=i*T,k*T
        changed=changes.near(sh.box(x-1,z-1,x+T+1,z+T+1))
        if not changed:
            continue
        tile=json.loads(gzip.decompress(path.read_bytes()))
        f=tile['factor']
        transform=Affine.translation(x-1/f,z-1/f) @ Affine.scale(1/f)
        ground=np.frombuffer(b64decode(tile['ground']),dtype='uint8').reshape((T*f+2,)*2).copy()
        mask=burned([(s.g,1) for s in changed],ground.shape,transform).astype(bool)
        fix=mask & (ground==TRAM)
        if not fix.any():
            continue
        total.update({str(f):int(fix[1:-1,1:-1].sum())})
        ground[fix]=GRASS
        tile['ground']=b64encode(ground.tobytes()).decode()
        tile.pop('edges',None)
        (out/path.name).write_bytes(gzip.compress(json.dumps(tile).encode(),mtime=0))
        files.append(path.name)
        print(path.stem, int(fix.sum()),'including halo, ways',sorted(s.id for s in changed))
    (out/'active.json').write_text(json.dumps(files)+'\n')
    return dict(total)


def main():
    changes=survey()
    area=sh.union_all([f.g for f in changes]).area
    print(len(changes),'affected rail ways,',round(area,2),'square metres before rasterisation')
    print('Interior texels by resolution',replay(changes,ROOT/'.local/rail-verges'))


if __name__=='__main__':
    main()
