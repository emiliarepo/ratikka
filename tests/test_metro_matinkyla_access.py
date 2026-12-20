import json
import os
from collections import Counter
from pathlib import Path

import pytest

from qa.metro_matinkyla_access import layout, trace


def test_transfer_requires_matching_lift_and_served_floors():
    lift = 4822605922
    ways = {1: ([lift, 1], dict(level='-4', highway='footway')),
            2: ([2, lift], dict(level='0', highway='corridor'))}
    tags = {lift: dict(highway='elevator', level='0;-2;-4')}
    path = trace(1, 2, (1, 2), ways, tags)
    assert [s['nodes'] for s in path] == [[1, lift], [lift], [lift, 2]]
    assert path[1]['levels'] == ['-4', '0']
    tags[lift]['level'] = '-4;-2'
    with pytest.raises(ValueError, match='transfer'):
        trace(1, 2, (1, 2), ways, tags)
    ways[2][0][1] = 3
    with pytest.raises(ValueError, match='junction'):
        trace(1, 2, (1, 2), ways, tags)


def test_escalator_cannot_start_at_top_or_become_stairs():
    way, bottom, top = 490072443, 4822605927, 11330999537
    attrs = dict(level='-2;-4', highway='steps', conveying='yes')
    ways = {way: ([top, bottom], attrs)}
    assert trace(bottom, top, (way,), ways, {})[0]['levels'] == ['-4', '-2']
    with pytest.raises(ValueError, match='escalator'):
        trace(top, bottom, (way,), ways, {})
    del attrs['conveying']
    with pytest.raises(ValueError, match='escalator'):
        trace(bottom, top, (way,), ways, {})


def test_matinkyla_plan():
    pbf = Path(os.environ.get('METRO_LOCAL', '.local'))/'sources/extent/osm/Helsinki.osm.pbf'
    supplement = Path(os.environ.get('METRO_SUPPLEMENT', '/tmp/matinkyla21.json'))
    if 'METRO_LOCAL' not in os.environ and not (pbf.exists() and supplement.exists()):
        pytest.skip('See docs/metro-matinkyla-access.md for local inputs')
    plan = layout(pbf, json.loads(supplement.read_text()))
    assert Counter(p['exit'] for p in plan['paths']) == dict(A=3, B=3, C=3, D=5, E=5)
    assert all(len(point) == 2 for point in plan['xz'].values())
    assert {s['nodes'][-1] for s in plan['westLandingSpurs']} == {7896284940, 7896284943}
    for path in plan['paths']:
        ref, legs = path['exit'], path['segments']
        east = ref in 'ABC'
        assert legs[0]['nodes'][0] == (5396172664 if east else 5396172665)
        for a, b in zip(legs, legs[1:]):
            assert a['nodes'][-1] == b['nodes'][0]
            assert a['levels'][-1] == b['levels'][0]
        assert legs[-1]['nodes'][-1] == plan['outside'][ref]['nodes'][0]
        assert legs[-1]['levels'] == (['0.5'] if ref == 'B' else ['0'])
        if ref == 'C':
            assert [s['way'] for s in legs[-2:]] == [490072455, 995212972]
        flights = [s['levels'][-1] for s in legs if s['mode'] == 'escalator']
        if flights:
            assert flights == (['-2', '0', '0.5'] if ref == 'B' else ['-2', '0'] if east else ['-2', '-1', '0'])
    for ref in 'DE':
        assert {tuple(s['nodes'][0] for s in p['segments'] if s['mode'] == 'lift')
                for p in plan['paths'] if p['exit'] == ref} == {
                    (), (7896284940, 7896284958), (7896284940, 7896284960),
                    (7896284943, 7896284958), (7896284943, 7896284960)}
