"""A measured grass bed, a neighbouring lawn and a slightly different track survey."""
from types import SimpleNamespace
import numpy as np
import pytest
import shapely as sh

from compiler.geo import Feature, Layer
from compiler.layout import ASPHALT_WALK, GRASS, TRAM
from compiler.space import Space


def fixture(shift=1, name='Quay', kind='Niityt', paved=False, order=False, gap=0):
    axis=sh.LineString([(126,52),(178,52),(192,53+shift),(206,52),(232,52)])
    rail=Feature('rail',axis,{'railway':'light_rail'})
    bed=Feature('pavers',sh.box(128,48,230,53),dict(
        material=GRASS, priority=14, alatyyppi='Ajorata, muu',
        alueen_nimi='Quay', materiaali='Nurmikivi'))
    field=Feature('field',sh.box(116,53+gap,240,68),dict(
        material=GRASS, priority=12, alatyyppi=kind, alueen_nimi=name))
    cross=Feature('cross',sh.box(182,46,184,68),dict(
        material=ASPHALT_WALK, priority=15, path=True))
    surfaces=[bed,field]
    if paved:
        surfaces.append(cross)
    if order:
        surfaces.reverse()
    space=Space.__new__(Space)
    space.city=SimpleNamespace(tracks=Layer([rail]),grass_beds=Layer([bed]),
                              streets=Layer(surfaces),surfaces=Layer(surfaces),buildings=Layer([]))
    space.trackbeds=space.make_beds()
    return space


@pytest.mark.parametrize('factor',[1,3])
def test_green_boundaries_stay_green_across_the_tile_edge(factor):
    first=fixture(paved=True)
    again=fixture(paved=True,order=True)
    west, east=(first.textures(i,0,factor) for i in [0,1])
    assert np.array_equal(west[:,-2:],east[:,:2])
    for i,packed in enumerate([west,east]):
        assert np.array_equal(packed,again.textures(i,0,factor))
        # Inspect the common length of the two surveys, including both
        # halos, but leave the ordinary track beyond each end intact.
        first_x=1+128*factor if i==0 else 0
        last_x=packed.shape[1] if i==0 else 1+(230-192)*factor
        assert not np.any(packed[53*factor+1:58*factor+1,first_x:last_x] == TRAM)
    assert west[53*factor+1,183*factor+1] == ASPHALT_WALK
    assert west[52*factor+1,126*factor+1] == TRAM
    assert east[52*factor+1,40*factor+1] == TRAM


def test_surveyed_kerb_can_separate_the_two_grass_areas():
    assert not fixture(gap=.22).trackbeds.touches(sh.Point(192,54))


def test_fallback_continues_beyond_both_ends_of_the_survey():
    beds=fixture().trackbeds
    for x in (126,232):
        assert beds.touches(sh.Point(x,53.1))


@pytest.mark.parametrize('change',[{'name':'Park'}, {'name':None}, {'kind':'Polku'}, {'shift':6}, {'gap':.65}])
def test_unrelated_fields_or_large_departures_keep_fallback(change):
    space=fixture(**change)
    assert space.trackbeds.touches(sh.Point(192,53+change.get('shift',1)))


def test_only_the_bare_margin_between_road_and_bed_closes():
    from compiler.layout import CURB, GROUND, ROAD
    from compiler.space import bed_margins
    bare = np.array([[TRAM, GROUND, ROAD, ROAD, ROAD],
                     [TRAM, GROUND, GROUND, CURB, ROAD],
                     [TRAM, GROUND, GROUND, GROUND, ROAD],
                     [TRAM, GRASS, ROAD, ROAD, ROAD],
                     [TRAM, GROUND, ASPHALT_WALK, ROAD, ROAD]], 'u1')
    expected = bare.copy()
    expected[0, 1] = ROAD
    expected[1, 1:3] = CURB
    for turns in range(4):
        assert np.array_equal(bed_margins(np.rot90(bare, turns)), np.rot90(expected, turns))


def test_a_margin_under_one_texel_keeps_the_track_edge_in_both_directions():
    from compiler.edges import _STEPS, _cuts
    from compiler.layout import GROUND, ROAD
    scan = np.full((1, 2*_STEPS), GROUND, 'u1')
    scan[:, :_STEPS//2+6] = TRAM
    scan[:, _STEPS//2+27:] = ROAD
    ids = np.array([[TRAM, ROAD]], 'u1')
    assert _cuts(scan, ids)[0, 0] == 6
    assert _cuts(scan[:, ::-1], ids[:, ::-1])[0, 0] == _STEPS+1-6


def test_close_only_unmarked_gaps_up_to_a_metre_between_track_beds():
    from compiler.layout import GROUND
    from compiler.space import bed_margins
    for gap in (1, 2, 3, 4):
        strip = np.array([[TRAM, *([GROUND]*gap), TRAM]], 'u1')
        for view in (strip, strip.T):
            expected = np.full_like(view, TRAM) if gap <= 3 else view
            np.testing.assert_array_equal(bed_margins(view), expected)
    for surface in (GRASS, ASPHALT_WALK):
        marked = np.array([[TRAM, GROUND, surface, TRAM]], 'u1')
        np.testing.assert_array_equal(bed_margins(marked), marked)


def test_apron_edge_keeps_a_wide_walk_and_the_lawn():
    from compiler.layout import CONCRETE, GROUND, PAVE, ROAD
    from compiler.space import paving_edges
    ground = np.array([[ROAD, PAVE, CONCRETE, CONCRETE],
                       [ROAD, PAVE, PAVE, CONCRETE],
                       [ROAD, GROUND, GRASS, GRASS],
                       [ROAD, GRASS, GRASS, GRASS]])
    expected = ground.copy()
    expected[0, 1] = CONCRETE
    expected[2, 1] = PAVE
    assert np.array_equal(paving_edges(ground), expected)
    assert np.array_equal(paving_edges(ground.T), expected.T)
