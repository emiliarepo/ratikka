"""Public Helsinki GeoServer extracts. Run from repository root."""
import hashlib
import json
from datetime import datetime, timezone
from pathlib import Path

import requests
from requests.adapters import HTTPAdapter
from urllib3.util.retry import Retry

ROOT = Path('.local/sources/helsinki')
RAW = ROOT / 'raw'
OUT = ROOT / 'normalized'
BBOX = (25495900, 6672000, 25504200, 6675800)
BASE = 'https://kartta.hel.fi/ws/geoserver/avoindata/'
LAYERS = dict(buildings='Rakennukset_alue_rekisteritiedot', trees='Puurekisteri_piste',
              water='Merialue_kantakartasta', streets='YLRE_Katu_ja_viherosat_kaikki_alue')
session = requests.Session()
session.mount('https://', HTTPAdapter(max_retries=Retry(total=3, backoff_factor=2,
                                                      status_forcelist=[429, 502, 503, 504])))


def sha(path):
    with path.open('rb') as f:
        return hashlib.file_digest(f, 'sha256').hexdigest()


def acquire(name, url, magic):
    RAW.mkdir(parents=True, exist_ok=True)
    path = RAW / name
    meta = RAW / (name + '.json')
    if meta.exists() and path.exists():
        record = json.loads(meta.read_text())
        if record['url'] != url or record['sha256'] != sha(path):
            raise ValueError(f'Cache mismatch: {path}')
        return path
    print(name, flush=True)
    tmp = path.with_suffix('.part')
    with session.get(url, stream=True, timeout=(15, 150)) as r:
        r.raise_for_status()
        with tmp.open('wb') as f:
            for chunk in r.iter_content(262144):
                f.write(chunk)
    with tmp.open('rb') as f:
        start = f.read(500)
        if magic not in start:
            raise ValueError(start)
    tmp.replace(path)
    meta.write_text(json.dumps(dict(url=url, retrieved=datetime.now(timezone.utc).isoformat(),
                                    bytes=path.stat().st_size, sha256=sha(path)), indent=2))
    return path


def wfs(key):
    bbox = ','.join(map(str, BBOX))
    return acquire(key+'.geojson', BASE+'wfs?service=WFS&version=2.0.0&request=GetFeature'
                   f'&typeNames=avoindata:{LAYERS[key]}&outputFormat=application/json'
                   f'&srsName=EPSG:3879&bbox={bbox},EPSG:3879', b'FeatureCollection')


def dem():
    bbox = ','.join(map(str, BBOX))
    return acquire('terrain.tif', BASE+'wcs?service=WCS&version=1.0.0&request=GetCoverage'
                   f'&coverage=avoindata:Korkeusmalli_2021_1m&bbox={bbox}'
                   '&crs=EPSG:3879&resx=1&resy=1&format=GeoTIFF', b'MM')


if __name__ == '__main__':
    for key in LAYERS:
        print(json.loads(wfs(key).read_bytes())['numberReturned'])
    dem()
