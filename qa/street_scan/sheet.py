"""Draw findings as the scan saw them, to judge a sample without a browser.

    PYTHONPATH=. python -m qa.street_scan.sheet CITY REPORT.json OUT.png --kind 'gap under a house' --count 9 --seed 1

Ground green, houses pink, walls grey, railings orange, decks violet, trees dark green, things on the street blue.
The inside of anything is red. The finding is in the middle of the yellow cross.
"""
import argparse
import json
from pathlib import Path
import random
import tempfile

import numpy as np
from PIL import Image, ImageDraw

from .__main__ import DAWN, look

FACE, SHOW = 512, 384
INK = np.array([(190, 215, 240), (150, 175, 120), (225, 180, 175), (165, 165, 170), (240, 160, 60), (175, 150, 215), (40, 100, 50), (60, 90, 200)]+[(0, 0, 0)]*8)
RIGHT, FRONT = ((1, 0), (0, 1), (-1, 0), (0, -1)), ((0, -1), (1, 0), (0, 1), (-1, 0))


def colours(words):
    light = (words >> 8 & 255)/255*.65+.35
    out = INK[words & 15]*light[..., None]
    inside = (words & 16 == 0) & np.isin(words & 15, (1, 2))
    out[inside] = np.array([230, 30, 30])*light[inside, None]
    out[words == 0] = INK[0]
    return out.astype('u1')


def crop(words, f):
    """The part of the four pictures round the finding."""
    x, y, z = np.subtract((f['x'], f['y'], f['z']), f['eye'])
    face = max(range(4), key=lambda n: x*FRONT[n][0]+z*FRONT[n][1])
    ahead = x*FRONT[face][0]+z*FRONT[face][1]
    px, py = FACE*face+(1+(x*RIGHT[face][0]+z*RIGHT[face][1])/ahead)*FACE/2, (1-y/ahead)*FACE/2
    left, top = int(np.clip(px-SHOW/2, FACE*face, FACE*face+FACE-SHOW)), int(np.clip(py-SHOW/2, 0, FACE-SHOW))
    image = Image.fromarray(colours(words[top:top+SHOW, left:left+SHOW]))
    draw, a, b = ImageDraw.Draw(image), px-left, py-top
    for u, v in ((1, 0), (-1, 0), (0, 1), (0, -1)):
        draw.line((a+8*u, b+8*v, a+26*u, b+26*v), 'yellow', 2)
    return image


def main():
    ap = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    ap.add_argument('city', type=Path)
    ap.add_argument('report', type=Path)
    ap.add_argument('out', type=Path)
    ap.add_argument('--kind')
    ap.add_argument('--beside', type=Path, help='another city, drawn to the right of each picture from the same place')
    ap.add_argument('--count', type=int, default=9)
    ap.add_argument('--seed', type=int, help='draw a sample instead of taking the first')
    ap.add_argument('--library', type=Path, default=DAWN)
    ap.add_argument('--pause', type=Path, nargs='+', default=[])
    args = ap.parse_args()
    found = [f for f in json.loads(args.report.read_text())['findings'] if args.kind in (None, f['kind'])]
    if args.seed is not None:
        random.Random(args.seed).shuffle(found)
    found = found[:args.count]
    cities = [args.city, *([args.beside] if args.beside else [])]
    wide, step = min(5//len(cities), len(found)), len(cities)*SHOW+6
    sheet = Image.new('RGB', (wide*step, -(-len(found)//wide)*(SHOW+40)), 'white')
    draw = ImageDraw.Draw(sheet)
    for side, city in enumerate(cities):
        with tempfile.TemporaryDirectory() as folder:
            look(city.resolve(), dict(ways=[], step=1, eyes=[f['eye'] for f in found], pictures=folder), args.library.resolve(), args.pause)
            for n, f in enumerate(found):
                words = np.fromfile(Path(folder)/f'{n}.bin', '<u4').reshape(FACE, 4*FACE)
                sheet.paste(crop(words, f), (n % wide*step+side*SHOW, n//wide*(SHOW+40)+34))
    for n, f in enumerate(found):
        draw.text((n % wide*step+2, n//wide*(SHOW+40)+2), f"{n+1}. {f['kind']}, {f['pixels']} px, size {f['size']}\n{f['x']}, {f['y']}, {f['z']}  {f['what']}, {f['distance']} m away", 'black')
    sheet.save(args.out)


if __name__ == '__main__':
    main()
