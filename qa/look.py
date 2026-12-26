"""Compare the same ten views at desktop and phone size.

python3 qa/turn.py browser .venv/bin/python -m qa.look STAGE --against OLD_WEB
Use --levels 4 2 to choose desktop and phone steps, counted from one.
"""
import argparse
from pathlib import Path
from time import monotonic

from PIL import Image, ImageDraw, ImageFont

from qa.immersion import SCENES, TAKE, open_game
from qa.pictures import save
from qa.regional_selector import ROOT, chromium, pinned_city

VIEWS = ('cab-noon', 'cab-sun', 'corner-noon', 'corner-dusk', 'corner-rain-night',
         'corner-winter', 'shop-noon', 'setts-low', 'square-snow', 'above-night')


def capture(browser, stage, web, folder, phone, step):
    folder.mkdir(exist_ok=True, parents=True)
    errors = []
    with pinned_city(stage, web) as url:
        page = open_game(browser, url, errors, 960, phone=phone, level=step-1)
        try:
            actual = page.evaluate('player.settings.graphics')
            if actual is not None and actual != step-1:
                raise ValueError(f'The page selected step {actual+1} instead of {step}')
            # Older builds still take a scenery index. Keep the new build at its startup step.
            quality = (0, 0, 1, 1, 2, 3)[step-1]
            legacy = None
            if actual is None:
                legacy = dict(resolution=.75 if step == 1 else .91 if step == 2 else 1,
                              shadows=step > 1, reflections=step >= 4, optics=step > 1)
            for name in VIEWS:
                view = SCENES[name] | dict(graphics=step-1, legacy=legacy)
                data = page.evaluate(TAKE, [view, quality, 60, .3])
                save(folder/f'{name}.png', 'data:image/png;base64,' + data['pixels'])
                print(folder.name, name, flush=True)
            if errors:
                raise RuntimeError(errors[:3])
        finally:
            page.close()


def sheet(out, folders, phone, step):
    width, height = (360, 779) if phone else (640, 400)
    font = ImageFont.load_default(size=24 if phone else 36)
    gap = 48 if phone else 64
    image = Image.new('RGB', (width*len(folders), (height+gap)*len(VIEWS)), '#14232a')
    draw = ImageDraw.Draw(image)
    for row, name in enumerate(VIEWS):
        y = row * (height+gap)
        for col, (label, folder) in enumerate(folders):
            x = col * width
            draw.text((x+10, y+9), f'{label} {step}   {name}', font=font, fill='white')
            with Image.open(folder/f'{name}.png') as frame:
                image.paste(frame.resize((width, height)), (x, y+gap))
    image.save(out)
    print(out)


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('stage', type=Path)
    parser.add_argument('--web', type=Path, default=ROOT/'web')
    parser.add_argument('--against', type=Path)
    parser.add_argument('--out', type=Path, default=ROOT/'.local/look')
    parser.add_argument('--levels', type=int, nargs=2, default=(5, 2), metavar=('DESKTOP', 'PHONE'))
    args = parser.parse_args()
    if not (1 <= args.levels[0] <= 6 and 1 <= args.levels[1] <= 3):
        parser.error('Choose desktop 1 to 6 and phone 1 to 3')
    start = monotonic()
    with chromium() as browser:
        for device, step in zip(('desktop', 'phone'), args.levels):
            folders = []
            for label, web in [('Before', args.against), ('After', args.web)]:
                if web is None:
                    continue
                folder = args.out/f'{device}-{step}-{label.lower()}'
                capture(browser, args.stage, web, folder, device == 'phone', step)
                folders.append((label, folder))
            sheet(args.out/f'{device}.jpg', folders, device == 'phone', step)
    print(f'{monotonic()-start:.1f} seconds')


if __name__ == '__main__':
    main()
