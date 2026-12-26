"""Measure road slabs against Helsinki class 17 returns inside their packed outlines.

Run with a city folder containing paths.rc. With --before CITY, also report just
the slabs whose height profiles changed between the two runs.
"""
import argparse
import gzip
import json
from pathlib import Path
import sys

import numpy as np
import shapely as sh

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))

from compiler.bridge_scan import survey
from compiler.crossings import grade


def errors(city, scan):
    decks = json.loads(gzip.decompress((city/'paths.rc').read_bytes()))['crossings']
    for d in decks:
        if d.get('source') != 'road' or not d.get('outline'):
            continue
        points = scan.inside(sh.Polygon(d['outline']))
        if len(points) < 4:
            continue
        delta = points[:, 2]-grade(np.asarray(d['axis']), points[:, :2])
        yield d['way'], (d['axis'], float(np.median(delta)))


def report(label, rows):
    count = len(rows)
    close = sum(abs(v) <= .5 for v in rows)
    print(f'{label}: {close} of {count} within 0.5 m' + (f' ({close/count:.1%})' if count else ''))


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('city', type=Path)
    parser.add_argument('--before', type=Path)
    args = parser.parse_args()
    scan = survey()
    new = dict(errors(args.city, scan))
    if not new:
        raise SystemExit('No road slabs overlap the survey')
    report('Surveyed', [err for _, err in new.values()])
    if args.before:
        old = dict(errors(args.before, scan))
        changed = sorted(k for k in old.keys() & new.keys() if old[k][0] != new[k][0])
        report('Changed, before', [old[k][1] for k in changed])
        report('Changed, after', [new[k][1] for k in changed])
        for k in changed:
            if abs(new[k][1]) > .5:
                print(f'{k}: scan minus deck {new[k][1]:+.2f} m, was {old[k][1]:+.2f} m')


if __name__ == '__main__':
    main()
