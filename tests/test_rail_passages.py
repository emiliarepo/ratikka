"""A street in a mapped tunnel below the railway stays open under a slab."""
import base64
import gzip
import json

import numpy as np
import pytest
import shapely as sh

from compiler import rail_passages, ring_north
from compiler.geo import pack

Z = -4700
TRACKS = [np.array([[x, 12., Z+off] for x in np.arange(10., 180., 1.5)]) for off in (0., 4.5)]
STREET = {'w1': (sh.LineString([(90, Z-30), (90, Z+30)]), 3., 'Alikulku')}


def found(floor=5., **more):
    return list(rail_passages.find(STREET, TRACKS, lambda x, z: floor, **more))


def bed(folder, rows, spans=(), level=500):
    (folder/'tiles').mkdir(exist_ok=True)
    pack(folder/'tiles/0_-25.rc', dict(h=base64.b64encode(np.full((193, 193), level, '<i2').tobytes()).decode()))
    ring_north.grade(folder, TRACKS, [], spans, preserved=[rail_passages.trench(r[1], r[2]) for r in rows])
    with gzip.open(folder/'tiles/0_-25.rc') as f:
        return np.frombuffer(base64.b64decode(json.load(f)['h']), '<i2').reshape(193, 193)/100


def test_the_bed_leaves_the_street_open_and_carries_on_beside_it(tmp_path):
    h = bed(tmp_path, found())
    row = Z+25*192
    assert (h[row-20:row+25, 87:94] == 5).all()
    assert h[row, 60] == h[row, 120] == pytest.approx(11.62, abs=.01)
    # Without the rule the same street is filled.
    assert bed(tmp_path, [])[row, 90] == pytest.approx(11.62, abs=.01)


def test_existing_railway_span_keeps_the_lower_street_open(tmp_path):
    rim = [[x, 11.6, Z+z] for x, z in ((80, -3), (100, -3), (100, 8), (80, 8), (80, -3))]
    span = dict(id='w1', points=rim, road=5., thickness=1.)
    h = bed(tmp_path, [], [span])
    row = Z+25*192
    assert (h[row-6:row+11, 87:94] == 5).all()
    viaduct = dict(viaduct=True, points=rim)
    assert np.array_equal(h, bed(tmp_path, [], [viaduct]))
    high = bed(tmp_path, [], [span], level=1400)
    assert high[row, 103] == pytest.approx(11.62, abs=.01)
    assert h[row, 60] == h[row, 120] == pytest.approx(11.62, abs=.01)


def test_the_way_out_of_a_short_tunnel_stays_open_too(tmp_path):
    # The tunnel ends a metre from the outer track, and the map goes on with an open street.
    short = {'w1': (sh.LineString([(90, Z-1), (90, Z+5.5)]), 3., 'Alikulku')}
    rows = list(rail_passages.find(short, TRACKS, lambda x, z: 5.))
    h, row = bed(tmp_path, rows), Z+25*192
    assert (h[row-20:row+25, 88:93] == 5).all()
    # High ground in front of the portal is no way out.
    shut = lambda x, z: 5. if Z-1.5 < z < Z+6 else 11.6  # noqa: E731
    (_, part, *_), = rail_passages.find(short, TRACKS, shut)
    assert part.length < 9


def test_the_bed_leaves_an_opened_tunnel_mouth_and_its_street_free(tmp_path):
    deck = dict(way='w9-mouth-0', axis=[90, Z-6, 0, 1, 18., 12, 12, 0],
                outline=[(85, Z-6), (95, Z-6), (95, Z+12), (85, Z+12)])
    other = dict(deck, way='w10')
    (tmp_path/'tiles').mkdir()
    pack(tmp_path/'tiles/0_-25.rc', dict(h=base64.b64encode(np.full((193, 193), 500, '<i2').tobytes()).decode()))
    ring_north.grade(tmp_path, TRACKS, [], [], preserved=rail_passages.mouths([deck, other]))
    with gzip.open(tmp_path/'tiles/0_-25.rc') as f:
        h = np.frombuffer(base64.b64decode(json.load(f)['h']), '<i2').reshape(193, 193)/100
    row = Z+25*192
    assert (h[row-17:row+12, 86:95] == 5).all()
    assert h[row, 60] == pytest.approx(11.62, abs=.01)
    assert rail_passages.mouths([other]) == []


