"""Convert HSL's horizontal transport mark to paths for the private livery study.

The original and generated contours stay in ignored directories. This is separate
from GTFS and has no implied GTFS redistribution grant.
"""
from pathlib import Path
import hashlib
import json
import urllib.request

import pymupdf

URL = "https://www.hsl.fi/sites/default/files/tyyliopas/hsl_mainonnanilme_2019_v.1.0.pdf"
SHA = "d56c1babd308891d1896ccae67df602026ebb8aff03d6e9e09e3e6741a877b99"
CACHE = Path(".local/sources/hsl/identity-2019.pdf")
OUTPUT = Path("web/city/vehicle-mark.json")


def convert():
    if not CACHE.is_file():
        CACHE.parent.mkdir(parents=True, exist_ok=True)
        with urllib.request.urlopen(URL, timeout=30) as response:
            data = response.read()
        if hashlib.sha256(data).hexdigest() != SHA:
            raise ValueError("Check the updated identity guide and its usage terms")
        CACHE.write_bytes(data)
    if hashlib.sha256(CACHE.read_bytes()).hexdigest() != SHA:
        raise ValueError("Unexpected identity guide")
    with pymupdf.open(CACHE) as pdf:
        shapes = [d for d in pdf[2].get_drawings() if d['rect'].y1 <= 340 and d['rect'].y0 > 130]
    if len(shapes) != 9 or any(d['type'] != 'f' or d['even_odd'] for d in shapes):
        raise ValueError("Unexpected horizontal variant on page 3")
    bounds = pymupdf.Rect(shapes[0]['rect'])
    for item in shapes:
        bounds |= item['rect']

    def point(p):
        return f"{p.x - bounds.x0:.4f} {p.y - bounds.y0:.4f}"

    commands = []
    for shape in shapes:
        last = None
        for kind, a, *vertices in shape['items']:
            if last is None or abs(a - last) > .0001:
                if last is not None:
                    commands.append("Z")
                commands.append("M" + point(a))
            commands.append({"c": "C", "l": "L"}[kind] + " ".join(map(point, vertices)))
            last = vertices[-1]
        commands.append("Z")
    OUTPUT.parent.mkdir(parents=True, exist_ok=True)
    OUTPUT.write_text(json.dumps(dict(width=bounds.width, height=bounds.height, path="".join(commands))))
    print(f"{OUTPUT} • {bounds.width / bounds.height:.5f} aspect • local use")


if __name__ == "__main__":
    convert()
