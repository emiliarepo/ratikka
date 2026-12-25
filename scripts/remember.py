"""Keep what the stage steps made of each tile, and use it again while everything they read is the same.

A step names its units, normally tiles. The key of a unit covers the code of the step, the map, the tiles in reach
and the lines and decks near them. Whatever a step does not name as local counts for every unit, so forgetting
something costs time and never leaves an old tile behind. Some reused units are computed again in every run and
compared.
"""
import ast
from functools import lru_cache
import hashlib
import os
from pathlib import Path
import pickle
import random
import sqlite3
import sys
import time

import numpy as np
import shapely as sh

ROOT = Path(__file__).resolve().parents[1]
T = 192
UNREAD = 'restored_places.json'  # The one hand-made file that no step here reads. What it restores is in the tiles
KEEP = 3 << 30  # Bytes of results on disk. The oldest go first
CHECKED = 12    # Reused units that every step computes again


def flat(value):
    """Bytes that are the same for equal values in every run."""
    if isinstance(value, bytes):
        return b'b'+value
    if isinstance(value, np.ndarray) and value.dtype != object:
        return f'a{value.dtype}{value.shape}'.encode()+value.tobytes()
    if isinstance(value, sh.STRtree):
        return flat(value.geometries)
    if isinstance(value, sh.Geometry):
        return b'g'+sh.to_wkb(value)
    if isinstance(value, (list, tuple, np.ndarray)):
        rows = [flat(v) for v in value]
        return b'['+b''.join(len(r).to_bytes(8, 'little')+r for r in rows)
    if value is None or isinstance(value, (str, int, float, np.number)):
        return repr(value).encode()
    raise TypeError(f'No digest for {type(value)}')


def digest(*parts):
    return hashlib.sha256(flat(parts)).digest()


def file(*parts):
    """The file of a module of this repository, or none."""
    for path in (ROOT.joinpath(*parts).with_suffix('.py'), ROOT.joinpath(*parts, '__init__.py')) if parts else ():
        if path.is_file():
            return path


class Module:
    """The top level of a file: what it defines, what it imports, and statements that always run."""
    def __init__(self, path):
        self.package = path.relative_to(ROOT).parent.parts
        self.defined, self.imported, self.loose = {}, {}, []
        for node in ast.parse(path.read_bytes()).body:
            if isinstance(node, (ast.Import, ast.ImportFrom)):
                self.imported.update(self.names(node))
            elif isinstance(node, (ast.FunctionDef, ast.ClassDef)):
                self.defined.setdefault(node.name, []).append(node)
            elif isinstance(node, (ast.Assign, ast.AnnAssign, ast.AugAssign)):
                targets = node.targets if isinstance(node, ast.Assign) else [node.target]
                for name in {q.id for t in targets for q in ast.walk(t) if isinstance(q, ast.Name)}:
                    self.defined.setdefault(name, []).append(node)
            elif not (isinstance(node, ast.Expr) and isinstance(node.value, ast.Constant)) and \
                    '__main__' not in ast.dump(node):
                self.loose.append(node)

    def names(self, node):
        """Local name to (file, name in it) for an import. The name is none for a whole module."""
        if isinstance(node, ast.Import):
            for a in node.names:
                parts = a.name.split('.')
                if found := file(*parts):
                    yield a.asname or parts[0], (found, None)
            return
        base = (*(self.package[:len(self.package)-node.level+1] if node.level else ()),
                *(node.module.split('.') if node.module else ()))
        for a in node.names:
            if found := file(*base, a.name):
                yield a.asname or a.name, (found, None)
            elif found := file(*base):
                yield a.asname or a.name, (found, None if a.name == '*' else a.name)

    def uses(self, node):
        """What a statement refers to, as (file, name). A name of none stands for all of a file."""
        known = dict(self.imported)
        for part in ast.walk(node):
            if isinstance(part, (ast.Import, ast.ImportFrom)):
                known.update(self.names(part))
        members = {}
        for part in ast.walk(node):
            if isinstance(part, ast.Attribute) and isinstance(part.value, ast.Name) and part.value.id in known:
                members[id(part.value)] = part.attr
        for part in ast.walk(node):
            if isinstance(part, ast.Name):
                if part.id in known:
                    found, name = known[part.id]
                    yield found, name or members.get(id(part))
                elif part.id in self.defined:
                    yield None, part.id


@lru_cache
def module(path):
    return Module(path)


def reachable(path, names):
    """The functions, classes and constants that these can reach, as {(file, name): text without comments}."""
    seen, todo = {}, [(Path(path).resolve(), name) for name in names]
    while todo:
        path, name = todo.pop()
        if (path, name) in seen:
            continue
        here = module(path)
        if name is None:
            nodes, more = [], list(here.defined)
        elif name in here.defined:
            nodes, more = here.defined[name], []
        elif name in here.imported:
            # Taken from a module that imported it itself.
            nodes, more = [], []
            found, inner = here.imported[name]
            todo.append((found, inner))
        else:
            nodes, more = [], []
        seen[path, name] = ''.join(map(ast.dump, nodes))
        todo += [(path, q) for q in more]
        if (path, '') not in seen:
            seen[path, ''] = ''.join(map(ast.dump, here.loose))
            nodes = [*nodes, *here.loose]
        todo += [(found or path, q) for node in nodes for found, q in here.uses(node)]
    return seen


