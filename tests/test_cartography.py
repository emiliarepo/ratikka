"""Lakes with islands and overlapping parks on the full map, without a city."""
import pytest
import shapely as sh

cartography = pytest.importorskip('compiler.cartography')


def test_an_island_stays_dry_in_one_ring():
    lake = sh.Polygon(sh.box(0, 0, 1000, 600).exterior, [sh.box(200, 200, 300, 300).exterior, sh.box(700, 100, 800, 200).exterior])
    ring = sh.Polygon(cartography.coords(cartography.keyhole(lake)))
    assert ring.exterior.is_closed
    assert ring.area == lake.area
    assert ring.buffer(0).symmetric_difference(lake).area < 1
    assert cartography.keyhole(sh.box(0, 0, 10, 10)).coords[0] == cartography.keyhole(sh.box(0, 0, 10, 10)).coords[-1]


def test_only_uncovered_parts_are_added():
    ways = [[1, [[0, 0], [500, 0], [500, 500], [0, 500], [0, 0]], None]]
    park = sh.box(0, 0, 1000, 500)
    rows = cartography.uncovered([(7, park), (8, park), (9, sh.box(0, 0, 503, 500))], ways)
    assert [row[0] for row in rows] == [7]
    assert sh.Polygon(rows[0][1]).equals(sh.box(500, 0, 1000, 500))
