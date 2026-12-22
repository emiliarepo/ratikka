"""Optional after-bake regression and rerunnable cab views."""
import base64
import gzip
import json
import struct

import pytest

from compiler.geo import OUT
from compiler.signals import ROOT, compile_signals, foot, post


def test_ground_diagonal_and_paving():
    heights = bytearray(193*193*2)
    struct.pack_into('<h', heights, (11*193+11)*2, 100)
    tile = dict(i=0, k=0, factor=1, h=base64.b64encode(heights),
                ground=base64.b64encode(bytes(194*194)))
    assert foot(tile, 10.25, 10.25, ['setts']) == 0
    assert foot(tile, 10.75, 10.75, ['pavement']) == .5
    with pytest.raises(ValueError):
        foot(tile, 10.75, 10.75, ['concrete roadway'])


def test_signal_shares_a_lamp_post_within_a_metre():
    tile = dict(props=[['light', 10.5, 0, 10.5, 0, 1, 'a'], ['light', 14, 0, 10, 0, 1, 'b'], ['bin', 10, 0, 10.1]])
    assert post(tile, 10, 10) == (10.5, 10.5)
    assert post(tile, 12.5, 10) == (12.5, 10)


@pytest.mark.skipif(not (ROOT/'.local/sources/signals/lights.json').exists(),
                    reason='Optional WFS register unavailable')
@pytest.mark.skipif(not (OUT/'paths.rc').exists(), reason='compile the city first')
def test_hopealaakso():
    result = compile_signals(city=OUT)
    assert result['junction'] == 'Liikennevalot_piste.533'
    assert all(len(value) == 64 for value in result['sources'].values())
    west, east = result['heads']
    assert [west['id'], east['id']] == ['n14070155412', 'n14070155416']
    assert min(h['axisDistance'] for h in result['heads']) >= 2.45
    routes = json.loads(gzip.decompress((OUT/'paths.rc').read_bytes()))['routes']
    expected = {'12-0': (5342.31, 5385.06, west['id']), '12-1': (2290.56, 2333.06, east['id'])}
    if '11-0' in routes:
        expected.update({'11-0': (833.17, 867.26, None), '11-1': (8623.39, 8652.25, west['id'])})
    assert {m['key'] for m in result['movements']} == set(expected)
    for m in result['movements']:
        entry, exit, head = expected[m['key']]
        assert abs(entry-m['entry']) < .1 and abs(exit-m['exit']) < .1
        assert m['head'] == head


def test_cycle_lane_continuation():
    from types import SimpleNamespace
    from shapely import box
    from compiler.geo import Feature, Layer
    from compiler.layout import ASPHALT_CYCLE, ROAD
    from compiler.toivo import prepare

    strip = Feature('s658348', box(4178, 143, 4187, 145),
                    dict(materiaali='Asfalttibetoni', alatyyppi='Ajorata, muu', material=ROAD))
    ends = [Feature(key, box(x, 143, x+1, 145), dict(material=ASPHALT_CYCLE))
            for key, x in [('s575650', 4177), ('s575651', 4187)]]
    city = SimpleNamespace(streets=Layer([strip, *ends]), surfaces=Layer([strip, *ends]))
    prepare(city)
    link = city.surfaces.by_id['cycle-s658348']
    assert link.g.equals(strip.g) and link.get('material') == ASPHALT_CYCLE
    assert strip.get('material') == ROAD
    ends[0].p['material'] = ROAD
    with pytest.raises(ValueError):
        prepare(city)