def test_the_street_that_turns_beside_the_track_keeps_its_ground():
    deck = dict(way='w9-mouth-0', axis=[90, Z-4, 0, 1, 18., 12, 12, 0])
    down = sh.LineString([(90, Z-4), (90, Z-5), (170, Z-5)])
    far = sh.LineString([(60, Z-5), (60, Z-30)])
    area, = rail_passages.approaches([(down, 1.5), (sh.reverse(far), 1.5)], [deck])
    assert area.covers(sh.Point(140, Z-5)) and not area.intersects(sh.Point(152, Z-5))
    # The map can end the street at the far end of an open tunnel.
    assert len(rail_passages.approaches([(sh.LineString([(90, Z+40), (90, Z+14)]), 1.5)], [deck])) == 1
    assert rail_passages.approaches([(down, 1.5)], [dict(deck, way='w10')]) == []


def test_the_roof_of_a_tunnel_mouth_carries_the_track():
    def roof(way, y):
        return dict(way=way, faces=[[1, '', [90, y, Z, 90, y, Z+12, 92, y, Z]]], rim=[[90, y, Z, 1]],
                    walls=[[[90, y, Z], [90, y, Z+12], 5]])
    low, deep, other = roof('w9-mouth-0', 11), roof('w8-mouth-0', 4), roof('w7', 11)
    rail_passages.lift([low, deep, other], TRACKS)
    assert low['faces'][0][2][1::3] == pytest.approx([11.615, 11, 11.615])
    assert low['rim'][0] == [90, 11.615, Z, 1] and low['walls'][0][0][1] == 11.615 and low['walls'][0][2] == 5
    assert deep['rim'][0][1] == 4 and other['rim'][0][1] == 11


def test_the_slab_carries_every_track_and_reaches_both_banks():
    deck, = rail_passages.slabs(found(), TRACKS)
    shape = sh.Polygon(deck['outline'])
    for track in TRACKS:
        assert shape.covers(sh.LineString([(86, track[0, 2]), (94, track[0, 2])]))
    top = np.reshape(deck['faces'][0][2], (-1, 3))
    assert top[:, 1] == pytest.approx(12-.405, abs=.002)
    # The top covers the outline, and a bus fits below.
    area = sum(sh.Polygon(t[:, ::2]).area for t in top.reshape(-1, 3, 3))
    assert area == pytest.approx(shape.area, abs=.1)
    assert top[:, 1].min()-deck['depth']-5 > 6
    assert deck['walls'] and all(w[2] < 5 < w[0][1] for w in deck['walls'])


def test_two_passages_side_by_side_share_the_ground_under_the_tracks():
    line = STREET['w1'][0]
    rows = [('a', line, 3., 5., ''), ('b', sh.affinity.translate(line, 6), 3., 5., '')]
    a, b = (sh.Polygon(d['outline']) for d in rail_passages.slabs(rows, TRACKS))
    assert a.intersection(b).area < .01 and a.union(b).area > a.area+b.area-.01
    assert a.distance(b) == pytest.approx(0, abs=.01)


def test_no_passage_without_an_open_trench_or_below_a_bridge():
    assert found(floor=11.) == [] and found(floor=9.5) == []
    assert found(taken=[sh.box(80, Z-3, 100, Z+8)]) == []
    away = {'w2': (sh.LineString([(90, Z+20), (90, Z+60)]), 3., '')}
    assert list(rail_passages.find(away, TRACKS, lambda x, z: 5.)) == []
