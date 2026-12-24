"""Optional north-up transit atlas. Build after compiler.bake from the same OSM cache."""
import argparse
import base64
from collections import defaultdict
import gzip
import hashlib
import io
import json
from pathlib import Path

import numpy as np
from PIL import Image
import osmium
from pyproj import Transformer
from scipy.ndimage import gaussian_filter
import shapely as sh
from shapely.geometry.polygon import orient
from shapely.ops import polygonize

from .geo import CACHE, OUT, ORIGIN, pack, parts, X0, X1, Z0, Z1

SOURCE = CACHE/'osm/Helsinki.osm.pbf'
def atlas_frame(west, north, east, south):
    return sh.box(min(-13500, west), min(-11900, north), max(12700, east), max(5900, south))


FRAME = atlas_frame(X0, Z0, X1, Z1)
PROJECT = Transformer.from_crs(4326, 3879, always_xy=True)


def layer(t):
    if t.get('natural') == 'coastline':
        return 'coast'
    if t.get('natural') == 'water':
        return 'water'
    if t.get('building') and t.get('building') != 'no':
        return 'buildings'
    if (t.get('natural') in ('wood', 'grassland', 'scrub', 'heath', 'wetland') or
            t.get('leisure') in ('park', 'garden', 'golf_course', 'pitch', 'nature_reserve') or
            t.get('landuse') in ('forest', 'grass', 'meadow', 'farmland', 'allotments',
                                 'orchard', 'cemetery', 'recreation_ground', 'village_green')):
        return 'green'
    if t.get('tunnel') != 'yes':
        road = t.get('highway', '').split('_')[0]
        if road in ('motorway', 'trunk', 'primary', 'secondary'):
            return 'main'
        if road in ('tertiary', 'residential', 'living', 'unclassified', 'pedestrian'):
            return 'street'
        if road in ('footway', 'cycleway', 'path', 'service'):
            return 'lane'
        if t.get('railway') == 'rail':
            return 'rail'


def in_playable_detail(x, z):
    """Return True when (x, z) lies inside the active city bounds or central detail box."""
    return (X0 - 400 <= x <= X1 + 400 and Z0 - 400 <= z <= Z1 + 400) or (
        -2550 <= x <= 7650 and -3150 <= z <= 2250
    )


def green_rings(features):
    """Compact atlas rings of land-cover features."""
    for feat in features:
        geom = feat.g.intersection(FRAME)
        if geom.is_empty or geom.area < 400:
            continue
        for poly in parts(geom):
            if poly.geom_type != 'Polygon' or poly.area < 400:
                continue
            path = coords(poly.exterior.simplify(4))
            if len(path) >= 4:
                yield [feat.id, path, None]


def hsy_atlas_green(root=None, workers=1):
    """Project normalized HSY 2024 vegetation/field polygons into compact atlas rings."""
    from .landcover import GREENERY, hsy_features
    return list(hsy_features(root, workers=workers, materials=GREENERY, make=green_rings))


def project(lon, lat):
    e, n = PROJECT.transform(lon, lat)
    return e - ORIGIN[0], ORIGIN[1] - n


def coords(g):
    return [[round(x), round(z)] for x, z in g.coords]


def keyhole(polygon):
    """One closed ring around a shape and its islands, joined by slits without width.

    The map files each ring by itself, so an island apart from its lake would be drawn as water.
    """
    # Islands run the other way round, so that every fill rule and area agrees.
    polygon = orient(polygon)
    ring = list(polygon.exterior.coords)
    for hole in sorted(polygon.interiors, key=lambda r: r.bounds):
        inside = list(hole.coords)[:-1]
        near = np.linalg.norm(np.array(ring)[:, None]-np.array(inside)[None], axis=2)
        i, j = np.unravel_index(near.argmin(), near.shape)
        ring[i:i+1] = [ring[i], *inside[j:], *inside[:j+1], ring[i]]
    return sh.LineString(ring)


def lakes_and_parks(source=None):
    """Lakes, wide rivers, woods and parks that OpenStreetMap stores as several joined ways."""
    out = []
    keys = osmium.filter.KeyFilter('natural', 'leisure', 'landuse')
    stream = osmium.FileProcessor(source or SOURCE).with_areas(keys).with_filter(
        osmium.filter.EntityFilter(osmium.osm.AREA)).with_filter(keys)
    for obj in stream:
        if obj.from_way() or (kind := layer(obj.tags)) not in ('water', 'green'):
            continue
        for outer in obj.outer_rings():
            rings = [[project(p.lon, p.lat) for p in ring] for ring in (outer, *obj.inner_rings(outer))]
            shape = sh.Polygon(rings[0], [r for r in rings[1:] if sh.Polygon(r).area >= 2500]).simplify(5)
            if shape.is_valid and shape.intersects(FRAME):
                out.append((kind, obj.orig_id(), shape))
    return out


