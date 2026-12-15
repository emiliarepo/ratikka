"""Paired WebGL captures with the reduced reservation replay."""
import base64
import gzip
import json
from pathlib import Path

from browser import ROOT, OUT, chromium, serve
from saari_base import TAKE

SHOTS = {
    'west': ('13-0', 3450, 'cab'),
    'east': ('13-1', 2310, 'cab'),
    'window-west': ('13-0', 3500, 'saloon'),
    'window-east': ('13-1', 2478, 'saloon'),
    'street': ('13-0', 3550, [650,-3516,675,-3504]),
    'bird': ('13-0', 3560, [640,-3550,640,-3504]),
    'brook-west': ('13-0', 3750, 'cab'),
    'brook-east': ('13-1', 2120, 'cab'),
}


def capture():
    assert (ROOT/'.local/tram-strip/3_-19.rc').exists(), 'Run python -m qa.tram_strip first'
    take = TAKE.replace('p.y+1.65', "p.y+(name==='bird'?95:1.65)").replace(
        'q.y+.75-p.y', "q.y+.75-p.y-(name==='bird'?95:0)")
    with serve(ROOT/'web') as url, chromium() as client:
        for phase in ('before','after'):
            out = OUT/'tram-strip'/phase
            out.mkdir(exist_ok=True,parents=True)
            page = client.new_page(viewport=dict(width=960,height=600))
            def replay(route):
                name = Path(route.request.url.split('?')[0]).name
                path = ROOT/'.local/tram-strip'/name
                if not path.exists():
                    route.continue_()
                    return
                if phase == 'before':
                    path = ROOT/'web/city/tiles'/name
                # Edge runs depend on the complete ground raster. Compare
                # the same optional-edge fallback on both sides.
                tile = json.loads(gzip.decompress(path.read_bytes()))
                tile.pop('edges',None)
                route.fulfill(body=gzip.compress(json.dumps(tile).encode()),
                              content_type='application/octet-stream')
            page.route('**/tiles/*.rc*',replay)
            page.goto(url+'/?qa')
            page.wait_for_function('window.__ratikkaSmoke',timeout=80000)
            assert page.evaluate('window.__ratikkaSmoke').startswith('PASS')
            for name,shot in SHOTS.items():
                for hz in (15,60):
                    data = page.evaluate(take,[name,*shot,hz])
                    (out/f'{name}-{hz}.png').write_bytes(base64.b64decode(data.pop('pixels')))
                    print(phase,name,data,flush=True)
            page.close()


if __name__ == '__main__':
    capture()
