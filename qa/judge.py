"""Judge the live light by real light: the same view twice, at the same exposure.

    python3 qa/turn.py browser python3 qa/judge.py STAGE [street-noon ...] --out .local/judge/before
    python3 qa/judge.py --read .local/judge/before [--against .local/judge/older]

Each scene gives one sheet with six pictures. Above are the live picture, the traced one and how far the live one is off. Below is the
light alone, as if everything were the same grey. Blue is too dark, red too bright, and white is right. The light alone still has
the colour that walls and lawns give it. The table lists each spot in stops: how far the picture is off with all it mirrors, how
far the light alone is off, which on dark paint may be only a wrong mirror, and how much too warm it is, red over blue. Places without paint, such as glass and the sky, are left out of the light alone.
"""
import argparse
import base64
import io
import json
from pathlib import Path
import subprocess
import sys

import numpy as np
from PIL import Image, ImageDraw

ROOT = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(ROOT))
from qa.immersion import SCENES, STREET as STREET_VIEW, TAKE, fly, graphics_step, open_game  # noqa: E402

# In shop-dusk a café lights the setts before it, and `across` measures that by the metres from its front.
VIEWS = {name: SCENES[name] for name in ('street-noon', 'street-overcast', 'shop-dusk', 'street-rain-night', 'hero-still')} | {
    'street-snowfall': fly(*STREET_VIEW, 15.5, 'snow', 'winter'),
    'kaivopuisto-overcast': fly([445, 1.7, 1728], [400, 4, 1800], 62, 15, 'overcast'),
    'kannelmaki-lowsun': fly([-3330, 1.7, -7892], [-3400, 26, -7925], 62, 10, 'clear', 'autumn'),
    'parked-car': fly([561, 1.7, -1968], [566, 21.9, -2050], 62, 11),
    'parked-rain': fly([561, 1.7, -1968], [566, 21.9, -2050], 62, 13, 'rain', 'autumn'),
    'helsinginkatu-rain': fly([700, 1.7, -1962], [790, 3, -1975], 62, 13, 'rain'),
    'kannelmaki-rain': fly([-3330, 1.7, -7892], [-3400, 1.7, -7925], 62, 13, 'rain', 'autumn'),
    'doorway': fly([7689.127, 1.7, -6463.358], [7705.775, 27.775, -6465.515], 62, 13),
    'park-shore': fly([2627.6, 3, -982], [2604.2, 7, -1037.3], 62, 14), 'park-overcast': fly([2627.6, 3, -982], [2604.2, 7, -1037.3], 62, 14, 'overcast'),
} | {f'limes-{name}': fly([-3560, 1.7, -3046], [-3680, 9, -3089], 58, 13, weather, season, '4-0', 7060)
     for name, weather, season in (('noon', 'clear', 'summer'), ('overcast', 'overcast', 'summer'), ('october', 'clear', 'autumn'))}
# Open ground in the shade while the sky and white stone are bright.
CATHEDRAL = [315, 1.65, 50], [345, 32, -56], 58
VIEWS |= {'square-evening': fly(*CATHEDRAL, 21.9, 'clouds'), 'square-noon': fly(*CATHEDRAL, 13),
          'kruununhaka-morning': fly([418.95, 8.69, 31.87], [416.32, 9.75, 17.96], 38, 6.2, 'clear', 'summer', '7-1', 7340),
          'street-morning': fly(*STREET_VIEW, 9), 'street-evening': fly(*STREET_VIEW, 19)}
# Fields of the picture, from its upper left corner: x, y, width and height as shares.
STREET = {
    'road in the shade': (.4, .85, .12, .1), 'the same further on': (.38, .6, .08, .04), 'road in the sun': (.05, .8, .12, .1), 'pavement in the shade': (.75, .75, .12, .06),
    'pavement by the wall': (.72, .625, .06, .02), 'stone base': (.85, .5, .08, .08), 'yellow wall': (.8, .27, .15, .02), 'yellow wall, higher': (.68, .05, .05, .12),
    'under the cornice': (.75, .315, .1, .015), 'front in the sun': (.05, .12, .03, .03)}
