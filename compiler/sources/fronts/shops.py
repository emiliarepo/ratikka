"""Find ground-floor shops on continuous, outward-facing walls of the packed map."""
from base64 import b64decode
from collections import defaultdict
from functools import lru_cache

import numpy as np
import osmium
from pyproj import Transformer
import shapely as sh

from compiler.sources.fronts.east12 import PAVEMENT


def shops(pbf):
    grid = Transformer.from_crs(4326, 3879, always_xy=True)
    records = osmium.FileProcessor(pbf, osmium.osm.NODE).with_filter(osmium.filter.KeyFilter('shop', 'amenity'))
    food = {'restaurant', 'fast_food', 'cafe', 'pub', 'bar', 'pharmacy', 'bank'}
    for node in records:
        tags = node.tags
        kind = tags.get('shop') or tags.get('amenity')
        if not tags.get('shop') and kind not in food:
            continue
        name = (tags.get('name') or '').strip()
        if not name or len(name) > 40 or kind in ('no', 'vacant', 'closed', 'mall', 'kiosk'):
            continue
        if tags.get('indoor') or '0' not in tags.get('level', '0').split(';'):
            continue
        e, n = grid.transform(node.location.lon, node.location.lat)
        yield f'n{node.id}', name, kind, np.array([e-25497000, 6673000-n])


def walls(house, centre):
    """The triangles of a single wall share a straight edge in plan. Keep its outward winding."""
    tri = np.frombuffer(b64decode(house['tri']), '<i4' if house.get('wide') else '<i2').reshape(-1, 3, 3)*.01
    normals = np.cross(tri[:, 1]-tri[:, 0], tri[:, 2]-tri[:, 0])
    use = (np.abs(normals[:, 1]) < .001) & (np.linalg.norm(normals, axis=1) > 1)
    tri, normals = tri[use], normals[use]
    order = (tri[:, :, 0]*normals[:, 2, None]-tri[:, :, 2]*normals[:, 0, None]).argsort(axis=1)
    ends = tri[np.arange(len(tri))[:, None], order[:, [0, 2]]][:, :, [0, 2]] + centre
    faces = defaultdict(list)
    for (a, b), face in zip(ends, tri):
        length = np.linalg.norm(b-a)
        if length < 3.4:
            continue
        at = (face[:, [0, 2]]+centre-a) @ ((b-a)/length)
        faces[tuple(np.r_[a, b].round(2))].append(sh.Polygon(np.column_stack([at, face[:, 1]])))
    for edge, parts in faces.items():
        if len(parts) >= 2:
            yield edge, parts


def locate(point, candidates, surface):
    choices = []
    for key, edge, faces in candidates:
        a, b = np.reshape(edge, (2, 2))
        length = np.linalg.norm(b-a)
        tangent = (b-a)/length
        normal = np.array([-tangent[1], tangent[0]])
        x = float((point-a)@tangent)
        distance = abs((point-a)@normal)
        if distance > 7 or not 1.65 < x < length-1.65:
            continue
        width = round(min(5., 2*min(x, length-x)-.4), 2)
        ground = [surface(*(a+tangent*(x+dx)+normal*.85)) for dx in (-width/2, 0, width/2)]
        if any(not q or q[0] not in PAVEMENT or q[2] or q[1] < .4 for q in ground):
            continue
        y = ground[1][1]
        if any(abs(q[1]-y) > .16 for q in ground):
            continue
        panel = sh.box(x-width/2, y+.22, x+width/2, y+3.45)
        if not sh.union_all(faces).buffer(.02).covers(panel):
            continue
        choices.append((distance, key, edge, round(x, 3), round(y, 3), width))
    choices.sort()
    if not choices or len(choices) > 1 and choices[1][0]-choices[0][0] < 1:
        return None
    return choices[0]


def extend(city, records, nodes):
    protected = set(records)
    known = {s['id'] for rows in records.values() for r in rows for s in r['shops']+r['doors']}
    @lru_cache(maxsize=24)
    def buildings(i, k):
        key = f'{i}_{k}'
        if key not in city.keys:
            return []
        rows = []
        for b in city.load(key)[0]['buildings']:
            if b['id'] in protected or b.get('landmark') or b.get('sompa') or b.get('cuts'):
                continue
            if b.get('kind') in ('small', 'station', 'industrial', 'church') or b['top']-b['base'] < 4:
                continue
            for rings in b['rings']:
                rows.append((sh.Polygon(rings[0]).bounds, b, np.array([i, k])*city.size+city.size/2))
        return rows
    def cell(row):
        return (*np.floor(row[-1]/city.size), row[0])
    added = 0
    for ident, name, kind, p in sorted(nodes, key=cell):
        if ident in known:
            continue
        i, k = np.floor(p/city.size).astype(int)
        options = {}
        x, z = p
        for a in range(i-1, i+2):
            for b in range(k-1, k+2):
                for (x0, z0, x1, z1), house, centre in buildings(a, b):
                    if x0-7 <= x <= x1+7 and z0-7 <= z <= z1+7:
                        options[house['id']] = house, centre
        result = locate(p, ((key, *row) for key, pair in options.items() for row in walls(*pair)), city.at)
        if result is None:
            continue
        distance, key, edge, x, y, width = result
        entries = records.setdefault(key, [])
        row = next((r for r in entries if r['wall'] == edge), None)
        if row is None:
            row = dict(wall=edge, shops=[], doors=[])
            entries.append(row)
        if any(abs(s['x']-x) < (s['width']+width)/2+.25 for s in row['shops']):
            continue
        row['shops'].append(dict(id=ident, name=name, kind=kind, x=x, width=width, y=y))
        added += 1
    return added
