"""Fetch Helsinki's 1 m LiDAR bare-earth DEM (Korkeusmalli_2021_1m) via WCS 2.0.1."""
from datetime import datetime, timezone
from hashlib import sha256
import json
from pathlib import Path

import numpy as np
import rasterio
from rasterio.io import MemoryFile
from rasterio.transform import from_origin
import requests

HEL_WCS = 'https://kartta.hel.fi/ws/geoserver/avoindata/wcs'
COVERAGE_ID = 'avoindata__Korkeusmalli_2021_1m'
ROOT = Path(__file__).resolve().parents[3] / '.local/sources/hri'

METADATA = {
    'source': 'City of Helsinki 1 m LiDAR DEM (Korkeusmalli 2021)',
    'coverage': COVERAGE_ID,
    'endpoint': HEL_WCS,
    'licence': 'CC BY 4.0',
    'crs': 'EPSG:3879',
    'vertical_crs': 'N2000 (EPSG:3900)',
}


def wcs_params(min_e, min_n, max_e, max_n, coverage=COVERAGE_ID):
    """Build WCS 2.0.1 GetCoverage query parameters for an EPSG:3879 bounding box."""
    return [
        ('service', 'WCS'),
        ('version', '2.0.1'),
        ('request', 'GetCoverage'),
        ('CoverageId', coverage),
        ('format', 'image/tiff'),
        ('subset', f'E({min_e},{max_e})'),
        ('subset', f'N({min_n},{max_n})'),
    ]


def fetch_tile(min_e, min_n, max_e, max_n, coverage=COVERAGE_ID, timeout=60):
    """Fetch a single 1 m float32 GeoTIFF tile from Helsinki WCS and return (array, transform)."""
    response = requests.get(HEL_WCS, params=wcs_params(min_e, min_n, max_e, max_n, coverage), timeout=timeout)
    response.raise_for_status()
    with MemoryFile(response.content) as mem, mem.open() as src:
        data = src.read(1).astype(np.float32)
        if src.nodata is not None:
            data = np.where(data == src.nodata, np.nan, data)
        data = np.where((data < -100.0) | (data > 500.0), np.nan, data)
        return data, src.transform


def fetch_dem_mosaic(bounds, out_path=ROOT / 'dem_1m.tif', tile_size=1024, coverage=COVERAGE_ID):
    """Fetch a tiled 1 m LiDAR DEM mosaic for an EPSG:3879 bbox and write GeoTIFF + manifest."""
    min_e, min_n, max_e, max_n = (int(round(v)) for v in bounds)
    if max_e <= min_e or max_n <= min_n:
        raise ValueError(f'Invalid DEM bounds: {bounds}')
    width = max_e - min_e
    height = max_n - min_n
    mosaic = np.full((height, width), np.nan, dtype=np.float32)

    tiles = 0
    for e0 in range(min_e, max_e, tile_size):
        e1 = min(e0 + tile_size, max_e)
        for n0 in range(min_n, max_n, tile_size):
            n1 = min(n0 + tile_size, max_n)
            arr, _ = fetch_tile(e0, n0, e1, n1, coverage=coverage)
            h_tile, w_tile = arr.shape
            row0 = max_n - n1
            col0 = e0 - min_e
            r_end = min(row0 + h_tile, height)
            c_end = min(col0 + w_tile, width)
            mosaic[row0:r_end, col0:c_end] = arr[:r_end - row0, :c_end - col0]
            tiles += 1

    out_path = Path(out_path)
    out_path.parent.mkdir(parents=True, exist_ok=True)
    transform = from_origin(float(min_e), float(max_n), 1.0, 1.0)
    with rasterio.open(
        out_path,
        'w',
        driver='GTiff',
        height=height,
        width=width,
        count=1,
        dtype='float32',
        crs='EPSG:3879',
        transform=transform,
        nodata=float('nan'),
        compress='deflate',
        tiled=True,
    ) as dst:
        dst.write(mosaic, 1)

    digest = sha256(out_path.read_bytes()).hexdigest()
    manifest = {
        'metadata': dict(METADATA),
        'bounds': [min_e, min_n, max_e, max_n],
        'width': width,
        'height': height,
        'tiles': tiles,
        'valid_fraction': float(np.mean(np.isfinite(mosaic))),
        'generated': datetime.now(timezone.utc).isoformat(),
        'file': out_path.name,
        'sha256': digest,
    }
    manifest_path = out_path.with_suffix('.manifest.json')
    manifest_path.write_text(json.dumps(manifest, ensure_ascii=False, indent=2) + '\n')
    return manifest


if __name__ == '__main__':
    import argparse

    parser = argparse.ArgumentParser(description='Fetch Helsinki 1 m LiDAR DEM via WCS 2.0.1 (EPSG:3879).')
    parser.add_argument('--bbox', nargs=4, type=float, metavar=('MIN_E', 'MIN_N', 'MAX_E', 'MAX_N'),
                        default=(25492392.0, 6670504.0, 25504104.0, 6678568.0))
    parser.add_argument('--out', type=Path, default=ROOT / 'dem_1m.tif')
    parser.add_argument('--tile-size', type=int, default=1024)
    args = parser.parse_args()
    info = fetch_dem_mosaic(tuple(args.bbox), out_path=args.out, tile_size=args.tile_size)
    print(f"Fetched {info['width']}x{info['height']} 1m DEM ({info['tiles']} tiles, "
          f"{info['valid_fraction']:.1%} valid) into {args.out}")
