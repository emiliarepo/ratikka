"""Walkable spaces in the authored sites."""
import shapely as sh
import pytest

from compiler.civic import footprints
from compiler.facades import REPLACED
from compiler.walls import compile_walls, outlines


@pytest.mark.parametrize('key,area,inside,outside', [
    ('b793735', 3986, (-436, -415), (-454, -417)),
    ('b746149', 602, (428.3, -1531.2), (426, -1514)),
    ('b741006', 1590, (790, -3080), (772, -3071)),
])
def test_civic_wall_mask(key, area, inside, outside):
    mask = footprints()[key]
    assert mask.is_valid and key in REPLACED
    assert abs(mask.area-area) < 1
    assert mask.contains(sh.Point(inside))
    assert mask.distance(sh.Point(outside)) > 1
    packed = compile_walls({(0, 0): [{'id': key}]}, None, {key: outlines(mask)})
    for x, z in mask.exterior.coords:
        assert key in dict(packed[int(x//192), int(z//192)])
