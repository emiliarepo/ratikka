"""Repaint chosen tiles of a finished regional stage with the current road rules.

RATIKKA_LINES must name the regional profile and .local/sources its inputs. Run
`python -m qa.road_tiles STAGE OUT --at finnoo=-13180,1990,1 --at 40_-39,2`.
Each --at takes a tile name or a local point, then a radius in tiles. OUT links
every other tile from STAGE.
"""
import argparse
from base64 import b64decode
from collections import Counter, defaultdict
from fnmatch import fnmatch
import gzip
import json
import math
import os
from pathlib import Path
import pickle
import shutil
import time
from types import SimpleNamespace

import numpy as np
import shapely as sh
from scipy.ndimage import map_coordinates

from compiler import ajotie, geo, landcover, layout, outer_streets, path_gaps, roads, suojatie
from compiler.bake import filter_paved_plants
from compiler.corridor import Corridor, entrances
from compiler.edges import compile_edges
from compiler.geo import T, Feature, Layer, compact
from compiler.objects import encode
from compiler.paving import keep_tree
from compiler.space import Space
from compiler.terrain import completed_water
from scripts.compact_tiles import unpack_heights

MARGIN = 420


def tile_of(folder, i, k):
    return json.loads(gzip.decompress((folder/f'tiles/{i}_{k}.rc').read_bytes()))


class Land:
    """Heights and water of the packed tiles around the chosen windows."""
    def __init__(self, folder, found, paths, keys):
        self.sea, self.skerries, self.obsolete = Layer(found['sea']), found['skerries'], found['obsolete']
        self.folder, self.grids, self.keys = folder, {}, keys
        self.bridges, self.culverts, self.inland = paths['bridges'], [], {}
        self.routes = [SimpleNamespace(key=k, line=sh.LineString(np.asarray(r['points'])[:, [0, 2]]))
                       for k, r in paths['routes'].items() if r.get('vehicle') != 'sm5']

    def grid(self, i, k):
        if (i, k) not in self.grids:
            self.grids[i, k] = (unpack_heights(tile_of(self.folder, i, k)['hPlanes'])/100
                                if (i, k) in self.keys else np.full((T+1, T+1), -1.6))
        return self.grids[i, k]

    def height(self, xy):
        p = np.atleast_2d(xy)
        out = np.empty(len(p))
        cell = np.floor(p/T).astype(int)
        for i, k in np.unique(cell, axis=0):
            at = (cell == (i, k)).all(axis=1)
            q = p[at]-(i*T, k*T)
            out[at] = map_coordinates(self.grid(i, k), q[:, ::-1].T, order=1, mode='nearest')
        return out

    def at(self, x, z):
        return float(self.height([[x, z]])[0])

    def in_water(self, xy):
        return self.height(np.rint(xy)) < -1.5


def inputs(windows, cache):
    """Source features around the windows. Cropping the region is slow, so keep the result."""
    stamp = cache/f'inputs-{geo.digest(str(sorted(windows)))}.pkl'
    if not stamp.exists():
        near = sh.union_all([sh.box(a-MARGIN, b-MARGIN, c+MARGIN, d+MARGIN) for a, b, c, d in windows])
        sh.prepare(near)

        def crop(layer):
            return [f for f in layer if near.intersects(f.g)]
        ways, nodes = geo.osm()
        sea, skerries, obsolete = completed_water(ways)
        found = dict(sea=crop(sea), skerries=skerries, obsolete=obsolete, ways=crop(ways), nodes=crop(nodes))
        del ways, nodes, sea
        found.update({k: crop(geo.registry(k)) for k in ('streets', 'trees', 'buildings')})
        whole, landcover.BOUND = landcover.BOUND, near
        found['relations'], found['cover'] = list(landcover.relations()), list(landcover.hsy_features())
        landcover.BOUND = whole
        found['details'] = roads.details(found['ways'])
        stamp.parent.mkdir(parents=True, exist_ok=True)
        stamp.write_bytes(pickle.dumps(found))
    return pickle.loads(stamp.read_bytes())


def load(stage, windows, cache):
    folder = stage/'city'
    paths = json.loads(gzip.decompress((folder/'paths.rc').read_bytes()))
    found = inputs(windows, cache)
    near = sh.union_all([sh.box(a-MARGIN, b-MARGIN, c+MARGIN, d+MARGIN) for a, b, c, d in windows])
    keys = {tuple(map(int, k.split('_'))) for k in json.loads((folder/'city.json').read_bytes())['cells']}
    city = object.__new__(layout.City)
    city.issues, city.counts = [], Counter()
    city.land = Land(folder, found, paths, keys)
    city.routes = city.land.routes
    city.mainline = sh.MultiLineString([r.line for r in city.routes])
    city.ways, city.nodes = Layer(found['ways']), Layer(found['nodes'])
    city.streets, city.trees = Layer(found['streets']), Layer(found['trees'])
    city.bridges = Layer(Feature(b['way'], layout.bridge_poly(b), b) for b in paths['bridges'])
    city.tracks = Layer(f for f in city.collect_tracks() if f.g.intersects(near))
    rows = {}
    for p in paths['platforms']:
        pos = np.asarray(p['points'])
        normal = np.column_stack((-pos[:, 4], pos[:, 3]))*p['side']
        edge = pos[:, [0, 2]]+normal*1.35
        rows[p['code']] = Feature(p['code'], sh.Polygon(
            np.concatenate((edge, (edge+normal*p['width'])[::-1]))).buffer(0), p)
    city.platforms = Layer(rows.values())
    layout.registry = lambda name: Layer(found[name])
    city.buildings = city.collect_buildings()
    layout.registry = geo.registry
    city.crossings = Layer(Feature(c['way'], sh.Polygon(c['outline']).buffer(0), c) for c in paths['crossings'])
    city.road_details = found['details']
    landcover.relations = lambda: found['relations']
    landcover.hsy_features = lambda root=None, pattern='*', **_: [
        f for f in found['cover'] if fnmatch(f.id, f'*{pattern}*')]
    return city