def code(path, *names):
    """A digest of all code that these functions of a file can reach, the hand-made data and the libraries.

    A step takes it while it is imported. Later the files may already differ from the code that runs."""
    import rasterio
    import scipy
    texts = reachable(path, names)
    data = [p for p in (ROOT/'compiler/overrides').rglob('*') if p.is_file() and p.name != UNREAD]
    return digest(sys.version, np.__version__, sh.__version__, sh.geos_version, scipy.__version__, rasterio.__version__,
                  rasterio.__gdal_version__, os.environ.get('RATIKKA_LINES'),
                  sorted((str(p.relative_to(ROOT)), str(name), text) for (p, name), text in texts.items()),
                  sorted((str(p.relative_to(ROOT)), p.read_bytes()) for p in data))


def content(path):
    with Path(path).open('rb') as stream:
        return hashlib.file_digest(stream, 'sha256').digest()


class Near:
    """What lies near each tile. Every layer is (shapes, values), with one value or none for each shape."""
    def __init__(self, layers, reach):
        self.reach, self.layers = reach, []
        for shapes, values in layers:
            shapes = np.asarray(shapes, dtype=object)
            rows = [digest(g, v) for g, v in zip(sh.to_wkb(shapes), values if values is not None else [None]*len(shapes))]
            self.layers.append((sh.STRtree(shapes), rows))

    def __call__(self, tiles):
        """A digest of the shapes near each tile, in the order the step was given them."""
        boxes = [sh.box(i*T, k*T, i*T+T, k*T+T) for i, k in tiles]
        found = [[] for _ in tiles]
        for number, (tree, rows) in enumerate(self.layers):
            if not rows:
                continue
            at, shape = tree.query(boxes, predicate='dwithin', distance=self.reach)
            for a, n in sorted(zip(at.tolist(), shape.tolist())):
                found[a].append(bytes([number])+rows[n])
        return [digest(b''.join(rows)) for rows in found]


def ring(tile):
    i, k = tile
    return [(i+a, k+b) for b in (-1, 0, 1) for a in (-1, 0, 1)]


def keys(city, units, near, *common, jobs=None):
    """A key for each unit, given as its tiles. A unit reads its tiles and the ones around them. `jobs` adds a value to each."""
    reads = [sorted({t for tile in unit for t in ring(tile)}) for unit in units]
    tiles = sorted({t for read in reads for t in read})
    paths = (city/f'tiles/{i}_{k}.rc' for i, k in tiles)
    own = {t: digest(content(p) if p.exists() else b'', q) for t, p, q in zip(tiles, paths, near(tiles))}
    common = digest(*common)
    return [digest(common, [(t, own[t]) for t in read], list(unit), job) for unit, read, job in zip(units, reads, jobs or units)]


class Memory:
    """Results by step and key in one file. Several stages may use it at once."""
    def __init__(self, path):
        self.path = Path(path)
        self.path.parent.mkdir(parents=True, exist_ok=True)
        with self.open() as db:
            db.execute('pragma journal_mode=wal')
            db.execute('create table if not exists result(key blob primary key, used real, value blob) without rowid')

    def open(self):
        return sqlite3.connect(self.path, timeout=120)

    def get(self, keys):
        found = {}
        db = self.open()
        with db:
            for key in keys:
                row = db.execute('select value from result where key=?', (key,)).fetchone()
                if row:
                    found[key] = pickle.loads(row[0])
            db.executemany('update result set used=? where key=?', [(time.time(), k) for k in found])
        db.close()
        return found

    def put(self, rows):
        db = self.open()
        with db:
            db.executemany('insert or replace into result values(?,?,?)',
                           ((key, time.time(), pickle.dumps(value, 5)) for key, value in rows.items()))
            total = 0
            old = []
            for key, size in db.execute('select key, length(value) from result order by used desc'):
                total += size+100
                if total > KEEP:
                    old.append((key,))
            db.executemany('delete from result where key=?', old)
        db.close()


def default():
    """RATIKKA_STAGE_CACHE names the file, so that checkouts can share it. An empty value turns it off."""
    path = os.environ.get('RATIKKA_STAGE_CACHE', str(ROOT/'.local/stage-cache.sqlite'))
    return Memory(path) if path else None


def reuse(memory, step, keys, compute):
    """The results for keys. compute(numbers) yields one result for each of the given positions."""
    if memory is None:
        return list(compute(range(len(keys))))
    known = memory.get(set(keys))
    missing = [n for n, key in enumerate(keys) if key not in known]
    hits = [n for n, key in enumerate(keys) if key in known]
    again = random.sample(hits, min(CHECKED, len(hits)))
    order = missing+again
    fresh = dict(zip(order, compute(order), strict=True))
    for n in again:
        if fresh[n] != known[keys[n]]:
            raise ValueError(f'{step}: a kept result differs from a new one. Remove the stage cache and report this')
    memory.put({keys[n]: fresh[n] for n in missing})
    print(f'{step}: {len(hits)} of {len(keys)} blocks as before', flush=True)
    return [fresh[n] if n in fresh else known[keys[n]] for n in range(len(keys))]
