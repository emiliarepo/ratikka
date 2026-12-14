"""Recover planted OSM multipolygons omitted by the node/way export."""
import hashlib

import numpy as np
import osmium
from pyproj import Transformer
import shapely as sh

from .geo import BOUND, CACHE, GEODATA, Feature, Layer, area_only, read, xz
from .layout import FLOWERS, GRASS, SHRUB, WOOD, main_surface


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


def recover(city):
    reserves = Layer(protected(city))
    layers = ((city.tracks,3.25),(city.platforms,1.),(city.bridges,0),
              (city.crossings,0),(city.buildings,1.3),(city.grass_beds,0),(city.trees,1.))
    for f in sorted(relations(),key=lambda f:f.id):
        cuts = [p.g for p in reserves.near(f.g)]
        for layer,margin in layers:
            cuts.extend(p.g.buffer(margin) if margin else p.g for p in layer.near(f.g,margin))
        cuts.extend(p.g.intersection(f.g.envelope) for p in city.land.sea.near(f.g))
        g = area_only(f.g.difference(sh.union_all(cuts))) if cuts else f.g
        if g.area >= 1:
            yield Feature(f.id,g,f.p)


def complete(city):
    additions = list(recover(city))
    city.surfaces = Layer([*city.surfaces,*additions])
    city.counts['landcover_relations'] = len(additions)
    city.counts['surfaces'] = len(city.surfaces)
