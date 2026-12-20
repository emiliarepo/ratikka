"""Replay both wall surveys on both packed terrains at full precision.

python -m qa.support_delta OLD_CITY OLD_REPORT NEW_CITY NEW_REPORT

Before and after select the wall geometry. Ground, maximum gap and missing
sample arrays always use [old terrain, new terrain]. Negative gaps are buried.
Distances are from the new maximum to the nearest eligible old horizontal
edge, first with the survey slope cutoff, then without it.
"""
import argparse
import json
from pathlib import Path

import numpy as np
import shapely as sh

from compiler.perustus import trace
from .city_quality import compare, signature
from .perustus import PackedCity, bottom


def load(path, report):
    city = PackedCity(path)
    if signature(path,sorted(city.keys)) != report['geometrySHA256']:
        raise ValueError(f'City does not match report: {path}')
    return city


def feet(building, origin, **options):
    edges, base = bottom(building,origin,rendered=True,**options)
    take = np.linalg.norm(edges[:,1]-edges[:,0],axis=1) > .10
    return edges[take],base[take]


def replay(shell, cities, side):
    edges, base = feet(*shell)
    if not len(edges):
        return None
    points, owners = trace(edges)
    grades = np.array([city.sample(points)[0] for city in cities])
    gaps = base[owners]-grades
    if not np.isfinite(gaps[side]).any():
        return None
    # Reconstruct the maximum before rounding. Report coordinates alone can
    # land on the other side of a triangle or tile boundary.
    i = np.nanargmax(gaps[side])

    def cm(value):
        return round(float(value),2) if np.isfinite(value) else None

    return dict(point=points[i].tolist(), footCm=cm(base[owners[i]]),
                groundCm=[cm(g[i]) for g in grades],
                maxGapCm=[cm(np.nanmax(g)) if np.isfinite(g).any() else None for g in gaps],
                samples=len(points), missing=[int(np.isnan(g).sum()) for g in grades])


def distance(edges, point):
    if len(edges):
        return round(float(sh.distance(sh.linestrings(edges),sh.Point(point)).min())*100,3)


def investigate(cities, reports):
    keys = set(compare(*reports)['newOrWorseGaps'])
    findings = {r['id']:r for r in reports[1]['foundations']['findings']}
    previous = {r['id']:r for r in reports[0]['foundations']['findings']}
    tiles = {findings[k]['tile'] for k in keys}
    shells = []
    for city in cities:
        selected = {b['id']:(b,o) for _,b,o in city.buildings(sorted(city.cells & tiles))
                    if b['id'] in keys}
        # A changed shell can also change the tile owning its centre.
        missing = keys-selected.keys()
        if missing:
            for _,b,o in city.buildings(sorted(city.cells-tiles)):
                if b['id'] in missing:
                    selected[b['id']] = b,o
                    missing.remove(b['id'])
                    if not missing:
                        break
        if missing:
            raise ValueError(f'Missing buildings: {sorted(missing)}')
        shells.append(selected)

    rows = []
    for key in sorted(keys):
        left,right = [s[key] for s in shells]
        before = replay(left,cities,0)
        after = replay(right,cities,1)
        if key in previous and 'gapCm' in previous[key]:
            if not before or before['maxGapCm'][0]!=previous[key]['gapCm']:
                raise ValueError(f'Cannot reproduce baseline {key}')
        if not after or after['maxGapCm'][1]!=findings[key]['gapCm']:
            raise ValueError(f'Cannot reproduce candidate {key}')
        point = after['point']
        rows.append(dict(id=key,tile=findings[key]['tile'],address=findings[key].get('address'),
                         before=before,after=after,
                         oldAuditedFootDistanceCm=distance(feet(*left)[0],point),
                         oldFootIncludingTiltDistanceCm=distance(feet(*left,max_normal_y=1)[0],point)))
    return rows


if __name__=='__main__':
    parser = argparse.ArgumentParser(description=__doc__)
    for side in ('old','new'):
        parser.add_argument(side+'_city',type=Path)
        parser.add_argument(side+'_report',type=Path)
    args = parser.parse_args()
    reports = [json.loads(p.read_bytes()) for p in (args.old_report,args.new_report)]
    cities = [load(p,r) for p,r in zip((args.old_city,args.new_city),reports)]
    print(json.dumps(investigate(cities,reports),indent=2,allow_nan=False))
