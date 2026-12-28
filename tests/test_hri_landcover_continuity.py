"""Regression tests for HRI/HSY land-cover classification and TPR off-route continuity."""
import json
from types import SimpleNamespace

import numpy as np
import pytest
from rasterio.transform import Affine
import shapely as sh
from shapely.geometry import LineString, Point, Polygon, mapping

from compiler import landcover
from compiler.geo import ORIGIN, Feature, Layer
from compiler.layout import (CYCLE, GRASS, PAVE, ROAD, ROCK, SHRUB, SOIL, STONE, WOOD)
from compiler.path_gaps import classify_gap, repair, sections
from compiler.space import paint, street_entries
from compiler.sources.hri.fetch import (
    METADATA,
    fetch_hsy_layer,
    fetch_hsy_squares,
    normalize_hsy_collection,
    normalize_tpr_routes,
    write_normalized,
)


def _en_box(x0, z0, x1, z1):
    """Convert a local (x east, z south) box to EPSG:3879 (easting, northing)."""
    return sh.box(ORIGIN[0] + x0, ORIGIN[1] - z1, ORIGIN[0] + x1, ORIGIN[1] - z0)


def test_hsy_and_tpr_normalization_and_metadata(tmp_path):
    # Bowtie polygon (invalid) with unverified Z coordinates.
    bowtie_3d = {
        'type': 'Polygon',
        'coordinates': [[
            [25495000.0, 6674000.0, 12.5],
            [25495020.0, 6674020.0, 12.5],
            [25495020.0, 6674000.0, 12.5],
            [25495000.0, 6674020.0, 12.5],
            [25495000.0, 6674000.0, 12.5],
        ]],
    }
    raw = {
        'type': 'FeatureCollection',
        'features': [
            {'id': 'f1', 'properties': {'oid': 101}, 'geometry': bowtie_3d},
            {'id': 'f1_dup', 'properties': {'oid': 101}, 'geometry': bowtie_3d},
            {'id': 'outside', 'properties': {'oid': 102},
             'geometry': mapping(sh.box(25400000, 6600000, 25400010, 6600010))},
        ],
    }
    bounds = (25494990, 6673990, 25495030, 6674030)
    norm = normalize_hsy_collection(raw, 'asuminen_ja_maankaytto:maanpeite_puusto_yli20m_2024', bounds)
    assert norm['crs']['properties']['name'] == 'EPSG:3879'
    assert norm['metadata']['licence'] == 'CC BY 4.0'
    assert norm['metadata']['vertical_datum'] == METADATA['hsy_landcover']['vertical_datum']
    assert len(norm['features']) == 1
    feat = norm['features'][0]
    assert feat['id'] == 'maanpeite_puusto_yli20m_2024/101'
    geom = sh.geometry.shape(feat['geometry'])
    assert geom.is_valid and not geom.has_z

    rec = write_normalized(tmp_path / 'hsy.geojson', norm)
    assert rec['count'] == 1 and len(rec['sha256']) == 64

    tpr_raw = {
        'type': 'FeatureCollection',
        'features': [{
            'id': 'r1',
            'properties': {'route_id': 'tpr-1', 'step_free': True, 'level_supported': True},
            'geometry': mapping(LineString([(25495000, 6674000, 5.0), (25495010, 6674000, 5.0)])),
        }],
    }
    tpr_norm = normalize_tpr_routes(tpr_raw, bounds)
    assert tpr_norm['metadata']['licence'] == 'CC BY 4.0'
    assert len(tpr_norm['features']) == 1
    assert tpr_norm['features'][0]['id'] == 'tpr/tpr-1'
    assert not sh.geometry.shape(tpr_norm['features'][0]['geometry']).has_z


