"""Fit the archived A/B openings after compacting Matinkylä tile 24_-15.

Run python3 -m scripts.fit_matinkyla_hertsi CITY_TILE TRUNK_TILE > NEW_TILE.
Only the offline candidate receives the result, before inventory hashing.
"""
import argparse
import gzip
from pathlib import Path
import sys

from .city_release_v2 import body, canonical, require, sha

TILE = '24_-15'
HALL = 'b743328'
CANDIDATE = '95f449aeb8d1305aa807e4ff2d3ac7c08faada7f9da735e7529d918513b3b74b'
ARCHIVE = 'fe618f568839479b8b34b690fa8551ed8136bf0d4e2a6b0f6ac407ffc477bd4f'


def fit(candidate: bytes, archived: bytes) -> bytes:
    tile = body(candidate)
    require(sha(canonical(tile)) == CANDIDATE, 'Unexpected Matinkylä source tile')
    return restore_openings(tile, archived)


def restore_openings(tile, archived):
    require(sha(archived) == ARCHIVE, 'Unexpected Herttoniemi archive tile')
    donor = body(archived)
    hall, = (b for b in tile['buildings'] if b['id'] == HALL)
    opened, = (b for b in donor['buildings'] if b['id'] == HALL)
    cuts = opened.pop('cuts')
    require(hall == opened and [row[0] for row in cuts] == [6, 10], 'Changed A/B shell')
    hall['cuts'] = cuts
    wall, = (row for row in donor['walls'] if row[0] == HALL)
    tile['walls'] = [wall if row[0] == HALL else row for row in tile['walls']]
    return gzip.compress(canonical(tile), compresslevel=7, mtime=0)


if __name__ == '__main__':
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('candidate', type=Path)
    parser.add_argument('archived', type=Path)
    args = parser.parse_args()
    sys.stdout.buffer.write(fit(args.candidate.read_bytes(), args.archived.read_bytes()))
