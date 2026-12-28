from base64 import b64encode

import numpy as np

from compiler.geo import T
from compiler.landcover import HSY_CLASS
from compiler.layout import PAVE, ROAD, GRASS, TRAM, DECKING
from qa.surface_sanity import (steep_surfaces, prop_findings, building_findings, plant_findings,
                               seam_findings, STEEP)


def b64(a):
    return b64encode(np.ascontiguousarray(a)).decode()


def tile(h, material=GRASS, props=(), buildings=(), plants=(), blocked=None, i=0, k=0):
    ground = np.full((T+2, T+2), material, np.uint8)
    return dict(i=i, k=k, factor=1, h=b64(np.rint(h*100).astype('<i2')), ground=b64(ground),
                props=list(props), buildings=list(buildings), plants=list(plants),
                blocked=b64(np.packbits(np.zeros((T+1)**2, np.uint8) if blocked is None else blocked, bitorder='little')))


def flat(y=2.):
    return np.full((T+1, T+1), y)


def ramp(rise):
    return flat()+np.arange(T+1)*rise


def test_steep_paving_is_reported_and_gentle_paving_is_quiet():
    assert steep_surfaces(tile(ramp(.3), PAVE)) == []
    rows = steep_surfaces(tile(ramp(.6), PAVE))
    assert len(rows) == T*T and rows[0]['slope'] > STEEP and rows[0]['material'] == PAVE


def test_steep_non_walkable_and_authored_decks_are_ignored():
    for material in (GRASS, TRAM, DECKING):
        assert steep_surfaces(tile(ramp(.6), material)) == []
    assert steep_surfaces(tile(ramp(.6), ROAD))


def test_props_on_flat_ground_are_clean():
    assert prop_findings(tile(flat(), props=[['light', 10, 2., 10], ['parked_car', 5, 2.1, 5]])) == []


def test_floating_buried_and_water_props_are_flagged():
    rows = prop_findings(tile(flat(), props=[['bin', 4, 3.5, 4], ['seat', 5, .5, 5], ['rack', 6, 2., 6]]))
    assert [r['reasons'] for r in rows] == [['floating'], ['buried']]
    wet = prop_findings(tile(flat(0.), props=[['parked_car', 8, 0., 8], ['tree', 9, 0., 9]]))
    assert wet[0]['reasons'] == ['water'] and len(wet) == 1


def test_prop_inside_a_building_footprint_is_flagged():
    from shapely import Polygon
    box = Polygon([(0, 0), (20, 0), (20, 20), (0, 20)])
    rows = prop_findings(tile(flat(), props=[['light', 10, 2., 10], ['light', 30, 2., 30]]), [box])
    assert len(rows) == 1 and rows[0]['reasons'] == ['building']


def test_hsy_cover_never_outranks_surveyed_or_tram_surfaces():
    assert all(priority < 0 for _, priority in HSY_CLASS.values())
    from shapely import box
    from compiler.space import paint
    from compiler.landcover import Feature
    from rasterio.transform import from_origin
    layers = [Feature('hsy', box(0, 0, 4, 4), dict(material=GRASS, priority=-2.9)),
              Feature('survey', box(1, 1, 3, 3), dict(material=PAVE, priority=1)),
              Feature('tram', box(0, 0, 1, 4), dict(material=TRAM, priority=20))]
    ordered = sorted(layers, key=lambda f: f.get('priority'))
    raster = paint(ordered, (4, 4), from_origin(0, 4, 1, 1))
    assert raster[1, 1] == PAVE and raster[2, 2] == PAVE and (raster[:, 0] == TRAM).all()
    assert raster[0, 3] == GRASS


def house(base, top, at=(10, 10), **extra):
    x, z = at
    return dict(id='b', base=base, top=top, rings=[[[[x, z], [x+8, z], [x+8, z+8], [x, z+8]]]], **extra)