def surfaces(city):
    # The reviewed throats name records that a crop may not hold.
    reviewed = ajotie.throats

    def throats(city):
        try:
            yield from reviewed(city)
        except KeyError:
            pass
    ajotie.throats = throats
    city.surfaces = city.collect_surfaces()
    ajotie.throats = reviewed
    landcover.complete(city)
    path_gaps.complete(city)
    outer_streets.enrich(city)
    city.corridor = Corridor(city, entrances())
    city.surfaces = Layer([*city.surfaces, *city.corridor.forecourts()])


class Lazy(dict):
    def __init__(self, load):
        super().__init__()
        self.load = load

    def __missing__(self, key):
        return self.setdefault(key, self.load(key))

    def get(self, key, default=None):
        return self[key] or default


def repaint(space, key, output, tile):
    i, k = key
    f = tile['factor']
    before = b64decode(tile['ground'])
    surface = space.textures(i, k, f)
    old = np.frombuffer(before, 'u1').reshape(surface.shape)
    size = len(gzip.compress(compact(tile), 7, mtime=0))
    tile['plants'] = filter_paved_plants(tile['plants'], surface, i, k, f, space.city)
    tile['ground'] = encode(surface)
    tile['props'] = space.props[key]
    tile.pop('crosswalks', None)
    if key in space.crosswalks:
        tile['crosswalks'] = space.crosswalks[key]
    tile.update(compile_edges(space, i, k, f, surface))
    plain = len(gzip.compress(compact(tile), 7, mtime=0))
    tile.update(space.streets.get(key, {}))
    data = gzip.compress(compact(tile), 7, mtime=0)
    name = output/f'city/tiles/{i}_{k}.rc'
    name.unlink()
    name.write_bytes(data)
    return dict(tile=f'{i}_{k}', factor=f, texels=round(100*float((old != surface).mean()), 2),
                before=size, ground=plain-size, streets=len(data)-plain, after=len(data))


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('stage', type=Path)
    parser.add_argument('output', type=Path)
    parser.add_argument('--at', action='append', required=True)
    parser.add_argument('--cache', type=Path, default=Path('.local/road-tiles'))
    args = parser.parse_args()
    start = time.monotonic()

    def info(*values):
        print(f'{time.monotonic()-start:5.0f}s', *values, flush=True)
    keys, windows = set(), []
    for spec in args.at:
        *where, radius = spec.split('=')[-1].split(',')
        i, k = (map(int, where[0].split('_')) if len(where) == 1 else
                (math.floor(float(v)/T) for v in where))
        r = int(radius)
        keys |= {(a, b) for a in range(i-r, i+r+1) for b in range(k-r, k+r+1)}
        windows.append(((i-r)*T, (k-r)*T, (i+r+1)*T, (k+r+1)*T))
    city = load(args.stage, windows, args.cache)
    keys &= city.land.keys
    info('Loaded', len(city.ways), 'ways')
    surfaces(city)
    info(len(city.surfaces), 'surfaces')
    space = object.__new__(Space)
    space.city = city
    space.trackbeds = space.make_beds()
    folder = args.stage/'city'
    tiles = {key: tile_of(folder, *key) for key in keys}
    ring = {(i+a, k+b) for i, k in keys for a in (-1, 0, 1) for b in (-1, 0, 1)} & city.land.keys
    held = {key: tiles.get(key) or tile_of(folder, *key) for key in ring}
    space.plants = Lazy(lambda key: [p for p in held[key]['plants'] if keep_tree(city, p)] if key in held else [])
    space.props = defaultdict(list, {key: [p for p in held[key]['props'] if p[0] != 'zebra'] for key in ring})
    space.crosswalks = suojatie.resolve(city, space.props)
    space.streets = city.roads.tiles(city, space.props)
    info('Streets packed')
    if args.output.exists():
        shutil.rmtree(args.output)
    shutil.copytree(args.stage, args.output, copy_function=os.link)
    rows = [repaint(space, key, args.output, tiles[key]) for key in sorted(keys)]
    for row in rows:
        print(json.dumps(row))
    total = {k: sum(r[k] for r in rows) for k in ('before', 'ground', 'streets', 'after')}
    info(len(rows), 'tiles', total)
    (args.output/'road-tiles.json').write_text(json.dumps(rows))


if __name__ == '__main__':
    main()