@pytest.mark.parametrize('layer,expected', [
    ('asuminen_ja_maankaytto:maanpeite_puusto_yli20m_2024', WOOD),
    ('maanpeite_puusto_2_10m_2024', SHRUB),
    ('maanpeite_matala_kasvillisuus_2024', GRASS),
    ('maanpeite_avokallio_2024', ROCK),
    ('maanpeite_paljas_maa_2024', SOIL),
    ('maanpeite_paallystetty_tie_2024', PAVE),
    ('unknown_layer', None),
])
def test_hsy_cover_classification(layer, expected):
    result = landcover.hsy_cover(layer)
    if expected is None:
        assert result is None
    else:
        mat, prio = result
        assert mat == expected
        assert prio < -1.0


def test_hsy_off_route_and_negative_controls(tmp_path, monkeypatch):
    """HSY fills unclassified off-route ground (including negative coords) without
    overwriting surveyed streets, courtyards, parks, or tram reservations."""
    hri_dir = tmp_path / 'hri' / 'landcover'
    hri_dir.mkdir(parents=True)

    # Off-route negative-coordinate area around (-2160, -1240)
    x0, z0 = -2160, -1240
    canopy_geo = normalize_hsy_collection(
        {'type': 'FeatureCollection', 'features': [
            {'id': 'c1', 'properties': {'oid': 1}, 'geometry': mapping(_en_box(x0, z0, x0 + 40, z0 + 40))},
        ]},
        'asuminen_ja_maankaytto:maanpeite_puusto_yli20m_2024',
    )
    rock_geo = normalize_hsy_collection(
        {'type': 'FeatureCollection', 'features': [
            {'id': 'r1', 'properties': {'oid': 2}, 'geometry': mapping(_en_box(x0 + 40, z0, x0 + 60, z0 + 40))},
        ]},
        'asuminen_ja_maankaytto:maanpeite_avokallio_2024',
    )
    rec1 = write_normalized(hri_dir / 'maanpeite_puusto_yli20m_2024.geojson', canopy_geo)
    rec2 = write_normalized(hri_dir / 'maanpeite_avokallio_2024.geojson', rock_geo)
    (hri_dir / 'manifest.json').write_text(json.dumps({'files': [rec1, rec2]}))

    monkeypatch.setattr(landcover, 'GEODATA', tmp_path)
    monkeypatch.setattr(landcover, 'relations', lambda: [
        Feature('r_park', sh.box(x0 + 20, z0 + 20, x0 + 30, z0 + 30), dict(material=GRASS, priority=-1)),
    ])

    empty = Layer([])
    # Negative controls: surveyed street, courtyard (place=square), tram track, park relation.
    surveyed_street = Feature('st1', sh.box(x0 + 2, z0 + 2, x0 + 10, z0 + 10), dict(material=ROAD, priority=14))
    courtyard_way = Feature('sq1', LineString(sh.box(x0 + 12, z0 + 2, x0 + 18, z0 + 8).exterior.coords),
                            dict(place='square'))
    tram_track = Feature('tr1', LineString([(x0 + 35, z0), (x0 + 35, z0 + 40)]), {})

    city = SimpleNamespace(
        surfaces=Layer([surveyed_street]),
        counts={},
        tracks=Layer([tram_track]),
        platforms=empty,
        bridges=empty,
        crossings=empty,
        buildings=empty,
        grass_beds=empty,
        trees=empty,
        nodes=empty,
        ways=Layer([courtyard_way]),
        land=SimpleNamespace(sea=empty),
    )

    transform = Affine.translation(x0, z0) @ Affine.scale(1.0)
    before = paint(street_entries(city), (40, 60), transform)
    landcover.complete(city)
    after = paint(street_entries(city), (40, 60), transform)

    assert city.counts['landcover_hsy'] == 2
    # Surveyed street must stay completely unchanged.
    assert np.array_equal(before[before != 0], after[before != 0])
    assert after[5, 5] == ROAD
    # Courtyard must remain unpainted by HSY.
    assert after[5, 15] == 0
    # Tram reservation must remain unpainted by HSY.
    assert after[10, 35] == 0
    # Park OSM relation (-1) must win over HSY canopy (-2.0).
    assert after[25, 25] == GRASS
    # Unclassified off-route ground receives HSY canopy and bare rock.
    assert after[35, 5] == WOOD
    assert after[10, 50] == ROCK

    # Tampering with a manifest-tracked HSY file raises ValueError.
    (hri_dir / 'maanpeite_avokallio_2024.geojson').write_text('{"tampered": true}')
    with pytest.raises(ValueError, match='HSY land-cover source changed'):
        list(landcover.hsy_features(hri_dir))