def uncovered(shapes, ways):
    """The parts of these shapes that no way covers yet. Two fills on top of each other cancel out."""
    known = [p if p.is_valid else p.buffer(0) for p in (sh.Polygon(way[1]) for way in ways if len(way[1]) > 3)]
    tree, rows, added = sh.STRtree(known), [], []
    for ident, shape in sorted(shapes, key=lambda s: s[0]):
        found = [known[i] for i in np.sort(tree.query(shape, predicate='intersects'))]
        found += [p for p in added if p.intersects(shape)]
        rest = shape.difference(sh.union_all(found, grid_size=.5)) if found else shape
        # Slivers along a shared edge are not a park.
        for part in parts(rest.buffer(-4, join_style='mitre').buffer(4, join_style='mitre').simplify(5)):
            if part.geom_type == 'Polygon' and part.is_valid and part.area >= 2500:
                part = sh.Polygon(part.exterior, [r for r in part.interiors if sh.Polygon(r).area >= 2500])
                rows.append([ident, coords(keyhole(part)), None])
                added.append(part)
    return rows


def relief():
    """Shade the compiler's 8 m terrain and feather the edge of the survey."""
    horizon = json.loads(gzip.decompress((OUT/'horizon.rc').read_bytes()))
    step = horizon['step']
    height = np.frombuffer(base64.b64decode(horizon['h']), '<i2').reshape(
        (Z1-Z0)//step+1, (X1-X0)//step+1)
    dz, dx = np.gradient(gaussian_filter(height.astype(float)*.01, 1.6), step)
    y, x = np.indices(height.shape)
    feather = np.clip(np.minimum.reduce([x, y, height.shape[1]-1-x, height.shape[0]-1-y])/22, 0, 1)
    slope = (dx+dz)*feather
    rgba = np.where((slope>0)[..., None], [255, 255, 244, 0], [91, 102, 82, 0]).astype('uint8')
    rgba[..., 3] = np.clip(np.abs(slope)*155, 0, 46)
    blob = io.BytesIO()
    Image.fromarray(rgba).save(blob, format='PNG')
    return dict(bounds=[X0, Z0, X1, Z1], png=base64.b64encode(blob.getvalue()).decode())


def atlas(workers=1):
    layers, names, coast = defaultdict(list), [], []
    stream = osmium.FileProcessor(SOURCE).with_locations().with_filter(
        osmium.filter.KeyFilter('natural', 'building', 'highway', 'leisure', 'landuse', 'railway', 'place'))
    for obj in stream:
        if obj.is_node():
            if obj.tags.get('place') in ('suburb', 'quarter', 'neighbourhood', 'island'):
                name = obj.tags.get('name:fi') or obj.tags.get('name')
                if name:
                    x, z = project(obj.location.lon, obj.location.lat)
                    if FRAME.contains(sh.Point(x, z)):
                        names.append([obj.id, name, round(x), round(z), obj.tags['place']])
            continue
        if not obj.is_way() or not (kind := layer(obj.tags)):
            continue
        loc = [(p.lon, p.lat) for p in obj.nodes if p.location.valid()]
        if len(loc) < 2:
            continue
        x, z = project(*loc[0])
        near = in_playable_detail(x, z)
        if kind in ('buildings', 'lane') and not near:
            continue
        if kind not in ('coast', 'water', 'green') and not sh.contains_xy(FRAME, x, z):
            continue
        e, n = PROJECT.transform(*zip(*loc))
        line = sh.LineString([(a - ORIGIN[0], ORIGIN[1] - b) for a, b in zip(e, n)])
        if kind == 'coast':
            coast.extend(parts(line.intersection(FRAME)))
            continue
        if kind in ('green', 'water', 'buildings'):
            if not line.is_closed or len(loc) < 4 or not line.intersects(FRAME):
                continue
            if sh.Polygon(line).area < (40 if near else 2500):
                continue
        path = coords(line.simplify(1 if near else 5))
        if len(path) < 2 or (len(path) == 2 and path[0] == path[1]):
            continue
        name = (obj.tags.get('name:fi') or obj.tags.get('name')) if kind in ('main', 'street') else None
        if kind in ('main', 'street', 'lane') and obj.tags.get('bridge') in ('yes', 'viaduct'):
            layers['bridge'].append([obj.id, path, None])
        layers[kind].append([obj.id, path, name])

    # Enrich off-route map greenery with normalized HSY 2024 land cover when cached locally.
    layers['green'].extend(hsy_atlas_green(workers=workers))
    joined = lakes_and_parks()
    for kind in ('water', 'green'):
        layers[kind].extend(uncovered([(i, shape) for k, i, shape in joined if k == kind], layers[kind]))

    # The sea face contains the open water south of Helsinki. Its interior
    # rings include the islands. Drawing this face even-odd preserves them.
    faces = list(polygonize(sh.union_all([FRAME.boundary, *coast])))
    sea = next(p for p in faces if p.contains(sh.Point(3000, 3000)))
    if sea.contains(sh.Point(-50, -169)):
        raise ValueError('Broken coastline')
    rings = [coords(r.simplify(1.5)) for r in [sea.exterior, *sea.interiors]]
    print(len(rings), 'sea rings,', len(names), 'places,', {k: len(v) for k, v in layers.items()})
    return dict(version=1, source=hashlib.sha256(SOURCE.read_bytes()).hexdigest(),
                bounds=FRAME.bounds, sea=rings, names=names, layers=layers, relief=relief(),
                platforms=json.loads(gzip.decompress((OUT/'paths.rc').read_bytes()))['platforms'])


if __name__ == '__main__':
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('--out', type=Path, default=OUT)
    parser.add_argument('--workers', type=int, default=3, help='processes that read the land cover. The result is the same')
    args = parser.parse_args()
    pack(args.out/'kartta.rc', atlas(args.workers))
