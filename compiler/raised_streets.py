"""Streets rebuilt above both elevation models. Each entry cites its plan."""
import json
from pathlib import Path

import numpy as np
import shapely as sh

RULES = json.loads((Path(__file__).parent/'overrides/raised_streets.json').read_text())
PLAZAS = json.loads((Path(__file__).parent/'overrides/raised_ground.json').read_text())
TIES = {r['deck']: tuple(r['levels']) for r in RULES}
REACH = 32


def approaches(rule, ways):
    """Centre line from each deck end to the surveyed junction, with end levels."""
    deck = sh.Polygon(ways.by_id[rule['deck']].g)
    lanes = [ways.by_id[w].g for w in rule['centre']]
    a, b = (line if line.coords[0][1] < line.coords[-1][1] else sh.reverse(line) for line in lanes)
    t = np.linspace(0, 1, 65)
    middle = (sh.get_coordinates(sh.line_interpolate_point(a, t, normalized=True)) +
              sh.get_coordinates(sh.line_interpolate_point(b, t, normalized=True)))/2
    line = sh.LineString([*middle, rule['until']])
    first, last = (g for g in sh.get_parts(line.difference(deck)) if g.length > 5)
    north, south = rule['levels'][:2]
    yield first, rule['ends'][0], north
    yield last, south, rule['ends'][1]


def bounds(rule, ways):
    return sh.union_all([g for g, *_ in approaches(rule, ways)]).buffer(REACH).bounds


def plazas(h, x0, z0, wet=None):
    """Bank dry ground up to paving that its plan puts higher. Water keeps its bed."""
    for rule in PLAZAS:
        shape = sh.Polygon(rule['outline'])
        near = shape.buffer(rule['level']/rule['slope'])
        if not near.intersects(sh.box(x0, z0, x0+h.shape[1]-1, z0+h.shape[0]-1)):
            continue
        a, b, c, d = near.bounds
        z, x = np.mgrid[max(int(b), z0):min(int(d)+1, z0+h.shape[0]), max(int(a), x0):min(int(c)+1, x0+h.shape[1])]
        if not x.size:
            continue
        top = rule['level']-rule['slope']*sh.distance(shape, sh.points(x, z))
        at = z-z0, x-x0
        dry = h[at] > .5
        if wet is not None:
            dry &= ~wet[at]
        h[at] = np.where(dry, np.maximum(h[at], top), h[at])


def apply(h, x0, z0, ways, wet=None):
    """Raise embankments in place. The deck keeps the surveyed plaza below it."""
    plazas(h, x0, z0, wet)
    window = sh.box(x0, z0, x0+h.shape[1]-1, z0+h.shape[0]-1)
    for rule in RULES:
        if rule['deck'] not in ways.by_id or not sh.box(*bounds(rule, ways)).intersects(window):
            continue
        deck = sh.Polygon(ways.by_id[rule['deck']].g)
        for line, start, end in approaches(rule, ways):
            near = line.buffer(REACH).intersection(window)
            if near.is_empty:
                continue
            a, b, c, d = near.bounds
            z, x = np.mgrid[int(np.ceil(b)):int(d)+1, int(np.ceil(a)):int(c)+1]
            if not x.size:
                continue
            points = sh.points(x, z)
            top = start+(end-start)*sh.line_locate_point(line, points)/line.length
            side = np.maximum(sh.distance(line, points)-rule['halfWidth'], 0)
            top = np.where(sh.contains(deck, points), -np.inf, top-side*rule['slope'])
            part = h[z-z0, x-x0]
            h[z-z0, x-x0] = np.maximum(part, top)
