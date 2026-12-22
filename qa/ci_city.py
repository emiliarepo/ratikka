"""Arrange downloaded public cities the way the browser and client checks expect.

Run python -m qa.ci_city CITY STAGE after scripts/fetch_city.py. STAGE gets
release.json beside city/, and web/city links to the same files. CITY stays
unchanged so it can be cached. With --trunk DIR it also downloads the previous
public release, the exact geometry that many Metro tests are pinned to.
"""
from argparse import ArgumentParser
import json
from pathlib import Path

from scripts import fetch_city
from scripts.city_release_v3 import SUPPLEMENTS, TRUNK

ROOT = Path(__file__).resolve().parents[1]


def arrange(city, stage, web):
    folder = stage / 'city'
    folder.mkdir(parents=True)
    for path in city.iterdir():
        target = stage if path.name == 'release.json' else folder
        (target / path.name).symlink_to(path)
    (web / 'city').symlink_to(folder, target_is_directory=True)


def fetch_trunk(out):
    """This release lists its files without the later format wrapper."""
    def read(path, expected):
        data = fetch_city.get(path, expected)
        return json.dumps({'files': json.loads(data)}).encode() if path.endswith('/release.json') else data
    fetch_city.fetch(TRUNK, out, read)
    # Tests check the archived inventory against its own digest.
    (out / 'release.json').write_bytes(fetch_city.get(f'/city/r/{TRUNK}/release.json', TRUNK))


if __name__ == '__main__':
    parser = ArgumentParser(description=__doc__)
    parser.add_argument('city', type=Path)
    parser.add_argument('stage', type=Path)
    parser.add_argument('--trunk', type=Path)
    args = parser.parse_args()
    arrange(args.city.resolve(), args.stage.resolve(), ROOT / 'web')
    if args.trunk:
        fetch_trunk(args.trunk)
        # Metro tests look for the branch supplements next to the archived trunk.
        for name in SUPPLEMENTS:
            (args.trunk.resolve().parent / name).symlink_to(args.city.resolve() / name)