def test_buildings_flag_degenerate_floating_and_underwater():
    ok = building_findings(tile(flat(), buildings=[house(2., 12.)]))
    assert ok == []
    cases = [(house(2., 2.5), 'degenerate'), (house(5., 15.), 'floating')]
    for b, reason in cases:
        assert building_findings(tile(flat(), buildings=[b]))[0]['reasons'] == [reason]
    assert 'underwater' in building_findings(tile(flat(0.), buildings=[house(0., 9.)]))[0]['reasons']
    assert building_findings(tile(flat(), buildings=[house(5., 15., landmark='x')])) == []


def test_plants_flag_water_paved_and_blocked():
    blocked = np.zeros((T+1, T+1), np.uint8)
    blocked[20, 20] = 1
    plants = [[5, 2., 5, 6, 0, 1], [20, 2., 20, 6, 0, 2]]
    rows = plant_findings(tile(flat(), plants=plants, blocked=blocked.ravel()))
    assert [r['reasons'] for r in rows] == [['building']]
    assert plant_findings(tile(flat(), ROAD, plants=plants[:1]))[0]['reasons'] == ['paved']
    assert plant_findings(tile(flat(), TRAM, plants=plants[:1]))
    assert plant_findings(tile(flat(0.), plants=plants[:1]))[0]['reasons'] == ['water']
    assert plant_findings(tile(flat(), plants=plants[:1])) == []


def test_seams_agree_or_report_the_gap():
    left, right = tile(flat(), i=0), tile(flat(), i=1)
    assert seam_findings(dict(a=left, b=right), ['a', 'b']) == []
    step = flat()
    step[5, 0] += .5
    rows = seam_findings(dict(a=left, b=tile(step, i=1)), ['a', 'b'])
    assert rows == [dict(a=(0, 0), b=(1, 0), gap=.5)]
    step[0, 5] += .5
    below = seam_findings(dict(a=left, b=tile(step, k=1)), ['a', 'b'])
    assert below[0]['gap'] == .5 and below[0]['b'] == (0, 1)


def test_heal_slivers_and_qa_detection():
    from base64 import b64encode
    import numpy as np
    from compiler.layout import GRASS, PAVE, ROAD
    from compiler.space import heal_slivers
    from qa.surface_sanity import sliver_findings

    dim = 192 + 2
    grid = np.full((dim, dim), PAVE, np.uint8)
    grid[:, 60:] = ROAD
    # 1-texel trapped green sliver along seam between PAVE and ROAD
    grid[20:40, 59] = GRASS
    # Real 3-texel wide park verge must NOT be touched
    grid[100:120, 100:103] = GRASS

    tile_before = dict(factor=1, ground=b64encode(grid.tobytes()).decode())
    assert sliver_findings(tile_before) == 20

    healed = heal_slivers(grid)
    assert not (healed[20:40, 59] == GRASS).any()
    assert (healed[100:120, 100:103] == GRASS).all()
    tile_after = dict(factor=1, ground=b64encode(healed.tobytes()).decode())
    assert sliver_findings(tile_after) == 0


def test_filter_paved_plants_drops_road_tram_cycle_and_keeps_pave_and_grass():
    from compiler.bake import filter_paved_plants
    from compiler.layout import CYCLE, GRASS, PAVE, ROAD, TRAM

    factor = 1
    surface = np.full((T + 2, T + 2), GRASS, dtype=np.uint8)
    surface[1 + 10, 1 + 10] = ROAD
    surface[1 + 10, 1 + 20] = TRAM
    surface[1 + 10, 1 + 30] = CYCLE
    surface[1 + 10, 1 + 40] = PAVE
    plants = [
        [10.2, 2.0, 10.2, 1.0, 'flower', 1],   # on ROAD -> drop
        [20.2, 2.0, 10.2, 5.0, 'birch', 2],    # on TRAM -> drop
        [30.2, 2.0, 10.2, 1.5, 'bush', 3],     # on CYCLE -> drop
        [40.2, 2.0, 10.2, 8.0, 'linden', 4],   # on PAVE grating -> keep
        [50.2, 2.0, 10.2, 1.0, 'grass', 5],    # on GRASS -> keep
    ]
    kept = filter_paved_plants(plants, surface, 0, 0, factor)
    assert [p[4] for p in kept] == ['linden', 'grass']


