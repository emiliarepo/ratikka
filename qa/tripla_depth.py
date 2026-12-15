"""Compare Tripla stone depth ownership and frozen forward motion."""
from base64 import b64decode
from io import BytesIO
import subprocess
import sys

import numpy as np
from PIL import Image

from browser import ROOT, OUT, chromium, serve, hardware
from routebook import TAKE, SHOTS


def views():
    for name in ['station', 'pasila', 'tripla']:
        yield name, SHOTS[name], None, None
    for name, eye, aim in [
        ('cap', [-725, 38.6, -3166], [-726.44, 37, -3168.68]),
        ('approach', [-719, 43, -3155], [-726.44, 37, -3168.68]),
        ('roof', [-690, 66, -3175], [-696, 55, -3217]),
        ('court', [-705, 42, -3150], [-711, 36, -3165]),
    ]:
        fixed = dict(eye=dict(zip('xyz', eye)), aim=dict(zip('xyz', aim)))
        yield name, ['13-1', 937, 0, 0, 0, 0, 0, 48, 14], None, fixed
    for key, distance in [('13-0', 5046), ('13-1', 937), ('12-0', 2200), ('12-1', 5220)]:
        yield key, [key, distance, 0, 0, 0, 0, 0, 65, 12], 'cab', None


def measure():
    subprocess.run(['node_modules/.bin/tsc', '-p', 'tsconfig.browser-tools.json'], cwd=ROOT, check=True)
    source = (ROOT/'.local/browser-tools/qa/tripla-depth.js').read_text()
    probe = source.removeprefix('"use strict";\n').rstrip().removesuffix(';')
    out = OUT/'tripla-depth'
    out.mkdir(exist_ok=True, parents=True)
    with serve(ROOT/'web') as url, chromium() as client:
        page = client.new_page(viewport=dict(width=880, height=510))
        errors = []
        page.on('pageerror', lambda error: errors.append(str(error)))
        page.goto(url+'/?qa')
        page.wait_for_function('window.__ratikkaSmoke?.startsWith("PASS")', timeout=100000)
        print(hardware(page), flush=True)
        for name, shot, view, fixed in views():
            if sys.argv[1:] and name not in sys.argv[1:]:
                continue
            for quality in (2, 0):
                for hz in (15, 60):
                    page.evaluate(TAKE, [shot, 'clear', 'summer', view, quality, hz, fixed])
                    images = page.evaluate(probe, [quality, name in ('cap', 'approach')])
                    normal, strict, repeat, *motion = [np.asarray(Image.open(BytesIO(b64decode(data)))
                                                      .convert('RGB'), dtype=np.int16) for data in images]
                    assert not errors, errors
                    stable = np.all(normal == repeat, axis=2)
                    mask = (np.max(np.abs(normal - strict), axis=2) >= 4) & stable
                    tag = f'{name}-{quality}-{hz}'
                    print(tag, int(mask.sum()), 'unstable', int((~stable).sum()), flush=True)
                    (out/f'{tag}.png').write_bytes(b64decode(images[0]))
                    if motion:
                        patch = np.stack([frame[245:265, 430:450] for frame in motion])
                        changed = np.max(np.abs(np.diff(patch, axis=0)), axis=3) > 32
                        print('motion', changed.sum(axis=(1, 2)).tolist(), flush=True)
                    normal[mask] = (255, 0, 170)
                    Image.fromarray(normal.astype(np.uint8)).save(out/f'{tag}-ties.png')


if __name__ == '__main__':
    measure()
