"""What each step of the stage did to the ground, held against the owners that the bake saved.

A step changes tiles in files of its own. The book keeps a link to every tile as it was after the last
step, so it sees each change, also one that no step told of. It changes no tile. A folder without a book,
such as a trial, books nothing.
"""
from concurrent.futures import ProcessPoolExecutor
import gzip
import json
import os
from pathlib import Path
import shutil
import sys
import zlib

import numpy as np

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))
from compiler.geo import T  # noqa: E402
from compiler.height_owners import AUTHORED, FILE, Saved, Tally  # noqa: E402
from scripts.compact_tiles import heights  # noqa: E402

BOOK = 'ground'     # Folder of the book beside the city
STILL = 2           # Centimetres. An authored place that moves a point less than this does not take it


def read(path):
    """Only the heights of a tile. The rest takes ten times as long to parse."""
    raw = gzip.decompress(path.read_bytes())
    for field in ('hPlanes', 'h'):
        head = f'"{field}":"'.encode()
        if (at := raw.find(head)) >= 0:
            return {field: raw[at+len(head):raw.index(b'"', at+len(head))].decode()}
    raise ValueError(f'No heights in {path}')


def link(source, target):
    target = Path(target)
    target.unlink(missing_ok=True)
    try:
        os.link(source, target)
    except OSError:
        shutil.copyfile(source, target)


def start(folder, raw):
    """Open a book in a folder of the stage. `raw` is the finished bake that the stage reads."""
    book = folder/BOOK
    if not (raw/FILE).exists():
        return
    for name in ('tiles', 'owners'):
        (book/name).mkdir(parents=True)
    for path in (raw/'tiles').glob('*.rc'):
        link(path, book/'tiles'/path.name)
    (book/'passes.json').write_text(json.dumps(dict(raw=str(raw.resolve()), passes=[])))


def carry(old, new):
    """Go on with the book of the railway steps in the packed stage."""
    if (old/BOOK).is_dir():
        shutil.copytree(old/BOOK, new/BOOK, copy_function=link)


def owners(book, raw, saved, name):
    """Owner of each point of a tile, with the places that the stage has taken since the bake."""
    taken = book/'owners'/name
    if taken.exists():
        return np.frombuffer(zlib.decompress(taken.read_bytes()), 'u1').reshape(T+1, T+1)
    path = raw/f'tiles/{name}.rc'
    return saved.tile(name, read(path)['h'] if path.exists() else None)[0]


def count(job):
    book, raw, title, rank, rows = job
    saved, tally = Saved(raw/FILE), Tally(title, rank)
    for name, path in rows:
        seen = book/'tiles'/f'{name}.rc'
        if seen.exists() and seen.read_bytes() != path.read_bytes():
            was, now = heights(read(seen)), heights(read(path))
            if (was != now).any():
                i, k = map(int, name.split('_'))
                owner = owners(book, raw, saved, name)
                # The last row and column belong to the next tile as well.
                tally.add(was[:, :-1], now[:, :-1], owner[:, :-1], 100, i*T, k*T, edge=1)
                if rank == AUTHORED:
                    owner = np.where(np.abs(now.astype(int)-was) > STILL, AUTHORED, owner).astype('u1')
                    (book/'owners'/name).write_bytes(zlib.compress(owner.tobytes(), 1))
        link(path, seen)
    return tally


def write(folder, title, rank, *cities, jobs=3):
    """Book what a step changed. `cities` hold the newest tiles first, or the one city of a finished stage."""
    book = folder/BOOK
    if not book.is_dir():
        return
    about, newest = json.loads((book/'passes.json').read_text()), {}
    for city in cities or (folder/'city',):
        for path in (city/'tiles').glob('*.rc'):
            newest.setdefault(path.stem, path)

    def same(name, path):
        seen = book/'tiles'/f'{name}.rc'
        return seen.exists() and seen.samefile(path)
    rows = sorted(q for q in newest.items() if not same(*q))
    tally = Tally(title, rank)
    with ProcessPoolExecutor(jobs) as pool:
        for part in pool.map(count, [(book, Path(about['raw']), title, rank, rows[n:n+200]) for n in range(0, len(rows), 200)]):
            tally.join(part)
    about['passes'].append(tally.row())
    (book/'passes.json').write_text(json.dumps(about))


def close(folder):
    """Leave the counts of the bake and of the stage beside the city, and drop the rest."""
    book = folder/BOOK
    if not book.is_dir():
        return []
    about = json.loads((book/'passes.json').read_text())
    passes = Saved(Path(about['raw'])/FILE).about['passes']+about['passes']
    (folder/f'{BOOK}.json').write_text(json.dumps(passes, separators=(',', ':')))
    shutil.rmtree(book)
    return about['passes']
