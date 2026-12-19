"""Fetch and check ground coverage at the remaining Metro platforms."""
import argparse
import csv
from io import TextIOWrapper
import math
from pathlib import Path
import shutil
import sys
import tempfile
import urllib.request
from zipfile import ZipFile

import numpy as np
from pyproj import Transformer
import rasterio

from sources.extent.build import BASE_HASHES, CACHE, MML, PINS, check

STATIONS = {
    'nls/2m/L4133F.tif': ('Puotila', 'Rastila', 'Vuosaari'),
    'extent/raw/L4134E.tif': ('Myllypuro', 'Kontula', 'Mellunmäki'),
    'extent/raw/L4131H.tif': ('Urheilupuisto', 'Niittykumpu'),
    'extent/raw/L4131G.tif': ('Matinkylä',),
    'metro/L4131E.tif': ('Finnoo', 'Kaitaa', 'Soukka', 'Espoonlahti', 'Kivenlahti'),
}
HASHES = {
    **PINS,
    **{'extent/raw/' + name: sha for sha, name in
       (line.split() for line in BASE_HASHES.with_name('sheets.sha256').read_text().splitlines())},
    'metro/L4131E.tif': '4082e4803efcaa200a1ef31e754d3727c930ad4311de21c2ee9e2bd519c8fab9',
}
PROJECT = Transformer.from_crs(4326, 3067, always_xy=True)


def acquire(path, expected, offline):
    if path.exists() or offline:
        return check(path, expected)
    path.parent.mkdir(parents=True, exist_ok=True)
    with tempfile.TemporaryDirectory(dir=path.parent) as tmp:
        part = Path(tmp) / path.name
        with urllib.request.urlopen(MML + path.name, timeout=90) as response, part.open('wb') as out:
            shutil.copyfileobj(response, out)
        check(part, expected).replace(path)
    return path


def platforms(feed):
    stops = {station: [] for stations in STATIONS.values() for station in stations}
    with ZipFile(feed) as archive, archive.open('stops.txt') as raw:
        for row in csv.DictReader(TextIOWrapper(raw, encoding='utf-8-sig')):
            name = row['stop_name']
            if name in stops and row['vehicle_type'] == '1' and row['location_type'] in ('', '0'):
                stops[name].append(row)
    return stops


def sample(sheet, row):
    x, y = PROJECT.transform(float(row['stop_lon']), float(row['stop_lat']))
    if math.isfinite(x) and math.isfinite(y):
        i, j = sheet.index(x, y)
        if 0 <= i < sheet.height and 0 <= j < sheet.width:
            height = next(sheet.sample([(x, y)], indexes=1, masked=True))[0]
            if not np.ma.is_masked(height) and math.isfinite(height):
                return float(height)
    raise ValueError('missing ground sample')


def check_platforms(sheet, stations, stops):
    errors = []
    for station in stations:
        rows = stops[station]
        ids = {row['stop_id'] for row in rows}
        if len(rows) != 2 or len(ids) != 2 or '' in ids:
            errors.append(f'{station}: expected two platforms, found {sorted(ids)}')
            continue
        for row in rows:
            label = f"{station} {row['stop_id']} {Path(sheet.name).name}"
            try:
                print(f'{label} {sample(sheet, row):.2f} m N2000')
            except ValueError as error:
                errors.append(f'{label}: {error}')
    return errors


def validate(cache, offline):
    stops = platforms(cache / 'hsl/hsl.zip')
    errors = []
    for name, stations in STATIONS.items():
        try:
            path = acquire(cache / name, HASHES[name], offline)
            with rasterio.open(path) as sheet:
                if sheet.crs != rasterio.crs.CRS.from_epsg(3067) or sheet.res != (2, 2):
                    raise ValueError('expected EPSG:3067 at 2 m resolution')
                errors.extend(check_platforms(sheet, stations, stops))
        except (OSError, ValueError, rasterio.errors.RasterioIOError) as error:
            errors.append(f"{name} ({', '.join(stations)}): {error}")
    if errors:
        raise ValueError('\n'.join(errors))


if __name__ == '__main__':
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('--cache', type=Path, default=CACHE)
    parser.add_argument('--offline', action='store_true', help='only check cached sheets')
    args = parser.parse_args()
    try:
        validate(args.cache, args.offline)
    except (OSError, ValueError) as error:
        sys.exit(str(error))
