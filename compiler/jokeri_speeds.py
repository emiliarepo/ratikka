"""Directed limits on the pinned Raide-Jokeri passenger alignment."""
import numpy as np

from .geo import CACHE, read
from .jokeri import OSM, WAYS
from .speeds import rail_tag, spans


def limits(chain, sections):
    """Cover each nearest-sample cell, including a change inside the cell."""
    s = np.asarray(chain)
    if (s.ndim != 1 or len(s) < 2 or not np.isfinite(s).all()
            or not np.all(np.diff(s) > 0) or not sections):
        raise ValueError('Invalid Jokeri speed stations')
    speeds = []
    end = 0.
    for j, part in enumerate(sections):
        if part.start != end or not part.end > part.start:
            raise ValueError(f'Broken Jokeri speed span at {part.way}')
        end = part.end
        limit = part.mapped
        if limit is None:
            # One untagged 241 m continuation of two signed 45 km/h ways.
            if (part.way != 1303065069 or not 0 < j < len(sections)-1
                    or sections[j-1].mapped != 45 or sections[j+1].mapped != 45):
                raise ValueError(f'Review missing Jokeri speed at {part.way}')
            limit = 45
        if not 15 <= limit <= 70:
            raise ValueError(f'Review Jokeri speed at {part.way}')
        speeds.append(limit)
    # Terminal extensions have the same limits as their adjoining spans.
    boundaries = (s[:-1]+s[1:])/2
    result = np.full(len(s), 70, dtype=int)
    for part, speed in zip(sections, speeds):
        a = 0 if part.start == 0 else np.searchsorted(boundaries, part.start, side='right')
        b = len(s) if part.end == end else np.searchsorted(boundaries, part.end)+1
        result[a:b] = np.minimum(result[a:b], speed)
    return result


def apply(profile, cache=CACHE):
    """Use the same pinned network and route stationing as jokeri.load()."""
    network = read(cache/'rails/network.json')
    if network['sha256'] != OSM or set(profile.routes) != set(WAYS):
        raise ValueError('Review Jokeri speed sources')
    ways = {way['id']: way for way in network['ways']}
    walks = read(cache/'rails/walks.json')
    evidence = {}
    for key, route in profile.routes.items():
        sections = spans(key, route.props, walks[key], ways, None)
        extensions = tuple(rail_tag(ways[i]["tags"]) for i in WAYS[key][:2])
        if (sections[0].mapped, sections[-1].mapped) != extensions:
            raise ValueError(f'Review terminal extensions on {key}')
        route.limit = limits(route.chain, sections)
        evidence[key] = sections
    return evidence
