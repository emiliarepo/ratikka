from base64 import b64encode

import numpy as np

from compiler.geo import T
from compiler.landcover import HSY_CLASS
from compiler.layout import PAVE, ROAD, GRASS, TRAM, DECKING
from qa.surface_sanity import steep_surfaces, prop_findings, STEEP


def b64(a):
    return b64encode(np.ascontiguousarray(a)).decode()


def tile(h, material=GRASS, props=(), buildings=()):
    ground = np.full((T+2, T+2), material, np.uint8)
    return dict(i=0, k=0, factor=1, h=b64(np.rint(h*100).astype('<i2')), ground=b64(ground),
                props=list(props), buildings=list(buildings))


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
