"""Audit only the public Helmakuja deck in a CityGML export and packed city."""
import argparse
import hashlib
import json
import math
from pathlib import Path
from xml.etree import ElementTree as ET

from shapely import Point

from qa.metro_tapiola_access import POINTS, buildings
from qa.packed_lanes import City, tile_key


H_EXIT = (-7840.666, -554.784)  # OSM n6901808973, external end of w737205991
ROAD_NAME = '049Helmakuja'
GML = 'http://www.opengis.net/gml'


def height_in_triangle(vertices, point):
    """Barycentric ramp/level interpolation on the mesh's east/north axes."""
    if len(vertices) != 4 or vertices[0] != vertices[-1]:
        raise ValueError('Expected closed 3D triangle')
    (ax, az, ay), (bx, bz, by), (cx, cz, cy), _ = vertices
    px, pz = point
    abx, abz, acx, acz = bx-ax, bz-az, cx-ax, cz-az
    den = abx*acz - abz*acx
    if abs(den) < 1e-8:
        return None
    u = ((px-ax)*acz - (pz-az)*acx) / den
    v = (abx*(pz-az) - abz*(px-ax)) / den
    return ay + u*(by-ay) + v*(cy-ay) if min(u, v, 1-u-v) >= -1e-7 else None


def road_triangles(payload, origin):
    east, north = origin
    selected = {}
    for road in ET.fromstring(payload).findall('.//{*}featureMember/{*}Road'):
        attrs = {a.get('name'): a.findtext('{*}value') for a in road.findall('{*}stringAttribute')}
        if attrs.get('tunnus') != ROAD_NAME:
            continue
        if attrs.get('katuosalaji') != 'Kevyt liikenne':
            continue
        triangles = []
        for face in road.findall('.//{*}Triangle'):
            triangle = []
            for p in face.findall('.//{*}pos'):
                # The public WFS's GML declares 3879 and serialises X,Y,Z
                # as Easting, Northing, Height, not north-first EPSG axes.
                x, z, y = map(float, p.text.split())
                triangle.append((x-east, north-z, y))
            if triangle:
                triangles.append(triangle)
        selected[road.attrib[f'{{{GML}}}id']] = (attrs.get('releasedate'), triangles)
    if not selected:
        raise ValueError('No published Helmakuja walkable road surfaces')
    return selected


def audit(city_path, gml_path):
    city = City(lambda name: (city_path / name).read_bytes())
    if city.meta.get('crs') != 'EPSG:3879' or city.meta.get('verticalDatum') != 'N2000':
        raise ValueError('Unexpected horizontal or vertical datum')
    payload = gml_path.read_bytes()
    roads = road_triangles(payload, city.meta['origin'])
    shells = list(buildings(city_path))
    x, z = POINTS['H']
    dx, dz = H_EXIT[0]-x, H_EXIT[1]-z
    norm = math.hypot(dx, dz)
    ux, uz = dx/norm, dz/norm
    def inspect(px, pz):
        source = [(k, h) for k,(_,triangles) in roads.items() for tri in triangles
                  if (h := height_in_triangle(tri, (px,pz))) is not None]
        if not source or max(h for _,h in source)-min(h for _,h in source) > .04:
            return dict(point=[px,pz],source=False)
        _, y = source[0]
        cell = city.at(px,pz)
        occupied = sorted({b['id'] for b,p in shells if b['base'] < y+1.79
                           and y < b['top'] and p.intersects(Point(px,pz).buffer(.32))})
        return dict(point=[px,pz],source=True,roadIds=sorted({k for k,_ in source}),
                    sourceY=y,ground=cell,bodyShells=occupied,
                    samePackedGroundLevel=bool(cell and not cell[2] and abs(y-cell[1])<.17))

    def band(length, step):
        n = math.ceil(length/step)
        rows = [inspect(x+s*ux-w*uz,z+s*uz+w*ux) for i in range(n+1)
                for s in [length*i/n] for w in [-.32,0,.32]]
        matched = [r for r in rows if r['source']]
        delta = [r['sourceY']-r['ground'][1] for r in matched if r['ground']]
        return dict(samples=len(rows), sourceCovered=len(matched),
                    samePackedGround=sum(r['samePackedGroundLevel'] for r in matched),
                    sourceToPackedGround=[round(min(delta),3),round(max(delta),3)] if delta else None,
                    bodyShellHits=sum(bool(r['bodyShells']) for r in matched))

    key=tile_key(x,z,city.size)
    return dict(H=inspect(x,z), GOverlapOnly=inspect(*POINTS['G']),
                mappedThreshold=band(norm,.04), outwardProbe=band(6.6,.2),
                publicStatus='not verified by the geometry audit',
                packedWalkableLevel='requires deck-aware collision; this oracle only compares packed ground and shell',
                source=hashlib.sha256(payload).hexdigest(),
                roads={id:d for id,(d,_) in roads.items()},
                manifest=city.manifest_hash, tile=key,
                tileSha=hashlib.sha256((city_path/'tiles'/f'{key}.rc').read_bytes()).hexdigest())


if __name__ == '__main__':
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('city',type=Path)
    parser.add_argument('road_gml',type=Path)
    args = parser.parse_args()
    print(json.dumps(audit(args.city,args.road_gml),indent=2))
