"""Fit two rail-platform flights to the packed tram passage and its terrain tile."""
from base64 import b64decode, b64encode
import gzip
import json
from pathlib import Path
import sys

import numpy as np
import shapely as sh

from .geo import pack

# YLRE stair widths, OSM uphill axes, lower passage and upper N2000 landing.
FLIGHTS = (
    ('s86664', 'w84722929', (-2950.589, -5425.948), (-2935.706, -5415.083), 16.96, 22.54),
    ('s86663', 'w84722930', (-2940.979, -5441.932), (-2924.862, -5430.107), 17.02, 22.48),
)
WIDTH = 2.90


def recess(deck, start, end, low, high):
    along = np.subtract(end, start)
    u = along/np.linalg.norm(along)
    v = np.array([-u[1], u[0]])
    slot = sh.LineString([start-6*u, end]).buffer(WIDTH/2, cap_style='flat')
    walls = []
    jambs = {-1: [], 1: []}
    for a, b, base in deck['walls']:
        line = sh.LineString([a[::2], b[::2]])
        if not line.intersects(slot):
            walls.append([a, b, base])
            continue

        def vertex(p):
            x, z = p
            y = a[1]+(b[1]-a[1])*line.project(sh.Point(p), normalized=True)
            return [x, y, z]

        for piece in sh.get_parts(line.difference(slot)):
            p, q = map(vertex, piece.coords)
            walls.append([p, q, base])
            for point in (p, q):
                lateral = np.dot(np.subtract(point[::2], start), v)
                if abs(abs(lateral)-WIDTH/2) < 1e-5:
                    jambs[int(np.sign(lateral))].append(point)
    for side, points in jambs.items():
        inner, outer = sorted(points, key=lambda p: np.dot(p[::2], u))
        x, z = end+side*v*WIDTH/2
        walls.extend([[inner, outer, low-1], [outer, [x, high+1.05, z], low-1]])
    deck['walls'] = walls
    for side, face in enumerate(deck['lining']):
        for i, (a, b) in enumerate(zip(face, face[1:])):
            if slot.intersects(sh.LineString([a[::2], b[::2]])):
                deck.setdefault('openings', []).append([side, i])


def fit(paths, tile):
    deck, = [d for d in paths['crossings'] if d['way'] == 'w1302561872']
    steps = tile.setdefault('steps', [])
    if 'openings' in deck:
        if not all(any(s['source'] == [street, way] for s in steps) for street, way, *_ in FLIGHTS):
            raise ValueError('Mismatched passage and stair tile')
        return
    if (tile['i'], tile['k']) != (-16, -29) or steps:
        raise ValueError('Expected original Huopalahti tile')
    h = np.frombuffer(b64decode(tile['h']), dtype='<i2').copy().reshape(193, 193)
    z, x = np.indices(h.shape)
    for street, way, start, end, low, high in FLIGHTS:
        recess(deck, start, end, low, high)
        dx, dz = x+tile['i']*192-start[0], z+tile['k']*192-start[1]
        length = np.linalg.norm(np.subtract(end, start))
        a, b = np.subtract(end, start)/length
        s, t = dx*a+dz*b, dz*a-dx*b
        # Recess the metre lattice below each tread, including the vertices
        # of triangles straddling a side wall. Keep the two landings level.
        inside = (abs(t) < WIDTH/2+1.42) & (s >= -2) & (s <= length+1.6)
        bed = low+(high-low)*np.clip(s/length, 0, 1)
        bed -= .12*np.clip(np.minimum(s, length-s), 0, 1)
        h[inside] = np.rint(100*bed[inside])
        # A street-lamp node over the flight has no surveyed mounting
        # height. Suspend it across the stairwell instead of planting a pole.
        for prop in tile['props'][:]:
            if prop[0] != 'light':
                continue
            _, px, _, pz, _, _, key = prop
            distance = (px-start[0])*a+(pz-start[1])*b
            offset = (pz-start[1])*a-(px-start[0])*b
            if 0 < distance < length and abs(offset) < WIDTH/2:
                y = low+(high-low)*distance/length+3.4
                ends = [[px-b*(lateral-offset), y, pz+a*(lateral-offset)]
                        for lateral in (-WIDTH/2, WIDTH/2)]
                deck.setdefault('stairLights', []).append([key, *ends])
                tile['props'].remove(prop)
        steps.append(dict(source=[street, way], axis=[*start, *end, WIDTH, low, high, 34],
                          landing=.6, bed=[]))
    tile['h'] = b64encode(h).decode('ascii')


def fit_tile(paths, tile_file):
    tile = json.loads(gzip.decompress(tile_file.read_bytes()))
    fit(paths, tile)
    pack(tile_file, tile)


def update(city):
    paths_file = city/'paths.rc'
    paths = json.loads(gzip.decompress(paths_file.read_bytes()))
    fit_tile(paths, city/'tiles/-16_-29.rc')
    pack(paths_file, paths)


if __name__ == '__main__':
    update(Path(sys.argv[1]))
