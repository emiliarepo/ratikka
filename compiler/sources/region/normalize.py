"""Preserve nonplanar objects as explicit XYZ rings, other layers as XY GeoJSON."""
import argparse
from hashlib import sha256
import json
from pathlib import Path
import xml.etree.ElementTree as ET

from pyproj import Transformer
from shapely import box, force_2d, make_valid
from shapely.geometry import mapping, shape

from fetch import ROOT, queries, fetch

OUT = ROOT / 'normalized'
GML_ID = '{http://www.opengis.net/gml}id'
to_geo = Transformer.from_crs(3879, 4326, always_xy=True)
from_geo = Transformer.from_crs(4326, 3879, always_xy=True)


def city(path):
    for member in ET.parse(path).findall('{*}featureMember'):
        obj = member[0]
        attrs = {a.attrib['name']: a[0].text for a in obj.findall('{*}stringAttribute')}
        attrs.pop('sijainti', None)  # auxiliary northing-first label
        parts = []
        for child in obj:
            kind = child[0].tag.split('}')[-1] if child.tag.endswith('}boundedBy') else None
            for face in child.iter():
                typ = face.tag.split('}')[-1]
                if typ not in ('Triangle', 'Polygon', 'Point'):
                    continue
                rings = [[list(map(float, s.split(','))) for s in node.text.split()]
                         for node in face.findall('.//{*}coordinates')]
                for ring in rings:
                    if ring[0] != ring[-1]:
                        ring.append(ring[0])
                parts.append(dict(surface=kind or typ, gml_id=face.get(GML_ID), rings=rings))
        points = [p for part in parts for ring in part['rings'] for p in ring]
        if not points or any(len(p) != 3 or not -100 < p[2] < 300 for p in points):
            raise ValueError(f'Unexpected XYZ in {path} {attrs}')
        bounds = [min(p[0] for p in points), min(p[1] for p in points),
                  max(p[0] for p in points), max(p[1] for p in points)]
        fingerprint = sha256(json.dumps(parts).encode()).hexdigest()
        yield bounds, dict(source_id=attrs.get('rakennustunnus'), properties=attrs,
                           parts=parts, geometry_hash=fingerprint)


def planar(path, window):
    for feature in json.loads(path.read_bytes())['features']:
        geom = force_2d(shape(feature['geometry']))
        if not geom.is_valid:
            geom = make_valid(geom)
        if not geom.intersects(window):
            continue
        props = feature['properties']
        key = props.get('oid') or props.get('kohde_id') or props.get('vtj_prt') or feature['id']
        props.update(source_id=key, wfs_id=feature['id'])
        yield geom.bounds, dict(type='Feature', source_id=key, properties=props, geometry=mapping(geom))


def normalize(entry):
    path = Path(entry['path'])
    window = box(*entry['bounds'])
    xyz = path.suffix == '.xml'
    rows = []
    for bounds, row in city(path) if xyz else planar(path, window):
        x, y, east, north = bounds
        left, bottom, right, top = entry['bounds']
        if east < left or north < bottom or x > right or y > top:
            continue
        lon, lat = to_geo.transform(x, y)
        e, n = from_geo.transform(lon, lat)
        if not (23 < lon < 26 and 59 < lat < 62 and max(abs(x-e), abs(y-n)) < 0.001):
            raise ValueError(bounds)
        rows.append(row)
    unique = {}
    for row in rows:
        key = row.pop('source_id')
        if xyz:
            digest = row.pop('geometry_hash')
            row['source_id'] = key
            key = f'{key}/{digest}' if key else digest
        uid = entry['layer'] + '/' + str(key)
        row['id'] = uid
        if uid in unique and unique[uid] != row:
            raise ValueError(f'Conflicting IDs {uid} in {path}')
        unique[uid] = row
    records = [unique[k] for k in sorted(unique)]
    if xyz:
        data = dict(horizontal='EPSG:3879', vertical='EPSG:3900', objects=records)
    else:
        data = dict(type='FeatureCollection', features=records,
                    crs=dict(type='name', properties=dict(name='EPSG:3879')))
    target = OUT / (path.stem + ('.xyz.json' if xyz else '.geojson'))
    raw = json.dumps(data, ensure_ascii=False, allow_nan=False, separators=(',', ':')).encode()
    target.write_bytes(raw)
    return dict(path=str(target), count=len(records), sha256=sha256(raw).hexdigest(),
                raw_sha256=entry['sha256'])


if __name__ == '__main__':
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('--buildings', action='store_true', help='Only assemble the five HSY building windows')
    args = parser.parse_args()
    OUT.mkdir(parents=True, exist_ok=True)
    if args.buildings:
        for query in queries():
            if query[3]=='asuminen_ja_maankaytto:pks_rakennukset_paivittyva':
                print(normalize(fetch(query))['path'])
    else:
        results = [normalize(fetch(q)) for q in queries()]
        (OUT / 'index.json').write_text(json.dumps(results, indent=2))
