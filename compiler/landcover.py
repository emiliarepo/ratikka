"""Recover planted OSM multipolygons and HSY land cover for unclassified ground."""
import hashlib
from pathlib import Path

import numpy as np
import osmium
from pyproj import Transformer
import shapely as sh
from shapely.geometry import shape

from .geo import BOUND, CACHE, GEODATA, Feature, Layer, area_only, read, xz, minus
from .building_heights import storeys
from .layout import FLOWERS, GRASS, GRAVEL, PAVE, ROAD, ROCK, SHRUB, SOIL, WOOD, main_surface
from . import robust
from .spread import spread
from .sources.hri import geojson_files

# HSY land-cover layers carry negative priorities strictly below surveyed surfaces
# (>= 1) and OSM multipolygon relations (-1..0), so surveyed streets, courtyards,
# parks and tram reservations always win.
HSY_CLASS = {
    'maanpeite_puusto_yli20m_2024': (WOOD, -2.0),
    'maanpeite_puusto_15_20m_2024': (WOOD, -2.1),
    'maanpeite_puusto_10_15m_2024': (WOOD, -2.2),
    'maanpeite_puusto_2_10m_2024': (SHRUB, -2.3),
    'maanpeite_avokalliot_2024': (ROCK, -2.4),
    'maanpeite_avokallio_2024': (ROCK, -2.4),
    'maanpeite_paljas_maa_2024': (SOIL, -2.5),
    'maanpeite_matala_kasvillisuus_2024': (GRASS, -2.6),
    'maanpeite_muu_avoin_matala_kasvillisuus_2024': (GRASS, -2.7),
    'maanpeite_pellot_2024': (GRASS, -2.75),
    'maanpeite_pelto_2024': (GRASS, -2.75),
    'maanpeite_paallystamaton_tie_2024': (GRAVEL, -2.78),
    'maanpeite_paallystetty_tie_2024': (PAVE, -2.8),
    'maanpeite_muu_vetta_lapaisematon_pinta_2024': (PAVE, -2.9),
    'maanpeite_muu_paallystetty_pinta_2024': (PAVE, -2.9),
}

# Survey classes that describe planting and can hide bare rock beneath them.
GREENERY = (GRASS, SHRUB, WOOD)

# Representative canopy heights (metres) for HSY 2024 tree-height classes.
HSY_CANOPY_HEIGHT = {
    'maanpeite_puusto_yli20m_2024': 22.0,
    'maanpeite_puusto_15_20m_2024': 17.5,
    'maanpeite_puusto_10_15m_2024': 12.5,
    'maanpeite_puusto_2_10m_2024': 6.0,
}


def hsy_canopy_height(layer, props=None):
    """Return representative canopy height in metres for an HSY tree-cover layer, or 0."""
    name = (layer or '').split(':')[-1]
    if name in HSY_CANOPY_HEIGHT:
        return HSY_CANOPY_HEIGHT[name]
    props = props or {}
    prop_layer = str(props.get('layer') or '').split(':')[-1]
    return HSY_CANOPY_HEIGHT.get(prop_layer, 0.0)


def hsy_cover(layer, props=None):
    """Map an HSY land-cover layer name or property to (material, priority)."""
    name = (layer or '').split(':')[-1]
    if name in HSY_CLASS:
        return HSY_CLASS[name]
    props = props or {}
    prop_layer = str(props.get('layer') or '').split(':')[-1]
    if prop_layer in HSY_CLASS:
        return HSY_CLASS[prop_layer]
    return None


