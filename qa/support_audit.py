"""Measure contact under stock walls as rendered, including off-route buildings."""
from collections import Counter
import gzip
import json

import numpy as np
import shapely as sh

from compiler.facades import RENDER_EXCLUDED
from compiler.layout import WATER
from compiler.perustus import trace
from .perustus import bottom


def routes(path):
    with gzip.open(path/'paths.rc') as stream:
        paths = json.load(stream)['routes']
    lines = []
    for key, route in sorted(paths.items()):
        if 'of' in route:  # A train that runs only part of a line
            continue
        points = np.asarray(route['points'])[:,[0,2]]
        lines.extend((key,sh.LineString(points[i:i+65])) for i in range(0,len(points)-1,64))
    if not lines:
        raise ValueError('No route geometry in packed city')
    names, geometry = zip(*lines)
    return names, sh.STRtree(geometry)


def nearest(network, point):
    names, tree = network
    ids, distances = tree.query_nearest(sh.Point(point), return_distance=True)
    return min(names[i] for i in ids), round(float(distances[0]),2)


def assess(city, building, origin, tolerance_cm):
    edges, base = bottom(building, origin, rendered=True)
    take = np.linalg.norm(edges[:,1]-edges[:,0],axis=1) > .10
    if not take.any():
        if building.get('cuts'):
            source,_ = bottom(building,origin)
            if (np.linalg.norm(source[:,1]-source[:,0],axis=1)>.10).any():
                return dict(status='no-exposed-foot',reason='visual-cut')
        return dict(status='unknown',reason='no-horizontal-foot')
    points, owners = trace(edges[take])
    grade, materials = city.sample(points)
    gaps = base[take][owners]-grade
    known = np.isfinite(gaps)
    count = int((~known).sum())
    if not known.any():
        return dict(status='unknown',reason='outside-grid',missing=count)
    i = int(np.nanargmax(gaps))
    if gaps[i] <= tolerance_cm:
        return (dict(status='unknown',reason='partial-ground',missing=count)
                if count else dict(status='within-tolerance'))
    return dict(status='candidate',missing=count,point=points[i].round(4).tolist(),
                baseCm=round(float(base[take][owners[i]]),2),
                surfaceCm=round(float(grade[i]),2),gapCm=round(float(gaps[i]),2),
                # Ponds and rivers use an id beyond the list.
                material='water' if materials[i] == WATER else city.materials[materials[i]])


def survey(city, network, tolerance_cm=5):
    if not np.isfinite(tolerance_cm) or tolerance_cm < 0:
        raise ValueError('Invalid support tolerance')
    inventory = {}
    rows = []
    counts = Counter()
    for tile, building, origin in city.buildings(sorted(city.keys)):
        key = building['id']
        if key in inventory:
            raise ValueError(f'Duplicate stock building {key}')
        if building.get('landmark') or key in RENDER_EXCLUDED:
            inventory[key] = 'authored'
            counts['authored'] += 1
            continue
        result = assess(city, building, origin, tolerance_cm)
        inventory[key] = result['status']
        counts[result['status']] += 1
        if result['status']=='within-tolerance':
            continue
        if 'point' in result:
            route,distance = nearest(network, result['point'])
            result.update(nearestRoute=route, distanceM=distance)
        rows.append(dict(id=key, tile=tile, address=building.get('address'), **result))
    rows.sort(key=lambda row:(row['status'],-row.get('gapCm',0), row['id']))
    return dict(buildings=len(inventory), counts=dict(counts), toleranceCm=tolerance_cm,
                inventory=inventory, findings=rows)
