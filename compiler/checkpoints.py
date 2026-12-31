"""Private, local restart files for an interrupted raw bake."""

from hashlib import file_digest, sha256
import os
from pathlib import Path
import pickle
import platform
import sys

import numpy as np
import rasterio
import scipy
import shapely as sh

from . import geo, robust


def inputs(limit, roots=None):
    """Hash the files themselves. A download can keep its old name, size and date."""
    key = sha256(geo.compact([sys.version, platform.machine(), np.__version__, scipy.__version__,
                              sh.__version__, sh.geos_version, rasterio.__version__, rasterio.__gdal_version__,
                              geo.LINES, str(geo.GEODATA.resolve()), limit]))
    if roots is None:
        roots = [geo.ROOT/'compiler', geo.ROOT/'src', geo.ROOT/'web/town', geo.CACHE]
        if not geo.GEODATA.resolve().is_relative_to(geo.CACHE.resolve()):
            roots.append(geo.GEODATA)

    def fail(error):
        raise error

    for root in roots:
        if not root.exists():
            continue
        for folder, dirs, names in os.walk(root, followlinks=True, onerror=fail):
            dirs[:] = sorted(d for d in dirs if d != '__pycache__')
            for name in sorted(names):
                path = Path(folder)/name
                with path.open('rb') as stream:
                    key.update(geo.compact([str(root), str(path.relative_to(root))]))
                    key.update(file_digest(stream, 'sha256').digest())
    return key.hexdigest()


class Checkpoints:
    """One writer, one private directory. Only a complete file replaces a previous step."""

    def __init__(self, folder, output, limit, refresh=False):
        self.output = output
        self.folder = folder
        if folder is None:
            return
        if folder.resolve().is_relative_to(output.resolve()) or output.resolve().is_relative_to(folder.resolve()):
            raise ValueError('Keep checkpoints outside the compiled city')
        if any(folder.resolve().is_relative_to(root.resolve()) for root in (geo.CACHE, geo.GEODATA)):
            raise ValueError('Keep checkpoints outside the source data')
        folder.mkdir(parents=True, mode=0o700, exist_ok=True)
        if os.name == 'posix' and (folder.stat().st_uid != os.getuid() or folder.stat().st_mode & 0o077):
            raise ValueError('Use a private checkpoint directory (mode 700)')
        self.key = inputs(limit)
        self.reuse = not refresh

    def load(self, name, city, tiles=False):
        if self.folder is None or not self.reuse:
            return None
        path = self.folder/f'{name}.checkpoint'
        if not path.is_file():
            self.reuse = False
            return None
        with path.open('rb') as stream:
            key = stream.read(64)
            digest = stream.read(64)
            if key != self.key.encode() or file_digest(stream, 'sha256').hexdigest().encode() != digest:
                self.reuse = False
                return None
            stream.seek(128)
            step, counts, issues, faults = pickle.load(stream)
            if name == 'cover':
                result = [read_layer(stream), read_layer(stream)]
            else:
                result = pickle.load(stream)
            for fault in faults:
                if 'inputs' in fault:
                    geo.write(Path(robust.inputs)/fault['inputs'], pickle.load(stream))
            if tiles:
                for cell in result[0]['cells']:
                    geo.write(self.output/'tiles'/f'{cell}.rc', pickle.load(stream))
            city.counts, city.issues = counts, issues
            robust.faults[:] = faults
            print('Resuming after', step, flush=True)
            return step, result

    def save(self, name, step, city, result, tiles=False):
        if self.folder is None:
            return
        self.reuse = False
        path = self.folder/f'{name}.checkpoint'
        part = path.with_suffix('.checkpoint.part')
        # A hard stop can leave a multi-gigabyte partial file. Reuse its slot.
        part.unlink(missing_ok=True)
        try:
            with part.open('x+b') as stream:
                stream.write(self.key.encode() + b' '*64)
                pickle.dump((step, city.counts, city.issues, robust.faults), stream, protocol=5)
                if name == 'cover':
                    for layer in result:
                        write_layer(stream, layer)
                else:
                    pickle.dump(result, stream, protocol=5)
                for fault in robust.faults:
                    if 'inputs' in fault:
                        pickle.dump((Path(robust.inputs)/fault['inputs']).read_bytes(), stream, protocol=5)
                if tiles:
                    for cell in result[0]['cells']:
                        pickle.dump((self.output/'tiles'/f'{cell}.rc').read_bytes(), stream, protocol=5)
                stream.seek(128)
                digest = file_digest(stream, 'sha256').hexdigest()
                stream.seek(64)
                stream.write(digest.encode())
            part.replace(path)
        finally:
            part.unlink(missing_ok=True)

    def cover(self, city, passes, info):
        saved = self.load('cover', city)
        if saved:
            city.surfaces, city.trees = saved[1]
        for name in remaining(passes, saved):
            passes[name]()
            self.save('cover', name, city, (city.surfaces, city.trees))
            info(name)

    def space(self, city, build):
        from .space import Space
        from .paving import GRATE
        land = city.land
        saved = self.load('space', city)
        if saved:
            fields, heights, grid, grates = saved[1]
            # Relief changes the grid and its ownership ledger together.
            land.heights.__dict__.update(heights)
            land.h = grid
            land.h.flags.writeable = False
            for key, material in grates:
                city.surfaces.by_id[key].p['material'] = material
            space = Space.__new__(Space)
            space.__dict__.update(fields, city=city)
            return space
        space = build()
        land.heights.close()
        if self.folder:
            grates = [(f.id, f.get('material')) for f in city.surfaces if f.get('alatyyppi') == GRATE]
            self.save('space', 'Surfaces and exclusions', city,
                      (without(space, 'city'), without(land.heights, 'land'), land.h, grates))
        return space

    def buildings(self, city, space, build):
        from .objects import Buildings
        saved = self.load('buildings', city)
        if saved:
            fields, space.quays = saved[1]
            blocks = Buildings.__new__(Buildings)
            blocks.__dict__.update(fields, city=city)
            return blocks
        blocks = build()
        if self.folder:
            self.save('buildings', 'Built form', city, (without(blocks, 'city'), space.quays))
        return blocks

    def tiles(self, city, passes, meta, paths, crowns):
        saved = self.load('tiles', city, tiles=True)
        if saved:
            for current, previous in zip((meta, paths, crowns), saved[1], strict=True):
                current.clear()
                current.update(previous)
        for name in remaining(passes, saved):
            passes[name]()
            self.save('tiles', name, city, (meta, paths, crowns), tiles=True)


def without(obj, parent):
    """Leave the already rebuilt city and land out of their children's state."""
    return {k: v for k, v in vars(obj).items() if k != parent}


def remaining(passes, saved):
    names = list(passes)
    return names[names.index(saved[0])+1:] if saved else names


def write_layer(stream, layer):
    # A single pickle keeps a memo of millions of shapes and their WKB until the end.
    for start in range(0, len(layer), 4096):
        pickle.dump(layer.features[start:start+4096], stream, protocol=5)
    pickle.dump([], stream)


def read_layer(stream):
    def features():
        while batch := pickle.load(stream):
            yield from batch
    return geo.Layer(features())
