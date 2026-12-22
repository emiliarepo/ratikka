"""Keep the city's source shapes in one indexed file, so a few tiles can be baked without reading everything.

    python scripts/area_store.py .local/area.sqlite

A full bake parses about 5 GB of map text before it touches the ground. This
reads the same layers once, through the compiler's own readers, and stores them
with a spatial index. Build it again when .local/sources changes.
"""
import argparse
import json
import os
from pathlib import Path
import pickle
import sqlite3
import sys
import time

import shapely as sh

ROOT = Path(__file__).resolve().parents[1]
LINES = '12,13,11,2,3,5,7,9,1,1T,5T,4,10,6,8,15'
SHEET = 20000


def stamp(cache):
    """Size and time of every source file that the stored layers come from."""
    found = {}
    for pattern in ('extent/manifest.json', 'extent/osm/*', 'extent/helsinki/normalized/*', 'hri/landcover/*'):
        for path in sorted(cache.glob(pattern)):
            stat = path.stat()
            found[str(path.relative_to(cache))] = [stat.st_size, int(stat.st_mtime)]
    return found


class Store:
    """Features by layer and place, in the order the compiler reads them."""
    def __init__(self, path, write=False):
        if not write and not Path(path).is_file():
            raise FileNotFoundError(f'{path}: run scripts/area_store.py first')
        self.db = sqlite3.connect(path)
        if write:
            self.db.executescript("""
                pragma journal_mode=off; pragma synchronous=off;
                create table feature(n integer primary key, layer text, ident text, tags blob, shape blob);
                create virtual table place using rtree(n, x0, x1, z0, z1);
                create table extra(name text primary key, value blob);""")
            self.n = 0

    def add(self, layer, features):
        rows, places, count = [], [], 0

        def flush():
            self.db.executemany('insert into feature values(?,?,?,?,?)', rows)
            self.db.executemany('insert into place values(?,?,?,?,?)', places)
            rows.clear()
            places.clear()
        for f in features:
            if f.g.is_empty:
                continue
            a, b, c, d = f.g.bounds
            rows.append((self.n, layer, f.id, pickle.dumps(f.p), sh.to_wkb(f.g)))
            places.append((self.n, a, c, b, d))
            self.n += 1
            count += 1
            if len(rows) == SHEET:
                flush()
        flush()
        return count

    def near(self, layer, box):
        """Rows whose bounds touch the box, in stored order."""
        a, b, c, d = box
        # The index rounds outward to float32, which is a few millimetres here.
        rows = self.db.execute("""select ident, tags, shape from place join feature using(n)
            where x1>=? and x0<=? and z1>=? and z0<=? and layer=? order by n""", (a, c, b, d, layer)).fetchall()
        shapes = sh.from_wkb([r[2] for r in rows])
        return [(ident, g, pickle.loads(tags)) for (ident, tags, _), g in zip(rows, shapes)]

    def put(self, name, value):
        self.db.execute('insert into extra values(?,?)', (name, pickle.dumps(value)))

    def get(self, name):
        return pickle.loads(self.db.execute('select value from extra where name=?', (name,)).fetchone()[0])


def build(path):
    from compiler import geo, landcover, roads
    from compiler.corridor import entrances
    from compiler.relief import pieces
    from compiler.terrain import completed_water
    start = time.monotonic()

    def info(*values):
        print(f'{time.monotonic()-start:6.0f}s', *values, flush=True)
    part = path.with_suffix('.part')
    part.unlink(missing_ok=True)
    store = Store(part, write=True)
    ways, nodes = geo.osm()
    info('read', len(ways), 'ways')
    sea, skerries, obsolete = completed_water(ways)
    store.put('obsolete', obsolete)
    store.put('details', roads.details(ways))
    info('water and lanes')
    info('sea', store.add('sea', pieces(sea)), 'skerries', store.add('skerries', skerries))
    info('ways', store.add('ways', ways), 'nodes', store.add('nodes', nodes))
    del ways, nodes, sea
    for name in ('streets', 'trees', 'buildings'):
        info(name, store.add(name, geo.registry(name)))
    store.put('doors', entrances())
    info('relations', store.add('relations', landcover.relations()))
    info('cover', store.add('cover', landcover.hsy_features()))
    store.put('stamp', stamp(geo.CACHE))
    store.db.commit()
    store.db.close()
    part.replace(path)
    info('Done', round(path.stat().st_size/1e6), 'MB')


if __name__ == '__main__':
    parser = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    parser.add_argument('path', type=Path)
    args = parser.parse_args()
    os.environ['RATIKKA_LINES'] = LINES
    sys.path.insert(0, str(ROOT))
    build(args.path)
