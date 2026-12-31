"""Check that the list of far houses belongs to its city.

    python -m qa.far_houses CITY

It fails if city.json does not list houses.rc, if the file does not open, or if its houses do not stand on the
ground of the same city. A list that was left over from an older city is the usual reason.
"""
import argparse
import base64
import gzip
import json
from pathlib import Path
import struct

import numpy as np
import shapely as sh

from compiler import far_view

NAME = 'houses.rc'
# So many metres between the foot of a house and the 8 m ground may come from a slope or a cellar.
OFF = 6
# This share of all houses may miss the ground by more.
LOOSE = .01
# Houses at the edge reach over the end of the survey by some metres.
EDGE = 200


def read(path):
    """The list as the game reads it: base and height in metres, and the box around each house as x, z, x, z."""
    data = gzip.decompress(path.read_bytes())
    if data[:4] != b'RCH1':
        raise ValueError(f'{path.name} is no list of houses')
    at = 8+struct.unpack('<I', data[4:8])[0]
    head = json.loads(data[8:at])
    if head['version'] != 1 or not head['squares']:
        raise ValueError(f'{path.name} has no houses that the game can read')
    squares = np.array(head['squares'])
    houses, corners = squares[:, 2:].sum(0)
    if len(data) != at+9*houses+houses % 2+4*corners:
        raise ValueError(f'{path.name} is cut or damaged')
    base, height = np.frombuffer(data, '<i2', 2*houses, at).reshape(2, -1)*head['step']
    count = np.frombuffer(data, 'u1', houses, at+4*houses).astype(int)
    if count.sum() != corners or count.min() < 3:
        raise ValueError(f'{path.name} is cut or damaged')
    first, box = np.cumsum(count)-count, []
    # Each corner counts from the one before, and the first one from its square.
    for side, column in enumerate(np.frombuffer(data, '<i2', 2*corners, len(data)-4*corners).reshape(2, -1).astype(int)):
        run = np.cumsum(column)
        run = run-np.repeat(run[first]-column[first], count)
        corner = np.repeat(squares[:, side], squares[:, 2])*head['square']
        box.append((np.minimum.reduceat(run, first)*head['step']+corner, np.maximum.reduceat(run, first)*head['step']+corner))
    (left, right), (top, bottom) = box
    return base, height, np.stack((left, top, right, bottom), 1)


def loose(base, height, box, ground):
    """The houses that stand neither on the `ground` below their middle nor on another house, as the steps of a spire do."""
    lost = np.flatnonzero(np.abs(base-ground) > OFF)
    points = sh.points((box[lost, :2]+box[lost, 2:])/2)
    step, under = sh.STRtree(sh.box(*box.T)).query(points, predicate='intersects')
    held = np.abs(base[under]+height[under]-base[lost][step]) < 1
    return np.setdiff1d(lost, lost[step[held]])


def check(city):
    """What is wrong, as sentences."""
    meta = json.loads((city/'city.json').read_bytes())
    if NAME not in meta['extras'] or not (city/NAME).is_file():
        return [f'The city has no {NAME}, or city.json does not list it. Run python -m compiler.far_houses CITY']
    base, height, box = read(city/NAME)
    land = far_view.whole(city, houses=False)
    x0, z0, x1, z1 = meta['bounds']
    ground = np.frombuffer(base64.b64decode(land['h']), '<i2').reshape(round((z1-z0)/land['step'])+1, -1)/100
    middle = (box[:, :2]+box[:, 2:])/2
    column, row = np.round((middle-(x0, z0))/land['step']).astype(int).T
    if beyond := np.any((middle < (x0-EDGE, z0-EDGE)) | (middle > (x1+EDGE, z1+EDGE)), axis=1).sum():
        return [f'{beyond} houses lie outside the city']
    found = loose(base, height, box, ground[row.clip(0, ground.shape[0]-1), column.clip(0, ground.shape[1]-1)])
    print(f'{len(base)} far houses, {len(found)} of them more than {OFF} m off the ground')
    if len(found) <= LOOSE*len(base):
        return []
    return [f'{len(found)} of {len(base)} houses do not stand on the ground of this city, such as at '
            + ', '.join(f'{x:.0f} {z:.0f}' for x, z in middle[found[:5]])]


def main():
    parser = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    parser.add_argument('city', type=Path)
    try:
        faults = check(parser.parse_args().city)
    except (OSError, EOFError, KeyError, ValueError) as problem:
        faults = [str(problem)]
    if faults:
        raise SystemExit('\n'.join(faults))


if __name__ == '__main__':
    main()
