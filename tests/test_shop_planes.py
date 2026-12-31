"""Reviewed shop walls survive a finer triangulation, but never span a gap."""

from base64 import b64encode
from pathlib import Path

import numpy as np
import pytest


@pytest.fixture
def plane(monkeypatch):
    monkeypatch.syspath_prepend(str(Path(__file__).parents[1]/'compiler/sources/fronts'))
    from compiler.sources.fronts.extract import plane
    return plane


def wall(*segments, name='house'):
    triangles = [[[x, 0, z], [u, 0, v], [x, 3, z]] for x, z, u, v in segments]
    return dict(id=name, tri=b64encode(np.rint(np.array(triangles)*100).astype('<i2')))


def test_same_wall_in_four_pieces_keeps_the_full_shop(plane):
    hint = (20.3, -116.1, 13.2, -111.7)
    shell = wall((18.29, -114.8, 15.93, -113.36), (20.33, -116.06, 18.29, -114.8),
                 (15.2, -112.91, 13.17, -111.69), (15.93, -113.36, 15.2, -112.91))
    np.testing.assert_allclose(plane(shell, [0, 0], hint), [[20.33, -116.06], [13.17, -111.69]])


@pytest.mark.parametrize('middle', [(2.01, 0, 4, 0), (2, .2, 4, .2), (4, 0, 2, 0)])
def test_gap_recess_or_back_facing_wall_needs_review(plane, middle):
    with pytest.raises(ValueError, match='Review wall change'):
        plane(wall((0, 0, 2, 0), middle, (4, 0, 6, 0)), [0, 0], (0, 0, 6, 0))


def test_reviewed_corner_applies_only_to_that_house_and_face(plane):
    hint = (89.2, -264.5, 100.3, -263.8)
    fine = (89.77, -263.35, 100.26, -263.85)
    for edge in (hint, fine):
        np.testing.assert_allclose(plane(wall(edge, name='b743056'), [0, 0], hint), np.reshape(edge, (2, 2)))
    with pytest.raises(ValueError, match='Review wall change'):
        plane(wall(fine), [0, 0], hint)
