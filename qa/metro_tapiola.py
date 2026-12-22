"""Check the first-phase western metro options without packing Tapiola.

The dimensions below are evidence, not a survey or a playable station.
"""
import argparse
import csv
from collections import Counter
import hashlib
import json
from pathlib import Path
from zipfile import ZipFile

import numpy as np
from shapely import LineString, Point, Polygon
from shapely.ops import unary_union

from compiler.metro import CACHE, EDGE, ROOT, TRAIN, read_osm, require, rows, seconds
from compiler.metro_survey import terrain


TAPIOLA = dict(id='2000103', fi='Tapiola', sv='Hagalund',
               platforms=[559493968, 474426739],
               access=[[5002657888, 629358010], [4104748835, 629358010],
                       [6295234700, 673863645], [6901808975, 673863645]])
WAYS = [[207528201, 559436179, 207518504], [390061009, 390061011, 559401421]]
DOCK_LENGTH = 90
DEPTH = -30


def source(pbf):
    # Both M1 lines contain the tails outside Tapiola. The M2 relations
    # end at the platform stop nodes and omit the depot-working spur.
    spec = dict(stations=[TAPIOLA], tracks=[
        dict(relations=[2390282 if direction == 0 else 2390310], ways=ways)
        for direction, ways in enumerate(WAYS)
    ])
    return read_osm(pbf, spec)


def berth(ways, probe_terrain=True):
    footprint = unary_union([Polygon(ways[w]) for w in TAPIOLA['platforms']])
    middle = footprint.centroid
    track_edges, facts = [], []
    for direction, ids in enumerate(WAYS):
        axis = LineString([p for w in ids for p in ways[w].coords])
        centre_distance = axis.project(middle)
        offsets = np.linspace(-DOCK_LENGTH/2, DOCK_LENGTH/2, 91)
        raw = np.array([axis.interpolate(centre_distance+s).coords[0] for s in offsets])
        tangent, centre = np.polyfit(offsets, raw, 1)
        tangent /= np.linalg.norm(tangent)
        straight = centre + offsets[:, None]*tangent
        left = tangent[::-1]*[1, -1]
        edges = straight[[0, -1]] + EDGE*left
        track_edges.extend(edges)
        mapped = Polygon(ways[TAPIOLA['platforms'][direction]])
        end_errors = [mapped.distance(Point(x, z)) for x, z in edges]
        fact = dict(centre=centre.round(3).tolist(),
                    alignmentError=round(float(np.linalg.norm(raw-straight, axis=1).max()), 3),
                    oldPlatformEndErrors=np.round(end_errors, 3).tolist())
        if probe_terrain:
            cover = np.array([[terrain(*p) for p in raw+y*left] for y in (-1.6, 0, 1.6)])
            fact['minimumRoofCover'] = round(float(cover.min())-(DEPTH-TRAIN['floor']+TRAIN['height']), 3)
        facts.append(fact)
    deck = Polygon(track_edges)
    assert deck.is_valid
    widths = np.linalg.norm(np.array(track_edges[:2])-np.array(track_edges[2:][::-1]), axis=1)
    return dict(directions=facts, assumedPlatformLevel=DEPTH, platformLength=DOCK_LENGTH,
                candidateWidth=widths.round(3).tolist(),
                minimumWidth=round(deck.minimum_clearance, 3),
                exactWidthFromSource=False)


def access_events(feed, week):
    dates = {d.replace('-', ''):i for i,d in enumerate(week)}
    weekdays = ('monday', 'tuesday', 'wednesday', 'thursday', 'friday', 'saturday', 'sunday')
    service = {}
    for row in rows(feed, 'calendar'):
        service[row['service_id']] = {
            day for day, weekday in zip(sorted(dates), weekdays)
            if row['start_date'] <= day <= row['end_date'] and row[weekday] == '1'
        }
    for row in rows(feed, 'calendar_dates'):
        if row['date'] in dates:
            rule = service.setdefault(row['service_id'], set())
            (rule.add if row['exception_type'] == '1' else rule.discard)(row['date'])
    trips = {t['trip_id'].encode(): t for t in rows(feed, 'trips')
             if t['route_id'] in ('31M1', '31M2') and service[t['service_id']]}
    seen = set()
    with feed.open('stop_times.txt') as file:
        next(file)
        for line in file:
            tid = line.partition(b',')[0]
            trip = trips.get(tid)
            if trip is None:
                continue
            row = next(csv.reader([line.decode()]))
            if row[3] not in ('2211601', '2211602'):
                continue
            assert tid not in seen
            seen.add(tid)
            direction = int(trip['direction_id'])
            promote = tuple(row[6:8])
            profile = {('0', '0'): 'through', ('1', '0'): 'drop-off only',
                       ('0', '1'): 'pick-up only'}[promote]
            for date in service[trip['service_id']]:
                day = dates[date]*86400
                yield dict(id=week[dates[date]]+'/'+trip['trip_id'],
                           line=trip['route_id'][2:], direction=direction, access=profile,
                           arrive=day+seconds(row[1]), depart=day+seconds(row[2]))
    assert len(seen) == len(trips)


def access_profiles(feed,week):
    result = Counter()
    for event in access_events(feed,week):
        travel = ('east','west')[event['direction']]
        result[f"{event['line']} {travel} {event['access']}"]+=1
    return dict(sorted(result.items()))



def main():
    from datetime import date, timedelta
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('--pbf', type=Path, default=CACHE/'osm/Helsinki.osm.pbf')
    parser.add_argument('--gtfs', type=Path, default=CACHE/'hsl/hsl.zip')
    args = parser.parse_args()
    pin = json.loads((ROOT/'compiler/sources/metro/central.json').read_text())
    for name in ('pbf', 'gtfs'):
        with getattr(args, name).open('rb') as file:
            require(hashlib.file_digest(file, 'sha256').hexdigest() == pin[name], 'pinned '+name)
    _, _, ways = source(args.pbf)
    findings = berth(ways)
    start = date.fromisoformat(pin['week'])
    with ZipFile(args.gtfs) as feed:
        findings['services'] = access_profiles(feed, [(start+timedelta(days=i)).isoformat() for i in range(7)])
    print(json.dumps(findings, indent=2, ensure_ascii=False))


if __name__ == '__main__':
    main()
