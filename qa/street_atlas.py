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
        print(page.evaluate(source.removeprefix('"use strict";\n').rstrip(';\n')), flush=True)
        for quality in (0, 2):
            for direction in (0, 1):
                key = f'12-{direction}'
                for hz in (15, 60):
                    shot = [key, 80, 0, 0, 0, 0, 0, 60, 13]
                    data = page.evaluate(TAKE, [shot, 'clear', 'summer', 'cab', quality, hz])
                    (out/f'{key}-{quality}-{hz}.png').write_bytes(b64decode(data.pop('pixels')))
                    print(quality, hz, data, flush=True)
        for name in ('south', 'park', 'juno', 'sorna', 'tripla', 'redi', 'haakon', 'bay', 'pasila', 'south')*2:
            data = page.evaluate(TAKE, [SHOTS[name], 'clear', 'summer', None, 2, 60])
            (out/f'{name}.png').write_bytes(b64decode(data.pop('pixels')))
            print(name, data, flush=True)
        assert not errors, errors
        page.close()


if __name__ == '__main__':
    capture()
