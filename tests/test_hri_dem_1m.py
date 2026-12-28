"""Tests for Helsinki 1 m LiDAR bare-earth DEM ingestion and terrain sharpening."""
from hashlib import sha256
import json
from pathlib import Path

import numpy as np
import pytest
import rasterio
from rasterio.transform import Affine, from_origin

from compiler import terrain
from compiler.sources.hri import dem as hri_dem


def _write_tif(path: Path, arr: np.ndarray, min_e: float, max_n: float):
    transform = from_origin(min_e, max_n, 1.0, 1.0)
    with rasterio.open(
        path, 'w', driver='GTiff', height=arr.shape[0], width=arr.shape[1],
        count=1, dtype='float32', crs='EPSG:3879', transform=transform, nodata=float('nan'),
    ) as dst:
        dst.write(arr.astype(np.float32), 1)


def test_wcs_params_and_metadata():
    params = dict(hri_dem.wcs_params(25497000, 6671800, 25497256, 6672056))
    assert params['service'] == 'WCS'
    assert params['version'] == '2.0.1'
    assert params['CoverageId'] == 'avoindata__Korkeusmalli_2021_1m'
    assert params['format'] == 'image/tiff'
    assert hri_dem.METADATA['licence'] == 'CC BY 4.0'
    assert hri_dem.METADATA['crs'] == 'EPSG:3879'
    assert 'N2000' in hri_dem.METADATA['vertical_crs']


def test_fetch_dem_mosaic_assembles_tiles_and_manifest(tmp_path, monkeypatch):
    def fake_tile(e0, n0, e1, n1, coverage=hri_dem.COVERAGE_ID, timeout=60):
        arr = np.full((n1 - n0, e1 - e0), float((e0 - 25497000) * 0.1 + 5.0), dtype=np.float32)
        return arr, from_origin(e0, n1, 1.0, 1.0)

    monkeypatch.setattr(hri_dem, 'fetch_tile', fake_tile)
    out = tmp_path / 'dem_1m.tif'
    manifest = hri_dem.fetch_dem_mosaic((25497000, 6672000, 25497020, 6672016), out_path=out, tile_size=10)
    assert manifest['tiles'] == 4
    assert manifest['width'] == 20
    assert manifest['height'] == 16
    assert manifest['valid_fraction'] == pytest.approx(1.0)
    assert manifest['sha256'] == sha256(out.read_bytes()).hexdigest()
    assert out.with_suffix('.manifest.json').is_file()
    with rasterio.open(out) as src:
        data = src.read(1)
        assert data.shape == (16, 20)
        assert data[0, 0] == pytest.approx(5.0)
        assert data[0, 15] == pytest.approx(6.0)


def test_apply_lidar_1m_sharpens_cliffs_guards_outliers_and_checks_hash(tmp_path, monkeypatch):
    # Tiny 16x16 local grid aligned at ORIGIN + (0, 0)
    origin_e, origin_n = 25497000.0, 6673000.0
    monkeypatch.setattr(terrain, 'PROJECTED', Affine.translation(origin_e - 0.5, origin_n + 0.5) @ Affine.scale(1, -1))

    base = np.full((16, 16), 10.0, dtype=np.float32)
    base[:, 0] = 0.0  # sea edge

    # Absent file -> unchanged
    missing = terrain.apply_lidar_1m(base, path=tmp_path / 'none.tif')
    assert np.array_equal(missing, base)

    # 1 m LiDAR with a crisp +1.2 m rock outcrop step, a > 1.5 m construction pit, and a NaN hole
    lidar = np.full((16, 16), 10.0, dtype=np.float32)
    lidar[4:10, 6:12] = 11.2   # sharp cliff step (+1.2 m, within 1.5 m guard)
    lidar[2, 2] = 6.0          # -4 m 2021 excavation pit (must be rejected)
    lidar[12, 12] = np.nan     # nodata hole (must keep base)
    lidar[:, 0] = 0.05         # below SEA_LEVEL (must keep base)

    tif = tmp_path / 'dem_1m.tif'
    _write_tif(tif, lidar, origin_e - 0.5, origin_n + 0.5)
    manifest = {'sha256': sha256(tif.read_bytes()).hexdigest()}
    tif.with_suffix('.manifest.json').write_text(json.dumps(manifest))

    out = terrain.apply_lidar_1m(base, path=tif)
    # High-pass detail sharpens the outcrop crest above base while keeping flat ground unchanged
    assert out[4, 6] > 10.2
    assert out[2, 2] == pytest.approx(10.0)
    assert out[12, 12] == pytest.approx(10.0)
    assert out[5, 0] == pytest.approx(0.0)
    # Zero-mean high-pass keeps overall mean elevation within 10 cm of base
    assert abs(float(out[1:15, 1:15].mean()) - 10.0) < 0.10

    # Tampered manifest raises
    tif.with_suffix('.manifest.json').write_text(json.dumps({'sha256': '0' * 64}))
    with pytest.raises(ValueError, match='1 m LiDAR DEM changed'):
        terrain.apply_lidar_1m(base, path=tif)


def test_apply_lidar_1m_has_no_seams_between_strips(tmp_path, monkeypatch):
    monkeypatch.setattr(terrain, 'PROJECTED', Affine.translation(-0.5, 2100.5) @ Affine.scale(1, -1))
    rng = np.random.default_rng(1)
    base = rng.uniform(5, 6, (2100, 12)).astype(np.float32)
    lidar = base + rng.uniform(-1.8, 1.8, base.shape).astype(np.float32)
    tif = tmp_path / 'dem_1m.tif'
    _write_tif(tif, lidar, -0.5, 2100.5)

    valid = np.abs(lidar - base) <= 1.5
    res = np.where(valid, lidar - base, 0).astype(np.float32)
    detail = np.clip(res - terrain.gaussian_filter(res, sigma=1.5), -.75, .75)
    assert np.array_equal(terrain.apply_lidar_1m(base, path=tif), np.where(valid, base + detail, base))


@pytest.mark.parametrize('shape, transform', [
    ((2, 1), from_origin(25497000, 6673002, 1, 1)),
    ((3, 2), from_origin(25497000, 6673002, 1, 1)),
    ((2, 2), from_origin(25497001, 6673002, 1, 1)),
    ((2, 2), from_origin(25497000, 6673002, 1, 2)),
])
def test_mosaic_refuses_another_grid(tmp_path, monkeypatch, shape, transform):
    monkeypatch.setattr(hri_dem, 'fetch_tile', lambda *args, **kwargs: (np.ones(shape), transform))
    out = tmp_path/'dem.tif'
    with pytest.raises(ValueError, match='25497000'):
        hri_dem.fetch_dem_mosaic((25497000, 6673000, 25497002, 6673002), out)
    assert not out.exists()
