"""Fail-closed identity check for a local eastern extension, not playable QA."""
from argparse import ArgumentParser
from bisect import bisect_left
import gzip
from hashlib import sha256
import json
import math
from pathlib import Path
import re

HERE = Path(__file__).resolve().parents[1]
BASE_SHA = 'ba06425b4070e213e52fc7480f7cab57cc8a4b04ee9acbc956ce9e8554435612'
# Directional calls from the pinned OSM/GTFS audit in metro-east-trunk.md.
# Itäkeskus west ordinarily uses the left-hand face, not the temporary
# third-track exception and not Kalasatama's right/right split.
EAST = (
    ('1000109', ('H0031', '1431601', 'left'), ('H0030', '1431602', 'left')),
    ('1000110', ('H0033', '1431603', 'left'), ('H0032', '1431604', 'left')),
    ('1000111', ('H0035', '1453601', 'right'), ('H0034', '1453602', 'left')),
)
STATIONS = ('2000103', '2000102', '2000101', '1000119', '1000118',
            *(f'100010{k}' for k in range(1,9)))
TIMES = ('arrivals','departures')
TOLERANCE = .003


def require(test, label):
    if not test:
        raise ValueError(label)


def exact(path, digest):
    require(bool(re.fullmatch(r'[0-9a-f]{64}', digest)), 'Expected a reviewed SHA-256')
    raw = path.read_bytes()
    require(sha256(raw).hexdigest() == digest, f'Unreviewed rail archive: {path.name}')
    return json.loads(gzip.decompress(raw))


def railway(old, new, first, last, offset):
    samples = new['points']
    axis = [p[0] for p in samples]
    require(axis[0] == 0 and all(b>a for a,b in zip(axis,axis[1:])), 'Invalid new rail axis')
    compared = worst = 0
    for p in old['points']:
        if not first <= p[0] <= last:
            continue
        s = p[0] + offset
        i = bisect_left(axis,s)
        require(0 < i < len(samples), 'Short rail coverage on the established passenger section')
        a,b = samples[i-1:i+1]
        q = (s-a[0])/(b[0]-a[0])
        x = [u+(v-u)*q for u,v in zip(a[1:],b[1:],strict=True)]
        drift = math.dist(p[1:],x)
        require(drift <= TOLERANCE, f'Shared rail swept axis moved at {s:.2f}m: {drift:.4f}m')
        compared += 1
        worst = max(worst,drift)
    require(compared > 100, 'Not enough shared rail samples')
    return {'samples': compared, 'offset': offset, 'max_xyz_delta': worst}


def partition(stops, west, added):
    return (stops[-13:],stops[:added]) if west else (stops[:13],stops[13:])


def share(old, new, count):
    require(count in (14,15,16), 'Select an explicit east rehearsal boundary')
    rows = EAST[:count-13]
    require(tuple(s['id'] for s in old['stations']) == STATIONS, 'Unsupported predecessor')
    require(tuple(s['id'] for s in new['stations']) == STATIONS+tuple(s[0] for s in rows),
            'Wrong eastern station order or count')
    require(old['stations'] == new['stations'][:13], 'Changed an accepted platform, street anchor or landing')
    require(new['train'] == old['train'] and new['week'] == old['week'] == '2026-12-14',
            'Changed fleet or service week')
    require(new.get('tapiolaPocket') == old.get('tapiolaPocket'),
            'Changed the previously verified Tapiola turnback geometry')
    require([d['id'] for d in new['directions']] == [0,1], 'Wrong direction identities')
    reports = []
    for k,(a,b) in enumerate(zip(old['directions'],new['directions'],strict=True)):
        expect = rows[::-1] if k else rows
        require(len(b['stops']) == count, 'Wrong directional call count')
        shared, added = partition(b['stops'],k,len(rows))
        require([(v['station'],v['code'],str(v['stopId']),v['side']) for v in added] ==
                [(row[0],*row[1+k]) for row in expect], 'Wrong eastern stop or boarded platform side')
        offset = shared[0]['s']-a['stops'][0]['s']
        # The eastbound start stays at the same western approach. Westbound
        # gets a positive prefix from the new platform(s).
        require(offset > 0 if k else abs(offset)<=TOLERANCE, 'Wrong appended route distance origin')
        for p,q in zip(a['stops'],shared,strict=True):
            require(dict(q,s=p['s']) == p and abs(q['s']-p['s']-offset) <= TOLERANCE,
                    'Shared call or distance changed: '+p['station'])
        require(all(v['s']>u['s'] for u,v in zip(b['stops'],b['stops'][1:])),
                'Non-physical station ordering')
        require(len(a['trips']) == len(b['trips']) == 1919, 'Changed shared weekly duties')
        for p,q in zip(a['trips'],b['trips'],strict=True):
            same = True
            for key in TIMES:
                times = q[key]
                require(len(times) == count and all(v>u for u,v in zip(times,times[1:])),
                        'Missing or out-of-order timetable values')
                require(partition(times,k,len(rows))[0] == p[key],
                        'Shared timetable changed: '+str(p['id']))
            for key,value in p.items():
                if key not in TIMES and q.get(key) != value:
                    same = False
            require(same,'Shared line identity, destination or access changed: '+str(p['id']))
        first,last=a['stops'][0]['s'],a['stops'][-1]['s']
        reports.append({'direction': k, **railway(a,b,first,last,offset)})
    return reports


def main():
    parser = ArgumentParser(description=__doc__)
    parser.add_argument('base', type=Path)
    parser.add_argument('candidate', type=Path)
    parser.add_argument('--candidate-sha256', required=True)
    parser.add_argument('--stations', required=True, choices=(14,15,16), type=int)
    args = parser.parse_args()
    require(not (HERE/'deploy/city.sha256').exists(), 'Do not run this local audit against a pinned release')
    a = exact(args.base, BASE_SHA)
    b = exact(args.candidate, args.candidate_sha256)
    print(json.dumps({'scope':'shared-rail-identity-only', 'playable':False, 'public':False,
                      'stations':args.stations, 'sha256':args.candidate_sha256,
                      'shared_rails': share(a,b,args.stations)}))


if __name__ == '__main__':
    main()