SPOTS: dict[str, dict[str, tuple[float, float, float, float]]] = {
    'street-noon': STREET, 'street-overcast': STREET,
    'kaivopuisto-overcast': {'paving': (.35, .8, .2, .1), 'post': (.01, .4, .02, .2), 'gravel': (.1, .74, .1, .03), 'grass': (.85, .88, .1, .08)},
    'kannelmaki-lowsun': {'road': (.3, .8, .15, .1), 'pavement by the wall': (.02, .535, .1, .012), 'wall in the shade': (.07, .35, .02, .03), 'wall in the sun': (.68, .2, .03, .1)},
    'parked-car': {'road by the kerb': (.1, .8, .06, .08), 'road': (.45, .6, .1, .08), 'pavement in the sun': (.2, .6, .03, .03), 'below the car': (.92, .68, .05, .02),
                   'yellow wall': (.835, .2, .02, .1), 'in the arch': (.96, .38, .03, .05)},
    'doorway': {'paving in the sun': (.4, .78, .1, .1), 'grass': (.1, .62, .06, .05), 'ground in the shade': (.6, .9, .06, .05), 'pillar': (.925, .5, .015, .2)},
}
SPOTS |= {name: {'setts close by': (.4, .88, .2, .08), 'setts further on': (.36, .7, .08, .04), 'steps': (.56, .59, .1, .04), 'terrace wall': (.1, .6, .2, .05), 'white front': (.02, .44, .08, .08),
                 'blue sky': (.72, .06, .08, .1)} for name in VIEWS if name.startswith('square-')}
SPOTS |= {'kruununhaka-morning': {'road close by': (.55, .88, .2, .08), 'road further on': (.12, .83, .1, .04), 'granite wall': (.05, .62, .1, .06), 'church in the sun': (.03, .3, .08, .1)},
          'street-morning': STREET, 'street-evening': STREET}
# Rooms of Helsinki Central, each by day and by night.
HALLS = {
    'west-hallway': ([-297.7, 5.9, -196.1], [-299.6, 5.4, -220]), 'great-hall': ([-247.7, 6.1, -131.6], [-249.1, 8.6, -101.4]),
    'long-hall': ([-281.2, 6.1, -140.3], [-242.4, 7.6, -145.9]), 'restaurant': ([-264, 6.1, -127.7], [-280.8, 5.6, -113.8])}
VIEWS |= {f'{name}-{when}': fly(eye, aim, 66, hour, 'clear', season) for name, (eye, aim) in HALLS.items() for when, hour, season in (('day', 13, 'summer'), ('night', 22, 'winter'))}
ROOM = {'floor': (.4, .85, .2, .1), 'floor further on': (.45, .62, .1, .04), 'left wall': (.04, .3, .08, .12), 'right wall': (.88, .3, .08, .12), 'above': (.4, .04, .2, .06)}
SPOTS |= {name: ROOM for name in VIEWS if name.rpartition('-')[0] in HALLS}
LUM = np.array([.2126, .7152, .0722])
# Less paint than this is glass, a hole or black rubber, and its light cannot be told from what it mirrors.
PAINT = .02


def script():
    subprocess.run(['node', 'node_modules/typescript/bin/tsc', '-p', 'tsconfig.browser-tools.json'], cwd=ROOT, check=True)
    return (ROOT/'.local/browser-tools/qa/page/judge.js').read_text().removeprefix('"use strict";\n').rstrip().removesuffix(';')


def sheet(text):
    data = np.frombuffer(base64.b64decode(text), np.float32)
    return data.reshape(-1, 640, 4)


def take(page, name, samples, seconds):
    view = VIEWS[name]
    # The clouds go on while a page loads and while another view is traced. So each view has a time of its own for them. It must lie far ahead of the one
    # before, or the clouds would not be drawn anew.
    page.evaluate('at=>{const s=player.stage;s.days.fixed=s.photoDays.fixed=true;s.sky.u.cloudPhase.value=at}', 1e5*(1+list(VIEWS).index(name)))
    page.evaluate(TAKE, [view, 3, 60, 1.5])
    live = page.evaluate('()=>judge.live()')
    traced = page.evaluate('a=>judge.traced(...a)', [samples, seconds])
    films = {name: sheet(traced[name]) for name in ('dull', 'shiny', 'paint', 'glow', 'faces')}
    shown = [Image.open(io.BytesIO(base64.b64decode(one['shown']))).convert('RGB') for one in (live, traced)]
    return films | {name: sheet(live[name]) for name in ('live', 'city', 'found') if name in live}, shown, {k: traced[k] for k in ('samples', 'triangles', 'seconds')}


def lights(films):
    """The whole picture and the light alone, live and traced, and where the latter counts."""
    paint, metres = films['paint'][..., :3], films['paint'][..., 3]
    own = films['shiny'][..., :3]+films['glow'][..., :3]
    # What shines by itself or mirrors is no light on the paint, so it is taken off both.
    base = np.maximum(paint, 1e-3)
    whole = films['live'][..., :3], films['dull'][..., :3]+own
    alone = np.maximum(whole[0]-own, 0)/base, films['dull'][..., :3]/base
    return whole, alone, (paint@LUM > PAINT) & (metres > 0)


def stops(live, traced):
    return np.log2(np.maximum(live, 1e-4)/np.maximum(traced, 1e-4))


