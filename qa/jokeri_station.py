"""Replay surveyed stair approaches, upper landings and the reverse walk."""
import argparse
import gzip
import hashlib
import json
from pathlib import Path
import subprocess

from jokeri_walk import wall_check


def cases(rows):
    # The north crossing ends outside the fitted lining. Turn inside the
    # last track edge and rejoin the platform at the mapped stair approach.
    for code, end, way, points in [
        ('H0744', 1, 'w84722929', [(-2955.5, -5429.477), (-2950.589, -5425.948),
                                  (-2935.706, -5415.083), (-2933.663, -5413.62)]),
        ('H0745', 0, 'w84722930', [(-2947.928, -5463.658), (-2943.659, -5460.732),
                                  (-2939.29, -5457.739), (-2946.2, -5445.5),
                                  (-2944.533, -5444.378), (-2940.979, -5441.932),
                                  (-2924.862, -5430.107), (-2922.824, -5428.7)])]:
        row = next(r for r in rows if r['code'] == code and r['end'] == end and not r['via'])
        ramp = row['points'][:-1]
        yield dict(key=row['key'], code=code, way=way, end=end, via=None, stairs=True,
                   points=ramp+[[x, 17 if i < len(points)-2 else 22.5, z]
                                for i, (x, z) in enumerate(points)])
    for row in rows:
        if row['code'] in ('E0764', 'E0765') and row['via'] and row['way'] == 'w98280230':
            yield row


def main():
    parser = argparse.ArgumentParser()
    parser.add_argument('links', type=Path)
    parser.add_argument('--city', type=Path, default=Path('web/city'))
    args = parser.parse_args()
    packed = (args.city/'paths.rc').read_bytes()
    hits = wall_check(json.loads(gzip.decompress(packed)))
    report = json.loads(args.links.read_text())
    if report['paths'] != hashlib.sha256(packed).hexdigest():
        raise ValueError('Wrong walking report')
    rows = list(cases(report['rows']))
    if {(r['code'], r['end']) for r in rows[2:]} != {
            (code, end) for code in ('E0764', 'E0765') for end in (0, 1)}:
        raise ValueError('Expected two flights and four Linnoitustie approaches')
    jobs = [path for r in rows for path in (r['points'], r['points'][::-1])]
    result = subprocess.run(['node', 'qa/jokeri_walk.mjs', args.city], check=True,
                            input=json.dumps(jobs).encode(), stdout=subprocess.PIPE)
    failures = []
    for i, (job, trials) in enumerate(zip(jobs, json.loads(result.stdout), strict=True)):
        if [t['hz'] for t in trials] != [15, 60]:
            raise ValueError('Missing walking rate')
        row = rows[i//2]
        row['reverse' if i%2 else 'forward'] = trials
        for t in trials:
            trace = t.pop('trace', [])
            if (not trace or hits(trace) or abs(trace[-1][1]-job[-1][1]) > .4
                    or i%2 and t['finish'] != 'platform'
                    or not i%2 and t['finish'] in ('platform', 'bridge')):
                failures.append((row['code'], i%2, t))
    print(json.dumps(dict(paths=hashlib.sha256(packed).hexdigest(), rows=rows)))
    if failures:
        raise SystemExit(str(failures))


if __name__ == '__main__':
    main()
