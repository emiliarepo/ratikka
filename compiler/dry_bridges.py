"""Separate surveyed road decks from the lower MML ground before street fitting."""
from dataclasses import dataclass
from itertools import combinations

import numpy as np
import shapely as sh
from scipy.ndimage import map_coordinates

from .crossings import grade, lanes, projected, traversable, vector
from .geo import BOUND, Feature, X0, Z0
from .landings import Patch
from .layout import main_surface
from .terrain import smooth
from .vallila import frame, span


@dataclass
class Profile:
    key: str
    poly: sh.Polygon
    members: list[Feature]
    axis: list[float]


def _profile(ways, outline, poly, upper):
    members = [w for w in ways.near(poly) if traversable(w) and w.get('highway')
               and w.get('layer') == outline.get('layer')
               and poly.intersection(w.g).length > .75*w.g.length]
    roads = [w for w in members if w.get('highway') in ('primary', 'trunk')]
    if not roads:
        return
    direction = vector(max(roads, key=lambda w: w.g.length).g)
    if np.linalg.norm(direction) < .9:
        return
    origin, u, _, length = frame(poly, direction)
    xy = sh.get_coordinates([w.g.segmentize(3) for w in roads])
    t = (xy-origin)@u/length
    if np.ptp(t) < .9:
        return
    # Fit the same quadratic the renderer uses, rejecting interrupted surveys.
    y = map_coordinates(upper, [xy[:, 1]-Z0, xy[:, 0]-X0], order=1)
    basis = np.column_stack((1-t, t, 4*t*(1-t)))
    fit, _, rank, _ = np.linalg.lstsq(basis, y, rcond=None)
    if rank != 3 or np.max(abs(basis@fit-y)) > .6:
        return
    return Profile(outline.id, poly, members, [*origin, *u, length, *fit])


def separate(ways, sea, upper, floor):
    """Require adjoining beam outlines, an intermediate rail bridge and a ground road."""
    outlines = [(w, sh.Polygon(w.g)) for w in ways if w.get('man_made') == 'bridge'
                and w.get('bridge:structure') == 'beam' and w.get('layer') == '2'
                and w.g.is_ring and BOUND.contains(w.g.buffer(4))]
    profiles = []
    for left, right in combinations(outlines, 2):
        a, b = left[1], right[1]
        # Side-by-side spans share a long edge, unlike successive spans.
        if not a.touches(b) or a.intersection(b).length < .25*min(a.length, b.length):
            continue
        area = a.union(b)
        if any(other.intersects(area) for _, other in outlines if other is not a and other is not b):
            continue
        nearby = ways.near(area)
        roads = [w.g for w in nearby if w.get('highway') in ('secondary', 'tertiary')
                 and main_surface(w) and w.get('layer', '0') == '0' and w.g.crosses(area)]
        if (not roads or sea.touches(area) or
                not any(w.get('railway') == 'rail' and w.get('layer') == '1'
                        and traversable(w) for w in nearby)):
            continue
        pair = [_profile(ways, *side, upper) for side in (left, right)]
        if not all(pair):
            continue
        # The city survey includes the slab. Only replace its elevated pixels
        # where MML resolves a separate floor. Keep the abutments on the banks.
        x0, z0, x1, z1 = area.buffer(3).bounds
        z, x = np.mgrid[int(z0):int(z1)+1, int(x0):int(x1)+1]
        i, j = z-Z0, x-X0
        gap = upper[i, j]-floor[i, j]
        d = sh.distance(sh.points(x, z), area)
        ox, oz, u, v, length, *_ = pair[0].axis
        s = (x-ox)*u+(z-oz)*v
        weight = smooth((3-d)/2)*smooth(np.minimum(s, length-s)/10)*smooth((gap-2)/3)
        lower = sh.union_all(roads)
        if not sh.dwithin(sh.points(x[weight == 1], z[weight == 1]), lower, 1).any():
            continue
        upper[i, j] -= weight*gap
        profiles.extend(pair)
    return profiles


def models(profiles, streets):
    for p in profiles:
        name = next((w.get('name') for w in p.members if w.get('name')), '')
        partitions = lanes(p.poly, streets, p.members)
        yield span(p.key, name, p.poly, p.axis, .95, partitions, p.members, True)


def landings(land, decks):
    # The two slabs can meet at different heights. Clear their common edge
    # only after tying both approaches to the survey.
    for deck in decks:
        p = Patch(land, deck.g.buffer(9).bounds)
        axis = deck.get('axis')
        t = projected(axis, p.pts)
        end = (np.minimum(t, 1-t)*axis[4]).reshape(p.h.shape)
        top = grade(axis, p.pts).reshape(p.h.shape)-.035
        p.blend(top, smooth((14-end)/5)*smooth((8-p.distance(deck.g))/6))
    for deck in decks:
        p = Patch(land, deck.g.buffer(4).bounds)
        top = grade(deck.get('axis'), p.pts).reshape(p.h.shape)-.035
        p.blend(np.minimum(p.h, top), smooth((3-p.distance(deck.g))/1.5))