def test_mapped_rock_shows_through_surveyed_forest_but_not_paving(tmp_path, monkeypatch):
    rock = normalize_hsy_collection(
        {'features': [{'id': 'cliff', 'properties': {}, 'geometry': mapping(_en_box(0, 0, 60, 30))}]},
        'asuminen_ja_maankaytto:maanpeite_avokalliot_2024')
    write_normalized(tmp_path / 'hri/landcover/maanpeite_avokalliot_2024.geojson', rock)
    monkeypatch.setattr(landcover, 'GEODATA', tmp_path)
    # A large forest of OSM, and its own idea of the rock that the surveyed forest hides.
    monkeypatch.setattr(landcover, 'relations', lambda: [
        Feature('r1', sh.box(44, 0, 60, 40), dict(material=WOOD, priority=0))])
    empty = Layer([])
    city = SimpleNamespace(
        surfaces=Layer([
            Feature('forest', sh.box(0, 0, 40, 40), dict(material=WOOD, priority=12)),
            Feature('w1', sh.box(9, 0, 18, 9), dict(material=ROCK, priority=2)),
            Feature('path', sh.box(0, 10, 40, 13), dict(material=PAVE, priority=7)),
            Feature('road', sh.box(20, 0, 26, 40), dict(material=ROAD, priority=14)),
        ]),
        counts={}, tracks=Layer([Feature('tram', LineString([(35, 0), (35, 40)]), {})]),
        platforms=empty, bridges=empty, crossings=empty, grass_beds=empty, trees=empty, nodes=empty, ways=empty,
        buildings=Layer([Feature('house', sh.box(2, 18, 8, 24), {})]), land=SimpleNamespace(sea=empty))
    transform = Affine.translation(0, 0) @ Affine.scale(1.0)
    before = paint(street_entries(city), (40, 60), transform)
    landcover.complete(city)
    after = paint(street_entries(city), (40, 60), transform)

    assert before[5, 5] == WOOD and after[5, 5] == ROCK
    assert before[5, 12] == WOOD and after[5, 12] == ROCK
    assert after[5, 50] == ROCK and after[35, 50] == WOOD, 'rock shows through a mapped forest too'
    assert after[35, 5] == WOOD, 'forest outside the mapped rock stays forest'
    assert after[5, 22] == ROAD
    assert after[11, 5] == before[11, 5], 'a path keeps whatever covered it'
    assert after[20, 5] == WOOD and after[5, 35] == WOOD, 'no rock under a house or on the tracks'
    exposed = [f for f in city.surfaces if f.id.endswith('/exposed')]
    assert [f.get('priority') for f in exposed] == [12.1]


def test_hsy_fetch_refuses_a_truncated_answer(tmp_path, monkeypatch):
    answer = json.dumps({'features': [
        {'id': f'r{i}', 'properties': {}, 'geometry': mapping(_en_box(i, 0, i + 1, 1))} for i in range(3)]}).encode()

    class Response:
        content = answer
        def __enter__(self): return self
        def __exit__(self, *_): return False
        def raise_for_status(self): pass

    monkeypatch.setattr('compiler.sources.hri.fetch.requests.get', lambda *a, **k: Response())
    bounds = (ORIGIN[0], ORIGIN[1] - 1, ORIGIN[0] + 3, ORIGIN[1])
    layer = 'asuminen_ja_maankaytto:maanpeite_avokalliot_2024'
    with pytest.raises(ValueError, match='reached 3 features'):
        fetch_hsy_layer(layer, bounds, tmp_path, max_features=3)
    assert not list(tmp_path.iterdir())
    assert fetch_hsy_layer(layer, bounds, tmp_path, max_features=4)['count'] == 3


