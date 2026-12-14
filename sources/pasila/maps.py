"""Inspect spot heights on Helsinki's base map. Cache only for local study."""
from pathlib import Path
import json
import hashlib
import requests
from shapely.geometry import LineString

cache = Path('.local/sources/pasila')
cache.mkdir(parents=True, exist_ok=True)
for row in Path(__file__).with_name('manifest.tsv').read_text().splitlines():
    name, url, expected = row.split('\t')
    file = cache / name
    if not file.exists():
        r = requests.get(url, timeout=90)
        r.raise_for_status()
        if hashlib.sha256(r.content).hexdigest() != expected:
            raise ValueError(f'Changed plan at {url}')
        file.write_bytes(r.content)
    if hashlib.sha256(file.read_bytes()).hexdigest() != expected:
        raise ValueError(f'Changed plan in {file}')

routes = json.loads(Path('.local/sources/rails/routes.json').read_text())['routes']
for k, stations in [('13-0', [0,155,400,605,810,1030,1240,1470,1720,1920,2110,2310,2520,2710,2910,3160,3370,3560,3775,3950,4120,4290,4510,4690,4840,5000,5160,5340,5520,5700,5850]), ('11-0',[100,290,430,600,780,930,1100])]:
    for s in stations:
        p = LineString(routes[k]['points']).interpolate(s)
        dest = cache / f'{k}-{s}.png'
        x, y = round(p.x), round(p.y)
        url = ('https://kartta.hel.fi/ws/geoserver/avoindata/wms?service=WMS&version=1.1.1'
               '&request=GetMap&layers=avoindata:Kantakartta&styles=&format=image/png'
               f'&srs=EPSG:3879&bbox={x-120},{y-90},{x+120},{y+90}&width=1440&height=1080')
        if dest.exists():
            meta = json.loads(dest.with_suffix('.json').read_text())
            if meta['url'] != url or meta['sha256'] != hashlib.sha256(dest.read_bytes()).hexdigest():
                raise ValueError(f'Changed map cache at {dest}')
            continue
        r = requests.get(url, timeout=60)
        r.raise_for_status()
        assert r.content.startswith(b'\x89PNG'), r.content[:500]
        dest.write_bytes(r.content)
        dest.with_suffix('.json').write_text(json.dumps(dict(url=url,sha256=hashlib.sha256(r.content).hexdigest())))