def shade(off, counts=None):
    """Blue where it is too dark, red where it is too bright, full at two stops."""
    t = np.clip(off/2, -1, 1)[..., None]
    out = np.where(t < 0, 1+t*np.array([.9, .6, .1]), 1-t*np.array([.1, .7, .9]))
    if counts is not None:
        out = np.where(counts[..., None], out, .35)
    return Image.fromarray((out*255).astype(np.uint8))


def grey(light, counts, exposure):
    out = 1-np.exp(-np.where(counts[..., None], light, 0)*exposure)
    return Image.fromarray((np.clip(out, 0, 1)**(1/2.2)*255).astype(np.uint8))


def picture(films, shown, spots):
    whole, alone, counts = lights(films)
    high, wide = counts.shape
    middle = np.median((alone[1]@LUM)[counts]) if counts.any() else 1
    row = [*(one.resize((wide, high), Image.LANCZOS) for one in shown), shade(stops(*(one@LUM for one in whole))),
           *(grey(one, counts, .7/max(middle, 1e-4)) for one in alone), shade(stops(*(one@LUM for one in alone)), counts)]
    out = Image.new('RGB', (3*wide, 2*high))
    for i, one in enumerate(row):
        pen = ImageDraw.Draw(one)
        for name, (x, y, w, h) in spots.items():
            pen.rectangle([x*wide, y*high, (x+w)*wide, (y+h)*high], outline=(255, 220, 0) if i % 3 != 2 else (0, 0, 0))
            if i % 3 == 2:
                pen.text((x*wide, (y+h)*high+1), name, fill=(0, 0, 0))
        out.paste(one, (i % 3*wide, i//3*high))
    return out


def table(films, spots):
    whole, alone, counts = lights(films)
    high, wide = counts.shape
    rows = {}
    for name, (x, y, w, h) in ({'everything': (0, 0, 1, 1)} | spots).items():
        cut = np.s_[int(y*high):max(int(y*high)+1, round((y+h)*high)), int(x*wide):max(int(x*wide)+1, round((x+w)*wide))]
        good = counts[cut]
        if not good.any():
            # One spot of glass must not end a whole run.
            print(f'{name}: no paint there, left out')
            continue
        live, traced = (one[cut][good].mean(0) for one in alone)
        off, warm = float(stops(live@LUM, traced@LUM)), float(stops(live[0]/live[2], traced[0]/traced[2]))
        seen = [one[cut].reshape(-1, 3).mean(0)@LUM for one in whole]
        rows[name] = {'seen': round(float(stops(*seen)), 2), 'live': [round(float(v), 3) for v in live], 'traced': [round(float(v), 3) for v in traced], 'stops': round(off, 2), 'warm': round(warm, 2)}
        if name == 'everything':
            each = stops(alone[0]@LUM, alone[1]@LUM)[counts]
            rows[name]['spread'] = round(float(np.sqrt((each**2).mean())), 2)
    return rows


def leaves(films):
    """How bright leaves are, live beside traced, near and far: their mean and their 10th and 90th percentile, then red and blue beside green, live and traced.
    The tracer takes a tree beyond some 70 m for the flat card that it is, and lights half of it in full, so it knows less about the far ones."""
    if 'city' not in films:
        return {}
    (live, traced), _, _ = lights(films)
    paint, metres, rows = films['paint'], films['paint'][..., 3], {}
    # Leaves leave next to nothing in the alpha of the picture. Autumn leaves may be red.
    leaf = (films['city'][..., 3] < .3) & (metres > 0) & (paint[..., 1] > paint[..., 2]*1.15)
    for name, low, high in (('to 60 m', 0, 60), ('60 to 90 m', 60, 90), ('90 to 150 m', 90, 150)):
        here = leaf & (metres >= low) & (metres < high)
        if here.sum() < 300:
            continue
        marks = [np.array([(one[here]@LUM).mean(), *np.percentile(one[here]@LUM, [10, 90])]) for one in (live, traced)]
        rows[name] = [[round(float(v), 2) for v in marks[0]/marks[1]], *([round(float(v), 2) for v in (one[here].mean(0)/one[here].mean(0)[1])[[0, 2]]] for one in (live, traced))]
    return rows


def across(films, fov=62, steps=(2, 3, 4, 6, 8, 10, 12)):
    """The light on level ground by the metres from the front in the middle of the picture, live and traced. The camera looks level to the sides."""
    whole, alone, counts = lights(films)
    high, wide = counts.shape
    tall = np.tan(np.radians(fov/2))
    x, y = np.meshgrid(((np.arange(wide)+.5)/wide*2-1)*tall*wide/high, (1-(np.arange(high)+.5)/high*2)*tall)
    ray = np.stack([x, y, -np.ones_like(x)], -1)
    at = ray/np.linalg.norm(ray, axis=-1, keepdims=True)*films['paint'][..., 3:].astype(float)
    normal, near = films['faces'][..., :3].astype(float), counts & (films['paint'][..., 3] < 25)
    # The ground as a plane tells which way is up for the camera.
    ground = near & (normal[..., 1] > .85)
    up = np.linalg.svd(at[ground]-at[ground].mean(0), full_matrices=False)[2][2]
    up *= np.sign(up[1])
    middle = np.zeros_like(counts)
    middle[int(high*.15):int(high*.5), int(wide*.35):int(wide*.65)] = True
    front = at[near & middle & (np.abs(normal[..., 1]) < .15)]
    flat = front-np.outer(front@up, up)
    out = np.cross(up, np.linalg.svd(flat-np.median(flat, 0), full_matrices=False)[2][0])
    out *= -np.sign(np.median(flat@out)) or 1
    metres, rows = (at-np.median(flat, 0))@out, {}
    side = np.abs(x/tall*high/wide) < .35
    for step in steps:
        cut = ground & side & (np.abs(metres-step) < .4)
        if cut.sum() > 50:
            rows[step] = [round(float((one[cut]@LUM).mean()), 4) for one in (*alone, *whole)]
    return rows


def read(folder, against=None, only='*'):
    for path in sorted(folder.glob(only+'.npz')):
        name, films, spots = path.stem, dict(np.load(path)), SPOTS.get(path.stem, {})
        shown = [Image.open(folder/f'{name}-{one}.jpg') for one in ('live', 'traced')]
        picture(films, shown, spots).save(folder/f'{name}-judge.jpg', quality=88)
        rows, older = table(films, spots), {}
        if name == 'shop-dusk':
            for far, (live, traced, seen, real) in across(films).items():
                print(f'  {far:3} m from the front: light {live/traced:.2f} of the traced one, seen {seen/real:.2f}', live, traced)
        if against and (against/path.name).exists():
            older = table(dict(np.load(against/path.name)), spots)
        (folder/f'{name}.json').write_text(json.dumps(rows, indent=1))
        print(f'\n{name}: {rows["everything"]["spread"]} stops off on the whole')
        for spot, row in rows.items():
            print(f'  {spot:28} {row["seen"]:+.2f} seen {row["stops"]:+.2f} light {row["warm"]:+.2f} warm', f'(was {older[spot]["seen"]:+.2f}, {older[spot]["stops"]:+.2f} and {older[spot]["warm"]:+.2f})' if spot in older else '',
                  ' live', *row['live'], ' traced', *row['traced'])
        for name, (times, live, traced) in leaves(films).items():
            print(f'  leaves {name:21} mean x{times[0]}, dark x{times[1]}, bright x{times[2]}  red and blue', *live, ' traced', *traced)


def main():
    parser = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    parser.add_argument('stage', type=Path, nargs='?')
    parser.add_argument('names', nargs='*', help='Of '+', '.join(VIEWS))
    parser.add_argument('--web', type=Path, default=ROOT/'web')
    parser.add_argument('--out', type=Path, default=ROOT/'.local/judge')
    parser.add_argument('--read', type=Path, help='Measure what an earlier run saved, without a browser')
    parser.add_argument('--against', type=Path, help='An older run to print beside it')
    parser.add_argument('--samples', type=int, default=96)
    parser.add_argument('--seconds', type=float, default=300, help='The longest that one view may be traced')
    parser.add_argument('--width', type=int, default=1280)
    args = parser.parse_args()
    if unknown := set(args.names) - set(VIEWS):
        parser.error('No such view: '+', '.join(sorted(unknown)))
    if args.read:
        return read(args.read, args.against)
    if not args.stage:
        parser.error('Name the stage, or --read a run')
    from qa.browser import chromium
    from qa.regional_selector import pinned_city
    code, errors = script(), []
    args.out.mkdir(parents=True, exist_ok=True)
    with pinned_city(args.stage.resolve(), args.web.resolve()) as url, chromium() as browser:
        # One day for all runs, or each has other clouds, and under cloud those are worth half a stop.
        page = open_game(browser, url, errors, args.width, level=graphics_step(3), height=round(args.width*9/16), day='2026-06-21')
        page.evaluate(code)
        for name in [name for name in VIEWS if name in (args.names or VIEWS)]:
            films, shown, told = take(page, name, args.samples, args.seconds)
            np.savez_compressed(args.out/f'{name}.npz', **{k: v.astype(np.float16) for k, v in films.items()})
            for one, label in zip(shown, ('live', 'traced')):
                one.save(args.out/f'{name}-{label}.jpg', quality=92)
            print(name, json.dumps(told), flush=True)
            # What is done stays, should a later view fail.
            read(args.out, args.against, name)
    assert not errors, errors[:5]


if __name__ == '__main__':
    main()