def _hsy_file(path, sha256, materials=None):
    if sha256 is not None:
        with path.open('rb') as stream:
            if hashlib.file_digest(stream, 'sha256').hexdigest() != sha256:
                raise ValueError(f'HSY land-cover source changed: {path}')
    payload = read(path)
    default_layer = payload.get('metadata', {}).get('layer', path.stem)
    for idx, item in enumerate(payload.get('features', ())):
        props = item.get('properties') or {}
        classified = hsy_cover(default_layer, props)
        if classified is None or not item.get('geometry'):
            continue
        material, priority = classified
        if materials is not None and material not in materials:
            continue
        raw_geom = sh.force_2d(shape(item['geometry']))
        if not raw_geom.is_valid:
            raw_geom = sh.make_valid(raw_geom)
        geom = sh.transform(raw_geom, xz)
        if not geom.intersects(BOUND):
            continue
        clipped = area_only(geom).intersection(BOUND)
        if clipped.area < 1:
            continue
        fid = item.get('id') or f'{path.stem}/{idx}'
        canopy_m = hsy_canopy_height(default_layer, props)
        feature_props = dict(material=material, priority=priority, source='hsy')
        if canopy_m > 0:
            feature_props['canopy_m'] = canopy_m
        yield Feature(f'hsy:{fid}', clipped, feature_props)


def hsy_features(root=None, pattern='*', workers=1, materials=None, make=list):
    """Yield clipped local-coordinate HSY land-cover features from normalized GeoJSON.

    `make` turns the features of one file into the rows to yield. It runs in the worker, which then
    hands over only what is needed."""
    if root is not None:
        folder = Path(root)
    else:
        folder = GEODATA / 'hri/landcover'
        if not folder.exists():
            folder = CACHE / 'hri/landcover'

    def load(entry):
        path, digest = entry
        return list(make(_hsy_file(path, digest, materials)))
    for found in spread(load, geojson_files(folder, pattern), workers):
        yield from found


def cover(tags):
    if (not main_surface(tags) or tags.get('level','0') != '0' or
            tags.get('layer','0') != '0' or tags.get('indoor') == 'yes' or
            any(key in tags for key in ('building','highway','railway','parking','water')) or
            tags.get('amenity') == 'parking' or tags.get('place') == 'square' or
            tags.get('surface') not in (None,'grass','ground','unpaved')):
        return None
    if tags.get('natural') == 'wood' or tags.get('landuse') == 'forest':
        return WOOD
    if tags.get('natural') in ('scrub','shrubbery'):
        return SHRUB
    if tags.get('landuse') == 'flowerbed':
        return FLOWERS
    if (tags.get('natural') == 'grassland' or tags.get('landuse') in ('meadow','grass')
            or tags.get('leisure') in ('garden','park')):
        return GRASS
    return None


def relations():
    source = GEODATA/'osm/Helsinki.osm.pbf'
    record = (read(CACHE/'ground.json')['osm/Helsinki.osm.pbf'] if GEODATA == CACHE
              else read(source.with_name('manifest.json'))['source'])
    with source.open('rb') as stream:
        if hashlib.file_digest(stream,'sha256').hexdigest() != record['sha256']:
            raise ValueError(f'OSM source changed: {source}')
    projection = Transformer.from_crs(4326,3879,always_xy=True)
    factory = osmium.geom.WKBFactory()
    areas = osmium.FileProcessor(source).with_areas().with_filter(
        osmium.filter.EntityFilter(osmium.osm.AREA))
    for area in areas:
        if area.from_way():
            continue
        tags = dict(area.tags)
        material = cover(tags)
        if material is None:
            continue
        # Assemble outer and inner rings before projecting or clipping.
        shape = sh.from_wkb(factory.create_multipolygon(area))
        geom = sh.transform(shape,lambda p: xz(np.column_stack(projection.transform(*p.T))))
        if geom.intersects(BOUND):
            yield Feature(f'r{area.orig_id()}',area_only(geom).intersection(BOUND),
                          dict(material=material,priority=-1 if tags.get('leisure')=='park' else 0))


def protected(city):
    # Existing painted surfaces already win by priority. Reserve unpainted
    # footprints too, including railway lines absent from the tram network.
    for f in city.nodes:
        if f.get('natural')=='tree':
            yield Feature(f.id,f.g.buffer(1.),{})
    for f in city.ways:
        if not main_surface(f):
            continue
        if f.get('railway') in ('rail','narrow_gauge','tram','light_rail'):
            yield Feature(f.id,f.g.buffer(3.25),{})
        elif (f.get('place')=='square' or f.get('natural')=='water' or
              f.get('amenity')=='parking' or f.get('surface') in
              ('paved','asphalt','concrete','paving_stones','sett','cobblestone')) and f.g.is_ring:
            yield Feature(f.id,area_only(sh.Polygon(f.g)),{})


