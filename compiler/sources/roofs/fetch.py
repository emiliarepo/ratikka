"""Fetch the roof heights of the City of Espoo's open 3D model.

Run .venv/bin/python compiler/sources/roofs/fetch.py. It asks for squares of 500 m and keeps a small row for each
building in .local/sources/roofs/espoo.json, with a manifest. A file that is there stays, unless it has the rows of an older version. The model itself, about 1 GB of CityGML, is not kept.
"""
from concurrent.futures import ThreadPoolExecutor
from datetime import date
from hashlib import sha256
import json
from pathlib import Path
import re
from urllib.parse import urlencode
from urllib.request import urlopen

import numpy as np
import shapely as sh

ROOT = Path(__file__).resolve().parents[3]
OUT = ROOT/'.local/sources/roofs'
SERVICE = 'https://kartat.espoo.fi/teklaogcweb/wfs.ashx?'
QUERY = dict(service='WFS', version='1.0.0', request='GetFeature', typeName='bldg:building_lod2', srsName='EPSG:3879')
# The city's land and the part of it that the game shows, in EPSG:3879.
WEST, SOUTH, EAST, NORTH = 25475500, 6667500, 25492000, 6693000
SIDE = 500
COORDINATES = re.compile(rb'<gml:(?:posList|coordinates)[^>]*>([^<]*)<')
SAMPLES = 400
FIELDS = {'low', 'roof', 'high', 'spread', 'outline'}


def roof(faces):
    """One row for a building from its faces as arrays of (east, north, height), or None.

    A flat roof stands for the real one, so `roof` is the mean over the plan of the highest face at each place.
    `high` is the top of the highest part, such as a tower on a wide base."""
    shapes, planes = [], []
    for p in faces:
        n = np.cross(p[1:-1]-p[0], p[2:]-p[0]).sum(axis=0)
        size = np.linalg.norm(n)
        if size > .1 and abs(n[2]) > .1*size and (shape := sh.make_valid(sh.Polygon(p[:, :2]))).area > .05:
            shapes.append(shape)
            planes.append((*p[0], *n))
    if not shapes:
        return None
    # The rounding closes the slits between faces that only nearly meet.
    plan = sh.union_all(sh.set_precision(shapes, .01)).buffer(.05).buffer(-.05)
    a, b, c, d = plan.bounds
    step = max(.5, (plan.area/SAMPLES)**.5)
    x, y = np.meshgrid(np.arange(a+step/2, c, step), np.arange(b+step/2, d, step))
    points = sh.points(x.ravel(), y.ravel())
    points = points[sh.contains(plan, points)]
    at, face = sh.STRtree(shapes).query(points, predicate='intersects')
    if not len(at):
        return None
    o, n = np.split(np.array(planes)[face], 2, axis=1)
    z = o[:, 2]-((sh.get_coordinates(points)[at]-o[:, :2])*n[:, :2]).sum(axis=1)/n[:, 2]
    top = np.full(len(points), -np.inf)
    np.maximum.at(top, at, z)
    top = top[np.isfinite(top)]
    low = min(p[:, 2].min() for p in faces)
    # A mast or a lift house on less than a twentieth of the plan is no part of the building's height.
    high = np.percentile(top, 95)
    outline = sh.set_precision(plan.simplify(.2), .1)
    return dict(low=round(float(low), 2), roof=round(float(top.mean()), 2), high=round(float(high), 2),
                spread=round(float(np.percentile(top, 90)-np.percentile(top, 10)), 2), outline=sh.to_wkt(outline, rounding_precision=1))


def buildings(data):
    """The faces of each building of a reply."""
    for part in data.split(b'<gml:featureMember>')[1:]:
        faces = [np.array(re.split(rb'[\s,]+', m[1].strip()), float) for m in COORDINATES.finditer(part)]
        faces = [p.reshape(-1, 3) for p in faces if len(p) >= 9 and len(p) % 3 == 0]
        if faces:
            yield faces


def square(at):
    x, y = at
    query = QUERY | dict(bbox=f'{x},{y},{x+SIDE},{y+SIDE}')
    with urlopen(SERVICE+urlencode(query, safe=':,'), timeout=200) as reply:
        data = reply.read()
    if b'FeatureCollection' not in data[:2000]:
        raise ValueError(data[:300])
    return [row for faces in buildings(data) if (row := roof(faces))], len(data)


def current(path):
    """True for a file with all that the compiler reads from a row."""
    if not path.is_file():
        return False
    rows = json.loads(path.read_bytes())
    return bool(rows) and FIELDS <= rows[0].keys()


def main():
    if current(OUT/'espoo.json'):
        return
    OUT.mkdir(parents=True, exist_ok=True)
    squares = [(x, y) for x in range(WEST, EAST, SIDE) for y in range(SOUTH, NORTH, SIDE)]
    rows, size = {}, 0
    with ThreadPoolExecutor(3) as pool:
        for found, length in pool.map(square, squares):
            size += length
            # A building on the edge of a square comes with both.
            rows.update((json.dumps(row, sort_keys=True), row) for row in found)
    data = json.dumps([rows[key] for key in sorted(rows)], separators=(',', ':')).encode()
    (OUT/'espoo.json').write_bytes(data)
    (OUT/'manifest.json').write_text(json.dumps(dict(service=SERVICE, query=QUERY, squares=len(squares), side=SIDE, count=len(rows),
                                                     downloaded=str(date.today()), sha256=sha256(data).hexdigest()), indent=1))
    print(len(rows), 'buildings from', round(size/1e6), 'MB')


if __name__ == '__main__':
    main()
