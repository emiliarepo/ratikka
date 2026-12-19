"""Directed Metro service, including trains that change line between directions."""
from io import BytesIO
import os
from pathlib import Path
from zipfile import ZipFile

import pytest

from compiler.metro import CACHE, compile_patterns
from qa.metro_patterns import pinned_patterns


def test_active_dates_and_ordered_platforms():
    with ZipFile(BytesIO(), 'w') as feed:
        feed.writestr('calendar.txt',
                      'service_id,monday,tuesday,wednesday,thursday,friday,saturday,sunday,start_date,end_date\n'
                      'a,1,1,0,0,0,0,0,20261214,20261220\n')
        feed.writestr('calendar_dates.txt', 'service_id,date,exception_type\na,20261214,2\na,20261220,1\n')
        feed.writestr('translations.txt', 'field_name,field_value,translation,language\n'
                      'stop_name,A,Å,sv\nstop_name,B,B,sv\ntrip_headsign,B,B,sv\n')
        feed.writestr('stops.txt', 'stop_id,parent_station,stop_name,stop_code,vehicle_type\n'
                      '1,X,A,A1,1\n2,Y,B,B2,1\n3,X,A,A3,1\n')
        feed.writestr('routes.txt', 'route_id,route_short_name,route_type\n31M1,M1,1\n31M2,M2,1\n')
        feed.writestr('trips.txt', 'trip_id,route_id,service_id,direction_id,trip_headsign\n'
                      't 1,31M1,a,0,B\nt2,31M2,a,0,B\nt3,31M1,a,0,B\nt4,31M1,inactive,0,B\n')
        feed.writestr('stop_times.txt',
                      'trip_id,arrival_time,departure_time,stop_id,stop_sequence,stop_headsign,pickup_type,drop_off_type,x\n'
                      + ''.join(f'{tid},24:05:00,24:05:00,2,10,,1,0,0\n'
                                f'{tid},24:00:00,24:01:00,{stop},2,,0,1,0\n'
                                for tid, stop in [('t 1', 1), ('t2', 1), ('t3', 3)]))
        patterns = compile_patterns(feed, '2026-12-14')
    assert set(patterns) == {('1', '2'), ('3', '2')}
    pattern = patterns['1', '2']
    assert pattern['calls'][0] == dict(station='X', stopId='1', code='A1', fi='A', sv='Å')
    assert [(r['date'], r['id'], r['line']) for r in pattern['runs']] == [
        ('2026-12-15', 't 1', 'M1'), ('2026-12-15', 't2', 'M2'),
        ('2026-12-20', 't 1', 'M1'), ('2026-12-20', 't2', 'M2')]
    assert pattern['runs'][0]['arrivals'] == [86400, 86700]
    assert pattern['runs'][0]['departures'] == [86460, 86700]


def test_pinned_service():
    path = Path(os.environ.get('HSL_ZIP', CACHE/'hsl/hsl.zip'))
    if 'HSL_ZIP' not in os.environ and not path.exists():
        pytest.skip('Set HSL_ZIP to the pinned hsl.zip')
    patterns = pinned_patterns(path)
    west = 'Kivenlahti Espoonlahti Soukka Kaitaa Finnoo Matinkylä Niittykumpu Urheilupuisto'.split()
    trunk = ['Tapiola', 'Aalto-yliopisto', 'Keilaniemi', 'Koivusaari', 'Lauttasaari', 'Ruoholahti',
             'Kamppi', 'Rautatientori', 'Helsingin yliopisto', 'Hakaniemi', 'Sörnäinen', 'Kalasatama',
             'Kulosaari', 'Herttoniemi', 'Siilitie', 'Itäkeskus']
    mellunmaki = ['Myllypuro', 'Kontula', 'Mellunmäki']
    vuosaari = ['Puotila', 'Rastila', 'Vuosaari']
    assert len(patterns) == 6
    for direction in (0, 1):
        ordered = slice(None, None, -1 if direction else 1)
        routes = [p for p in patterns.values() if p['direction'] == direction]
        assert len(routes) == 3
        platforms = set.intersection(*({c['stopId'] for c in p['calls']} for p in routes))
        assert len(platforms) == 16
        for names, lines, counts in [
            (west + trunk + vuosaari, ('M1', 'M1'), (976, 956)),
            (trunk + mellunmaki, ('M2', 'M2'), (876, 876)),
            (west + trunk + mellunmaki, ('M2', 'M1'), (67, 87)),
        ]:
            names = names[ordered]
            pattern, = [p for p in routes if [c['fi'] for c in p['calls']] == names]
            assert [c['fi'] for c in pattern['calls'] if c['stopId'] in platforms] == trunk[ordered]
            runs = pattern['runs']
            assert len(runs) == counts[direction]
            assert {(r['line'], r['fi']) for r in runs} == {(lines[direction], names[-1])}
            for run in runs:
                assert len(run['arrivals']) == len(run['departures']) == len(names)
                assert all(a <= d for a, d in zip(run['arrivals'], run['departures']))
                assert all(d < a for d, a in zip(run['departures'], run['arrivals'][1:]))
