import json

from compiler.cartography import hsy_atlas_green, in_playable_detail, layer
from compiler.geo import ORIGIN
from compiler.sources.hri.fetch import normalize_hsy_collection, write_normalized


def _epsg3879_poly(x0, z0, x1, z1):
    e0, e1 = ORIGIN[0] + x0, ORIGIN[0] + x1
    n0, n1 = ORIGIN[1] - z1, ORIGIN[1] - z0
    return {
        'type': 'Polygon',
        'coordinates': [[[e0, n0], [e1, n0], [e1, n1], [e0, n1], [e0, n0]]],
    }


def test_cartography_layer_covers_stock_osm_fields_meadows_and_parks():
    assert layer({'landuse': 'farmland'}) == 'green'
    assert layer({'landuse': 'meadow'}) == 'green'
    assert layer({'landuse': 'allotments'}) == 'green'
    assert layer({'natural': 'heath'}) == 'green'
    assert layer({'natural': 'wetland'}) == 'green'
    assert layer({'leisure': 'nature_reserve'}) == 'green'
    assert layer({'building': 'apartments'}) == 'buildings'
    assert layer({'building': 'no'}) is None


def test_in_playable_detail_covers_central_and_city_bounds():
    assert in_playable_detail(0, 0) is True
    assert in_playable_detail(4000, 0) is True
    assert in_playable_detail(-20000, -20000) is False


def test_hsy_atlas_green_exports_woodland_and_skips_paving(tmp_path):
    wood = normalize_hsy_collection(
        {'features': [{'id': 'w1', 'geometry': _epsg3879_poly(100, 100, 140, 140), 'properties': {}}]},
        'asuminen_ja_maankaytto:maanpeite_puusto_yli20m_2024',
    )
    pave = normalize_hsy_collection(
        {'features': [{'id': 'p1', 'geometry': _epsg3879_poly(200, 100, 240, 140), 'properties': {}}]},
        'asuminen_ja_maankaytto:maanpeite_paallystetty_tie_2024',
    )
    r1 = write_normalized(tmp_path / 'maanpeite_puusto_yli20m_2024.geojson', wood)
    r2 = write_normalized(tmp_path / 'maanpeite_paallystetty_tie_2024.geojson', pave)
    (tmp_path / 'manifest.json').write_text(json.dumps({'files': [r1, r2]}))

    rings = hsy_atlas_green(root=tmp_path)
    assert len(rings) == 1
    assert rings[0][0] == 'hsy:maanpeite_puusto_yli20m_2024/w1'
    assert len(rings[0][1]) >= 4
    assert hsy_atlas_green(root=tmp_path, workers=2) == rings


def test_atlas_retains_old_context_and_covers_regional_rail():
    from compiler.cartography import atlas_frame

    assert atlas_frame(-12096, -9000, 7680, 2496).bounds == (-13500, -11900, 12700, 5900)
    assert atlas_frame(-19200, -19008, 12672, 4800).bounds == (-19200, -19008, 12700, 5900)
