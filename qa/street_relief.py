"""Measure short crests and dips on the packed traffic and pedestrian paths."""
import argparse
import gzip
import json
from pathlib import Path

import numpy as np
from shapely import LineString

from compiler.geo import T, points_at
from qa.perustus import PackedCity


def extrema(heights, threshold=15):
    """Report one peak per excursion, at least threshold cm above or below BOTH sides."""
    h = np.asarray(heights, dtype=float)
    a, b = h[4:-4] - h[:-8], h[4:-4] - h[8:]
    relief = np.where(a*b > 0, np.sign(a)*np.minimum(abs(a), abs(b)), 0.)
    for sign in (-1, 1):
        above = np.flatnonzero(relief*sign >= threshold)
        if len(above):
            for group in np.split(above, np.flatnonzero(np.diff(above) > 1)+1):
                k = group[np.argmax(relief[group]*sign)]
                yield int(k)+4, round(float(relief[k]), 2)


def audit(path, centre=None, radius=450):
    city = PackedCity(path)
    findings = []
    missing = sampled = 0
    for cell in city.keys:
        i, k = map(int, cell.split('_'))
        if centre is not None and np.linalg.norm((np.array([i,k])+.5)*T-centre) > radius+T:
            continue
        with gzip.open(path/'tiles'/f'{cell}.rc') as src:
            tile = json.load(src)
        for layer in ('roads','paths'):
            for key, vertices in tile[layer]:
                if len(vertices) < 2:
                    continue
                line = LineString([(x,z) for x,_,z in vertices])
                xy = points_at(line, np.arange(0, line.length+.000001))
                if len(xy) < 9:
                    continue
                keep = np.ones(len(xy),dtype=bool) if centre is None else np.linalg.norm(xy-centre,axis=1)<=radius
                if not keep.any():
                    continue
                h, material = city.sample(xy)
                missing += int(np.count_nonzero(~np.isfinite(h)&keep))
                sampled += int(keep.sum())
                for index, height in extrema(h):
                    if keep[index]:
                        findings.append(dict(tile=cell, layer=layer, id=key, xz=xy[index].round(2).tolist(),
                                             relief_cm=height, material=city.materials[material[index]]))
    return dict(samples=sampled, missing=missing,
                candidates=sorted(findings,key=lambda row:-abs(row['relief_cm'])))


if __name__ == '__main__':
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('city',type=Path)
    parser.add_argument('--centre',nargs=2,type=float,metavar=('X','Z'))
    parser.add_argument('--radius',type=float,default=450)
    args = parser.parse_args()
    report = audit(args.city,args.centre,args.radius)
    print(json.dumps(report,indent=2))
    raise SystemExit(2 if report['missing'] else 0)
