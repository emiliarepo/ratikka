"""Lay the pictures from qa/ring_views.py out as one labelled contact sheet.

Run .venv/bin/python qa/ring_sheet.py DIR sheet.jpg [--only 1-cab 2-ahead] [--stations Malmi].
"""
import argparse
from pathlib import Path

from PIL import Image, ImageDraw, ImageFont


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('folder', type=Path)
    parser.add_argument('out', type=Path)
    parser.add_argument('--only', nargs='*', default=[])
    parser.add_argument('--stations', nargs='*', default=[])
    parser.add_argument('--width', type=int, default=480)
    parser.add_argument('--columns', type=int, default=4)
    args = parser.parse_args()
    paths = [p for p in sorted(args.folder.glob('*.jpg'))
             if (not args.only or any(o in p.stem for o in args.only))
             and (not args.stations or p.stem.split('-')[0] in args.stations
                  or any(p.stem.startswith(s+'-') for s in args.stations))]
    if not paths:
        raise SystemExit('No pictures match')
    try:
        font = ImageFont.truetype('Arial', 14)
    except OSError:
        font = ImageFont.load_default()
    tiles = []
    for path in paths:
        image = Image.open(path).convert('RGB')
        image = image.resize((args.width, round(image.height*args.width/image.width)))
        ImageDraw.Draw(image).text((6, 5), path.stem, font=font, fill='red', stroke_width=2, stroke_fill='white')
        tiles.append(image)
    high = max(t.height for t in tiles)
    page = Image.new('RGB', (args.columns*args.width, high*((len(tiles)-1)//args.columns+1)))
    for n, tile in enumerate(tiles):
        page.paste(tile, (n % args.columns*args.width, n//args.columns*high))
    page.save(args.out, quality=85)
    print(args.out)


if __name__ == '__main__':
    main()
