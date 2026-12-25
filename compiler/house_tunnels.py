"""Paths that the map calls a tunnel, but that only lead through a house at street level.

Such a path starts at one wall of a house and ends at another one, and the ground is level with both ends.
A tunnel below a street or a railway has open ground above it, and one below a yard has a hill.
"""
import numpy as np
import shapely as sh

from .layout import PATH_WIDTH

LONG = 30.      # Metres. A longer path below a house is a hall of its own, or a real tunnel
WITHIN = .9     # The share of the path that lies in houses
HILL = .3       # Ground this much higher than both ends lies above a tunnel
HERE = 2        # Decimals of a coordinate where two ways meet


def spot(p):
    return round(float(p[0]), HERE), round(float(p[1]), HERE)


def outside(way):
    """Whether a mapped way for people or cars lies on the open ground."""
    return (way.get('highway', 'steps') not in ('steps', 'elevator', 'corridor', 'platform', 'proposed', 'construction') and
            way.get('area') != 'yes' and way.get('layer', '0') == '0' and way.get('level', '0') == '0' and
            all(way.get(k, 'no') == 'no' for k in ('tunnel', 'bridge', 'indoor')))


def short(way, line):
    """Whether a mapped way is a short path tunnel, by its tags and length alone."""
    return (way.get('tunnel', 'no') not in ('no', 'building_passage') and way.get('highway') in PATH_WIDTH and
            way.get('highway') != 'steps' and way.get('area') != 'yes' and way.get('layer', '0') in ('0', '-1') and
            way.get('level', '0') == '0' and all(way.get(k, 'no') == 'no' for k in ('bridge', 'indoor')) and
            line.geom_type == 'LineString' and not line.is_ring and line.length <= LONG)


def joined(ways):
    """The short path tunnels that go on in the open at both ends. `ways` are rows of (tags, line, anything else)."""
    ways = list(ways)
    found = [row for row in ways if short(*row[:2])]
    ends = {spot(row[1].coords[n]) for row in found for n in (0, -1)}
    ground = {p for row in ways if row[1].geom_type == 'LineString' and outside(row[0])
              for p in map(spot, row[1].coords) if p in ends}
    return [row for row in found if all(spot(row[1].coords[n]) in ground for n in (0, -1))]


def level(line, ground):
    """Whether the ground nowhere rises above both ends of a path. `ground` gives metres for a list of points."""
    h = ground([line.interpolate(t, normalized=True).coords[0] for t in (0, .2, .35, .5, .65, .8, 1)])
    return bool(np.max(h) <= max(h[0], h[-1])+HILL)


def within(line, houses):
    """Whether a path runs through houses from end to end. `houses` are their outlines."""
    return line.intersection(sh.union_all(houses)).length >= WITHIN*line.length
