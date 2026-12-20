import json
from pathlib import Path

import pytest

from compiler.ring_rail import join


def test_reverse_segment_and_reject_broken_rail():
    ways = {7: ([(2, 25497000, 6673010), (1, 25497000, 6673000)], 20, None),
            8: ([(3, 25497000, 6673020), (2, 25497000, 6673010)], None, 'yes')}
    track = join([7, 8], ways)
    assert track['points'] == [[0, 0], [0, -10], [0, -20]]
    assert track['segments'][1] == dict(way=8, start=1, speed=None, tunnel='yes')
    with pytest.raises(ValueError, match='Disconnected'):
        join([8, 7], ways)


def test_december_walks():
    path = Path('.local/ring.json')
    if not path.exists():
        pytest.skip('Compile the December Ring Rail week first')
    data = json.loads(path.read_text())
    for line, count in [('I', 728), ('P', 747)]:
        track = data['routes'][line]
        stops = track['stops']
        assert len(track['runs']) == count
        assert len({r['date'] for r in track['runs']}) == 7
        assert len(stops) == 26
        assert stops[0]['name'] == stops[-1]['name'] == 'Helsinki'
        assert stops[1]['name'] == stops[-2]['name'] == 'Pasila'
        assert stops[11 if line == 'I' else 14]['name'] == 'Lentoasema'
        assert all(a['s'] < b['s'] for a, b in zip(stops, stops[1:]))
        assert max(s['offset'] for s in stops) < 41
        assert 50300 < track['length'] < 50400
        assert all(len(run['departures']) == len(run['arrivals']) == 26 for run in track['runs'])
