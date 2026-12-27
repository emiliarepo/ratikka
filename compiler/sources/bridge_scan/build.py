"""Reduce Helsinki class 17 laser returns to two-metre cells, in local metres N2000."""
import argparse
import gzip
import hashlib
import json
from pathlib import Path
import re
import tempfile
import urllib.request

import numpy as np
import shapely as sh

SCAN = 'https://ptp.hel.fi/DataHandlers/Lidar_kaikki/Default.ashx?q={}&y=2021'


def measure(path):
    import laspy
    samples = []
    with laspy.open(path, laz_backend=laspy.LazBackend.Lazrs) as source:
        for batch in source.chunk_iterator(250_000):
            deck = batch.classification == 17
            if deck.any():
                samples.append(np.column_stack((np.asarray(batch.x)[deck]-25497000,
                                                6673000-np.asarray(batch.y)[deck], np.asarray(batch.z)[deck])))
    if not samples:
        return []
    points = np.concatenate(samples)
    cells = points[:, :2]//2
    order = np.lexsort((points[:, 2], cells[:, 1], cells[:, 0]))
    ordered = cells[order]
    start = np.r_[0, 1+np.flatnonzero(np.any(np.diff(ordered, axis=0), axis=1))]
    count = np.diff(np.r_[start, len(order)])
    middle = order[start+count//2]
    # Keep one actual laser return, so that a narrow walkway never moves into the next lane.
    return points[middle[count >= 8]].round(2).tolist()


def quarter(name):
    """Extent of an EPSG:3879 laser sheet. Letters run south to north in each column."""
    index = 'abcd'.index(name[-1])
    x = 25_000_000 + int(name[3:6])*1000 + (index//2)*500
    y = 6_000_000 + int(name[:3])*1000 + (index%2)*500
    return sh.box(x, y, x+500, y+500)


def helsinki(path):
    features = json.loads(path.read_bytes())['features']
    return sh.geometry.shape(next(f['geometry'] for f in features if f['properties']['nimi'] == 'Helsinki'))


def sheets(city):
    """Helsinki quarter sheets touched by road slabs, including the ends of long bridges."""
    paths = json.loads(gzip.decompress((city/'paths.rc').read_bytes()))
    for deck in paths['crossings']:
        if deck.get('source') != 'road' or not deck.get('outline'):
            continue
        x, z = np.asarray(deck['outline']).T
        east = (25497000+x)//500
        north = (6673000-z)//500
        for i in range(int(east.min()), int(east.max())+1):
            for j in range(int(north.min()), int(north.max())+1):
                quarter = 'abcd'[2*(i%2)+j%2]
                yield f'{j//2%1000:03}{i//2%1000:03}{quarter}'


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('folder', type=Path)
    parser.add_argument('names', nargs='*')
    parser.add_argument('--list', type=Path, metavar='CITY', help='list sheets still missing for this city')
    parser.add_argument('--boundary', type=Path, help='limit --list to Helsinki using EPSG:3879 municipal polygons')
    args = parser.parse_args()
    args.folder.mkdir(parents=True, exist_ok=True)
    if args.list:
        boundary = helsinki(args.boundary) if args.boundary else None
        for name in sorted(set(sheets(args.list))):
            if boundary is not None and not boundary.intersects(quarter(name)):
                continue
            if not (args.folder/(name+'.json')).exists():
                print(name)
        return
    for name in sorted(set(args.names)):
        if not re.fullmatch(r'[0-9]{6}[a-d]', name):
            parser.error(f'invalid sheet {name}')
        out = args.folder/(name+'.json')
        expected = json.loads(out.read_bytes())['sha256'] if out.exists() else None
        with tempfile.TemporaryDirectory() as work:
            scan = args.folder/(name+'.laz')
            if not scan.exists():
                scan = Path(work)/(name+'.laz')
                urllib.request.urlretrieve(SCAN.format(name), scan)
            with scan.open('rb') as file:
                sha = hashlib.file_digest(file, 'sha256').hexdigest()
            if expected and sha != expected:
                raise ValueError(f'{name} differs from the recorded scan')
            points = measure(scan)
            out.write_text(json.dumps(dict(sheet=name, sha256=sha, points=points), separators=(',', ':'))+'\n')
            print(name, len(points), flush=True)


if __name__ == '__main__':
    main()
