"""Export one surveyed aboveground walk sheet for offline QA only."""
import argparse
import hashlib
import json
import math
from pathlib import Path

from shapely import LineString, Point, Polygon
from shapely.ops import unary_union

from qa.metro_tapiola_access import POINTS, buildings
from qa.metro_tapiola_helma import H_EXIT, height_in_triangle, road_triangles
from qa.packed_lanes import City

ROAD = 'Road_144130729'
# Published level-1 OSM source: n6901808975 -> w737205991, then turn
# onto w508791236 (Helmakuja). Not the prior straight cross-deck probe.
PATH = [POINTS['H'], H_EXIT, (-7838.613,-547.124), (-7837.713,-543.768),
        (-7836.746,-540.166), (-7831.105,-518.134), (-7828.241,-506.939),
        (-7827.511,-504.118)]
BOUNDED_LENGTH=30


def fixture(city_path, gml_path):
    city=City(lambda name: (city_path/name).read_bytes())
    if city.meta.get('crs')!='EPSG:3879' or city.meta.get('verticalDatum')!='N2000':
        raise ValueError('Unexpected deck and pack datums')
    gml=gml_path.read_bytes()
    date, triangles=road_triangles(gml, city.meta['origin'])[ROAD]
    if date!='2026-12-14':
        raise ValueError('The fixture deliberately expects the 14 December geometry; requalify source changes')
    mesh=[t[:-1] for t in triangles]
    shapes=[Polygon([(x,z) for x,z,_ in t]) for t in mesh]
    support=unary_union(shapes)
    if support.geom_type!='Polygon' or abs(sum(s.area for s in shapes)-support.area)>.001:
        raise ValueError('Not a single non-overlapping walking sheet')
    path=LineString(PATH)
    covered=path.intersection(support.buffer(-.32)).length
    outer=path.interpolate(BOUNDED_LENGTH)
    corners=PATH[:]
    while not (path.project(Point(*corners[-1]))<BOUNDED_LENGTH):
        corners.pop()
    corners.append((outer.x,outer.y))
    shells=list(buildings(city_path))
    sampled=[]
    n=math.ceil(BOUNDED_LENGTH/.10)
    for i in range(n+1):
        p=path.interpolate(BOUNDED_LENGTH*i/n)
        hits=[h for t in triangles if (h:=height_in_triangle(t, (p.x,p.y))) is not None]
        if not hits or not support.buffer(-.32).covers(p) or max(hits)-min(hits)>.005:
            raise ValueError(f'No consistent capsule support at {p}')
        ht=hits[0]
        if any(s.intersects(p.buffer(.32)) and b['base']<ht+1.79 and b['top']>ht for b,s in shells):
            raise ValueError(f'Packed building shell intersects deck walk at {p}')
        ground=city.at(p.x,p.y)
        if ground is None or ht-ground[1]<.8:
            raise ValueError('Not a distinct elevated surface')
        sampled.append([p.x,ht,p.y,ground[1]])

    # Matching 1 m terrain topology and packed material identifiers on
    # either panel. No city or terrain file is modified.
    a,b,c,d=support.bounds
    x0,z0=math.floor(a-10),math.floor(b-9)
    x1,z1=math.ceil(c+10),math.ceil(d+9)
    terrain=dict(origin=[x0,z0],size=[x1-x0,z1-z0],
        heights=[[round(city.at(x,z)[1],3) for x in range(x0,x1+1)] for z in range(z0,z1+1)],
        colors=[[city.meta['colors'][city.names.index(city.at(x+.5,z+.5)[0])]
                 for x in range(x0,x1)] for z in range(z0,z1)])
    return dict(schema='ratikka:helmakuja-walk-proof:v1', source=ROAD,date=date,
        active=False,playable=False,lift=None, sourceSha=hashlib.sha256(gml).hexdigest(),
        citySha=city.manifest_hash,faces=[[[x,y,z] for x,z,y in t] for t in mesh],
        waypoints=corners,samples=sampled,terrain=terrain,deckArea=round(support.area,3),
        supportedCentreline=round(covered,3),ordinaryStreetJoin=False,walkedMetres=BOUNDED_LENGTH,
        sourceOSM=['w737205991','w508791236'])


if __name__=='__main__':
    p=argparse.ArgumentParser(description=__doc__)
    p.add_argument('city',type=Path)
    p.add_argument('gml',type=Path)
    p.add_argument('output',type=Path)
    args=p.parse_args()
    args.output.write_text(json.dumps(fixture(args.city,args.gml),separators=(',',':'))+'\n')
