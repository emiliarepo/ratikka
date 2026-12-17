"""Audit Tapiola entrance candidates against a read-only compiled city.

Street occupancy is not an elevated floor test. The additional shell
test reports visible extruded building volumes, without claiming their
heights are accurate or inferring a pedestrian level from the terrain.
"""
import argparse
import gzip
import json
import math
from pathlib import Path

from shapely import Point, Polygon

from qa.packed_lanes import City

POINTS = {'A': (-7944.514, -593.331), 'B': (-7954.182, -584.29),
          'G': (-7837.517, -546.073), 'H': (-7841.472, -554.564)}
SAMMON_PATH = [(-7956.243, -583.706), POINTS['B'], (-7952.121, -584.875),
               (-7948.629, -583.148), (-7942.669, -584.646)]


def buildings(root):
    manifest = json.loads((root / 'city.json').read_text())
    cell = manifest['tileSize']
    keys = {(math.floor(x/cell), math.floor(z/cell)) for x,z in POINTS.values()}
    for i,k in sorted(keys):
        raw = json.loads(gzip.decompress((root / 'tiles' / f'{i}_{k}.rc').read_bytes()))
        for b in raw.get('buildings', []):
            for shell in b['rings']:
                yield b, Polygon(shell[0], shell[1:])


def audit(root, study_y):
    city = City(lambda name: (root / name).read_bytes())
    shells = list(buildings(root))
    results = {}
    for letter, (x,z) in POINTS.items():
        p = Point(x,z)
        touching = {b['id']: {'base': b['base'],'top': b['top'],'mesh': bool(b['mesh'])}
                    for b, polygon in shells if polygon.intersects(p.buffer(.32))}
        results[letter] = {'x':x, 'z':z, 'ground':city.at(x,z), 'shells':touching}
    path=[]
    for a,b in zip(SAMMON_PATH,SAMMON_PATH[1:]):
        n=math.ceil(math.dist(a,b)/.25)
        path.extend((a[0]+(b[0]-a[0])*i/n,a[1]+(b[1]-a[1])*i/n) for i in range(n))
    path.append(SAMMON_PATH[-1])
    on_grade=[city.at(x,z) for x,z in path]
    hits=sum(any(shape.intersects(Point(x,z).buffer(.32)) and
                 b['base']<study_y+1.79 and b['top']>study_y for b,shape in shells) for x,z in path)
    return {'entrances':results,'sammonSamples':len(path),
            'sammonGroundBlocked':sum(t is not None and t[2] for t in on_grade),
            'sammonStudyN2000':study_y,'sammonBodyShellIntersections':hits,
            'releaseB':False,'releaseA':False}


if __name__ == '__main__':
    parser=argparse.ArgumentParser(description=__doc__)
    parser.add_argument('city',type=Path)
    parser.add_argument('--study-y',type=float,required=True,help='Candidate floor to test, not a threshold claim')
    args=parser.parse_args()
    print(json.dumps(audit(args.city,args.study_y),indent=2,ensure_ascii=False))
