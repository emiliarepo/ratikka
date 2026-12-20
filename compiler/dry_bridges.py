"""Separate surveyed road decks from the lower MML ground before street fitting."""
from dataclasses import dataclass
from itertools import combinations

import numpy as np
import shapely as sh
from scipy.ndimage import map_coordinates
from shapely.ops import substring

from .crossings import grade, lanes, projected, traversable, vector, walkway_width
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
        x0, z0, x1, z1 = area.buffer(8).intersection(BOUND).bounds
        z, x = np.mgrid[int(z0):int(z1)+1, int(x0):int(x1)+1]
        i, j = z-Z0, x-X0
        gap = upper[i, j]-floor[i, j]
        points = sh.points(x, z)
        d = sh.distance(points, area)
        ox, oz, u, v, length, *_ = pair[0].axis
        s = (x-ox)*u+(z-oz)*v
        ends = smooth(np.minimum(s, length-s)/10)
        weight = smooth((3-d)/2)*ends*smooth((gap-2)/3)
        lower = sh.union_all(roads)
        if not sh.dwithin(sh.points(x[weight == 1], z[weight == 1]), lower, 1).any():
            continue
        # The upper raster can include the slab several metres past the rim.
        # Follow the lower survey across the road and taper into both banks.
        shoulder = smooth((30-sh.distance(points, lower))/10)
        walls = [w.g for w in ways.near(area, 16) if w.get('barrier') in ('wall', 'retaining_wall')]
        if walls:
            shoulder *= smooth((sh.distance(points, sh.union_all(walls))-4)/4)
        fringe = smooth((8-d)/5)*shoulder*ends*smooth(gap/2)
        upper[i, j] -= np.maximum(weight, fringe)*gap
        profiles.extend(pair)
    return profiles


def _footway_ends(profile):
    """Recover short side landings omitted by the beam outline."""
    paths = [w for w in profile.members if w.get('highway') in ('footway', 'cycleway', 'path')]
    for walk in paths:
        if walk.get('highway') != 'footway':
            continue
        width = min(walkway_width(walk), 2.)
        for line in (walk.g, sh.reverse(walk.g)):
            tip, join = line.coords[0], line.coords[-1]
            # Require a shared node on another upper path, not a projected crossing.
            if not any(w is not walk and join in w.g.coords for w in paths):
                continue
            if (profile.poly.contains(sh.Point(tip)) or not profile.poly.contains(sh.Point(join))
                    or line.difference(profile.poly).length > width):
                continue
            # Include the exact node after millimetre packing. The next steps
            # or bank beyond it do not belong to this horizontal slab.
            start = np.array(tip)
            direction = start - np.array(line.interpolate(.05).coords[0])
            cap = start + .05*direction/np.linalg.norm(direction)
            end = substring(line, 0, 2*width)
            strip = sh.LineString([cap, *end.coords[1:]]).buffer(width/2, cap_style='flat')
            yield strip, sh.Point(tip)


def models(profiles, streets):
    for p in profiles:
        name = next((w.get('name') for w in p.members if w.get('name')), '')
        ends = list(_footway_ends(p))
        area = sh.union_all([p.poly, *(strip for strip, _ in ends)]) if ends else p.poly
        partitions = lanes(area, streets, p.members)
        deck = span(p.key, name, area, p.axis, .95, partitions, p.members, True)
        if ends:
            # Follow the sides of each new landing, leaving the end open.
            # The beam axis alone would put a parapet across the path.
            rim = deck.get('rim')
            for a, b in zip(rim, rim[1:]):
                edge = sh.LineString([a[:3:2], b[:3:2]])
                if any(edge.distance(tip) < .3 for _, tip in ends):
                    a[3] = 0.
                elif edge.interpolate(.5, normalized=True).distance(p.poly) > .001:
                    a[3] = 1.
        yield deck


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