def test_hsy_squares_keep_every_patch_once_and_match_the_service_count(tmp_path, monkeypatch):
    # Patch 1 crosses the squares' shared edge. Patches 0 and 2 share an object id.
    rows = [{'id': f'x.{i}', 'properties': {'kohde_id': 'same' if i != 1 else 'other'},
             'geometry': mapping(_en_box(4 * i, 0, 4 * i + 3, 1))} for i in range(3)]
    e, n = ORIGIN
    squares = {e: rows[:2], e + 5: rows[1:]}
    total = 3

    class Response:
        def __init__(self, params):
            self.content = json.dumps({'features': squares.get(params.get('west'), [])}).encode()
            self.text = f'<c numberMatched="{total}"/>'
        def __enter__(self): return self
        def __exit__(self, *_): return False
        def raise_for_status(self): pass

    def get(url, params=None, **_):
        west = None if params else float(url.split('bbox=')[1].split('%2C')[0])
        return Response({'west': west})

    monkeypatch.setattr('compiler.sources.hri.fetch.requests.get', get)
    layer = 'asuminen_ja_maankaytto:maanpeite_paljas_maa_2024'
    bounds = (e, n - 5, e + 10, n)
    records = fetch_hsy_squares(layer, bounds, tmp_path, 5)
    assert [r['count'] for r in records] == [2, 1]
    ids = [f['id'] for r in records for f in json.loads((tmp_path / r['path']).read_text())['features']]
    assert ids == ['maanpeite_paljas_maa_2024/other', 'maanpeite_paljas_maa_2024/same', 'maanpeite_paljas_maa_2024/same.2']
    total = 4
    with pytest.raises(ValueError, match='has 4 features, fetched 3'):
        fetch_hsy_squares(layer, bounds, tmp_path, 5)


def _off_route_city(material=PAVE, origin=(0.0, 0.0), tpr_routes=None, slope=0.0):
    ox, oz = origin
    banks = [
        Feature('w_left', sh.box(ox - 3, oz - 1, ox, oz + 4),
                dict(material=material, priority=8, source='way_l')),
        Feature('w_right', sh.box(ox + 1 / 3, oz - 1, ox + 3, oz + 4),
                dict(material=material, priority=8, source='way_r')),
    ]
    ways = [
        Feature('way_l', LineString([(ox - 2, oz - 1), (ox - 2, oz + 4)]), dict(highway='footway')),
        Feature('way_r', LineString([(ox + 2, oz - 1), (ox + 2, oz + 4)]), dict(highway='footway')),
    ]
    empty = Layer([])
    land = SimpleNamespace(
        sea=empty,
        height=lambda xy: (xy[:, 0] - ox) * slope,
        in_water=lambda xy: np.zeros(len(xy), bool),
    )
    return SimpleNamespace(
        land=land,
        surfaces=Layer(banks),
        streets=empty,
        tracks=empty,
        platforms=empty,
        crossings=empty,
        bridges=empty,
        buildings=empty,
        trees=empty,
        grass_beds=empty,
        nodes=empty,
        ways=Layer(ways),
        accessibility_routes=Layer(tpr_routes or []),
    )


