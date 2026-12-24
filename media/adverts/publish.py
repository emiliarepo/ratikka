"""Turn the drawn posters into the small pictures of the game, and join them in one sheet to look at."""
import io
from PIL import Image

from draw import OUT

WEB = OUT.parents[1] / 'web/adverts'
LIMIT = 46_000


def picture(image):
    """The best quality that stays below the limit."""
    small = image.resize((640, 960), Image.LANCZOS)
    for quality in range(86, 60, -4):
        data = io.BytesIO()
        small.save(data, 'WEBP', quality=quality, method=6)
        if data.tell() < LIMIT:
            return data.getvalue()
    raise ValueError('This poster has too much detail')


if __name__ == '__main__':
    files = sorted((OUT / 'png').glob('[a-z]*.png'))
    columns, wide, high, gap = 4, 600, 900, 40
    rows = -(-len(files) // columns)
    sheet = Image.new('RGB', (columns * (wide + gap) + gap, rows * (high + gap) + gap), '#77797b')
    for i, file in enumerate(files):
        image = Image.open(file).convert('RGB')
        (WEB / f'{file.stem}.webp').write_bytes(picture(image))
        sheet.paste(image.resize((wide, high), Image.LANCZOS), (gap + i % columns * (wide + gap), gap + i // columns * (high + gap)))
    sheet.save(OUT / 'sheet.png')
