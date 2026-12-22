"""Rejections for the eastern entry overlay, independent of large local assets."""
import json

import numpy as np
import pytest

from east12 import door_on_wall
from test_fronts import FILE


WALL = [[0, 0], [10, 0]]
VALID = ({'entrance': 'main', 'level': '0'}, np.array([4.32, .03]))


def test_door_attaches_to_outward_paved_side_without_access_claim():
    tags = dict(VALID[0], description='do not publish', access='private', ref='A')
    seen = []

    def exterior(x, z):
        seen.append((x, z))
        return ('pavement', 9.1278, False) if z > 0 else None

    assert door_on_wall((tags, VALID[1]), WALL, 'Street 42', exterior) == (
        'accepted', {'x': 4.32, 'y': 9.128, 'label': '42'})
    assert seen == [(4.32, .32), (4.32, 1.)]


@pytest.mark.parametrize('tags,point,address,at,expected', [
    ({'entrance': 'main', 'level': '-1'}, [4, 0], 'Street 42', None, 'level-or-kind'),
    ({'entrance': 'main', 'level': '0;1'}, [4, 0], 'Street 42', None, 'level-or-kind'),
    ({'entrance': 'main'}, [4, 0], 'Street 42', None, 'level-or-kind'),
    ({'entrance': 'emergency', 'level': '0'}, [4, 0], 'Street 42', None, 'level-or-kind'),
    ({'entrance': 'staircase', 'addr:street': 'Street A'}, [4, 0], 'Street 42', None, 'address'),
    (VALID[0], [5, .76], 'Street 42', None, 'wall-margin'),
    (VALID[0], [.7, 0], 'Street 42', None, 'wall-margin'),
    (VALID[0], [4, 0], 'Street 42', lambda *_: None, 'approach'),
    (VALID[0], [4, 0], 'Street 42', lambda *_: ('ground', 1, False), 'approach'),
    (VALID[0], [4, 0], 'Street 42', lambda _, z: ('pavement', 1, z>.5), 'approach'),
    (VALID[0], [4, 0], 'Street 42', lambda _, z: ('pavement', z, False), 'approach'),
])
def test_unsafe_or_unproved_matches_are_omitted(tags, point, address, at, expected):
    assert door_on_wall((tags, np.array(point)), WALL, address, at) == (expected, None)


@pytest.mark.skipif(not FILE.exists(), reason='optional fronts not extracted')
def test_compiled_eastern_public_entries_are_ground_floor_only():
    records = json.loads(FILE.read_text())
    report = json.loads(FILE.with_name('sources.json').read_text()).get('east12', {})
    if not report or report.get('not-covered') == 12:
        pytest.skip('no eastern overlay data')
    saari = {door['id'] for wall in records.get('b794489', []) for door in wall['doors']}
    assert saari <= {'n9893730268', 'n9893730283', 'n9893730292'}
    assert not {'n9893730077', 'n9893730078', 'n9894240047'} & saari
