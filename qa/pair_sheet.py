"""Join matching PNGs from two folders into one before and after sheet.

Run .venv/bin/python qa/pair_sheet.py BEFORE AFTER sheet.png. Each row shows one
view. A view missing from either folder stops the run, since a gap hides a change.
"""
import argparse
from pathlib import Path

from PIL import Image, ImageDraw


def sheet(before, after, width=900):
    names = sorted(p.name for p in after.glob('*.png'))
    missing = set(names) ^ {p.name for p in before.glob('*.png')}
    if not names or missing:
        raise SystemExit(f'Views without a pair: {sorted(missing) or "all, no PNGs found"}')
    rows = []
    for name in names:
        pair = [Image.open(folder/name).convert('RGB') for folder in (before, after)]
        if pair[0].size != pair[1].size:
            raise SystemExit(f'{name}: different sizes')
        scale = min(1, width/pair[0].width)
        rows.append((name, [p.resize((round(p.width*scale), round(p.height*scale))) for p in pair]))
    page = Image.new('RGB', (2*max(p[0].width for _, p in rows), sum(p[0].height for _, p in rows)))
    draw, y = ImageDraw.Draw(page), 0
    for name, pair in rows:
        for image, label, x in zip(pair, ('before', 'after'), (0, pair[0].width)):
            page.paste(image, (x, y))
            draw.text((x+6, y+6), f'{label} {name}', fill='red')
        y += pair[0].height
    return page


if __name__ == '__main__':
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('before', type=Path)
    parser.add_argument('after', type=Path)
    parser.add_argument('out', type=Path)
    args = parser.parse_args()
    sheet(args.before, args.after).save(args.out)
    print(args.out)