def test_off_route_tpr_continuity_and_unknown_flags():
    ox, oz = -2165.0, -1250.0
    bounds = (ox, oz, ox + 1 / 3, oz + 3)

    # Without TPR route, off-route OSM-only gap is flagged unknown (no invented geometry).
    city_no_tpr = _off_route_city(PAVE, origin=(ox, oz))
    status, reason, patch = classify_gap(city_no_tpr, 'x', PAVE, bounds)
    assert status == 'unknown' and reason == 'no_municipal_or_tpr_support' and patch is None
    assert repair(city_no_tpr, 'x', PAVE, bounds) is None

    # With step-free, level-supported TPR route, walk/cycle gap is repaired at negative coords.
    tpr_ok = Feature(
        'tpr/route-42',
        LineString([(ox - 2, oz + 1.5), (ox + 2, oz + 1.5)]),
        dict(step_free=True, level_supported=True),
    )
    city_ok = _off_route_city(PAVE, origin=(ox, oz), tpr_routes=[tpr_ok])
    status, reason, patch = classify_gap(city_ok, 'x', PAVE, bounds)
    assert status == 'repaired' and reason == 'ok' and patch is not None
    assert patch.get('material') == PAVE
    assert patch.get('tpr_routes') == ['tpr/route-42']

    # Road mode cannot be repaired via TPR walk/cycle route alone.
    city_road = _off_route_city(ROAD, origin=(ox, oz), tpr_routes=[tpr_ok])
    status, reason, patch = classify_gap(city_road, 'x', ROAD, bounds)
    assert status == 'unknown' and patch is None

    # Unsupported level (level_supported=False or steep slope) stays unknown.
    tpr_unlevel = Feature(
        'tpr/route-unlevel',
        LineString([(ox - 2, oz + 1.5), (ox + 2, oz + 1.5)]),
        dict(step_free=True, level_supported=False),
    )
    status, _, patch = classify_gap(_off_route_city(CYCLE, origin=(ox, oz), tpr_routes=[tpr_unlevel]),
                                    'x', CYCLE, bounds)
    assert status == 'unknown' and patch is None

    status, reason, patch = classify_gap(_off_route_city(PAVE, origin=(ox, oz), tpr_routes=[tpr_ok], slope=2.0),
                                         'x', PAVE, bounds)
    assert status == 'unknown' and reason == 'unsupported_level' and patch is None

    # Missing neighbour bank stays unknown.
    city_missing = _off_route_city(PAVE, origin=(ox, oz), tpr_routes=[tpr_ok])
    city_missing.surfaces = Layer([city_missing.surfaces.by_id['w_left']])
    status, reason, patch = classify_gap(city_missing, 'x', PAVE, bounds)
    assert status == 'unknown' and reason == 'missing_or_ambiguous_bank' and patch is None


def test_motorway_shoulders_are_asphalt_and_street_verges_stay_paving():
    from types import SimpleNamespace
    import shapely as sh
    from compiler.geo import Feature, Layer
    from compiler.landcover import HSY_CLASS, shoulders
    from compiler.layout import PAVE, ROAD

    def way(key, z, **tags):
        return Feature(key, sh.LineString([(0, z), (100, z)]), tags)

    city = SimpleNamespace(ways=Layer([way('fast', 0, highway='motorway'), way('slow', 100, highway='residential'),
                                       way('deep', 200, highway='trunk', tunnel='yes', layer='-1')]))
    paved = HSY_CLASS['maanpeite_paallystetty_tie_2024'][1]
    yard = HSY_CLASS['maanpeite_muu_paallystetty_pinta_2024'][1]
    strips = [Feature(f'{z}/{p}', sh.box(0, z-8, 100, z+20), dict(material=PAVE, priority=p, source='hsy'))
              for z in (0, 100, 200) for p in (paved, yard)]
    out = list(shoulders(city, strips))
    assert [f.id for f in out] == [f'0/{paved}/shoulder'] and out[0].get('material') == ROAD
    assert out[0].g.area == 100*19 and paved < out[0].get('priority') < -2.78


def test_landcover_inventory_applies_to_the_selected_layers(tmp_path):
    rock = normalize_hsy_collection(
        {'features': [{'id': 'rock', 'geometry': mapping(_en_box(0, 0, 15, 15))}]},
        'maanpeite_avokalliot_2024')
    row = write_normalized(tmp_path/'rock.geojson', rock)
    lost = dict(row, path='trees.geojson')
    (tmp_path/'manifest.json').write_text(json.dumps({'files': [row, lost]}))
    assert len(list(landcover.hsy_features(tmp_path, 'rock*'))) == 1
    with pytest.raises(ValueError, match='trees.geojson'):
        list(landcover.hsy_features(tmp_path))
