"""Fetch Kartta leaves nearest line 12 first, three concurrent requests at most."""
from concurrent.futures import ThreadPoolExecutor
import threading
import gzip
import hashlib
import json
from pathlib import Path
import sys
import time
from urllib.parse import urljoin

import numpy as np
from pyproj import Transformer
import requests
from shapely.geometry import LineString, box

ROOT = Path(__file__).resolve().parents[3]
sys.path.insert(0, str(ROOT / 'compiler/sources/textured'))
import extract

OUT = ROOT / '.local/sources/colours'
RAW = OUT / 'raw'
CITY = ROOT / 'web/city'
LIMIT = 3_000_000_000
project = Transformer.from_crs(4326, 3879, always_xy=True)


def digest(data):
    return hashlib.sha256(data).hexdigest()


def read_city():
    cfg = json.loads((CITY / 'city.json').read_bytes())
    routes = json.loads(gzip.decompress((CITY / 'paths.rc').read_bytes()))['routes']
    return cfg, [LineString(np.array(r['points'])[:, [0, 2]] * [1, -1] + cfg['origin'])
                 for r in routes.values() if r['line'] == '12']


lock = threading.Lock()
local = threading.local()


def fetch(key, report):
    if not hasattr(local, 'session'):
        local.session = requests.Session()
    path = RAW / key.replace('/', '_')
    if not path.exists():
        for attempt in range(3):
            time.sleep([.16, 3, 12][attempt])
            try:
                response = local.session.get(extract.BASE + key, timeout=60)
                response.raise_for_status()
                data = response.content
                if key.endswith('.json'):
                    json.loads(data)
                elif data[:4] != b'glTF':
                    raise ValueError('invalid GLB')
                with lock:
                    if report['bytes'] + len(data) > LIMIT:
                        raise RuntimeError('3 GB cache limit')
                    report['bytes'] += len(data)
                tmp = path.with_suffix('.part')
                tmp.write_bytes(data)
                tmp.replace(path)
                break
            except (requests.RequestException, ValueError) as err:
                report['errors'].append([key, str(err)])
                if attempt == 2 or getattr(getattr(err, 'response', None), 'status_code', 0) in (403, 404):
                    report['missing'].append(key)
                    return None
    data = path.read_bytes()
    report['sources'][key] = dict(sha256=digest(data), size=len(data), mtime=path.stat().st_mtime)
    return data


def main():
    RAW.mkdir(exist_ok=True, parents=True)
    cfg, routes = read_city()
    x, y = cfg['origin']
    w, s, e, n = cfg['bounds']
    region = box(x+w, y-n, x+e, y-s).buffer(80)
    report = dict(base=extract.BASE, sources={}, errors=[], missing=[], leaves={},
                  bytes=sum(p.stat().st_size for p in RAW.iterdir()))
    def walk(key, matrix, node=None):
        if node is None:
            data = fetch(key, report)
            if data is None:
                return
            node = json.loads(data)['root']
        bounds = box(*project.transform_bounds(*np.degrees(node['boundingVolume']['region'][:4])))
        if not bounds.intersects(region):
            return
        if 'transform' in node:
            matrix = matrix @ np.reshape(node['transform'], (4, 4)).T
        if node.get('children'):
            for child in node['children']:
                walk(key, matrix, child)
        elif 'content' in node:
            uri = urljoin(key, node['content']['uri'])
            if uri.endswith('.json'):
                walk(uri, matrix)
            else:
                report['leaves'][uri] = dict(matrix=matrix.tolist(),
                    distance=round(min(r.distance(bounds) for r in routes)))
    walk('tileset.json', np.eye(4))
    leaves = sorted(report['leaves'], key=lambda k: report['leaves'][k]['distance'])
    print(len(leaves), 'leaves')
    def save():
        tmp = OUT / 'manifest.tmp'
        tmp.write_text(json.dumps(report, indent=1))
        tmp.replace(OUT / 'manifest.json')
    try:
        with ThreadPoolExecutor(3) as pool:
            for i in range(0, len(leaves), 30):
                key = leaves[i]
                print(i, report['bytes'], report['leaves'][key]['distance'], len(report['missing']))
                save()
                for _ in pool.map(lambda k: fetch(k, report), leaves[i:i+30]):
                    pass
    finally:
        save()


if __name__ == '__main__':
    main()
