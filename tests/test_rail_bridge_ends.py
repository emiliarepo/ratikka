"""Railway bridges that stop short of their banks, on a small stage."""
import gzip
import hashlib
import json

import numpy as np
import pytest
import shapely as sh

from scripts import rail_bridge_ends
from scripts.compact_tiles import fold
from scripts.retaining_walls import read

LEVEL, WEST, EAST = 16., 80., 110.


def deck(name='w1', z=60., kind=13):
    corners = [[WEST, z-2], [EAST, z-2], [EAST, z+2], [WEST, z+2]]
    a, b, c, d = ([x, LEVEL, y] for x, y in corners)
    return dict(way=name, name='', source='outline', axis=[WEST, z, 1., 0., EAST-WEST, LEVEL, LEVEL, 0.], depth=.65, outline=corners,
                members=[name], faces=[[kind, name, [*a, *c, *b, *a, *d, *c]]], kinds=[kind], supports=[], walls=[],
                rim=[[*a, 1], [*b, 0], [*c, 1], [*d, 0], [*a, 0]])


@pytest.fixture
def stage(tmp_path):
    """A stage where the ground is up at 16 m west of one place and east of another. Returns the new decks and what the step says."""
    def run(west, east, decks=None, rail=LEVEL+rail_bridge_ends.BED):
        x = np.arange(193.)
        h = np.where((x <= west) | (x >= east), LEVEL, 10.)*np.ones((193, 1))
        (tmp_path/'city/tiles').mkdir(parents=True, exist_ok=True)
        files = {}

        def put(name, data):
            data = gzip.compress(json.dumps(data).encode(), mtime=0)
            (tmp_path/'city'/name).write_bytes(data)
            files[name] = hashlib.sha256(data).hexdigest()
        put('tiles/0_0.rc', dict(i=0, k=0, factor=1, hPlanes=fold(np.rint(h*100).astype('<i2'))))
        put('paths.rc', dict(crossings=decks or [deck()], rata=dict(lines=[dict(points=[[5., rail, 60.], [185., rail, 60.]])])))
        (tmp_path/'release.json').write_text(json.dumps(dict(format=3, files=files)))
        moved = rail_bridge_ends.apply(tmp_path)
        data = (tmp_path/'city/paths.rc').read_bytes()
        assert json.loads((tmp_path/'release.json').read_bytes())['files']['paths.rc'] == hashlib.sha256(data).hexdigest()
        return read(tmp_path/'city/paths.rc')['crossings'], moved
    return run


def test_a_short_bridge_reaches_both_banks_with_its_railing(stage):
    (new, *_), moved = stage(74, 118)
    assert list(moved) == ['w1']
    x0, z0, x1, z1 = sh.Polygon(new['outline']).bounds
    assert 72.5 < x0 <= 74 and 118 <= x1 < 119.5 and (z0, z1) == (58, 62)
    axis = new['axis']
    assert (axis[0], axis[0]+axis[4]) == pytest.approx((x0, x1)) and axis[5:7] == [LEVEL, LEVEL]
    top = np.reshape(new['faces'][0][2], (-1, 3, 3))
    assert sum(sh.Polygon(t[:, [0, 2]]).area for t in top) == pytest.approx((x1-x0)*4)
    rim = np.array(new['rim'])
    assert (rim[:, 0].min(), rim[:, 0].max()) == pytest.approx((x0, x1))
    long = rim[:-1, 3] == 1
    steps = np.hypot(*np.diff(rim[:, [0, 2]], axis=0).T)
    # The railing runs along both sides, and only there.
    assert steps.max() < 2.5 and steps[long].sum() == pytest.approx(2*(x1-x0))


def test_it_is_done_after_one_run(stage):
    decks, _ = stage(74, 118)
    assert stage(74, 118, decks) == (decks, {})


def test_a_bridge_on_its_banks_stays(stage):
    assert stage(80, 110)[1] == {}


def test_a_far_bank_and_open_ground_stay(stage):
    assert stage(60, 130)[1] == {}


def test_only_a_bridge_that_carries_the_track_reaches_out(stage):
    assert stage(74, 118, [deck(z=90.)])[1] == {}
    assert stage(74, 118, rail=LEVEL-6)[1] == {}


def test_a_bridge_that_goes_on_as_another_stays_there(stage):
    other = dict(deck('w2'), outline=[[111, 58], [116, 58], [116, 62], [111, 62]], source='road')
    assert stage(74, 118, [deck(), other])[1]['w1'][1] == 0
