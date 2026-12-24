"""Save a picture that the page took of its own canvas, and refuse an empty one."""
from base64 import b64decode
from io import BytesIO

from PIL import Image


def save(path, data):
    """Write the data URL to path. The browser clears a canvas after each frame it shows, so a page
    that waits between render and toDataURL hands over an empty picture without any error."""
    raw = b64decode(data.split(',', 1)[1])
    darkest, brightest = Image.open(BytesIO(raw)).convert('L').getextrema()
    if brightest-darkest < 12:
        raise ValueError(f'{path.name} is empty: call toDataURL right after the render, with no await between')
    path.write_bytes(raw)
