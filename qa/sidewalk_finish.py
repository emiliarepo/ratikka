"""Replay a single ground finish in memory against a local, pre-fix city."""
import base64
import gzip
import hashlib
import json
from pathlib import Path
import sys

import numpy as np
from affine import Affine
from shapely import LineString, box

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))
from compiler.geo import Feature, GEODATA, HEL, ROOT, T, compact, registry, xz
from compiler.layout import ASPHALT_WALK, PAVE, osm_surface
from compiler.space import burned

CELL = '20_0'
WAY = 'w1315144978'


def compare():
    tile = ROOT / f'web/city/tiles/{CELL}.rc'
    for path in (tile, GEODATA/'osm/features.jsonl', HEL/'streets.geojson'):
        with path.open('rb') as source:
            print(path.name, hashlib.file_digest(source, 'sha256').hexdigest())
    raw = json.loads(gzip.decompress(tile.read_bytes()))
    f = raw['factor']
    n = T*f + 2
    transform = Affine.translation(T*raw['i']-1/f, T*raw['k']-1/f) @ Affine.scale(1/f)
    window = box(4015, 2, 4030, 46)
    target = None
    others = []
    with (GEODATA/'osm/features.jsonl').open() as source:
        for record in source:
            key, tags, coords = json.loads(record)
            if 'highway' not in tags or key.startswith('n') or len(coords) < 2:
                continue
            line = LineString(xz(coords))
            if not line.dwithin(window, 12):
                continue
            surface = osm_surface(Feature(key, line, tags))
            if key == WAY:
                target = surface
            elif surface and surface.get('priority') >= 7:
                others.append(surface.g)
    if not target or target.get('material') != ASPHALT_WALK:
        raise ValueError(f'Recheck asphalt classification for {WAY}')
    # Exclude every inventory polygon and competing way, even at equal priority.
    others.extend(s.g for s in registry('streets').near(window))
    strip = target.g.intersection(window)
    mask = burned([(strip, 1)] + [(g, 0) for g in others], (n, n), transform).astype(bool)
    ground = np.frombuffer(base64.b64decode(raw['ground']), np.uint8).reshape(n, n).copy()
    print(CELL, WAY, 'before', np.unique(ground[mask], return_counts=True))
    if not mask.any() or not np.all(ground[mask] == PAVE):
        raise ValueError('Expected pre-fix pavement throughout the isolated strip')
    # The optional compressed edge stream depends on transition count.
    raw.pop('edges', None)
    before = gzip.compress(compact(raw), mtime=0)
    ground[mask] = target.get('material')
    raw['ground'] = base64.b64encode(ground).decode()
    print(CELL, WAY, 'after', np.unique(ground[mask], return_counts=True))
    return before, gzip.compress(compact(raw), mtime=0)


def render(pair):
    import approaches
    import stage

    out = stage.OUT/'sidewalk'
    out.mkdir(exist_ok=True, parents=True)
    with stage.serve(ROOT/'web') as url, stage.chromium() as browser:
        for name, payload in zip(('before', 'after'), pair):
            page = browser.new_page(viewport={'width': 960, 'height': 600})
            errors = []
            page.on('pageerror', lambda e: errors.append(str(e)))
            page.route(url+'/kit', lambda r: r.fulfill(body=stage.PAGE, content_type='text/html'))
            page.route(url+f'/city/tiles/{CELL}.rc', lambda r: r.fulfill(body=payload))
            page.goto(url+'/kit')
            page.evaluate(stage.INIT)
            page.evaluate(approaches.EXTRA.replace('next:()=>[]', 'nextAt:()=>[]'))
            for direction in (0, 1):
                for hz in (15, 60):
                    for step in range(3):
                        page.evaluate("""async ([k, dt])=>{
                          const a=r.routes['12-'+k].pose((k?2478:5172)+8*dt,k?-1:1)
                          await capture([[a.x,a.y+2.2,a.z],[4022.2,4.43,19.7],55,15,'summer','clouds'])
                        }""", [direction, step/hz])
                    page.screenshot(path=out/f'{name}-{direction}-{hz}.png')
            page.evaluate("()=>capture([[4020.7,6.0,29.6],[4022.2,4.43,19.7],58,15,'summer','clouds'])")
            page.screenshot(path=out/f'{name}-walk.png')
            hit = page.evaluate("()=>r.city.ground.surface(4022.2,19.7)")
            print(name, hit)
            if hit["blocked"] or hit["id"] != (PAVE if name == "before" else ASPHALT_WALK):
                raise ValueError("Unexpected game surface")
            if errors:
                raise RuntimeError(errors)
            page.close()


if __name__ == '__main__':
    pair = compare()
    if '--render' in sys.argv:
        render(pair)
