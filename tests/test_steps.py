from base64 import b64encode
import gzip
import json

import numpy as np
import pytest
import shapely as sh

from compiler import steps


@pytest.mark.parametrize('bad', [
    {'highway':'footway'}, {'bridge':'yes'}, {'layer':'-1'}, {'indoor':'yes'},
    {'tunnel':'building_passage'}, {'covered':'yes'}, {'access':'private'},
    {'conveying':'forward'}, {'ramp':'yes'}, {'incline':'unknown'},
])
def test_keep_other_levels_and_ramps(bad):
    assert not steps.ground_way({'highway':'steps','incline':'up',**bad})


def test_orientation_and_partial_match():
    poly = sh.box(10,10,14,24)
    a,b,w = steps.footprint(poly,sh.LineString([(12,24),(12,10)]))
    assert tuple(a)==(12,24) and tuple(b)==(12,10) and w==4
    assert steps.footprint(poly,sh.LineString([(12,13),(12,20)])) is None


def tile(grade,material=6):
    h = np.indices((193,193))[0]*grade
    return dict(i=0,k=0,factor=1,h=b64encode(h.astype('<i2')),
                ground=b64encode(bytes([material])*194**2))


def test_review_only_and_protected_grade(monkeypatch):
    fit = np.array([12,10]),np.array([12,24]),4
    assert steps.flight(tile(0),fit) is None
    assert steps.flight(tile(5),fit) is None
    for protected in (7,13,16,20,22,25,255):
        assert steps.flight(tile(30,protected),fit) is None
    raw = tile(30)
    assert steps.flight(raw,fit)
    monkeypatch.setattr(steps,'inventory',lambda:{(0,0):{('other','underpass'):fit}})
    before = raw.copy()
    steps.attach(raw)
    assert raw==before


def test_packed_messukeskus_and_underpasses():
    path = steps.OUT/'tiles/-3_-19.rc'
    if not path.exists() or not (steps.HEL/'streets.geojson').exists():
        pytest.skip('Requires the central city and matched YLRE inventory')
    raw = json.loads(gzip.decompress(path.read_bytes()))
    raw.pop('steps',None)
    before = raw.copy()
    steps.attach(raw)
    assert {tuple(row['source']) for row in raw['steps']} == steps.REVIEWED
    assert [row['axis'][-1] for row in raw['steps']]==[34,31]
    assert all(raw[k]==v for k,v in before.items())
    packed = steps.compact(raw)
    steps.attach(raw)
    assert steps.compact(raw)==packed
    # Keep both eastern line 12 underpasses outside the set of writable cells.
    assert {cell for cell,pairs in steps.inventory().items()
            if steps.REVIEWED.intersection(pairs)}=={(-3,-19)}


def test_authored_flight_protects_its_bed():
    rows = [[[1,3,5],[4,3,5]],[[1,4,8],[4,4,8]]]
    for deck in [{'kansiSteps':rows},{'bankSteps':[rows]}]:
        protected, = steps.authored({'crossings':[deck]})
        assert protected.contains(sh.Point(2,7))
