"""Matched moving bridge, street and shoreline frames on the live renderer."""
import argparse
import base64
import json
import math
from io import BytesIO
from pathlib import Path

import numpy as np
from PIL import Image

from browser import ROOT, OUT, serve, chromium, hardware
from daylight import VIEWS
from routebook import TAKE
from sompa import WALK


# Freeze the scene and compare a reused mirror with a fresh one. Move
# parallel to the image plane by one 15 Hz step at 14 metres per second.
MIRROR = """()=>{
    const s=ratikka.stage, c=s.camera, origin=c.position.clone()
    const draw=()=>{
        s.optics.render(s.ctx,2)
        return s.display.domElement.toDataURL().split(',')[1]
    }
    c.translateX(-14/15)
    s.sky.reflect(c,true,true)
    c.position.copy(origin)
    s.sky.reflect(c,true,false)
    const reused=draw()
    s.sky.reflect(c,true,true)
    const fresh=draw()
    if(s.gl.getError())throw Error('mirror probe')
    return [reused,fresh]
}"""


def mirror_error(page):
    frames = page.evaluate(MIRROR)
    reused, fresh = [np.asarray(Image.open(BytesIO(base64.b64decode(frame))).convert('RGB'),
                                dtype=np.int16) for frame in frames]
    return round(float(np.abs(reused-fresh).mean()), 4)


def pixels(folder, name):
    with Image.open(folder/(name+'.png')) as frame:
        return np.asarray(frame.convert('RGB'), dtype=np.int16)


def cases():
    for key, station in [('12-0', 3834), ('12-1', 2860)]:
        for hz in (15, 60):
            for view in ('cab', 'saloon'):
                yield f'{key}-{view}-{hz}', [[key, station, 0, 0, 0, 0, 0, 0, 13],
                    'clear', 'summer', view, 2, hz, None, dict(speed=14, seconds=.4, seat=6)]
    for name in ('kanava', 'juno', 'ranta'):
        x, z, u, v = WALK[name]
        point = dict(x=x, z=z, bearing=math.atan2(u-x, z-v), pitch=.035)
        yield name, [['13-0', 0, 0, 0, 0, 0, 0, 0, 13], 'clear', 'summer', 'walk',
                     2, 60, None, dict(point=point)]
    for name in ('sea', 'bay', 'park', 'tripla'):
        yield name, [VIEWS[name], 'clear', 'summer', None]
    for label, weather, season, hour, tier in [
        ('evening', 'clear', 'summer', 21, 2), ('rain', 'rain', 'summer', 13, 2),
        ('winter', 'clear', 'winter', 12, 2), ('fallback', 'clear', 'summer', 13, 0),
        ('medium', 'clear', 'summer', 13, 1)]:
        yield label, [[*VIEWS['sea'][:-1], hour], weather, season, None, tier, 60, None,
                      dict(shadows=tier>0, reflections=tier>0)]


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('label')
    parser.add_argument('--compare', help='Earlier capture label in the same directory')
    parser.add_argument('--web', type=Path, default=ROOT/'web')
    args = parser.parse_args()
    out = OUT/'baltic'/args.label
    out.mkdir(exist_ok=True, parents=True)
    reference = out.parent/args.compare if args.compare else None
    positions = {}
    if reference:
        previous = json.loads((reference/'positions.json').read_text())
    with serve(args.web.resolve()) as url, chromium() as client:
        page = client.new_page(viewport=dict(width=960, height=600))
        errors = []
        page.on('pageerror', lambda e: errors.append(str(e)))
        page.on('console', lambda m: errors.append(m.text) if m.type == 'error' else None)
        page.goto(url+'/?qa')
        page.wait_for_function('window.__ratikkaSmoke', timeout=90000)
        assert page.evaluate('window.__ratikkaSmoke').startswith('PASS'), errors
        print(hardware(page), flush=True)
        for name, params in cases():
            data = page.evaluate(TAKE, params)
            positions[name] = [data[k] for k in ('x', 'y', 'z')]
            if name.endswith('-60'):
                assert positions[name] == positions[name[:-2]+'15'], name
            (out/(name+'.png')).write_bytes(base64.b64decode(data.pop('pixels')))
            if reference:
                assert previous[name] == positions[name], name
                delta = np.abs(pixels(out, name)-pixels(reference, name))
                data['changed_pct_over_12'] = round(100*float((delta.max(axis=2)>12).mean()), 2)
            if name in ('sea', 'bay', 'ranta'):
                data['reused_mirror_mae'] = mirror_error(page)
            print(name, data, flush=True)
            assert not errors, errors[:5]
        (out/'positions.json').write_text(json.dumps(positions, indent=2))


if __name__ == '__main__':
    main()
