"""Capture matched line 12 and off-route ground-contact controls."""
import argparse
import base64
from pathlib import Path

from browser import ROOT, chromium, serve
from ground import VIEWS
from routebook import TAKE


CAMERAS = {
    'bin': ((-3637, 6.1, 1135), (-3640.48, 5, 1133.61)),
    'plant': ((4676, 8, -74), (4673.2, 6.6, -75.21)),
    'island': ((2326, 26, -465), (2279.75, 14, -481.36)),
    'slope': ((2193, 19, -709), (2171.53, 12, -717.06)),
    'ilmalanportti': ((-1463, 48, -4141), (-1489, 40, -4166)),
    'radiokatu': ((-1150, 38, -3664), (-1173, 31, -3683)),
    'roof': ((-501, 31, -283), (-470.54, 8, -266.42)),
    'retaining': ((-1408, 49, -4151), (-1385.77, 42, -4171)),
    'deck': ((-339, 33, -3439), (-353, 24, -3460.61)),
    'threshold': ((93, 7.7, -260), (93.09, 7, -264.02)),
    'tunnel': ((-376, 36, -3482), (-356, 24, -3471.69)),
    'underground': ((3936, 25, 30), (3919.25, 16, 13.87)),
}


def capture(web, out):
    out.mkdir(exist_ok=True, parents=True)
    with serve(web.resolve()) as url, chromium() as client:
        page = client.new_page(viewport=dict(width=800, height=500))
        page.goto(url+'/?qa')
        page.wait_for_function('window.__ratikkaSmoke', timeout=90000)
        assert page.evaluate('window.__ratikkaSmoke').startswith('PASS')

        def snap(name, shot, hz, fixed=None):
            data = page.evaluate(TAKE, [shot, 'clear', 'summer', None, 2, hz, fixed])
            (out/(name+'.png')).write_bytes(base64.b64decode(data.pop('pixels')))
            print(name, data, flush=True)

        for name in ('square', 'road'):
            for hz in (15, 60):
                snap(name+str(hz), VIEWS[name], hz)
        for name, (eye, aim) in CAMERAS.items():
            fixed = dict(eye=dict(zip('xyz', eye)), aim=dict(zip('xyz', aim)))
            snap(name, ['12-0', 245, 0, 0, 0, 0, 0, 57, 13], 60, fixed)


if __name__ == '__main__':
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('out', type=Path)
    parser.add_argument('--web', type=Path, default=ROOT/'web')
    args = parser.parse_args()
    capture(args.web, args.out)
