from hashlib import sha256
from io import BytesIO
from zipfile import ZipFile

import numpy as np
from pyproj import Transformer
import pytest
import rasterio
from rasterio.transform import from_origin

from compiler.sources import metro_ground as ground


def test_station_coverage():
    stations = [station for group in ground.STATIONS.values() for station in group]
    assert len(stations) == len(set(stations)) == 14
    assert len(ground.STATIONS) == 5
    assert ground.STATIONS.keys() <= ground.HASHES.keys()


def test_download_checks_before_install(tmp_path, monkeypatch):
    path = tmp_path / 'metro/L4131E.tif'
    calls = []

    def download(url, timeout):
        calls.append(url)
        return BytesIO(b'sheet')

    monkeypatch.setattr(ground.urllib.request, 'urlopen', download)
    digest = sha256(b'sheet').hexdigest()
    with pytest.raises(FileNotFoundError):
        ground.acquire(path, digest, offline=True)
    assert not calls
    with pytest.raises(ValueError):
        ground.acquire(path, 'wrong', offline=False)
    assert not path.exists()
    assert ground.acquire(path, digest, offline=False).read_bytes() == b'sheet'
    with pytest.raises(ValueError):
        ground.acquire(path, 'wrong', offline=False)
    assert calls == [ground.MML + 'L4131E.tif'] * 2


@pytest.fixture
def cache(tmp_path, monkeypatch):
    name = 'metro/L4131E.tif'
    monkeypatch.setattr(ground, 'STATIONS', {name: ('Finnoo',)})
    (tmp_path / 'metro').mkdir()
    (tmp_path / 'hsl').mkdir()
    project = Transformer.from_crs(3067, 4326, always_xy=True)

    def prepare(crs=3067, resolution=2, second=12, ids=('a', 'b'), offset=2):
        path = tmp_path / name
        with rasterio.open(path, 'w', driver='GTiff', width=2, height=1, count=1,
                           dtype='float32', nodata=-9999, crs=f'EPSG:{crs}',
                           transform=from_origin(380000, 6670000, resolution, resolution)) as ds:
            ds.write(np.array([[0, second]], dtype='float32'), 1)
        monkeypatch.setitem(ground.HASHES, name, sha256(path.read_bytes()).hexdigest())
        rows = ['stop_id,stop_name,stop_lon,stop_lat,vehicle_type,location_type']
        for index, stop in enumerate(ids):
            lon, lat = project.transform(380001 + index * offset, 6669999)
            rows.append(f'{stop},Finnoo,{lon},{lat},1,0')
        rows.extend(['bus,Finnoo,0,0,3,0', 'parent,Finnoo,0,0,1,1'])
        with ZipFile(tmp_path / 'hsl/hsl.zip', 'w') as archive:
            archive.writestr('stops.txt', '\n'.join(rows))
        return tmp_path

    return prepare


def test_both_platforms_include_sea_level(cache, capsys):
    ground.validate(cache(), offline=True)
    assert capsys.readouterr().out.splitlines() == [
        'Finnoo a L4131E.tif 0.00 m N2000',
        'Finnoo b L4131E.tif 12.00 m N2000',
    ]


@pytest.mark.parametrize('options', [dict(second=-9999), dict(second=np.nan),
                                     dict(second=np.inf), dict(offset=4)])
def test_missing_second_sample(cache, options):
    with pytest.raises(ValueError, match='Finnoo b'):
        ground.validate(cache(**options), offline=True)


@pytest.mark.parametrize('options', [dict(crs=3879), dict(resolution=10),
                                     dict(ids=('a',)), dict(ids=('a', 'a')), dict(ids=())])
def test_bad_sheet_or_platform_pair(cache, options):
    with pytest.raises(ValueError, match='Finnoo'):
        ground.validate(cache(**options), offline=True)