def _cut_feature(f, layers, sea, extra_cuts=None):
    geom = f.g
    # Layer.near prepares its query temporarily. Preparing geom here would
    # retain GEOS indexes on the sorted inputs and unchanged outputs.
    cuts = []
    for layer, margin in layers:
        for p in layer.near(geom, margin):
            cut = p.g
            if margin:
                cut = cut.buffer(margin, quad_segs=4)
                if not geom.intersects(cut):
                    continue
            if cut.covers(geom):
                return None
            cuts.append(cut)
    for p in sea.near(geom):
        if p.g.covers(geom):
            return None
        cuts.append(p.g.intersection(geom.envelope))
    if extra_cuts is not None:
        for p in extra_cuts.near(geom):
            if p.g.covers(geom):
                return None
            cuts.append(p.g)
    if not cuts:
        g = geom
    elif len(cuts) == 1:
        g = area_only(minus(geom, cuts[0]))
    else:
        g = area_only(minus(geom, sh.union_all(cuts)))
    if g.area >= 1:
        return Feature(f.id, g, f.p)
    return None


# Planting keeps this far from walls. The aerial land cover and the building register draw
# the same wall up to about this far apart.
WALL = 1.3


def in_garden(house):
    """A small house of one or two storeys. Its yard is often green up to the wall."""
    return house.g.area < 250 and storeys(house) <= 2


def _cut_layers(city):
    # Reuse long track buffers, but buffer buildings and trees only where
    # their existing spatial indexes find candidates near the patch.
    tracks = Layer(Feature(p.id, p.g.buffer(3.25, quad_segs=4), {}) for p in city.tracks)
    return ((Layer(protected(city)), 0), (tracks, 0), (city.platforms, 1.),
            (city.bridges, 0), (city.crossings, 0), (city.buildings, WALL),
            (city.grass_beds, 0), (city.trees, 1.))


def recover(city):
    layers = _cut_layers(city)
    for f in sorted(relations(),key=lambda f:f.id):
        kept = _cut_feature(f, layers, city.land.sea)
        if kept is not None:
            yield kept


def _to_walls(f, town, soft):
    """Continue paving to the town houses beside it, except where land cover shows something else."""
    houses = [h.g.buffer(WALL, quad_segs=4) for h in town.near(f.g, WALL)]
    if not houses:
        return f
    strip = area_only(f.g.buffer(WALL, quad_segs=4).intersection(sh.union_all(houses)))
    strip = minus(strip, sh.union_all([s.g.intersection(strip.envelope) for s in soft.near(strip)]))
    return Feature(f.id, area_only(sh.union_all([f.g, strip])), f.p)


def rocky(land, area):
    """Whether mapped paving is a rock face: its middle and more than half of it are steeper than 42 %.

    One steep corner, such as the edge of a pit, leaves a yard paved. So does a narrow strip along the top of a wall,
    which would keep the wall from being built."""
    def slopes(p):
        h, east, south = land.height(np.concatenate((p, p+(2, 0), p+(0, 2)))).reshape(3, -1)
        return np.maximum(abs(east-h), abs(south-h))/2

    middle = slopes(sh.get_coordinates(area.representative_point()))
    if not middle[0] > .42:
        return False
    x0, z0, x1, z1 = area.bounds
    step = max(1, np.sqrt(area.area/400))
    p = np.column_stack([q.ravel() for q in np.meshgrid(np.arange(x0+step/2, x1, step), np.arange(z0+step/2, z1, step))])
    inside = p[sh.contains_xy(area, *p.T)]
    return not len(inside) or np.median(np.concatenate((middle, slopes(inside)))) > .42


