"""Render replayed foundation panels without changing the source city."""
import base64
import gzip
import json
from pathlib import Path
import sys

from browser import ROOT, OUT, serve, chromium, hardware
from saari_base import TAKE

SHOTS = {
    'turuma-west': ('12-0',4988,[3968,310,3973,304.5]),
    'turuma-east': ('12-1',2587,[3977,311,3973,304.5]),
    'laajasalo-north': ('12-0',4988,[5915,-19,5922.35,-12]),
    'laajasalo-south': ('12-1',2587,[5915,-4,5922.35,-12]),
}


def capture(changes,shots,out,expected):
    out.mkdir(exist_ok=True,parents=True)
    take = TAKE.replace('const p=ground.surface', 'await s.city.prepare({x,z,tx:0,tz:0}); const p=ground.surface')
    served = set()

    def overlay(route):
        path = Path(route.request.url.split('?')[0])
        if path.stem not in changes:
            route.continue_()
            return
        tile = json.loads(gzip.decompress((ROOT/'web/city/tiles'/path.name).read_bytes()))
        for b in tile['buildings']:
            if b['id'] in changes[path.stem]:
                b['tri'] = changes[path.stem][b['id']]
                served.add(b['id'])
        route.fulfill(body=gzip.compress(json.dumps(tile).encode()),content_type='application/octet-stream')

    with serve(ROOT/'web') as url, chromium() as client:
        page = client.new_page(viewport=dict(width=960,height=600))
        page.route('**/tiles/*.rc*',overlay)
        page.goto(url+'/?qa')
        page.wait_for_function('window.__ratikkaSmoke',timeout=80000)
        assert page.evaluate('window.__ratikkaSmoke').startswith('PASS')
        print(hardware(page))
        for name,shot in shots.items():
            for hz in (15,60):
                data = page.evaluate(take,[name,*shot,hz])
                (out/f'{name}-{hz}.png').write_bytes(base64.b64decode(data.pop('pixels')))
                print(name,data,flush=True)
        assert expected <= served


if __name__=='__main__':
    capture(json.loads(Path(sys.argv[1]).read_text()),SHOTS,OUT/'stock-foundations',
            {'b875459','b764897'})
