"""Fetch the independent ground and OSM layers. Cache raw data outside Git."""
import argparse
import csv
import hashlib
import json
from pathlib import Path
from datetime import datetime, timezone

import requests
from requests.adapters import HTTPAdapter
from urllib3.util.retry import Retry

ROOT = Path(__file__).resolve().parents[2]
CACHE = ROOT / '.local/sources'
INDEX = CACHE / 'ground.json'
OSM = 'https://download.bbbike.org/osm/bbbike/Helsinki/Helsinki.osm.pbf'
MML = 'https://www.nic.funet.fi/index/geodata/mml/'
LAND = {f'nls/2m/L4133{letter}.tif': f'{MML}dem2m/2008_latest/L4/L41/L4133{letter}.tif'
        for letter in 'ABCDEFGH'}
LAND.update({f'nls/L413{i}.tif': f'{MML}dem10m/2019/L4/L41/L413{i}.tif' for i in '1234'})
LAND['osm/Helsinki.osm.pbf'] = OSM


def sha(path):
    with path.open('rb') as stream:
        return hashlib.file_digest(stream, 'sha256').hexdigest()


def acquire(bridges=False, verify=False):
    index = json.loads(INDEX.read_bytes()) if INDEX.exists() else {}
    session = requests.Session()
    session.mount('https://', HTTPAdapter(max_retries=Retry(
        total=3, backoff_factor=2, status_forcelist=(429, 500, 502, 503, 504))))
    targets = {key: (url, None) for key, url in LAND.items()}
    if bridges:
        with (ROOT / 'compiler/sources/bridges/manifest.tsv').open() as manifest:
            for local, digest, url in csv.reader(list(manifest)[1:], delimiter='\t'):
                targets['bridges/' + local] = url, digest
    for name, (url, baseline) in targets.items():
        path = CACHE / name
        record = index.get(name, {})
        modified = record.get('lastModified')
        if not path.exists():
            if verify:
                raise FileNotFoundError(path)
            path.parent.mkdir(parents=True, exist_ok=True)
            part = path.with_suffix(path.suffix+'.part')
            with session.get(url, timeout=(15, 120), stream=True) as response:
                response.raise_for_status()
                modified = response.headers.get('Last-Modified')
                with part.open('wb') as out:
                    for chunk in response.iter_content(chunk_size=512 * 1024):
                        out.write(chunk)
            with part.open('rb') as raw:
                head = raw.read(32)
            if path.suffix == '.tif' and not head.startswith((b'II', b'MM')):
                raise ValueError(f'Bad GeoTIFF at {url}')
            if path.suffix == '.pbf' and b'OSMHeader' not in head:
                raise ValueError(f'Bad PBF at {url}')
            part.replace(path)
        digest = sha(path)
        if record and record['sha256'] != digest:
            raise ValueError(f'Cached source changed: {name}. Archive the old index before refreshing.')
        if baseline and digest != baseline:
            print(f'Changed since surveyed bridge reference: {name}')
        index[name] = dict(url=url, size=path.stat().st_size, lastModified=modified,
                           cached=datetime.fromtimestamp(path.stat().st_mtime, timezone.utc).isoformat(),
                           sha256=digest)
        print(digest, name)
    INDEX.write_text(json.dumps(index, sort_keys=True, indent=2)+'\n')


if __name__ == '__main__':
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('--bridges', action='store_true', help='also cache engineering references')
    parser.add_argument('--verify', action='store_true', help='require all inputs to be present')
    acquire(**vars(parser.parse_args()))