def _fit_hsy(city, f, layers, surveyed, walls=None):
    if walls is not None and f.get('material') == PAVE:
        town, soft, layers = walls
        f = _to_walls(f, town, soft)
    kept = _cut_feature(f, layers, city.land.sea, extra_cuts=surveyed)
    if kept is not None and kept.get('material') == PAVE and hasattr(city.land, 'height') and rocky(city.land, kept.g):
        kept = Feature(kept.id, kept.g, {**kept.p, 'material': ROCK})
    return kept


def recover_hsy(city, root=None, workers=1, cache=None):
    features = sorted(hsy_features(root, workers=workers), key=lambda f: f.id)
    if not features:
        return
    layers = _cut_layers(city)
    surveyed = Layer(f for f in city.surfaces if f.get('priority', 0) > 0)
    gardens = Layer(h for h in city.buildings if in_garden(h))
    town = Layer(h for h in city.buildings if not in_garden(h))
    soft = Layer(f for f in features if f.get('material') != PAVE)
    paving = (*(layer for layer in layers if layer[0] is not city.buildings), (gardens, WALL), (town, 0))
    walls = town, soft, paving

    def run(rows):
        return spread(lambda f: _fit_hsy(city, f, layers, surveyed, walls), rows, workers,
                      chunk=200, lost=None, at=lambda f: robust.around(f.g))

    fitted = run(features) if cache is None else cache.fit(features, city.land, layers, surveyed, walls, run)
    yield from (f for f in fitted if f is not None)


def exposed_rock(city, root=None, woods=()):
    """Lift mapped open rock above the greenery that contains it.

    Survey parcels and the large forests of OSM, given as `woods`, call a whole wooded hill
    forest, bare cliffs included. HSY maps the open rock inside them. Paving, tracks and
    buildings still win. Other mapped rock does not, because the forest may cover that too.
    """
    rocks = sorted((f for f in hsy_features(root, 'maanpeite_avokal*')
                    if f.get('material') == ROCK), key=lambda f: f.id)
    if not rocks:
        return
    layers = _cut_layers(city)
    surveyed = [f for f in city.surfaces if f.get('priority', 0) > 0]
    greens = Layer([*(f for f in surveyed if f.get('material') in GREENERY),
                    *(f for f in woods if f.get('material') in GREENERY)])
    built = Layer(f for f in surveyed if f.get('material') not in (*GREENERY, ROCK))
    for f in rocks:
        near = greens.near(f.g)
        if not near:
            continue
        inside = area_only(f.g.intersection(sh.union_all([g.g for g in near])))
        if inside.area < 1:
            continue
        priority = max(g.get('priority') for g in near) + .1
        kept = _cut_feature(Feature(f'{f.id}/exposed', inside, {**f.p, 'priority': priority}),
                            layers, city.land.sea, extra_cuts=built)
        if kept is not None:
            yield kept


def shoulders(city, features):
    """Asphalt the rest of a motorway's mapped road surface. A street's rest is mostly pavement."""
    fast = Layer(f for f in city.ways if main_surface(f) and f.get('tunnel') in (None, 'no')
                 and f.get('highway', '').removesuffix('_link') in ('motorway', 'trunk'))
    # Dual carriageways lie within this reach of each other, so the strip between is covered.
    reach = 11
    for f in features:
        if f.get('source') != 'hsy' or f.get('priority') != HSY_CLASS['maanpeite_paallystetty_tie_2024'][1]:
            continue
        near = fast.near(f.g, reach)
        if near:
            strip = area_only(f.g.intersection(sh.union_all([w.g.buffer(reach, quad_segs=3) for w in near])))
            if strip.area >= 1:
                yield Feature(f'{f.id}/shoulder', strip, {**f.p, 'material': ROAD, 'priority': f.get('priority')+.01})


def complete(city, workers=1, cache=None):
    rel_additions = list(recover(city))
    hsy_additions = [*recover_hsy(city, workers=workers, cache=cache), *exposed_rock(city, woods=rel_additions)]
    hsy_additions += shoulders(city, hsy_additions)
    city.surfaces = Layer([*city.surfaces, *rel_additions, *hsy_additions])
    city.counts['landcover_relations'] = len(rel_additions)
    city.counts['landcover_hsy'] = len(hsy_additions)
    city.counts['surfaces'] = len(city.surfaces)
