"""Render the committed raster icons from web/identity/icon.svg. Run after editing the artwork."""
import io
from pathlib import Path
import re

from PIL import Image

from browser import ROOT, chromium

SOURCE = ROOT / 'web/identity/icon.svg'
DESKTOP = ROOT / 'native/desktop'


def main():
    art = SOURCE.read_text()
    # Below 32 pixels the wire is thinner than a pixel and only blurs the collector.
    tiny = re.sub(r'\s*<path id="wire"[^>]*/>', '', art)
    # Phones round the corners themselves, so the home screen image is a full square.
    square = art.replace(' rx="232"', '')
    assert tiny != art and square != art
    with chromium() as browser:
        page = browser.new_page()

        def render(size, svg=art):
            page.set_viewport_size({'width': size, 'height': size})
            page.set_content('<style>body{margin:0}svg{display:block;width:100vw;height:100vh}</style>' + svg)
            return Image.open(io.BytesIO(page.screenshot(omit_background=True))).convert('RGBA')

        sizes = [render(n, tiny if n < 32 else art) for n in (256, 128, 64, 48, 32, 24, 16)]
        render(512).save(DESKTOP / 'icon.png', optimize=True)
        render(180, square).convert('RGB').save(SOURCE.with_name('apple-touch-icon.png'), optimize=True)
    sizes[0].save(DESKTOP / 'icon.ico', append_images=sizes[1:], sizes=[i.size for i in sizes])


if __name__ == '__main__':
    main()
