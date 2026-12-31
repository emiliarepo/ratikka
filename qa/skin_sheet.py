"""Pictures of a skin that `qa/skin_flat.mjs` wrote: .venv/bin/python qa/skin_sheet.py OUT

wall.jpg has the whole front with its colour, lean, roughness, dirt and water, and metre-*.jpg one metre at full size beside it.
Colours are those of the coat itself, without light. `lit` in the sheets is the same under a grey sky and in low sun.
"""
import json
import sys
from pathlib import Path

import numpy as np
from PIL import Image, ImageDraw

out = Path(sys.argv[1])
about = json.loads((out/'skin.json').read_text())
w, h, texel, tall = about['across'], about['down'], about['texel'], about['tall']
both = np.fromfile(out/'skin.raw', np.uint8).reshape(2, h, w, 4)
STEEP = .22
colour, rough = both[0, ..., :3].copy(), both[0, ..., 3]
lean = (both[1, ..., :2].astype(np.float32)/255 - .5)*2*STEEP
dirt, wet = both[1, ..., 2], both[1, ..., 3]


def screen(light):
    v = np.clip(light, 0, 1)
    return (np.where(v <= .0031308, v*12.92, 1.055*v**(1/2.4) - .055)*255).astype(np.uint8)


def lit(rows, columns, sun):
    c = (colour[rows, columns].astype(np.float32)/255)**2
    lx, ly = lean[rows, columns, 0], lean[rows, columns, 1]
    n = np.stack([lx, ly, np.ones_like(lx)], -1)
    n /= np.linalg.norm(n, axis=-1, keepdims=True)
    if sun:
        way = np.array([.78, .42, .30])
        way /= np.linalg.norm(way)
        light = .35 + 2.6*np.clip(n@way, 0, None)
    else:
        light = 1.25*(.62 + .5*n[..., 1])/.62
    return screen(c*light[..., None])


def holes(picture, x0=0, y0=0, scale=1.):
    d = ImageDraw.Draw(picture)
    for o in about['ledges']:
        d.rectangle([(o['left']/texel - x0)*scale, ((tall - o['y'] - o['high'])/texel - y0)*scale, (o['right']/texel - x0)*scale, ((tall - o['y'])/texel - y0)*scale], fill=(196, 178, 140))
    for o in about['openings']:
        box = [(o['left']/texel - x0)*scale, ((tall - o['top'])/texel - y0)*scale, (o['right']/texel - x0)*scale, ((tall - o['bottom'])/texel - y0)*scale]
        d.rectangle(box, fill=(52, 58, 64))
    return picture


# The shader of the wall cuts the joints of the stone, so here they are drawn in.
y = tall - (np.arange(h) + .5)*texel
u = (np.arange(w) + .5)*texel
foot = np.interp(u, np.arange(len(about['pavement'])), about['pavement'])
line = np.floor(y/about['course'])
for r in np.nonzero(y < about['base'])[0]:
    up = y[r]/about['course'] - line[r]
    if min(up, 1 - up)*about['course'] < .012:
        colour[r] = colour[r]*.72
        continue
    for bay in about['bays']:
        for k in range(bay['stones'] + 1):
            at = bay['left'] + (bay['right'] - bay['left'])*(k - (line[r] % 2)*.5)/bay['stones']
            if max(0, bay['left']) <= at < min(bay['right'], about['wide']):
                c = int(at/texel)
                colour[r, max(0, c - 1):c + 1] = colour[r, max(0, c - 1):c + 1]*.72
colour[y[:, None] < foot[None, :]] = 128

grey = lambda a: np.repeat(a[..., None], 3, 2)
everything = slice(None)
small = 1500/w
size = (1500, round(h*small))
flat = lit(everything, everything, False)
whole = holes(Image.fromarray(flat)).resize(size, Image.LANCZOS)
views = [whole] + [holes(Image.fromarray(p)).resize((750, size[1]//2), Image.LANCZOS) for p in
                   (np.clip(127 + np.concatenate([lean, 0*lean[..., :1]], -1)*1800, 0, 255).astype(np.uint8), grey(rough), grey(dirt), grey(wet))]
sheet = Image.new('RGB', (1500, size[1]*2), 'white')
sheet.paste(views[0], (0, 0))
for i, v in enumerate(views[1:]):
    sheet.paste(v, (i % 2*750, size[1] + i//2*(size[1]//2)))
sheet.save(out/'wall.jpg', quality=88)

places = {}
if len(sys.argv) > 2:
    for item in sys.argv[2:]:
        name, u, y = item.split(',')
        places[name] = float(u), float(y)
for name, (u, y) in places.items():
    n = round(1/texel)
    x0, y0 = min(max(0, round(u/texel - n/2)), w - n), min(max(0, round((tall - y)/texel - n/2)), h - n)
    around = 4*n
    X, Y = min(max(0, x0 + n//2 - around//2), w - around), min(max(0, y0 + n//2 - around//2), h - around)
    wide = holes(Image.fromarray(lit(slice(Y, Y + around), slice(X, X + around), False)), X, Y).resize((800, 800), Image.LANCZOS)
    ImageDraw.Draw(wide).rectangle([(x0 - X)*800/around, (y0 - Y)*800/around, (x0 - X + n)*800/around, (y0 - Y + n)*800/around], outline=(255, 0, 0))
    page = Image.new('RGB', (2420, 800), 'white')
    page.paste(wide, (0, 0))
    for i, sun in enumerate((False, True)):
        page.paste(holes(Image.fromarray(lit(slice(y0, y0 + n), slice(x0, x0 + n), sun)), x0, y0).resize((800, 800), Image.BICUBIC), (810 + i*810, 0))
    page.save(out/f'metre-{name}.jpg', quality=88)
