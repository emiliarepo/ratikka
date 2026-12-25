import json
from types import SimpleNamespace
import numpy as np
from shapely import LineString, box, points

from compiler.geo import GRID, ORIGIN, X0, Z0, Feature, Layer
from compiler.landcover import HSY_CANOPY_HEIGHT, hsy_canopy_height, hsy_cover, hsy_features
from compiler.layout import GRASS, WOOD
from compiler.space import Space, on_track
from compiler.sources.hri.fetch import fetch_hri_bundle, normalize_hsy_collection, write_normalized


def _epsg3879_poly(x0, z0, x1, z1):
    e0, e1 = ORIGIN[0] + x0, ORIGIN[0] + x1
    n0, n1 = ORIGIN[1] - z1, ORIGIN[1] - z0
    return {
        'type': 'Polygon',
        'coordinates': [[[e0, n0], [e1, n0], [e1, n1], [e0, n1], [e0, n0]]],
    }


def test_hsy_canopy_height_and_pelto_classification():
    assert hsy_canopy_height('asuminen_ja_maankaytto:maanpeite_puusto_yli20m_2024') == 22.0
    assert hsy_canopy_height('maanpeite_puusto_15_20m_2024') == 17.5
    assert hsy_canopy_height('maanpeite_puusto_10_15m_2024') == 12.5
    assert hsy_canopy_height('maanpeite_puusto_2_10m_2024') == 6.0
    assert hsy_canopy_height('maanpeite_avokallio_2024') == 0.0
    assert (
        HSY_CANOPY_HEIGHT['maanpeite_puusto_yli20m_2024']
        > HSY_CANOPY_HEIGHT['maanpeite_puusto_15_20m_2024']
        > HSY_CANOPY_HEIGHT['maanpeite_puusto_10_15m_2024']
        > HSY_CANOPY_HEIGHT['maanpeite_puusto_2_10m_2024']
    )
    mat, prio = hsy_cover('asuminen_ja_maankaytto:maanpeite_pelto_2024')
    assert mat == GRASS
    assert prio < -2.0


def test_hsy_features_preserves_canopy_height(tmp_path):
    tall = normalize_hsy_collection(
        {'features': [{'id': 'tall-1', 'geometry': _epsg3879_poly(10, 10, 40, 40), 'properties': {}}]},
        'asuminen_ja_maankaytto:maanpeite_puusto_yli20m_2024',
    )
    field = normalize_hsy_collection(
        {'features': [{'id': 'field-1', 'geometry': _epsg3879_poly(50, 10, 80, 40), 'properties': {}}]},
        'asuminen_ja_maankaytto:maanpeite_pelto_2024',
    )
    r1 = write_normalized(tmp_path / 'maanpeite_puusto_yli20m_2024.geojson', tall)
    r2 = write_normalized(tmp_path / 'maanpeite_pelto_2024.geojson', field)
    (tmp_path / 'manifest.json').write_text(json.dumps({'files': [r1, r2]}))

    feats = {f.id: f for f in hsy_features(tmp_path)}
    assert feats['hsy:maanpeite_puusto_yli20m_2024/tall-1'].get('material') == WOOD
    assert feats['hsy:maanpeite_puusto_yli20m_2024/tall-1'].get('canopy_m') == 22.0
    assert feats['hsy:maanpeite_pelto_2024/field-1'].get('material') == GRASS
    assert feats['hsy:maanpeite_pelto_2024/field-1'].get('canopy_m') is None


def test_fetch_hri_bundle_writes_manifest(tmp_path, monkeypatch):
    def fake_fetch(layer, bounds, out_dir, max_features=5000):
        short = layer.split(':')[-1]
        norm = normalize_hsy_collection(
            {'features': [{'id': 'b1', 'geometry': _epsg3879_poly(0, 0, 25, 25), 'properties': {}}]},
            layer,
        )
        return write_normalized(out_dir / f'{short}.geojson', norm)

    monkeypatch.setattr('compiler.sources.hri.fetch.fetch_hsy_layer', fake_fetch)
    layers = (
        'asuminen_ja_maankaytto:maanpeite_puusto_15_20m_2024',
        'asuminen_ja_maankaytto:maanpeite_avokallio_2024',
    )
    manifest = fetch_hri_bundle((25496000, 6672000, 25498000, 6674000), out_dir=tmp_path, layers=layers)
    assert len(manifest['files']) == 2
    assert (tmp_path / 'manifest.json').exists()
    loaded = list(hsy_features(tmp_path))
    assert len(loaded) == 2


def test_understory_scales_tree_height_from_hsy_canopy_without_changing_baseline():
    def run_understory(canopy_value):
        space = object.__new__(Space)
        space.ground = np.zeros(GRID, dtype=np.uint8)
        space.ground[0 - Z0:192 - Z0, 0 - X0:192 - X0] = WOOD
        space.forbid = np.zeros(GRID, dtype=bool)
        if canopy_value is not None:
            space.canopy = np.zeros(GRID, dtype=np.uint8)
            space.canopy[0 - Z0:192 - Z0, 0 - X0:192 - X0] = canopy_value
        else:
            space.canopy = None
        space.plants = {(0, 0): []}
        space.greens = Layer([])
        space.city = SimpleNamespace(
            land=SimpleNamespace(
                height=lambda pts: np.full(len(pts), 4.0, dtype=np.float32),
                sea=Layer([]),
            ),
            tracks=Layer([]),
            buildings=Layer([]),
            platforms=Layer([]),
            ways=Layer([]),
        )
        return space.understory(0, 0, box(0, 0, 192, 192), distance=500.0)

    baseline = run_understory(None)
    mid_canopy = run_understory(12)
    tall_canopy = run_understory(22)

    base_trees = [p[3] for p in baseline if p[4] in ('pine', 'spruce', 'birch', 'linden')]
    mid_trees = [p[3] for p in mid_canopy if p[4] in ('pine', 'spruce', 'birch', 'linden')]
    tall_trees = [p[3] for p in tall_canopy if p[4] in ('pine', 'spruce', 'birch', 'linden')]

    assert len(base_trees) > 20
    assert len(tall_trees) == len(base_trees)
    assert np.mean(tall_trees) > np.mean(mid_trees) * 1.6
    assert np.mean(tall_trees) > 19.0
    assert 10.0 < np.mean(mid_trees) < 14.0


def test_nothing_grows_beside_a_mapped_railway_and_a_tunnel_leaves_the_wood_above_it():
    def rail(key, x, **tags):
        return Feature(key, LineString([(x, -50), (x, 50)]), dict(railway='rail', **tags))
    ways = Layer([rail('bridge', 10, bridge='yes', layer='1'), rail('tunnel', 40, tunnel='yes'), rail('old', 60)])
    ways.by_id['old'].p['railway'] = 'abandoned'
    spots = points([(12, 0), (15, 0), (40, 0), (60, 0)])
    assert on_track(ways, box(0, 0, 70, 10), spots, 3.25).tolist() == [True, False, False, False]
