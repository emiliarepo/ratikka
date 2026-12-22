"""Fetch a week of long-distance trains near Helsinki from Fintraffic's open data.

    python -m compiler.sources.rails.long_distance OUTPUT [--week 2026-12-14] [--raw FOLDER]

OUTPUT is one JSON file with the times, tracks and carriages of each train. Raw answers stay outside Git.
Source: Fintraffic / digitraffic.fi, CC BY 4.0.
"""
import argparse
from collections import Counter
from datetime import date, datetime, timedelta
import gzip
from hashlib import sha256
import json
from pathlib import Path
from urllib.request import Request, urlopen
from zoneinfo import ZoneInfo

SERVICE = 'https://rata.digitraffic.fi/api/v1'
HELSINKI = ZoneInfo('Europe/Helsinki')
STATIONS = ('HKI', 'PSL', 'TKL', 'LPV')
# InterCity, Pendolino and night train. The rest are museum trains.
KINDS = ('IC', 'S', 'PYO')
# As in the commuter timetable, a train soon after midnight belongs to the day before.
MORNING = 3*3600


def get(raw, name):
    """Read one answer, and keep it for the next time."""
    path = raw/(name.replace('/', '-')+'.json')
    if not path.exists():
        request = Request(f'{SERVICE}/{name}', headers={'Accept-Encoding': 'gzip'})
        with urlopen(request, timeout=120) as answer:
            body = answer.read()
            if answer.headers.get('Content-Encoding') == 'gzip':
                body = gzip.decompress(body)
        json.loads(body)
        path.parent.mkdir(parents=True, exist_ok=True)
        path.write_bytes(body)
    return json.loads(path.read_bytes())


def carriages(section):
    """The vehicles of a train from the front to the rear, and the length of each in metres."""
    wagons = [(w['wagonType'], w['length']/100) for w in section['wagons']]
    if wagons[0][0].startswith('Sm'):
        return wagons
    # The data lists the locomotives first, also when they push. Then the train starts with its driving trailer.
    engines = [e['locomotiveType'] for e in section['locomotives']]
    spare = (section['totalLength']-sum(length for _, length in wagons))/len(engines)
    engines = [(kind, round(spare, 2)) for kind in engines]
    return wagons+engines if wagons[0][0] == 'Edo' else engines+wagons


def trains(days, compositions, week):
    """The trains of a week that call at Helsinki, by their service date there."""
    made = {(t['departureDate'], t['trainNumber']): t['journeySections'] for t in compositions}
    out, lengths, left = [], {}, Counter()
    for train in days:
        if train['trainCategory'] != 'Long-distance' or train['cancelled']:
            continue
        calls = {}
        for row in train['timeTableRows']:
            if row['stationShortCode'] in STATIONS and row['trainStopping'] and not row['cancelled']:
                call = calls.setdefault(row['stationShortCode'], dict(track=row['commercialTrack']))
                call[row['type'].lower()] = datetime.fromisoformat(row['scheduledTime'])
        sections = [s for s in made.get((train['departureDate'], train['trainNumber']), ())
                    if 'HKI' in (s['beginTimeTableRow']['stationShortCode'], s['endTimeTableRow']['stationShortCode'])]
        if train['trainType'] not in KINDS or 'HKI' not in calls or 'PSL' not in calls or not sections:
            left[train['trainType']] += 'HKI' in calls
            continue
        inbound = 'arrival' in calls['HKI']
        at = calls['HKI']['arrival' if inbound else 'departure'].astimezone(HELSINKI)
        day = (at-timedelta(seconds=MORNING)).date()
        if not week <= day < week+timedelta(days=7):
            continue
        midnight = datetime(day.year, day.month, day.day, tzinfo=HELSINKI)
        vehicles = carriages(sections[-1 if inbound else 0])
        lengths.update(vehicles)
        rows = train['timeTableRows']
        out.append(dict(
            date=day.isoformat(), number=train['trainNumber'], kind=train['trainType'], inbound=inbound,
            town=rows[0 if inbound else -1]['stationShortCode'], cars=' '.join(kind for kind, _ in vehicles),
            length=round(sum(length for _, length in vehicles), 1),
            calls={code: dict(track=int(call['track']), **{
                kind: round((call[kind].astimezone(HELSINKI)-midnight).total_seconds())
                for kind in ('arrival', 'departure') if kind in call}) for code, call in calls.items()}))
    return sorted(out, key=lambda t: (t['date'], t['number'])), lengths, left


def main():
    parser = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    parser.add_argument('output', type=Path)
    parser.add_argument('--week', type=date.fromisoformat, default=date(2026, 12, 14))
    parser.add_argument('--raw', type=Path, default=Path('.local/sources/rails/digitraffic'))
    args = parser.parse_args()
    # A night train can start the evening before.
    dates = [args.week+timedelta(days=i) for i in range(-1, 7)]
    rows, lengths, left = trains(*([t for day in dates for t in get(args.raw, f'{name}/{day}')]
                                   for name in ('trains', 'compositions')), args.week)
    args.output.parent.mkdir(parents=True, exist_ok=True)
    args.output.write_text(json.dumps(dict(week=args.week.isoformat(), trains=rows), ensure_ascii=False, indent=0)+'\n')
    print(len(rows), 'trains,', dict(left), 'left out,', sha256(args.output.read_bytes()).hexdigest())
    print({kind: lengths[kind] for kind in sorted(lengths)})


if __name__ == '__main__':
    main()
