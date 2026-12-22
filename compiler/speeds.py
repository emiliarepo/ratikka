"""Audit directed rail tags against reviewed operating evidence, offline."""
from dataclasses import dataclass, asdict
import hashlib
import json
import re

import numpy as np
from shapely import LineString, Point

from .geo import CACHE, ROOT, read, xz


@dataclass(frozen=True)
class Span:
    way: int
    start: float
    end: float
    mapped: int | None
    peak: int | None


def rail_tag(tags):
    """Only simple rail values, even for the diagnostic column."""
    if tags.get('railway') not in ('tram', 'light_rail') or 'highway' in tags:
        return None
    if any(k.startswith('maxspeed:') for k in tags):
        return None
    speed = tags.get('maxspeed', '')
    if isinstance(speed, str) and re.fullmatch(r'[1-9][0-9]?', speed):
        return int(speed)
    return None


def check_hashes(cache, hashes):
    for name, expected in hashes.items():
        with (cache/name).open('rb') as f:
            if hashlib.file_digest(f, 'sha256').hexdigest() != expected:
                raise ValueError(f'Review tram speeds again after change to {name}')


def spans(key, route, walk, ways, reviewed_way):
    if route['fallback'] or not walk or len(walk) < 2:
        raise ValueError(f'No physical walk for {key}')
    line = LineString(xz(route['points']))
    # Each walk entry carries the incoming way. Only transitions between
    # different ways require a projection, always at a shared real OSM node.
    start = 0.
    result = []
    for i in range(1, len(walk)):
        node, ident, _ = walk[i]
        way = ways[ident]
        end = line.length
        if i+1 < len(walk):
            following = walk[i+1][1]
            if following == ident:
                continue
            if node not in ways[following]['nodes']:
                raise ValueError(f'Disconnected {key} at {node}')
            p = Point(xz(way['xy'][way['nodes'].index(node)]))
            end = line.project(p)
            if line.distance(p) > .5:
                raise ValueError(f'Off route at {node}')
        if end <= start:
            raise ValueError(f'Ambiguous route order at {ident}')
        tags = way['tags']
        mapped = rail_tag(tags)
        peak = None
        if ident == reviewed_way:
            if (mapped != 60 or tags.get('bridge') != 'yes' or
                    tags.get('oneway') != 'yes' or tags.get('railway') != 'light_rail'):
                raise ValueError(f'Unexpected bridge tags on {ident}')
            peak = 60
        result.append(Span(ident, start, end, mapped, peak))
        start = end
    if reviewed_way is not None and sum(s.peak is not None for s in result) != 1:
        raise ValueError(f'Expected one crossing of {reviewed_way} on {key}')
    return result


def audit(keys, cache=CACHE):
    review = read(ROOT/'compiler/sources/speeds/review.json')
    if review['kind'] != 'operating-peak' or review['kmh'] != 60:
        raise ValueError('Review the Kruunuvuorensilta operating peak')
    check_hashes(cache, review['hashes'])
    network = read(cache/'rails/network.json')
    if network['sha256'] != review['hashes']['osm/Helsinki.osm.pbf']:
        raise ValueError('Unmatched rail extract')
    ways = {w['id']: w for w in network['ways']}
    routes = read(cache/'rails/routes.json')['routes']
    walks = read(cache/'rails/walks.json')
    return {k: spans(k, routes[k], walks[k], ways, review['ways'].get(k)) for k in keys}


def capped(stations, baseline, sections):
    """Travel metres before extensions. Never raise a stricter local limit."""
    s = np.asarray(stations)
    result = np.array(baseline, copy=True)
    if (s.ndim != 1 or s.shape != result.shape or not len(s) or
            not np.isfinite(s).all() or not (np.diff(s) > 0).all() or
            not np.isfinite(result).all() or not (result > 0).all()):
        raise ValueError('Invalid travel stations or speed profile')
    for section in sections:
        if section.peak is not None:
            inside = (s >= section.start) & (s < section.end)
            if not inside.any():
                raise ValueError(f'Missing crossing of {section.way}')
            result[inside] = np.minimum(result[inside], section.peak)
    return result


if __name__ == '__main__':
    report = audit(['12-0', '12-1', '13-0', '13-1', '11-0', '11-1'])
    print(json.dumps({key: [asdict(s) for s in items] for key, items in report.items()}, indent=2))
