"""Read-only check of the western Metro source envelope and street approaches."""
import argparse
from contextlib import ExitStack
import json
from math import floor, hypot
from pathlib import Path

import numpy as np
import osmium as osm
from pyproj import Transformer
import rasterio
from rasterio.warp import reproject, Resampling
import shapely as sh

from compiler.sources.extent.build import (CACHE, E, N, T, PINS, WEST_SHEET, below_street, bounds,
                                  osm_properties, sheets, verify_base)
from compiler.sources.metro_ground import STATIONS
from compiler.sources.osm.extract import TO_GK


def expand(previous, points):
    left, top, right, bottom = previous
    for x, z in points:
        i, j = floor(x/T), floor(z/T)
        left, top = min(left, i), min(top, j)
        right, bottom = max(right, i+1), max(bottom, j+1)
    return left, top, right, bottom


def meritie():
    # meritiePlan hall axis and door centres at cc9bee6d.
    length = hypot(-27.0094, -5.28)
    a, b = -27.0094/length, -5.28/length
    return {name: (-13148.4135+a*u-b*v, 1954.3186+b*u+a*v)
            for name, u, v in [('A door',29.25,8.82), ('A start',50,14.95),
                               ('B door',0,0), ('B start',-.3,-9.6)]}


def check_grid(area, paths):
    west, south, east, north = map(int, area.bounds)
    coarse = 0
    with ExitStack() as stack:
        inputs = [stack.enter_context(rasterio.open(path)) for path in paths]
        for y in range(north, south, -256):
            grid = np.full((min(256,y-south), east-west), np.nan, dtype='float32')
            def overlay(src):
                reproject(rasterio.band(src,1), grid, dst_crs=3879,
                          dst_transform=rasterio.transform.from_origin(west,y,1,1),
                          resampling=Resampling.bilinear, init_dest_nodata=False)
            for src in inputs:
                if src.res[0] == 2:
                    overlay(src)
            coarse += np.count_nonzero(~np.isfinite(grid))
            for src in inputs:
                if src.res[0] == 10:
                    overlay(src)
            if not np.isfinite(grid).all():
                raise ValueError(f'Missing DEM coverage in strip at {y}')
    print('Padded MML pixels requiring 10 m fallback',coarse,flush=True)


def entrances(pbf, centres):
    result = {}
    nodes = osm.FileProcessor(pbf,osm.osm.NODE).with_filter(
        osm.filter.TagFilter(('railway','subway_entrance')))
    for node in nodes:
        e, n = TO_GK.transform(node.lon,node.lat)
        point = np.array([e-E,N-n])
        for name, centre in centres.items():
            if np.linalg.norm(point-centre) <= 300:
                result[f"{name} {node.tags.get('ref')} n{node.id}"] = point
    return result


def streets(pbf, probes):
    # Count distinct source ways within 192 m. Exclude indoor circulation.
    points = sh.points(list(probes.values()))
    counts = np.zeros((len(points),3),dtype=int)
    ways = osm.FileProcessor(pbf,osm.osm.NODE | osm.osm.WAY).with_locations().with_filter(
        osm.filter.EntityFilter(osm.osm.WAY)).with_filter(osm.filter.KeyFilter('building','highway'))
    x0,z0,x1,z1 = sh.total_bounds(points)
    west,south,east,north = Transformer.from_crs(3879,4326,always_xy=True).transform_bounds(
        E+x0-2*T,N-z1-2*T,E+x1+2*T,N-z0+2*T)
    for way in ways:
        if len(way.nodes)<2 or not way.nodes[0].location.valid():
            continue
        first = way.nodes[0]
        if not (west <= first.lon <= east and south <= first.lat <= north):
            continue
        tags = way.tags
        if tags.get('building') not in (None,'no') and way.is_closed() and len(way.nodes)>=4:
            if below_street(osm_properties(tags)):
                continue
            column = 0
        elif tags.get('indoor') == 'yes' or tags.get('tunnel') == 'yes' or tags.get('location') == 'underground':
            continue
        elif tags.get('highway') in ('primary','secondary','tertiary','residential','service',
                                      'unclassified','living_street','busway'):
            column = 1
        elif tags.get('highway') in ('footway','pedestrian','path','cycleway'):
            column = 2
        else:
            continue
        if not all(n.location.valid() for n in way.nodes):
            continue
        e,n = TO_GK.transform(*zip(*[(p.lon,p.lat) for p in way.nodes]))
        coords = np.column_stack((np.array(e)-E,N-np.array(n)))
        geom = sh.Polygon(coords) if column==0 else sh.LineString(coords)
        counts[:,column] += sh.dwithin(points,geom,T)
    return counts


def main(cache, route, previous):
    centres = {s['fi']: np.mean(s['platform'],axis=0)[[0,2]] for s in route['stations']}
    if set(centres) != set(STATIONS[WEST_SHEET]) or len(route['tracks']) != 2:
        raise ValueError('Expected five western stations and both tracks')
    if any(not t['points'] for t in route['tracks']):
        raise ValueError('Missing western track geometry')
    verify_base(cache,PINS)
    pbf = cache/'osm/Helsinki.osm.pbf'
    doors = entrances(pbf,centres)
    probes = {**centres, **doors, **meritie()}
    points = [(x,z) for t in route['tracks'] for _,x,_,z in t['points']]
    points.extend((x,z) for s in route['stations'] for x,_,z in s['platform'])
    tiles = expand(previous,[*points,*probes.values()])
    area = sh.box(*bounds(tiles)).buffer(T,join_style='mitre')
    dem = sheets(area,True,cache=cache,kivenlahti=True)
    print('Tiles',tiles,'padded source',area.bounds,flush=True)
    check_grid(area,[cache/name for name in dem])
    print('Padded DEM covered. Buildings, roads, paths within 192 m and 2 m cell N2000',flush=True)
    counts = streets(pbf,probes)
    with rasterio.open(cache/WEST_SHEET) as src:
        project = Transformer.from_crs(3879,src.crs,always_xy=True)
        for (name,(x,z)), row in zip(probes.items(),counts):
            value = next(src.sample([project.transform(E+x,N-z)],masked=True))[0]
            if np.ma.is_masked(value) or not np.isfinite(value):
                raise ValueError(f'Missing ground at {name}')
            print(f'{name} ({x:.3f}, {z:.3f})', *row, f'{value:.3f} m')
    if not counts.all() or any(not any(k.startswith(s+' ') for k in doors) for s in centres):
        raise ValueError('Missing street, footprint or entrance evidence')


if __name__ == '__main__':
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('route',type=Path)
    parser.add_argument('manifest',type=Path)
    parser.add_argument('--cache',type=Path,default=CACHE)
    args = parser.parse_args()
    with rasterio.Env(GDAL_CACHEMAX=64*1024**2):
        main(args.cache,json.loads(args.route.read_bytes()),json.loads(args.manifest.read_bytes())['tiles'])
