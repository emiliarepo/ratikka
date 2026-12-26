"""Find every fault that a player would meet in a built city, and compare two cities.

    PYTHONPATH=. python -m qa.world STAGE/city --against LIVE/city
    PYTHONPATH=. python -m qa.world STAGE/city --against LIVE/city --cells -2_-2 5_-8     # under a minute
    PYTHONPATH=. python -m qa.world STAGE/city --json new.json                             # keep it, then --against new.json

`--strict` ends with 1 when something of the map lies on the tracks of a tram, a train or the Metro,
when players would meet more of any severe kind than in the other city, or when the end of a bridge closed that is
open there.
See docs/world-check.md for what each check does and what it leaves out.
"""
import argparse
import hashlib
import json
import os
from pathlib import Path
import sys
import time

from . import report

OSM = Path(__file__).resolve().parents[2]/'.local/sources/extent/osm/features.jsonl'
LINES = '12,13,11,2,3,5,7,9,1,1T,5T,4,10,6,8,15'


def say(city, what, start):
    print(f'{city}: {what}, {time.monotonic()-start:.0f} s', file=sys.stderr, flush=True)


def stamp(city):
    """Changes with every file that is written. A release list may be written later than the tiles."""
    times = sorted((p.as_posix(), p.stat().st_mtime_ns) for p in city.rglob('*') if p.is_file())
    return hashlib.sha256(json.dumps(times).encode()).hexdigest()


def measure(city, args, cells):
    """Findings of a city, or of an earlier report."""
    if city.suffix == '.json':
        data = json.loads(city.read_text())
        return data['findings'], data['totals'], {tuple(c) for c in data['cells']}, report.Players(data['points'])
    start, first = time.monotonic(), stamp(city)
    known = {tuple(map(int, k.split('_'))) for k in json.loads((city/'city.json').read_bytes())['cells']}
    from . import probe
    found, totals = [], {}
    if set(report.GROUPS[:2]) & set(args.groups):
        found, totals = probe.scan(city, args.map, cells, args.workers)
        say(city, 'walked, driven and measured the room of vehicles', start)
    if set(report.GROUPS[2:]) & set(args.groups):
        from . import land
        more, about = land.scan(city, args.map, cells, args.workers)
        found, totals = found+more, {**totals, **about}
        say(city, 'measured heights, structure and shapes', start)
    found = [r for r in found if r['group'] in args.groups]
    if stamp(city) != first:
        sys.exit(f'{city} changed while it was measured. Measure it again.')
    release = city.resolve().parent/'release.json'
    if release.exists():
        totals['release'] = hashlib.sha256(release.read_bytes()).hexdigest()
    totals['seconds'] = round(time.monotonic()-start)
    return found, totals, known if cells is None else known & cells, report.Players.of(city)


def inside(rows, cells):
    return [r for r in rows if (int(r['x']//192), int(r['z']//192)) in cells]


def main():
    ap = argparse.ArgumentParser(prog='qa.world', description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    ap.add_argument('city', type=Path)
    ap.add_argument('--against', type=Path, help='another city, or the report of one')
    ap.add_argument('--cells', nargs='+', help='only these tiles, as -2_-2')
    ap.add_argument('--map', type=Path, default=OSM, help='mapped ways, features.jsonl of the source cache')
    ap.add_argument('--groups', nargs='+', choices=report.GROUPS, default=report.GROUPS, metavar='GROUP', help=', '.join(report.GROUPS))
    ap.add_argument('--workers', type=int, default=3)
    ap.add_argument('--json', type=Path)
    ap.add_argument('--top', type=int, default=15)
    ap.add_argument('--strict', action='store_true')
    # Tile names start with a minus sign, which argparse takes for an option.
    argv = [' '+a if a[:1] == '-' and a[1:2].isdigit() else a for a in sys.argv[1:]]
    args = ap.parse_args(argv)
    if args.map.exists():
        # The compiler reads these when it is first imported. Its survey lies beside the map.
        os.environ.setdefault('RATIKKA_LINES', LINES)
        os.environ.setdefault('RATIKKA_GEODATA', str(args.map.resolve().parents[1]))
    else:
        print('No map of ways, so only doors and the room of vehicles are measured.', file=sys.stderr)
        args.groups = [g for g in args.groups if g in report.GROUPS[:2]]
    cells = {tuple(map(int, c.split('_'))) for c in args.cells} if args.cells else None
    new, totals, area, players = measure(args.city, args, cells)
    # Lines and stops of the city under test decide what players see, for both.
    new = report.rank(new, players)
    if args.json:
        args.json.write_text(json.dumps(dict(version=2, cells=sorted(area), points=players.points, totals=totals, findings=new))+'\n')
    print(json.dumps(totals))
    covered = report.covered(new)

    def on_the_tracks():
        print(f'\nON THE TRACKS: {len(covered)}')
        for r in covered:
            print(report.described(r))
    if not args.against:
        report.show(new, top=args.top)
        on_the_tracks()
        return int(args.strict and bool(covered))
    old, before, other, known = measure(args.against, args, cells)
    print(json.dumps(before))
    # An older report did not look at the ends of bridges.
    looked = 'ends of bridges' in totals and 'ends of bridges' in before
    closed = report.shut(new, old, other) if looked else []
    old = report.rank(inside(old, area), players)
    new, added = report.parts(new, known, other)
    print('\nPLACES THAT ARE IN BOTH CITIES')
    report.show(new, old, ('new', 'old'), args.top)
    print('\nONLY ALONG NEW LINES')
    report.show(added, top=0)
    print('In the way of a vehicle, at a door or in the way out:')
    for r in report.blocking(added):
        print(report.described(r))
    grown = report.worse(new, old)
    if grown:
        print('\nSevere kinds that grew:', ', '.join(f'{k} ({a} to {b})' for k, (a, b) in sorted(grown.items())))
    if looked:
        print(f'\nENDS OF BRIDGES THAT CLOSED: {len(closed)}')
        for r in closed:
            print(report.described(r))
    elif 'ends of bridges' in totals:
        print('\nThe other report has no ends of bridges. Measure that city again to compare them.')
    on_the_tracks()
    return int(bool(args.strict and (covered or grown or closed)))


if __name__ == '__main__':
    sys.exit(main())
