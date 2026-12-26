"""Find sudden changes on a fixed camera path. Requires opencv-python-headless.

python3 qa/turn.py browser .venv/bin/python -m qa.approach STAGE rise
Repeat with --hide trees, buildings, objects, people, terrain, water or fleet.
Use --clip FILE on a recorded version of the same path.
"""
import argparse
from base64 import b64decode
from pathlib import Path
import sys

import cv2
import numpy as np

ROOT = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(ROOT/'media/film/next'))
import film  # noqa: E402


def changes(frames):
    """Warp the previous picture to the new one. Ignore edges uncovered by motion."""
    previous = None
    for i, image, state in frames:
        current = cv2.resize(image, (640, 360), interpolation=cv2.INTER_AREA)
        if previous is not None:
            flow = cv2.calcOpticalFlowFarneback(current, previous, None, .5, 4, 15, 3, 5, 1.2, 0)
            y, x = np.indices(current.shape, dtype=np.float32)
            warped = cv2.remap(previous, x+flow[:, :, 0], y+flow[:, :, 1], cv2.INTER_LINEAR,
                               borderMode=cv2.BORDER_REPLICATE)
            # Allow one pixel of error at sharp edges.
            above = cv2.subtract(current, cv2.dilate(warped, None))
            below = cv2.subtract(cv2.erode(warped, None), current)
            residual = cv2.boxFilter(above+below, cv2.CV_32F, (24, 24))
            _, peak, _, (u, v) = cv2.minMaxLoc(residual[16:-16, 16:-16])
            yield i, round(peak, 2), u+16, v+16, state
        previous = current


def clip(path):
    video = cv2.VideoCapture(str(path))
    if not video.isOpened():
        raise ValueError(path)
    i = 0
    while True:
        ok, image = video.read()
        if not ok:
            break
        yield i, cv2.cvtColor(image, cv2.COLOR_BGR2GRAY), path.stem
        i += 1
    video.release()


def ride(args):
    film.kit.FPS, film.kit.BEAT = 30, 14
    film.interval.CITY = args.stage.resolve()
    shot = next(s for s in film.interval.film()[0] if s['name'] == args.path)
    shot['hide'] = shot.get('hide', []) + args.hide
    film.shoot.SEEDED = 'window.filmBeat=14;window.filmRate=30;'+film.shoot.SEEDED
    with film.shoot.studio(film.interval.CITY, args.web.resolve(), 640) as pages:
        page = pages()
        film.shoot.start(page, shot)
        for i in range(0, shot['frames'], args.step):
            data, state = page.evaluate("""async ([i, step])=>{
              const data=await take.frame(i,step), c=ratikka.stage.city
              return [data,[c.changed,c.pending.size,c.loadQueue.length,c.renderQueue.length]]
            }""", [i, args.step])
            assert not page.errors, page.errors
            yield i, cv2.imdecode(np.frombuffer(b64decode(data), np.uint8), 0), state


if __name__ == '__main__':
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('stage', type=Path)
    parser.add_argument('path', choices=['rise', 'cabtram', 'walk'])
    parser.add_argument('--clip', type=Path)
    parser.add_argument('--web', type=Path, default=ROOT/'web')
    parser.add_argument('--hide', action='append', default=[])
    parser.add_argument('--step', type=int, default=5)
    args = parser.parse_args()
    cv2.setNumThreads(1)
    print('frame peak x y [tile revisions, pending, loading, building]', args.path, args.hide, flush=True)
    for row in changes(clip(args.clip) if args.clip else ride(args)):
        print(*row, flush=True)
