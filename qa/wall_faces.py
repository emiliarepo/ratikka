"""Audit baked survey meshes without changing the city."""
import base64
import gzip
import json
from pathlib import Path
import sys

import numpy as np

ROOT = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(ROOT))
from compiler.wall_faces import repair
from compiler.facades import REPLACED


def decode(b):
    return np.frombuffer(base64.b64decode(b['tri']), '<i4' if b.get('wide') else '<i2').reshape(-1, 3, 3)


def audit():
    scanned = changed = count = 0
    for path in sorted((ROOT/'web/city/tiles').glob('*.rc')):
        with gzip.open(path) as f:
            tile = json.load(f)
        for b in tile['buildings']:
            if not b['mesh'] or b.get('landmark') or b['id'] in REPLACED:
                continue
            scanned += 1
            tri = decode(b)
            patch = repair(tri)
            if patch:
                changed += 1
                count += len(patch)
                fixed = tri.copy()
                for i, face in patch.items():
                    fixed[i] = face
                assert not repair(fixed)
                overlap = set(patch).intersection(row[0] for row in b.get('cuts', []))
                print(path.stem, b['id'], len(patch), min(patch), 'cut overlap', len(overlap))
    print(scanned, 'survey meshes,', changed, 'affected,', count, 'strip triangles')



def compare(hour):
    """Override one response in an isolated browser context, leaving disk intact."""
    from browser import chromium, serve
    from facades import SETUP
    from stage import INIT, PAGE

    path = ROOT/'web/city/tiles/1_2.rc'
    tile = json.loads(gzip.decompress(path.read_bytes()))
    building = next(b for b in tile['buildings'] if b['id'] == 'b739961')
    tri = decode(building).copy()
    patch = repair(tri)
    assert 99 in patch and not set(patch).intersection(row[0] for row in building.get('cuts', []))
    for i, face in patch.items():
        tri[i] = face
    building['tri'] = base64.b64encode(tri).decode()
    out = ROOT/'.local/wall-faces'
    out.mkdir(parents=True, exist_ok=True)
    eyes = [[394, 17, 508], [370, 6, 522], [365, 5, 483]]
    hits = []

    def intercept(route):
        hits.append(route.request.url)
        route.fulfill(body=gzip.compress(json.dumps(tile).encode()), content_type='application/octet-stream')

    with serve(ROOT/'web') as url, chromium() as browser:
        for version in ('before', 'after'):
            page = browser.new_page(viewport={'width': 960, 'height': 600})
            page.route(url+'/kit', lambda route: route.fulfill(body=PAGE, content_type='text/html'))
            if version == 'after':
                page.route('**/tiles/1_2.rc*', intercept)
            page.goto(url+'/kit')
            page.evaluate(INIT)
            page.evaluate(SETUP)
            for i, eye in enumerate(eyes):
                page.evaluate('async args=>{await capture(args)}',
                              [eye, [356, 16, 509], 56, hour, 'summer', 'clear'])
                page.screenshot(path=out/f'{hour}-{version}-{i}.png')
            page.close()
    assert hits


if __name__ == '__main__':
    if sys.argv[1:] == ['--render']:
        compare(12)
        compare(16)
    else:
        audit()
