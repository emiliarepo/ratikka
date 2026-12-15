"""Check streetfront resource lifetime and replay the installed city in one page."""
from base64 import b64decode
import subprocess

from browser import ROOT, OUT, chromium, serve
from routebook import TAKE, SHOTS


def capture():
    subprocess.run(['node_modules/.bin/tsc', '-p', 'tsconfig.browser-tools.json'], check=True)
    source = (ROOT/'.local/browser-tools/qa/street_atlas.js').read_text()
    out = OUT/'street-atlas'
    out.mkdir(exist_ok=True, parents=True)
    with serve(ROOT/'web') as url, chromium() as client:
        page = client.new_page(viewport=dict(width=960, height=600))
        errors = []
        page.on('pageerror', lambda error: errors.append(str(error)))
        page.on('console', lambda msg: errors.append(msg.text) if msg.type == 'error' else None)
        page.goto(url+'/?qa')
        page.wait_for_function('window.__ratikkaSmoke?.startsWith("PASS")', timeout=80000)
        probe = source.removeprefix('"use strict";\n').rstrip(';\n')
        print(page.evaluate(probe, False), flush=True)
        for quality in (0, 2):
            for direction in (0, 1):
                key = f'12-{direction}'
                for hz in (15, 60):
                    shot = [key, 80, 0, 0, 0, 0, 0, 60, 13]
                    data = page.evaluate(TAKE, [shot, 'clear', 'summer', 'cab', quality, hz])
                    (out/f'{key}-{quality}-{hz}.png').write_bytes(b64decode(data.pop('pixels')))
                    print(quality, hz, data, flush=True)
        points = {'mikonkatu': (-42, 5, -218), 'north': (238, 8, -644), 'market': (194, 9, -898),
                  'island': (4870, 9, -309), 'east': (5080, 10, -430), 'end': (5880, 12, -1120)}
        for name in (*points, 'juno', 'sorna', 'tripla', 'redi', 'haakon', 'bay', 'pasila', 'mikonkatu')*2:
            fixed = None
            if name in points:
                x, y, z = points[name]
                fixed = dict(eye=dict(x=x, y=y, z=z), aim=dict(x=x+15, y=y, z=z))
            shot = ['12-0', 80, 0, 0, 0, 0, 0, 60, 13] if fixed else SHOTS[name]
            data = page.evaluate(TAKE, [shot, 'clear', 'summer', None, 2, 60, fixed])
            (out/f'{name}.png').write_bytes(b64decode(data.pop('pixels')))
            print(name, data, page.evaluate(probe, True), flush=True)
        assert not errors, errors
        page.close()


if __name__ == '__main__':
    capture()
