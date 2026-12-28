"""Narrow bands of paving, empty tree grates and slivers of track bed."""
import pytest
import shapely as sh

from compiler import paving
from compiler.geo import Feature, Layer
from compiler.layout import ASPHALT_WALK, CURB, ROAD, SETT, SOIL


def area(name, box, material, priority=12, **tags):
    return Feature(name, sh.box(*box), dict(tags, material=material, priority=priority))


ROADWAY, WALK = area('road', (0, 0, 40, 6), ROAD, 14), area('walk', (0, 6, 40, 10), ASPHALT_WALK, 13)


@pytest.mark.parametrize('wide, laid', [(.3, .5), (.45, .5), (.6, .6), (1.2, 1.2)])
def test_a_narrow_band_is_laid_wide_enough_to_show(wide, laid):
    out, _ = paving.bands(Layer([ROADWAY, WALK, area('setts', (0, 6, 40, 6+wide), SETT, 15)]))
    x0, z0, x1, z1 = out.by_id['setts'].g.bounds
    assert z1-z0 == pytest.approx(laid, abs=.02)
    assert (z0+z1)/2 == pytest.approx(6+wide/2)
    assert out.by_id['setts'].get('material') == SETT


def test_a_band_too_thin_to_see_joins_what_borders_most_of_it():
    # Two thin bands lie side by side, and the walkway also closes the end.
    a, b = area('a', (4, 6, 36, 6.15), SETT, 15), area('b', (4, 6.15, 36, 6.3), SETT, 15)
    out, counts = paving.bands(Layer([ROADWAY, area('walk', (0, 6, 40, 10), ASPHALT_WALK, 13), a, b]))
    assert out.by_id['b'].get('material') == ASPHALT_WALK
    assert out.by_id['a'].get('material') in (ROAD, ASPHALT_WALK)
    assert counts == {'thin_bands': 2}
    assert a.get('material') == SETT  # The survey itself stays


def test_loose_strips_of_one_surface_take_what_borders_most_of_them_all():
    # Two short strips lie in the road and one long strip in the walkway.
    strips = sh.union_all([sh.box(2, 2, 6, 2.1), sh.box(2, 4, 6, 4.1), sh.box(10, 8, 38, 8.1)])
    rest = Feature('rest', strips, dict(material=SETT, priority=15))
    out, _ = paving.bands(Layer([ROADWAY, WALK, rest]))
    assert out.by_id['rest'].get('material') == ASPHALT_WALK


def test_kerbs_keep_their_width():
    out, counts = paving.bands(Layer([ROADWAY, area('kerb', (0, 6, 40, 6.15), CURB, 18)]))
    assert out.by_id['kerb'].g.equals(sh.box(0, 6, 40, 6.15)) and not counts


def test_only_a_grate_without_a_tree_is_paved():
    grates = [area(n, (x, 7, x+1, 8), SOIL, 15, alatyyppi=paving.GRATE) for n, x in (('tree', 5), ('empty', 20))]
    surfaces = Layer([ROADWAY, WALK, *grates, area('site', (30, 7, 34, 9), SOIL, 15)])
    trees = Layer([Feature('t', sh.Point(5.4, 7.6), {})])
    assert paving.fill_grates(surfaces, trees) == 1
    assert [surfaces.by_id[n].get('material') for n in ('tree', 'empty', 'site')] == [SOIL, ASPHALT_WALK, SOIL]


def test_track_bed_keeps_its_shape_without_the_slivers():
    bed = sh.box(0, 0, 40, 2.9)
    cut = bed.difference(sh.box(10, -1, 30, 2.6))
    out = paving.bed(cut)
    assert not out.intersects(sh.box(12, 0, 28, 3))
    assert out.symmetric_difference(cut).area == pytest.approx(20*.3, abs=.2)
    assert paving.bed(bed).equals(bed)


def test_unrendered_terraces_continue_a_sand_court_but_leave_the_walk_alone():
    from compiler.layout import SAND, court_under_terrace

    inset = Feature('inset', sh.box(3, 0, 5, 3), dict(alatyyppi='Terassit'))
    beside = Feature('beside', sh.box(7, -3, 9, 0), dict(alatyyppi='Terassit'))
    court = Feature('court', sh.box(0, 0, 10, 6).difference(inset.g), dict(paatyyppi='Kentät', alatyyppi='Pelikenttä'))
    streets = Layer([court, inset, beside])
    assert court_under_terrace(inset, streets) == SAND
    assert court_under_terrace(beside, streets) is None
