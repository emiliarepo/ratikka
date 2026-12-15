"""Compare both line 12 cabs and passenger seats with fixed stock wall cameras."""
import argparse
import base64
from pathlib import Path

from browser import ROOT, chromium, serve
from ground import VIEWS
from routebook import TAKE


CAMERAS = {
    'office': ((5198, 10, -3019), (5176, 12, -3030)),
    'setback': ((4652, 11, -2738), (4630, 15, -2718)),
    'waterfront': ((4038, 8, 68), (4044, 17, 47)),
    'rake': ((-1810, 14, -1937), (-1801, 16, -1932)),
    'distance': ((3920, 72, 462), (4044, 17, 47)),
    'screen': ((-2432.38, 5.06, 641.71), (-2443.53, 4.96, 650.18)),
    'classic': ((-135.01, 4.64, 108.72), (-134.34, 4.54, 122.71)),
    'functional': ((-141.19, 22.34, -2367.38), (-142.28, 22.24, -2353.43)),
    'threshold': ((93, 7.7, -260), (93.09, 7, -264.02)),
}


def capture(web, out):
    out.mkdir(exist_ok=True, parents=True)
    with serve(web.resolve()) as url, chromium() as client:
        page = client.new_page(viewport=dict(width=800, height=500))
        page.goto(url+'/?qa')
        page.wait_for_function('window.__ratikkaSmoke', timeout=90000)
        assert page.evaluate('window.__ratikkaSmoke').startswith('PASS')
        for quality in (0, 2):
            for hz in (15, 60):
                for name in ('square', 'road'):
                    for view in ('cab', 'saloon'):
                        shot = VIEWS[name]
                        data = page.evaluate(TAKE, [shot, 'clear', 'summer', view, quality, hz, None, dict(seat=1)])
                        save(out, f'{shot[0]}-{view}-{quality}-{hz}', data)
                for name, (eye, aim) in CAMERAS.items():
                    fixed = dict(eye=dict(zip('xyz', eye)), aim=dict(zip('xyz', aim)))
                    shot = ['12-0', 245, 0, 0, 0, 0, 0, 48, 13]
                    data = page.evaluate(TAKE, [shot, 'clear', 'summer', None, quality, hz, fixed])
                    save(out, f'{name}-{quality}-{hz}', data)


def save(out, name, data):
    (out/(name+'.png')).write_bytes(base64.b64decode(data.pop('pixels')))
    print(name, data, flush=True)


if __name__ == '__main__':
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('out', type=Path)
    parser.add_argument('--web', type=Path, default=ROOT/'web')
    args = parser.parse_args()
    capture(args.web, args.out)