def test_building_findings_exempts_podium_supported_upper_section():
    h = np.full((T + 1, T + 1), 500, dtype=np.int16)  # 5.0 m terrain
    podium = dict(id='podium', base=5.0, top=20.0, rings=[[[[10, 10], [30, 10], [30, 30], [10, 30], [10, 10]]]])
    tower = dict(id='tower', base=19.8, top=65.0, rings=[[[[15, 15], [25, 15], [25, 25], [15, 25], [15, 15]]]])
    floater = dict(id='floater', base=12.0, top=22.0, rings=[[[[50, 50], [60, 50], [60, 60], [50, 60], [50, 50]]]])
    tile = dict(i=0, k=0, h=b64encode(h.tobytes()).decode(), buildings=[podium, tower, floater])
    found = building_findings(tile)
    assert [r['id'] for r in found] == ['floater']
    assert found[0]['reasons'] == ['floating']


def test_heal_slivers_two_pass_clears_stepped_curb_seam():
    from compiler.layout import CURB, GROUND, PAVE
    from compiler.space import heal_slivers

    g = np.full((8, 8), PAVE, dtype=np.uint8)
    g[:, 4] = CURB
    # 2-texel stepped seam along curb/pave boundary (same pattern as tile 5_-18)
    g[3, 3] = GROUND
    g[4, 3] = GROUND
    g[4, 2] = GROUND
    healed = heal_slivers(g)
    assert int((healed[1:-1, 1:-1] == GROUND).sum()) == 0


def test_plants_on_cycle_asphalt_and_road_setts():
    from compiler.bake import filter_paved_plants
    from compiler.layout import ASPHALT_CYCLE, ROADSETTS, SETT

    for factor in (1, 3):
        surface = np.full((T*factor+2, T*factor+2), GRASS, np.uint8)
        surface[1, 1:4] = ASPHALT_CYCLE, ROADSETTS, SETT
        plants = [[-T+(i+.5)/factor, 2., .1, 1., 'bush', i] for i in range(4)]
        assert filter_paved_plants(plants, surface, -1, 0, factor) == plants[2:]


def test_packed_plant_check_flags_generated_plants_on_both_finishes():
    from compiler.layout import ASPHALT_CYCLE, ROADSETTS

    for material in (ASPHALT_CYCLE, ROADSETTS):
        plants = [[1., 2., 3., 1., 'bush', 1], [4., 2., 3., 9., 'maple', 2, 't2']]
        assert plant_findings(tile(flat(), material, plants=plants)) == [
            dict(x=1., z=3., reasons=['paved'])]


def test_surveyed_tree_needs_a_grate_or_a_bed_at_the_trunk():
    from shapely import box
    from compiler.bake import filter_paved_plants
    from compiler.geo import Feature, Layer
    from compiler.layout import ASPHALT_CYCLE, ROADSETTS
    from compiler.paving import GRATE

    streets = Layer([Feature('s1', box(2, 0, 3, 1), dict(alatyyppi=GRATE)),
                     Feature('s2', box(8, 0, 8.3, 1), dict(alatyyppi='Nurmikko'))])
    surface = np.full((T+2, T+2), ASPHALT_CYCLE, np.uint8)
    surface[1, 1:6] = ROADSETTS
    trees = [[x, 2., .5, 9., 'maple', i, f't{i}'] for i, x in enumerate((1.7, 4.6, 8.2, 8.4))]
    plants = trees + [trees[0][:6], trees[2][:6]]
    assert filter_paved_plants(plants, surface, 0, 0, 1, streets) == [trees[0], trees[2]]
